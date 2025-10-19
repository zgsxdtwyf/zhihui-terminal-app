# 叮咚AI记账

一个智能记账应用，帮助用户轻松管理个人财务，实现智能记账和理财分析。

## 项目信息

- **Android包名**: ai.dingdong.leger.android
- **iOS包名**: ai.dingdong.leger.ios
- **应用名称**: 叮咚AI记账
- **版本**: 1.0.0
- **React Native版本**: 0.79.6

## 功能特性

### 核心功能

- 智能记账界面
- 收入/支出记录
- 分类管理
- 余额统计
- 记账历史查看

### 技术特性

- React Native 0.79.6
- TypeScript支持
- React Navigation导航
- 响应式设计
- 模块化架构

## 项目结构

```
src/
├── components/          # 通用组件
├── screens/            # 页面组件
│   ├── MainHome/       # 主页面
│   ├── Ledger/         # 记账页面
│   └── Settings/       # 设置页面
├── navigation/         # 导航配置
├── utils/             # 工具函数
├── types/             # 类型定义
├── constants/         # 常量定义
└── store/             # 状态管理
```

## 安装和运行

### 安装依赖

```bash
npm install
```

### iOS运行

```bash
cd ios && pod install && cd ..
npm run ios
```

### Android运行

```bash
npm run android
```

## 主要页面

### 主页面 (MainHome)

- 应用欢迎界面
- 导航到记账页面和设置页面
- 显示应用介绍

### 记账页面 (Ledger)

- 智能记账界面
- 收入/支出记录
- 分类管理（餐饮、交通、购物等）
- 余额统计和显示
- 记账历史查看

### 设置页面 (Settings)

- 记账设置（通知、提醒）
- 应用信息
- 数据管理

## 应用特色

### 智能记账

- 简单易用的记账界面
- 多种分类支持
- 实时余额计算
- 记账历史管理

### 用户体验

- 现代化UI设计
- 响应式布局
- 流畅的交互体验
- 直观的数据展示

## 开发说明

这个项目主要用于：

1. 展示React Native记账应用的核心架构
2. 作为个人财务管理应用的起点
3. 演示基础记账功能实现
4. 学习和参考用途

## 技术栈

- React Native 0.79.6
- TypeScript
- React Navigation
- React Native Gesture Handler
- React Native Reanimated
- React Native Safe Area Context
