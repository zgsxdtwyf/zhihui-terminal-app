# AI智慧实验室

一个智能终端管理应用，用于管理智能采气桶等设备，实现终端管理、数据查询、设备控制等功能。

## 项目信息

- **Android包名**: com.zhihui.terminal.android
- **iOS包名**: com.zhihui.terminal.ios
- **应用名称**: AI智慧实验室
- **版本**: 1.0.0
- **React Native版本**: 0.79.6

## 功能特性

### 核心功能

- **用户登录**: 支持加密登录，RSA/AES混合加密
- **个人设备管理**: 个人设备列表、设备操作、数据查询、设备归还
- **终端设备管理**: 可用终端设备列表、设备领用
- **数据查询**: 采集数据查询、按终端号和日期筛选、数据打印
- **设备详情**: 设备状态监控、参数配置、远程控制
- **出入库管理**: 设备扫码出入库操作
- **系统公告**: 系统公告列表和详情查看

### 技术特性

- React Native 0.79.6
- TypeScript支持
- React Navigation导航
- 响应式设计
- 模块化架构
- API加密通信（RSA + AES）

## 项目结构

```
src/
├── components/          # 通用组件
├── screens/            # 页面组件
│   ├── Login/          # 登录页面
│   ├── MainHome/       # 主页面
│   ├── Terminal/       # 个人设备管理
│   ├── AvailableTerminal/ # 终端设备管理
│   ├── DataQuery/      # 数据查询
│   ├── Print/          # 数据打印页面
│   ├── DeviceDetail/   # 设备详情
│   ├── StockDetail/    # 出入库详情
│   ├── Announcement/   # 系统公告列表
│   ├── AnnouncementDetail/ # 系统公告详情
│   └── Mine/           # 我的页面
├── navigation/         # 导航配置
├── services/           # API服务
│   ├── apiClient.ts    # 通用API客户端
│   ├── terminalClient.ts # 终端API客户端
│   ├── authClient.ts   # 认证API客户端（加密）
│   ├── AuthService.ts  # 认证服务
│   ├── TerminalService.ts # 终端服务
│   ├── DataService.ts  # 数据服务
│   ├── DeviceService.ts # 设备服务
│   └── AnnouncementService.ts # 公告服务
├── utils/             # 工具函数
│   └── encryption.ts  # 加密工具
└── types/             # 类型定义
```

## 安装和运行

### 安装依赖

```bash
yarn install
```

### iOS运行

```bash
cd ios && pod install && cd ..
yarn ios
```

### Android运行

```bash
yarn android
```

## 主要页面

### 登录页面 (Login)

- 用户登录界面
- 支持记住密码
- RSA/AES加密通信

### 主页面 (MainHome)

- 功能模块导航
- 系统公告展示（显示最新公告的时间和标题）
- 快速访问各功能模块
- 点击公告可查看详情

### 个人设备 (Terminal)

- 个人设备列表（显示终端号、名称、型号）
- 设备操作（操作、查询、归还）
- 按型号筛选和搜索
- 点击"查询"跳转到数据查询页面，自动筛选该设备的数据
- 页面进入时自动刷新数据

### 终端设备 (AvailableTerminal)

- 可用终端设备列表
- 设备领用功能
- 按型号筛选和搜索
- 页面进入时自动刷新数据

### 数据查询 (DataQuery)

- 采集数据查询
- 按终端号筛选（支持留空查询所有终端）
- 日历日期选择器（支持日期范围查询）
- 数据表格展示（记录编号、气袋容量、采样流量、采样时间等）
- 点击记录可查看详情并打印
- 页面进入时自动刷新数据
- 支持下拉刷新和分页加载

### 数据打印 (Print)

- 采集记录详情展示
- 显示设备信息（设备型号、设备名称、设备编号）
- 显示采集信息（采集地点、清洗次数、气密性、气袋容量、采样流量、采样时间）
- 支持打印功能

### 设备详情 (DeviceDetail)

- 设备信息展示
- 设备状态监控
- 远程控制（启动/停止）
- 参数配置（采集时间、系统时间）
- 规格选择和操作类型设置

### 出入库管理 (StockDetail)

- 设备扫码出入库
- 设备信息展示
- 领用操作

### 系统公告 (Announcement)

- 系统公告列表
- 显示公告时间和标题
- 支持分页加载
- 点击查看详情

### 系统公告详情 (AnnouncementDetail)

- 公告详细内容展示
- 支持HTML内容渲染

### 我的页面 (Mine)

- 用户信息展示
- 个人信息管理
- 系统设置
- 退出登录

## 应用特色

### 安全通信

- RSA公钥加密AES密钥
- AES加密请求/响应数据
- 完整的加密通信流程

### 设备管理

- 实时设备状态监控
- 远程设备控制
- 设备参数配置
- GPS定位信息

### 用户体验

- 现代化UI设计
- 响应式布局
- 流畅的交互体验
- 直观的数据展示
- 页面进入时自动刷新数据
- 支持下拉刷新
- 友好的加载和错误提示

## 开发说明

这个项目主要用于：

1. 智能终端设备管理
2. 设备数据采集和查询
3. 远程设备控制
4. 设备出入库管理

## 技术栈

- React Native 0.79.6
- TypeScript
- React Navigation (Stack Navigator + Bottom Tab Navigator)
- React Native Gesture Handler
- React Native Reanimated
- React Native Safe Area Context
- @react-native-community/datetimepicker (日期选择器)
- Axios (HTTP客户端)
- crypto-js (AES加密)
- jsencrypt (RSA加密)

## API配置

- **服务地址**: http://101.126.156.60:8083
- **Client ID**: e5cd7e4891bf95d1d19206ce24a7b32e

## 主要API接口

### 认证相关
- `POST /auth/login` - 用户登录（加密）
- `GET /auth/user/info` - 获取当前用户信息

### 终端设备相关
- `GET /lims/apparatusConsuming/list` - 获取个人设备列表
- `POST /lims/apparatusConsuming/return/{id}` - 归还设备
- `GET /lims/apparatus/available` - 获取可用终端设备列表
- `POST /lims/apparatusConsuming/claim/{id}` - 领用设备

### 数据查询相关
- `GET /lims/collectionRecords/list` - 查询采集记录列表
- `GET /lims/collectionRecords/{id}` - 获取采集记录详情

### 系统公告相关
- `GET /system/notice/list` - 获取系统公告列表
- `GET /system/notice/{id}` - 获取系统公告详情

## 功能特性说明

### 数据查询功能
- 支持按终端号筛选（留空查询所有终端）
- 支持日期范围查询（使用日历选择器）
- 支持分页加载
- 支持下拉刷新
- 从个人设备页面跳转时自动填充终端号并查询

### 数据打印功能
- 显示完整的采集记录详情
- 包含设备信息、采集信息、验证结果等
- 采集地点直接显示坐标（如：31.079914, 121.532166）

### 自动刷新机制
- 个人设备、终端设备、数据查询页面在进入时自动刷新
- 使用 `useFocusEffect` 实现页面焦点时自动刷新

## 注意事项

1. **日期选择器依赖**: 需要安装 `@react-native-community/datetimepicker`
   ```bash
   yarn add @react-native-community/datetimepicker
   cd ios && pod install && cd ..
   ```

2. **路由参数**: 从个人设备页面跳转到数据查询页面时，会传递 `apparatusFactoryCode` 参数

3. **数据格式**: 采集数据中的 `collectData`、`collectResults`、`verifyResult` 字段为JSON字符串，需要解析后使用
