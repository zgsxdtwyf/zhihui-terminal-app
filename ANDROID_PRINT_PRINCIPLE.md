# Android 蓝牙热敏打印模块实现原理详解

本文档详细解析了 `zhihui-terminal-app` 项目中 Android 端蓝牙打印模块 (`PrintModule.kt`) 的核心实现原理。该模块采用 **“虚拟画布渲染 + 位图指令传输”** 的技术方案，实现了对蓝牙热敏打印机的高兼容性控制。

## 1. 核心架构设计

该模块充当了 React Native (JS端) 与 底层打印机硬件 之间的桥梁。

```mermaid
graph LR
    JS[React Native JS层] -->|JSON业务数据| Java[Android Native层 PrintModule]
    Java -->|排版与渲染| Bitmap[内存位图 Bitmap]
    Bitmap -->|SDK转码| Command[ESC/POS 指令流]
    Command -->|蓝牙传输| Printer[热敏打印机]
```

---

## 2. 为什么选择“位图打印”方案？

代码中没有直接发送文本指令（如 `printString("你好")`），而是选择了将内容画成图片再打印。

| 方案 | 纯文本指令模式 (Text Mode) | **位图渲染模式 (Bitmap Mode) [本项目采用]** |
| :--- | :--- | :--- |
| **原理** | 发送字符编码 (GBK/UTF-8) 给打印机，由打印机内置字库渲染 | 在手机内存中画好图片，发送图片数据给打印机 |
| **优点** | 传输速度极快，数据量小 | **所见即所得，排版绝对可控，无乱码风险** |
| **缺点** | 依赖打印机字库（不同品牌字体不同），很难控制对齐和复杂排版 | 传输数据量大，对蓝牙带宽有一定要求 |

**结论**：为了确保在不同型号（RD-V3, RD-TB3 等）打印机上打出的报表格式、字体大小、换行位置完全一致，本项目采用了**位图渲染模式**。

---

## 3. 详细实现流程解析

### 第一步：虚拟画布排版 (Layout Engine)

在 `printStandardFormat` 方法中，我们首先在内存中构建一张虚拟的“纸”。

1.  **确定画布宽度**:
    *   强制设定宽度为 **384 像素**。
    *   *计算依据*: 58mm 热敏纸的有效打印宽度约为 48mm。按照 203 DPI (每英寸点数) 计算：`48mm ÷ 25.4mm/inch × 203 dpi ≈ 384 dots`。
    *   这确保了内容永远不会超出纸张边界被截断。

2.  **动态计算高度 (Measure & Wrap)**:
    *   由于打印内容长度不固定，代码包含了一个简易的排版引擎。
    *   **自动换行**: 使用 `Paint.measureText()` 逐行测量文本宽度。如果一行文字（如“采样地点：北京市海淀区...”）超过了 344px (384px - 40px边距)，算法会自动将其切分为两行。
    *   **累加高度**: 最终计算出所有内容需要的总像素高度 `bitmapHeight`。

3.  **绘制 (Drawing)**:
    *   创建 `Bitmap` 对象：`Bitmap.createBitmap(384, bitmapHeight, ...)`
    *   使用 Android `Canvas` 将白色背景铺满，然后使用黑色画笔 (`Paint`) 将文字逐行画在位图上。

### 第二步：指令生成与转码 (Rasterization)

当内存中的 Bitmap 绘制完成后，需要将其转换为打印机能听懂的“ESC/POS 指令流”。虽然 `printStandardFormat` 使用了 SDK 封装好的 `DRAW_PrintPicture`，但底层原理（以及代码中手动实现的 `printAsBitmap` 方法）遵循以下严格步骤：

1.  **像素数据提取与二值化 (Binarization)**:
    *   遍历 Bitmap 的每一个像素点 `(x, y)`。
    *   提取 RGB 值并计算**灰度值**：`Gray = (R + G + B) / 3`。
    *   **阈值判断**: 将灰度值与阈值（通常为 128，但在代码中可能优化为 200 以增强对比度）比较。
        *   `Gray < Threshold` (深色) -> 标记为 **1 (黑点/加热)**。
        *   `Gray >= Threshold` (浅色) -> 标记为 **0 (白点/不加热)**。

2.  **字节压缩 (Bit Packing)**:
    *   打印机无法直接处理 0/1 数组，必须将像素压缩为字节。
    *   **规则**: 每 8 个横向像素压缩为 1 个 `Byte`。
    *   **字节序 (MSB First)**: 第 1 个像素对应 Byte 的第 7 位 (最高位)，第 8 个像素对应第 0 位。
    *   *示例*: 如果前8个像素是 `黑白黑白黑白黑白` (10101010)，则转换出的字节是 `0xAA`。
    *   对于 384 宽度的画布，每一行数据被压缩为 `384 / 8 = 48 Bytes`。

3.  **ESC/POS 协议封装 (Command Packaging)**:
    *   将压缩好的字节数据封装进 ESC/POS 位图指令结构。通常使用 **`ESC *` (24点双密度模式)** 或 **`GS v 0` (光栅位图)**。
    *   **指令结构示例 (`ESC *`)**:
        ```
        [1B 2A] [m] [nL nH] [d1 ... dk]
         头部    模式  宽度    位图数据
        ```
        *   `1B 2A`: 指令头 (ESC *)。
        *   `m`: 模式字节 (如 0 代表 8点单密度，33 代表 24点双密度)。
        *   `nL, nH`: 定义位图的宽度（点数）。
        *   `d1...dk`: 实际的图像数据字节流。

4.  **分包传输与流控 (Flow Control)**:
    *   由于打印机缓冲区有限（通常仅几 KB），不能一次性把整张几千像素高的图片扔进去。
    *   **切片**: SDK 或手动逻辑会将大图切分成无数个小“行”或“块”。
    *   **流控**: 每发送若干行数据后，代码通常会 `Thread.sleep(10)` 毫秒，等待打印机处理完毕，防止缓冲区溢出导致乱码或打印中断。

### 第三步：传输与物理控制 (Transport & Mechanical Control)

所有指令生成完毕后，最后一步是将数据发送给物理设备并控制其机械动作。在 `PrintModule.kt` 的 `printStandardFormat` 方法中，实际执行顺序如下：

1.  **事务开启 (Start Transaction)**
    *   **代码**: `printApis?.CON_PageStart(objId, pageHeight)`
    *   **作用**: 初始化 SDK 内部指令缓冲区，告知打印机即将开始一个新页面的数据传输。此时不会有蓝牙数据发出。

2.  **参数设置 (Configure)**
    *   **代码**: `printApis?.DRAW_SetPhotoThreshold(objId, 128)`
    *   **作用**: 设置位图二值化的阈值。128 是中点，意味着任何稍微偏黑的灰色都会被打成黑点，保证文字清晰度。

3.  **位图数据写入 (Buffer Data)**
    *   **代码**: `printApis?.DRAW_PrintPicture(objId, bitmap, 0.0, 0.0, scale.toDouble())`
    *   **作用**: 这是最耗时的一步。SDK 在此时进行大量的 CPU 运算，将 Android Bitmap 转换为几万字节的 ESC/POS 16进制指令，并写入内存缓冲区。

4.  **页面结束 (End Page)**
    *   **代码**: `printApis?.CON_PageEnd(objId)`
    *   **作用**: 标记页面数据封装结束。SDK 可能会在此处追加一些页面结束符。

5.  **物理动作追加 (Append Mechanical Actions)**
    *   **智能定位**: 调用 `printApis?.ASCII_NextLabel(objId)`。如果检测到是标签纸，它会追加“走到下一个标签缝隙”的指令。
    *   **强制走纸**: 如果定位失败，Catch 块中会调用 `ASCII_CtrlFeedLines(objId, 5)` 追加走纸指令。

6.  **物理发射 (Physical Transmission)**
    *   **代码**: `printApis?.CON_PageSend(objId)`
    *   **作用**: **这是真正触发蓝牙 IO 的时刻**。
    *   SDK 将缓冲区内积攒的所有指令（设置+位图+走纸）通过 `BluetoothSocket.write()` 一次性（或分包）发出去。
    *   此时你会看到打印机开始动起来。

7.  **切刀动作 (Cut Action)**
    *   **代码**: `printApis?.ASCII_PrintString(..., ESC i ...)`
    *   **顺序**: 注意这发生在 `CON_PageSend` 之后（或作为独立指令发送）。
    *   **作用**: 发送 `1B 69` 指令，触发切刀咔嚓一声剪断纸张。

---

## 4. 关键代码片段对应

| 功能 | 代码位置 (PrintModule.kt) | 说明 |
| :--- | :--- | :--- |
| **画布宽度定义** | Line 820 | `val printerWidth = 384` |
| **自动换行逻辑** | Line 852-880 | 遍历文字，计算宽度，累加行数 |
| **画布绘制** | Line 886-931 | `canvas.drawText(...)` 绘制内容 |
| **手动像素转码** | Line 635-740 | `bitmapToMonochromeBytes` (手动实现参考) |
| **下发打印图片** | Line 951 | `printApis?.DRAW_PrintPicture(...)` |
| **标签定位** | Line 959 | `printApis?.ASCII_NextLabel(...)` |
| **切刀指令** | Line 989 | `byteArrayOf(0x1B, 0x69)` |

## 5. 常见问题排查 (Troubleshooting)

*   **打印速度慢**: 也就是所谓的“卡顿”。这是因为位图模式数据量较大（相比纯文本大100倍以上）。如果蓝牙信号弱，传输 20KB 数据可能需要 1-2 秒。
*   **打印出的字很淡**: 检查 `ASCII_SetDensity(objId, 1, 6)` 设置。当前设置为浓度 6 (Max)，如果还淡可能是打印头脏了或电池电量低。
*   **乱码**: 本方案几乎不会出现乱码。如果出现“乱码”，通常不是编码问题，而是波特率错误或蓝牙传输丢包导致的指令错乱（打印机把图片数据当成了文本打印）。
