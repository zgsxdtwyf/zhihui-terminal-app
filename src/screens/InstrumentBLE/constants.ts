/**
 * 仪器 BLE 通讯协议常量（参考说明文档与 BleCore 分析）
 * 发送: :RDMC00\r\n (十六进制 3A 52 44 4D 43 30 30 0D 0A)
 * 接收: :RDMC=OK; MN=... (十六进制 3A 52 44 4D 43 3D 4F 4B 3B 4D 4E 3D ...)
 * FF01=接收(Notify) FF02=发送(Write)
 */
export const DEFAULT_SERVICE_UUID = '0000FF00-0000-1000-8000-00805F9B34FB';
export const NOTIFY_CHAR_UUID = '0000FF01-0000-1000-8000-00805F9B34FB'; // 接收数据
export const WRITE_CHAR_UUID = '0000FF02-0000-1000-8000-00805F9B34FB';  // 发送数据

/** 默认发送命令（文档 :RDMC00，也可用 :RDMC26 等） */
export const DEFAULT_SEND_CMD = ':RDMC00\r\n';
