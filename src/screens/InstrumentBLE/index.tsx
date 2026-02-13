import React, {useState, useCallback, useEffect, useRef} from 'react';
import {
  View,
  Text,
  StyleSheet,
  TouchableOpacity,
  ScrollView,
  SafeAreaView,
  ActivityIndicator,
  Alert,
  FlatList,
  Platform,
  PermissionsAndroid,
} from 'react-native';
import {useNavigation} from '@react-navigation/native';
import {useSafeAreaInsets} from 'react-native-safe-area-context';
import {BleManager, Device, State} from 'react-native-ble-plx';
import {
  DEFAULT_SERVICE_UUID,
  NOTIFY_CHAR_UUID,
  WRITE_CHAR_UUID,
  DEFAULT_SEND_CMD,
} from './constants';

declare const atob: (s: string) => string;
declare const btoa: (s: string) => string;

type LogEntry = {
  id: string;
  type: 'send' | 'receive' | 'info' | 'error';
  text: string;
  time: string;
};

const formatTime = () => {
  const d = new Date();
  return `${d.getHours().toString().padStart(2, '0')}:${d.getMinutes().toString().padStart(2, '0')}:${d.getSeconds().toString().padStart(2, '0')}`;
};

const base64ToHex = (base64: string): string => {
  try {
    const raw = atob(base64);
    return Array.from(raw)
      .map((c: string) => c.charCodeAt(0).toString(16).padStart(2, '0').toUpperCase())
      .join(' ');
  } catch {
    return base64;
  }
};

const base64ToUtf8 = (base64: string): string => {
  try {
    const raw = atob(base64);
    try {
      return decodeURIComponent(escape(raw));
    } catch {
      return rawToPrintable(raw);
    }
  } catch {
    return base64;
  }
};

/* eslint-disable no-bitwise */
function utf8Encode(s: string): Uint8Array {
  const n = s.length;
  const bytes: number[] = [];
  for (let i = 0; i < n; i++) {
    const c = s.charCodeAt(i);
    if (c < 128) {
      bytes.push(c);
    } else if (c < 2048) {
      bytes.push(192 | (c >> 6), 128 | (c & 63));
    } else {
      bytes.push(224 | (c >> 12), 128 | ((c >> 6) & 63), 128 | (c & 63));
    }
  }
  return new Uint8Array(bytes);
}
/* eslint-enable no-bitwise */

const stringToBase64 = (s: string): string => {
  const bytes = utf8Encode(s);
  let binary = '';
  for (let i = 0; i < bytes.length; i++) {
    binary += String.fromCharCode(bytes[i]);
  }
  return typeof btoa !== 'undefined' ? btoa(binary) : '';
};

function rawToPrintable(raw: string): string {
  return Array.from(raw)
    .map(c => {
      const code = c.charCodeAt(0);
      return code >= 32 && code < 127 ? c : '.';
    })
    .join('');
}

const InstrumentBLE = () => {
  const navigation = useNavigation<any>();
  const insets = useSafeAreaInsets();
  const managerRef = useRef<BleManager | null>(null);
  const deviceRef = useRef<Device | null>(null);
  const subscriptionRef = useRef<{remove: () => void} | null>(null);

  const [scanning, setScanning] = useState(false);
  const [devices, setDevices] = useState<Device[]>([]);
  const [connecting, setConnecting] = useState(false);
  const [connectedDevice, setConnectedDevice] = useState<Device | null>(null);
  const [sendCmd] = useState(DEFAULT_SEND_CMD);
  const [logs, setLogs] = useState<LogEntry[]>([]);
  const [sending, setSending] = useState(false);
  const [readResult, setReadResult] = useState<{
    hex: string;
    ascii: string;
    time: string;
  } | null>(null);

  const addLog = useCallback((type: LogEntry['type'], text: string) => {
    setLogs(prev => [
      ...prev,
      {id: Date.now().toString() + Math.random(), type, text, time: formatTime()},
    ]);
  }, []);

  const getManager = useCallback(() => {
    if (!managerRef.current) {
      managerRef.current = new BleManager();
      const manager = managerRef.current;
      const s = typeof manager.state === 'function' ? '(异步)' : manager.state;
      addLog('info', `[BLE] BleManager 已创建，初始 state = ${String(s)}`);
      try {
        manager.onStateChange((state: State) => {
          addLog('info', `[BLE] 状态变更 → ${state} (raw: ${String(state)})`);
        }, true);
      } catch (e: any) {
        addLog('error', `[BLE] 监听状态失败: ${e?.message ?? String(e)}`);
      }
    }
    return managerRef.current;
  }, [addLog]);

  const requestPermissions = useCallback(async (): Promise<boolean> => {
    if (Platform.OS !== 'android') {
      return true;
    }
    try {
      const apiLevel = Platform.Version as number;
      if (apiLevel >= 31) {
        const granted = await PermissionsAndroid.requestMultiple([
          PermissionsAndroid.PERMISSIONS.BLUETOOTH_SCAN,
          PermissionsAndroid.PERMISSIONS.BLUETOOTH_CONNECT,
        ]);
        const ok =
          granted[PermissionsAndroid.PERMISSIONS.BLUETOOTH_SCAN] === 'granted' &&
          granted[PermissionsAndroid.PERMISSIONS.BLUETOOTH_CONNECT] === 'granted';
        if (!ok) {
          addLog('error', '需要蓝牙扫描和连接权限');
          return false;
        }
      } else {
        const granted = await PermissionsAndroid.request(
          PermissionsAndroid.PERMISSIONS.ACCESS_FINE_LOCATION,
        );
        if (granted !== 'granted') {
          addLog('error', '需要定位权限以扫描 BLE 设备');
          return false;
        }
      }
      return true;
    } catch (e: any) {
      addLog('error', '权限请求失败: ' + (e?.message || String(e)));
      return false;
    }
  }, [addLog]);

  const startScan = useCallback(async () => {
    addLog('info', '[BLE] 点击扫描，正在检查权限…');
    const hasPermission = await requestPermissions();
    if (!hasPermission) {
      addLog('error', '[BLE] 权限未通过，已中止');
      return;
    }
    addLog('info', '[BLE] 权限已通过，获取 BleManager…');
    const manager = getManager();
    const currentState =
      (typeof manager.state === 'function' ? await manager.state() : manager.state) as State;
    const stateStr = String(currentState);
    addLog('info', `[BLE] 平台=${Platform.OS} 系统版本=${Platform.Version} 当前蓝牙状态=${stateStr}`);

    if (currentState !== State.PoweredOn) {
      if (currentState === State.Unknown) {
        addLog('info', '[BLE] 当前为 Unknown，等待 800ms 后再次读取状态（原生可能尚未同步）…');
        await new Promise<void>(resolve => {
          setTimeout(resolve, 800);
        });
        const retryState =
          (typeof manager.state === 'function' ? await manager.state() : manager.state) as State;
        addLog('info', `[BLE] 重试后 state = ${String(retryState)}`);
        if (retryState === State.PoweredOn) {
          addLog('info', '[BLE] 重试后已为 PoweredOn，继续扫描');
        } else {
          const stateHint: Record<string, string> = {
            [State.Unknown]: 'Unknown= 未就绪或原生层尚未同步',
            [State.PoweredOff]: 'PoweredOff= 系统蓝牙已关闭',
            [State.Unauthorized]: 'Unauthorized= 无蓝牙权限',
            [State.Unsupported]: 'Unsupported= 设备不支持 BLE',
            [State.Resetting]: 'Resetting= 蓝牙重置中',
          };
          const hint = stateHint[String(retryState)] ?? String(retryState);
          addLog('error', `[BLE] 无法扫描: ${hint}`);
          addLog('info', '[BLE] 若系统蓝牙已打开仍提示此错误，请等待几秒后再次点击「扫描设备」，或重启应用后再试。');
          return;
        }
      } else {
        const stateHint: Record<string, string> = {
          [State.Unknown]: 'Unknown= 未就绪或原生层尚未同步',
          [State.PoweredOff]: 'PoweredOff= 系统蓝牙已关闭',
          [State.Unauthorized]: 'Unauthorized= 无蓝牙权限',
          [State.Unsupported]: 'Unsupported= 设备不支持 BLE',
          [State.Resetting]: 'Resetting= 蓝牙重置中',
        };
        const hint = stateHint[stateStr] ?? stateStr;
        addLog('error', `[BLE] 无法扫描: ${hint}`);
        addLog('info', '[BLE] 若系统蓝牙已打开仍提示此错误，请等待几秒后再次点击「扫描设备」，或重启应用后再试。');
        return;
      }
    }
    addLog('info', '[BLE] 状态为 PoweredOn，开始扫描…');
    setDevices([]);
    setScanning(true);
    addLog('info', '开始扫描 BLE 设备…');
    const seen = new Set<string>();
    manager.startDeviceScan(null, {allowDuplicates: false}, (error: any, device: Device | null) => {
      if (error) {
        setScanning(false);
        addLog('error', '扫描错误: ' + error.message);
        return;
      }
      if (device?.id && !seen.has(device.id)) {
        seen.add(device.id);
        setDevices(prev => {
          const exists = prev.some(d => d.id === device.id);
          if (exists) {
            return prev;
          }
          return [...prev, device];
        });
      }
    });
    setTimeout(() => {
      manager.stopDeviceScan();
      setScanning(false);
      addLog('info', '扫描结束');
    }, 10000);
  }, [getManager, requestPermissions, addLog]);

  const stopScan = useCallback(() => {
    getManager().stopDeviceScan();
    setScanning(false);
    addLog('info', '已停止扫描');
  }, [getManager, addLog]);

  const connect = useCallback(
    async (device: Device) => {
      const hasPermission = await requestPermissions();
      if (!hasPermission) {
        return;
      }
      setConnecting(true);
      addLog('info', `正在连接 ${device.name || device.id}…`);
      try {
        const d = await device.connect();
        await d.discoverAllServicesAndCharacteristics();
        deviceRef.current = d;
        setConnectedDevice(d);
        setDevices([]);
        addLog('info', '已连接并发现服务与特征值');

        const sub = d.monitorCharacteristicForService(
          DEFAULT_SERVICE_UUID,
          NOTIFY_CHAR_UUID,
          (err: any, characteristic: {value?: string} | null) => {
            if (err) {
              addLog('error', 'Notify 错误: ' + err.message);
              return;
            }
            const value = characteristic?.value;
            if (value) {
              const hex = base64ToHex(value);
              const str = base64ToUtf8(value);
              setReadResult({
                hex,
                ascii: str && str !== hex ? str : '',
                time: formatTime(),
              });
              addLog('receive', `[HEX] ${hex}`);
              if (str && str !== hex) {
                addLog('receive', `[ASCII] ${str}`);
              }
            }
          },
        );
        subscriptionRef.current = sub;
      } catch (e: any) {
        addLog('error', '连接失败: ' + (e?.message || String(e)));
        Alert.alert('连接失败', e?.message || '请重试');
      } finally {
        setConnecting(false);
      }
    },
    [requestPermissions, addLog],
  );


  const disconnect = useCallback(() => {
    if (subscriptionRef.current) {
      subscriptionRef.current.remove();
      subscriptionRef.current = null;
    }
    const d = deviceRef.current;
    if (d) {
      d.cancelConnection();
      deviceRef.current = null;
    }
    setConnectedDevice(null);
    setReadResult(null);
    addLog('info', '已断开连接');
  }, [addLog]);

  const sendCommand = useCallback(
    async (cmd?: string) => {
const d = deviceRef.current;
    if (!d) {
      addLog('error', '未连接设备');
      return;
    }
    const content = (cmd ?? sendCmd).trim() ? (cmd ?? sendCmd) : DEFAULT_SEND_CMD;
      const data = content.endsWith('\r\n') ? content : content + '\r\n';
      const bytes = stringToBase64(data);
      setSending(true);
      addLog('send', `发送: ${data.replace(/\r\n/g, '\\r\\n')}`);
      try {
        await d.writeCharacteristicWithResponseForService(
          DEFAULT_SERVICE_UUID,
          WRITE_CHAR_UUID,
          bytes,
        );
        addLog('info', '发送成功');
      } catch (e: any) {
        addLog('error', '发送失败: ' + (e?.message || String(e)));
      } finally {
        setSending(false);
      }
    },
    [sendCmd, addLog],
  );

  useEffect(() => {
    const manager = getManager();
    const s = typeof manager.state === 'function' ? '(异步)' : manager.state;
    addLog('info', `[BLE] 页面已加载，已预创建 BleManager，当前 state = ${String(s)}`);
  }, [getManager, addLog]);

  useEffect(() => {
    return () => {
      stopScan();
      if (subscriptionRef.current) {
        subscriptionRef.current.remove();
      }
      deviceRef.current?.cancelConnection().catch(() => {});
      managerRef.current?.destroy();
      managerRef.current = null;
    };
  }, [stopScan]);

  const renderLogItem = ({item}: {item: LogEntry}) => {
    const color =
      item.type === 'send'
        ? '#165DFF'
        : item.type === 'receive'
          ? '#00B42A'
          : item.type === 'error'
            ? '#F53F3F'
            : '#86909C';
    return (
      <View style={styles.logRow}>
        <Text style={[styles.logTime, {color}]}>{item.time}</Text>
        <Text style={[styles.logText, {color}]} numberOfLines={2}>
          {item.text}
        </Text>
      </View>
    );
  };

  return (
    <SafeAreaView style={[styles.container, {paddingTop: insets.top}]}>
      <View style={styles.header}>
        <TouchableOpacity
          onPress={() => navigation.goBack()}
          style={styles.backBtn}
          hitSlop={{top: 10, bottom: 10, left: 10, right: 10}}>
          <Text style={styles.backBtnText}>‹ 返回</Text>
        </TouchableOpacity>
        <Text style={styles.headerTitle}>蓝牙仪器</Text>
        <View style={styles.headerRight} />
      </View>
      <ScrollView style={styles.scroll} contentContainerStyle={styles.scrollContent}>
        {/* 连接区域 */}
        <View style={styles.section}>
          <Text style={styles.sectionTitle}>设备</Text>
          {!connectedDevice ? (
            <>
              <TouchableOpacity
                style={[styles.btn, scanning && styles.btnDisabled]}
                onPress={scanning ? stopScan : startScan}
                disabled={connecting}>
                <Text style={styles.btnText}>
                  {scanning ? '停止扫描' : '扫描设备'}
                </Text>
              </TouchableOpacity>
              {connecting && <ActivityIndicator style={styles.loader} color="#165DFF" />}
              {devices.length > 0 && (
                <View style={styles.deviceList}>
                  {devices.map(dev => (
                    <TouchableOpacity
                      key={dev.id}
                      style={styles.deviceItem}
                      onPress={() => connect(dev)}
                      disabled={connecting}>
                      <Text style={styles.deviceName}>{dev.name || '未知设备'}</Text>
                      <Text style={styles.deviceId}>{dev.id}</Text>
                    </TouchableOpacity>
                  ))}
                </View>
              )}
            </>
          ) : (
            <>
              <View style={styles.connectedRow}>
                <Text style={styles.connectedName}>
                  {connectedDevice?.name || connectedDevice?.id}
                </Text>
                <TouchableOpacity style={styles.disconnectBtn} onPress={disconnect}>
                  <Text style={styles.disconnectBtnText}>断开</Text>
                </TouchableOpacity>
              </View>
            </>
          )}
        </View>

        {/* 发送命令区域 */}
        {connectedDevice && (
          <View style={styles.section}>
            <Text style={styles.sectionTitle}>发送命令</Text>
            <Text style={styles.hint}>
              协议示例: :RDMC00（文档）或 :RDMC26（Demo），以 \\r\\n 结尾
            </Text>
            <ScrollView horizontal style={styles.cmdInputWrap}>
              <Text style={styles.cmdInput} numberOfLines={1}>
                {sendCmd.replace(/\r\n/g, '\\r\\n')}
              </Text>
            </ScrollView>
            <View style={styles.cmdRow}>
              <TouchableOpacity
                style={[styles.btnPrimary, sending && styles.btnDisabled]}
                onPress={() => sendCommand()}
                disabled={sending}>
                <Text style={styles.btnPrimaryText}>
                  {sending ? '发送中…' : '发送 :RDMC00'}
                </Text>
              </TouchableOpacity>
              <TouchableOpacity
                style={[styles.btnSecondary, sending && styles.btnDisabled]}
                onPress={() => sendCommand(':RDMC26\r\n')}
                disabled={sending}>
                <Text style={styles.btnSecondaryText}>发送 :RDMC26</Text>
              </TouchableOpacity>
            </View>
          </View>
        )}

        {/* 读取结果 */}
        {connectedDevice && (
          <View style={styles.section}>
            <Text style={styles.sectionTitle}>读取结果</Text>
            <Text style={styles.readResultHint}>
              发送命令后，仪器通过 Notify(FF01) 返回的数据显示如下
            </Text>
            <View style={styles.readResultBox}>
              {readResult ? (
                <>
                  <View style={styles.readResultRow}>
                    <Text style={styles.readResultLabel}>时间</Text>
                    <Text style={styles.readResultTime}>{readResult.time}</Text>
                  </View>
                  <View style={styles.readResultRow}>
                    <Text style={styles.readResultLabel}>HEX</Text>
                    <Text style={styles.readResultValue} selectable>
                      {readResult.hex}
                    </Text>
                  </View>
                  {readResult.ascii ? (
                    <View style={styles.readResultRow}>
                      <Text style={styles.readResultLabel}>ASCII</Text>
                      <Text style={styles.readResultValue} selectable>
                        {readResult.ascii}
                      </Text>
                    </View>
                  ) : null}
                </>
              ) : (
                <Text style={styles.readResultPlaceholder}>
                  暂无读取结果，发送命令后仪器返回的数据将显示在此
                </Text>
              )}
            </View>
          </View>
        )}

        {/* 通讯说明 */}
        <View style={styles.section}>
          <Text style={styles.sectionTitle}>协议说明</Text>
          <Text style={styles.docText}>
            • 发送: :RDMC00\\r\\n（十六进制 3A 52 44 4D 43 30 30 0D 0A）{'\n'}
            • 接收: :RDMC=OK; MN=...（仪器返回数据）{'\n'}
            • FF01=接收(Notify)，FF02=发送(Write)
          </Text>
        </View>

        {/* 日志 */}
        <View style={styles.section}>
          <View style={styles.logHeader}>
            <Text style={styles.sectionTitle}>通讯日志</Text>
            <TouchableOpacity
              onPress={() => setLogs([])}
              hitSlop={{top: 8, bottom: 8, left: 8, right: 8}}>
              <Text style={styles.clearLog}>清空</Text>
            </TouchableOpacity>
          </View>
          <View style={styles.logBox}>
            {logs.length === 0 ? (
              <Text style={styles.logPlaceholder}>暂无日志</Text>
            ) : (
              <FlatList
                data={logs}
                renderItem={renderLogItem}
                keyExtractor={item => item.id}
                scrollEnabled={false}
                style={styles.logList}
              />
            )}
          </View>
        </View>
      </ScrollView>
    </SafeAreaView>
  );
};

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#F7F8FA',
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    height: 56,
    paddingHorizontal: 16,
    backgroundColor: '#fff',
    borderBottomWidth: 1,
    borderBottomColor: '#F2F3F5',
  },
  backBtn: {
    paddingVertical: 8,
    paddingRight: 12,
  },
  backBtnText: {
    fontSize: 16,
    color: '#165DFF',
  },
  headerTitle: {
    fontSize: 18,
    fontWeight: '600',
    color: '#1D2129',
  },
  headerRight: {
    width: 60,
  },
  scroll: {
    flex: 1,
  },
  scrollContent: {
    padding: 16,
    paddingBottom: 32,
  },
  section: {
    backgroundColor: '#fff',
    borderRadius: 12,
    padding: 16,
    marginBottom: 16,
    shadowColor: '#000',
    shadowOffset: {width: 0, height: 1},
    shadowOpacity: 0.05,
    shadowRadius: 4,
    elevation: 2,
  },
  sectionTitle: {
    fontSize: 17,
    fontWeight: '600',
    color: '#1D2129',
    marginBottom: 12,
  },
  btn: {
    backgroundColor: '#E8F3FF',
    paddingVertical: 12,
    paddingHorizontal: 20,
    borderRadius: 8,
    alignSelf: 'flex-start',
  },
  btnDisabled: {
    opacity: 0.7,
  },
  btnText: {
    fontSize: 15,
    color: '#165DFF',
    fontWeight: '500',
  },
  loader: {
    marginTop: 12,
  },
  deviceList: {
    marginTop: 12,
  },
  deviceItem: {
    paddingVertical: 12,
    paddingHorizontal: 12,
    backgroundColor: '#F7F8FA',
    borderRadius: 8,
    marginBottom: 8,
  },
  deviceName: {
    fontSize: 15,
    fontWeight: '500',
    color: '#1D2129',
  },
  deviceId: {
    fontSize: 12,
    color: '#86909C',
    marginTop: 4,
  },
  connectedRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  connectedName: {
    fontSize: 15,
    fontWeight: '500',
    color: '#00B42A',
  },
  disconnectBtn: {
    paddingVertical: 8,
    paddingHorizontal: 16,
    backgroundColor: '#FFF7E8',
    borderRadius: 8,
  },
  disconnectBtnText: {
    fontSize: 14,
    color: '#D46B08',
    fontWeight: '500',
  },
  hint: {
    fontSize: 12,
    color: '#86909C',
    marginBottom: 8,
  },
  cmdInputWrap: {
    maxHeight: 44,
    marginBottom: 12,
  },
  cmdInput: {
    fontSize: 14,
    color: '#1D2129',
    fontFamily: Platform.OS === 'ios' ? 'Menlo' : 'monospace',
  },
  cmdRow: {
    flexDirection: 'row',
    gap: 12,
  },
  btnPrimary: {
    flex: 1,
    backgroundColor: '#165DFF',
    paddingVertical: 12,
    borderRadius: 8,
    alignItems: 'center',
  },
  btnSecondary: {
    flex: 1,
    backgroundColor: '#E8F3FF',
    paddingVertical: 12,
    borderRadius: 8,
    alignItems: 'center',
  },
  btnPrimaryText: {
    fontSize: 15,
    color: '#fff',
    fontWeight: '500',
  },
  btnSecondaryText: {
    fontSize: 15,
    color: '#165DFF',
    fontWeight: '500',
  },
  docText: {
    fontSize: 13,
    color: '#4E5969',
    lineHeight: 22,
  },
  readResultHint: {
    fontSize: 12,
    color: '#86909C',
    marginBottom: 10,
  },
  readResultBox: {
    minHeight: 80,
    backgroundColor: '#F2F7FF',
    borderRadius: 8,
    padding: 12,
    borderLeftWidth: 3,
    borderLeftColor: '#165DFF',
  },
  readResultRow: {
    marginBottom: 8,
  },
  readResultLabel: {
    fontSize: 12,
    color: '#86909C',
    marginBottom: 4,
  },
  readResultTime: {
    fontSize: 14,
    color: '#1D2129',
    fontWeight: '500',
  },
  readResultValue: {
    fontSize: 13,
    color: '#1D2129',
    fontFamily: Platform.OS === 'ios' ? 'Menlo' : 'monospace',
    lineHeight: 20,
  },
  readResultPlaceholder: {
    fontSize: 13,
    color: '#86909C',
    textAlign: 'center',
    paddingVertical: 24,
  },
  logHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 8,
  },
  clearLog: {
    fontSize: 14,
    color: '#165DFF',
  },
  logBox: {
    minHeight: 160,
    maxHeight: 280,
    backgroundColor: '#F7F8FA',
    borderRadius: 8,
    padding: 12,
  },
  logPlaceholder: {
    fontSize: 13,
    color: '#86909C',
    textAlign: 'center',
    marginTop: 40,
  },
  logList: {
    flexGrow: 0,
  },
  logRow: {
    flexDirection: 'row',
    marginBottom: 6,
    alignItems: 'flex-start',
  },
  logTime: {
    fontSize: 11,
    width: 56,
    marginRight: 8,
  },
  logText: {
    fontSize: 12,
    flex: 1,
  },
});

export default InstrumentBLE;
