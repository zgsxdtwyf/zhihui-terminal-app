# 仪器蓝牙连接与通信源码分析报告

## 1. 概述
本报告基于提供的 `BleCore-main` Android 工程源码及 `说明文档.txt`，分析了仪器通过蓝牙与手机连接及通信的实现方式。该工程基于 [BleCore](https://github.com/buhuiming/BleCore) 开源库进行了二次开发，主要修改了数据发送逻辑以适配特定的仪器通信协议。

## 2. 文件结构分析
- **说明文档.txt**: 提供了基本的通信协议格式（十六进制与 ASCII 对照）及关键 UUID 信息。
- **BleCore-main**: Android 工程源码。
  - `app/src/main/java/com/bhm/demo/ui/DetailOperateActivity.kt`: 核心操作页面，包含蓝牙连接后的服务列表展示及数据读写逻辑。
  - `app/src/main/java/com/bhm/demo/vm/DetailViewModel.kt`: 视图模型，负责具体的 BLE 数据交互（读、写、Notify）。

## 3. 通信协议分析
根据文档与源码，通信协议采用 ASCII 字符串格式，并以 `\r\n` (回车换行) 结尾。

### 3.1 关键 UUID
文档中指出：
- **接收数据 (Notify/Read)**: 包含 `FF01` 的 UUID。
- **发送数据 (Write)**: 包含 `FF02` 的 UUID。

### 3.2 命令格式
- **发送命令示例**: `:RDMC00` (文档) 或 `:RDMC26` (源码)。
- **十六进制对应**:
  - ASCII: `:` `R` `D` `M` `C` `0` `0` `\r` `\n`
  - HEX: `3A 52 44 4D 43 30 30 0D 0A`

## 4. 源码修改点详细分析

### 4.1 发送逻辑 (`DetailOperateActivity.kt`)
在 `DetailOperateActivity.kt` 中，发送按钮的点击事件被硬编码为发送固定指令，忽略了输入框的内容。

**代码位置**: `app/src/main/java/com/bhm/demo/ui/DetailOperateActivity.kt` (约第 206-226 行)

```kotlin
viewBinding.btnSend.setOnClickListener {
    // ... 省略部分检查代码 ...
    
    // [关键修改] 硬编码发送内容为 ":RDMC26\r\n"
    val content = ":RDMC26\r\n" 
    
    if (content.isEmpty()) {
        Toast.makeText(applicationContext, "请输入数据", Toast.LENGTH_SHORT).show()
        return@setOnClickListener
    }
    // ...
    currentSendNode?.let { node ->
        viewModel.writeData(
            getBleDevice(),
            node,
            content
        )
    }
}
```

### 4.2 数据转换 (`DetailViewModel.kt`)
数据发送底层直接将字符串转换为字节数组，未做特殊编码处理。

**代码位置**: `app/src/main/java/com/bhm/demo/vm/DetailViewModel.kt` (约第 271 行)

```kotlin
fun writeData(..., text: String) {
    val data = text.toByteArray() // 默认字符集转换
    // ...
    BleManager.get().writeData(...)
}
```

## 5. 操作流程建议
1.  **安装应用**: 编译并安装 `BleCore-main` 工程生成的 APK。
2.  **扫描连接**: 打开 App，扫描并连接目标仪器设备。
3.  **服务发现**: 连接成功后，会显示服务列表。
4.  **定位特征值**:
    - 找到包含 `FF02` 的特征值（Characteristic），勾选 "Write" 选项。
    - 找到包含 `FF01` 的特征值，勾选 "Notify" 选项以接收仪器返回的数据。
5.  **发送指令**: 点击界面上的 "发送" 按钮。此时 App 会自动发送 `:RDMC26\r\n` 指令给仪器。
6.  **查看日志**: 在界面下方的日志区域查看发送结果及仪器返回的数据（如 `:RDMC=OK;...`）。

## 6. 总结
该工程通过硬编码方式快速实现了对特定仪器的控制测试。如果需要发送其他指令（如文档中的 `:RDMC00`），需要修改 `DetailOperateActivity.kt` 中的 `content` 变量，或者恢复输入框 `viewBinding.etContent.text.toString()` 的使用。
