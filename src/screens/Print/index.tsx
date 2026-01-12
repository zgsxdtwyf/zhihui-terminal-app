import React, {useState, useEffect, useCallback} from 'react';
import {
  View,
  Text,
  StyleSheet,
  TouchableOpacity,
  SafeAreaView,
  ScrollView,
  Alert,
  ActivityIndicator,
  NativeModules,
  Platform,
  DeviceEventEmitter,
  FlatList,
  Modal,
  PermissionsAndroid,
} from 'react-native';
import {useRoute, useNavigation} from '@react-navigation/native';
import {useSafeAreaInsets} from 'react-native-safe-area-context';
import {terminalClient} from '../../services/TerminalService';

const {PrintModule} = NativeModules;

const PrintScreen = () => {
  const route = useRoute<any>();
  const navigation = useNavigation<any>();
  const insets = useSafeAreaInsets();
  const [loading, setLoading] = useState(false);
  const [recordData, setRecordData] = useState<any>(null);
  const [isScanning, setIsScanning] = useState(false);
  const [showDeviceList, setShowDeviceList] = useState(false);
  const [devices, setDevices] = useState<any[]>([]);

  const recordId = route.params?.recordId;

  const fetchRecordDetail = useCallback(async () => {
    if (!recordId) {
      return;
    }

    try {
      setLoading(true);
      console.log('📥 [打印页面] 开始获取记录详情');
      console.log('  - 记录ID:', recordId);
      console.log('  - 请求URL: /lims/collectionRecords/' + recordId);

      // 直接使用 terminalClient 调用接口
      const response = await terminalClient.get(`/lims/collectionRecords/${recordId}`);

      console.log('✅ [打印页面] 接口调用成功');
      console.log('  - 响应状态:', response.status);
      console.log('  - 响应数据结构:', JSON.stringify(response.data, null, 2));
      console.log('  - code:', response.data?.code);
      console.log('  - msg:', response.data?.msg);
      console.log('  - data:', JSON.stringify(response.data?.data, null, 2));

      if (response.data?.code === 200 && response.data?.data) {
        const item = response.data.data;
        console.log('📋 [打印页面] 解析后的数据字段:');
        console.log('  - id:', item.id);
        console.log('  - apparatus对象:', item.apparatus);
        console.log('  - apparatusCode (设备型号):', item.apparatus?.apparatusCode || item.apparatusCode);
        console.log('  - apparatusName (设备名称):', item.apparatus?.apparatusName || item.apparatusName);
        console.log('  - apparatusFactoryCode (设备编号):', item.apparatus?.apparatusFactoryCode || item.apparatusFactoryCode);
        console.log('  - verifyResult:', item.apparatus?.verifyResult);
        console.log('  - sessionId (记录编号):', item.sessionId);
        console.log('  - collectData (采集数据JSON):', item.collectData);
        console.log('  - collectResults (采集结果JSON):', item.collectResults);
        console.log('  - collectStartTime:', item.collectStartTime);
        console.log('  - collectEndTime:', item.collectEndTime);

        // 解析 verifyResult
        if (item.apparatus?.verifyResult) {
          try {
            const verifyResultObj = JSON.parse(item.apparatus.verifyResult);
            console.log('  - 解析后的 verifyResult:', JSON.stringify(verifyResultObj, null, 2));
          } catch (e) {
            console.warn('  - 解析 verifyResult 失败:', e);
          }
        }

        // 解析 collectData
        if (item.collectData) {
          try {
            const collectDataObj = JSON.parse(item.collectData);
            console.log('  - 解析后的 collectData:', JSON.stringify(collectDataObj, null, 2));
          } catch (e) {
            console.warn('  - 解析 collectData 失败:', e);
          }
        }

        // 解析 collectResults
        if (item.collectResults) {
          try {
            const collectResultsObj = JSON.parse(item.collectResults);
            console.log('  - 解析后的 collectResults:', JSON.stringify(collectResultsObj, null, 2));
          } catch (e) {
            console.warn('  - 解析 collectResults 失败:', e);
          }
        }

        setRecordData(item);
      } else {
        Alert.alert('错误', response.data?.msg || '获取记录详情失败');
      }
    } catch (error: any) {
      console.error('❌ [打印页面] 获取记录详情失败');
      console.error('  - 错误类型:', error.constructor.name);
      console.error('  - 错误消息:', error.message);
      if (error.response) {
        console.error('  - 响应状态:', error.response.status);
        console.error('  - 响应数据:', JSON.stringify(error.response.data, null, 2));
      }
      Alert.alert('错误', error.response?.data?.msg || error.message || '获取记录详情失败');
    } finally {
      setLoading(false);
    }
  }, [recordId]);

  useEffect(() => {
    if (recordId) {
      fetchRecordDetail();
    }
  }, [recordId, fetchRecordDetail]);

  useEffect(() => {
    const subscription = DeviceEventEmitter.addListener('DeviceFound', (device) => {
      setDevices((prevDevices) => {
        if (!prevDevices.find((d) => d.address === device.address)) {
          return [...prevDevices, device];
        }
        return prevDevices;
      });
    });

    return () => {
      subscription.remove();
      if (isScanning) {
        PrintModule?.stopScan();
      }
    };
  }, [isScanning]);

  const requestBluetoothPermission = async () => {
    if (Platform.OS !== 'android') {
      return true;
    }

    try {
      // 1. 先检查基础的蓝牙/定位权限 (根据版本不同)
      let basicGranted = false;

      // Android 12+ (API 31+)
      if (Platform.Version >= 31) {
        const result = await PermissionsAndroid.requestMultiple([
          PermissionsAndroid.PERMISSIONS.BLUETOOTH_SCAN,
          PermissionsAndroid.PERMISSIONS.BLUETOOTH_CONNECT,
          PermissionsAndroid.PERMISSIONS.ACCESS_FINE_LOCATION,
        ]);
        basicGranted =
          result[PermissionsAndroid.PERMISSIONS.BLUETOOTH_SCAN] === PermissionsAndroid.RESULTS.GRANTED &&
          result[PermissionsAndroid.PERMISSIONS.BLUETOOTH_CONNECT] === PermissionsAndroid.RESULTS.GRANTED;
      }
      // Android 6.0 - 11
      else {
        const result = await PermissionsAndroid.request(
          PermissionsAndroid.PERMISSIONS.ACCESS_FINE_LOCATION,
        );
        basicGranted = result === PermissionsAndroid.RESULTS.GRANTED;
      }

      if (!basicGranted) {
        return false;
      }

      // 2. 检查存储权限 (因为 SDK 需要写日志到根目录)
      // Android 11+ (API 30+) 需要 MANAGE_EXTERNAL_STORAGE
      if (Platform.Version >= 30) {
        if (PrintModule.checkManageStoragePermission) {
          const hasStorageManager = await PrintModule.checkManageStoragePermission();
          if (!hasStorageManager) {
             Alert.alert(
              '权限申请',
              '为了连接打印机，应用需要"所有文件访问"权限以记录日志（SDK要求）。请在设置页面开启该权限。',
              [
                { text: '取消', style: 'cancel' },
                {
                  text: '去设置',
                  onPress: async () => {
                    await PrintModule.requestManageStoragePermission();
                  },
                },
              ],
            );
            return false;
          }
        }
      }
      // Android 10 及以下
      else {
        const granted = await PermissionsAndroid.request(
          PermissionsAndroid.PERMISSIONS.WRITE_EXTERNAL_STORAGE,
        );
        if (granted !== PermissionsAndroid.RESULTS.GRANTED) {
          Alert.alert('权限不足', '需要存储权限才能使用打印机');
          return false;
        }
      }

      return true;
    } catch (err) {
      console.warn(err);
      return false;
    }
  };

  const startScan = async () => {
    try {
      // 检查权限
      const hasPermission = await requestBluetoothPermission();
      if (!hasPermission) {
        Alert.alert('权限不足', '需要蓝牙和位置权限才能扫描打印机');
        return;
      }

      setDevices([]);
      setIsScanning(true);
      setShowDeviceList(true);
      await PrintModule.scanBluetooth();
    } catch (error: any) {
      Alert.alert('错误', error.message || '启动扫描失败');
      setIsScanning(false);
    }
  };

  const connectDevice = async (device: any) => {
    try {
      // 连接前再次检查权限，特别是存储权限
      const hasPermission = await requestBluetoothPermission();
      if (!hasPermission) {
        return; // requestBluetoothPermission 已经弹窗提示了
      }

      PrintModule.stopScan();
      setIsScanning(false);
      setLoading(true); // 使用全局 loading 或专门的 connection loading

      console.log(`Connecting to ${device.name} (${device.address})`);
      await PrintModule.connect(device.name, device.address);

      setShowDeviceList(false);
      Alert.alert('成功', '打印机连接成功');
    } catch (error: any) {
      console.error('Connection failed:', error);
      Alert.alert('错误', error.message || '连接失败');
    } finally {
      setLoading(false);
    }
  };

  const handlePrint = async () => {
    if (!recordData) {
      Alert.alert('提示', '暂无数据可打印');
      return;
    }

    // 检查是否是 Android 平台
    if (Platform.OS !== 'android') {
      Alert.alert('提示', '打印功能仅支持 Android 平台');
      return;
    }

    // 检查打印模块是否可用
    if (!PrintModule) {
      Alert.alert('错误', '打印模块未找到，请检查原生模块是否正确集成');
      return;
    }

    try {
      // 检查打印机是否已连接
      const isConnected = await PrintModule.isConnected();
      if (!isConnected) {
        Alert.alert(
          '提示',
          '打印机未连接，请先连接打印机',
          [
            {
              text: '取消',
              style: 'cancel',
            },
            {
              text: '连接',
              onPress: startScan,
            },
          ]
        );
        return;
      }

      // 准备打印数据
      const printData = {
        deviceModel,
        deviceName,
        deviceNumber,
        recordNumber,
        collectionLocation,
        cleaningTimes,
        airtightness,
        gasBagCapacity,
        samplingFlow,
        samplingTime,
        printType: 'label', // 使用标签格式打印
      };

      console.log('🖨️ [打印页面] 开始打印');
      console.log('  - 打印数据:', JSON.stringify(printData, null, 2));

      // 调用打印
      await PrintModule.printData(printData);
      Alert.alert('成功', '打印任务已发送');
    } catch (error: any) {
      console.error('❌ [打印页面] 打印失败');
      console.error('  - 错误:', error);
      Alert.alert('错误', error.message || '打印失败，请检查打印机连接');
    }
  };

  // 解析数据用于显示
  let deviceModel = '-';
  let deviceName = '-';
  let deviceNumber = '-';
  let recordNumber = '-';
  let collectionLocation = '-';
  let cleaningTimes = '-';
  let airtightness = '-';
  let gasBagCapacity = '-';
  let samplingFlow = '-';
  let samplingTime = '-';

  if (recordData) {
    // 设备信息：优先从 apparatus 对象获取，如果没有则从顶层获取
    const apparatus = recordData.apparatus || {};
    deviceModel = apparatus.apparatusCode || recordData.apparatusCode || '-';
    deviceName = apparatus.apparatusName || recordData.apparatusName || '-';
    deviceNumber = apparatus.apparatusFactoryCode || recordData.apparatusFactoryCode || '-';
    recordNumber = recordData.sessionId || recordData.id || '-';

    // 解析 verifyResult
    let verifyResultObj: any = {};
    if (apparatus.verifyResult) {
      try {
        verifyResultObj = JSON.parse(apparatus.verifyResult);
      } catch (e) {
        console.warn('解析 verifyResult 失败:', e);
      }
    }

    // 解析 collectData
    let collectDataObj: any = {};
    if (recordData.collectData) {
      try {
        collectDataObj = JSON.parse(recordData.collectData);
      } catch (e) {
        console.warn('解析 collectData 失败:', e);
      }
    }

    // 解析 collectResults（保留解析逻辑以备将来使用）
    if (recordData.collectResults) {
      try {
        JSON.parse(recordData.collectResults);
      } catch (e) {
        console.warn('解析 collectResults 失败:', e);
      }
    }

    // 采集地点：从 verifyResult 的 collection_location 获取
    // collection_location 格式: "31.079914, 121.532166"
    if (verifyResultObj.collection_location) {
      collectionLocation = verifyResultObj.collection_location;
    } else {
      collectionLocation = '-';
    }

    // 清洗次数：从 verifyResult 的 cleaning_times 获取
    const cleaningCount = verifyResultObj.cleaning_times || '3';
    cleaningTimes = `${cleaningCount}次`;

    // 气密性：从 verifyResult 的 air_tightness 获取
    const airTightnessValue = verifyResultObj.air_tightness;
    if (airTightnessValue === '合格' || airTightnessValue === true) {
      airtightness = '合格';
    } else {
      airtightness = '不合格';
    }

    // 气袋容量：从 collectData 的 specifications 获取
    gasBagCapacity = collectDataObj.specifications || '10L';
    if (gasBagCapacity && !gasBagCapacity.includes('L')) {
      gasBagCapacity = `${gasBagCapacity}L`;
    }

    // 采样流量：从 collectData 的 traffic 获取
    samplingFlow = collectDataObj.traffic || '-';
    if (samplingFlow !== '-' && !samplingFlow.includes('/')) {
      samplingFlow = `${samplingFlow}L/min`;
    }

    // 格式化日期时间：从 collectEndTime 获取
    const dateTimeStr = recordData.collectEndTime || recordData.collectStartTime || '';
    if (dateTimeStr) {
      try {
        const [datePart, timePart] = dateTimeStr.split(' ');
        if (datePart) {
          const [year, month, day] = datePart.split('-');
          if (year && month && day) {
            const dayNum = parseInt(day, 10);
            const timeStr = timePart ? timePart.substring(0, 5) : '';
            samplingTime = `${year}/${month}/${dayNum}${timeStr ? ' ' + timeStr : ''}`;
          }
        }
      } catch (e) {
        samplingTime = dateTimeStr;
      }
    }
  }

  return (
    <SafeAreaView style={styles.container}>
      {/* Header */}
      <View style={[styles.header, {paddingTop: insets.top}]}>
        <TouchableOpacity onPress={() => navigation.goBack()} style={styles.backButton}>
          <Text style={styles.backButtonText}>←</Text>
        </TouchableOpacity>
        <Text style={styles.headerTitle}>智慧终端:数据打印</Text>
      </View>

      {loading ? (
        <View style={styles.loadingContainer}>
          <ActivityIndicator size="large" color="#165DFF" />
          <Text style={styles.loadingText}>加载中...</Text>
        </View>
      ) : (
        <ScrollView style={styles.content}>
          {/* Divider */}
          <View style={styles.divider} />

          {/* Device Information Section */}
          <View style={styles.deviceSection}>
            <View style={styles.infoRow}>
              <Text style={styles.infoLabel}>设备型号:</Text>
              <Text style={styles.infoValue}>{deviceModel}</Text>
            </View>
            <View style={styles.infoRow}>
              <Text style={styles.infoLabel}>设备名称:</Text>
              <Text style={styles.infoValue}>{deviceName}</Text>
            </View>
            <View style={styles.infoRow}>
              <Text style={styles.infoLabel}>设备编号:</Text>
              <Text style={styles.infoValue}>{deviceNumber}</Text>
            </View>
          </View>

          {/* Divider */}
          <View style={styles.divider} />

          {/* Collection Record Details Section */}
          <View style={styles.section}>
            <View style={styles.infoRow}>
              <Text style={styles.infoLabel}>记录编号:</Text>
              <Text style={styles.infoValue}>{recordNumber}</Text>
            </View>
            <View style={styles.infoRow}>
              <Text style={styles.infoLabel}>采集地点:</Text>
              <Text style={styles.infoValue}>{collectionLocation}</Text>
            </View>
            <View style={styles.infoRow}>
              <Text style={styles.infoLabel}>清洗次数:</Text>
              <Text style={styles.infoValue}>{cleaningTimes}</Text>
            </View>
            <View style={styles.infoRow}>
              <Text style={styles.infoLabel}>气密性:</Text>
              <Text style={styles.infoValue}>{airtightness}</Text>
            </View>
            <View style={styles.infoRow}>
              <Text style={styles.infoLabel}>气袋容量:</Text>
              <Text style={styles.infoValue}>{gasBagCapacity}</Text>
            </View>
            <View style={styles.infoRow}>
              <Text style={styles.infoLabel}>采样流量:</Text>
              <Text style={styles.infoValue}>{samplingFlow}</Text>
            </View>
            <View style={styles.infoRow}>
              <Text style={styles.infoLabel}>采样时间:</Text>
              <Text style={styles.infoValue}>{samplingTime}</Text>
            </View>
          </View>

          {/* Divider */}
          <View style={styles.divider} />
        </ScrollView>
      )}

      {/* Print Button */}
      <View style={styles.buttonContainer}>
        <TouchableOpacity style={styles.printButton} onPress={handlePrint}>
          <Text style={styles.printButtonText}>打印</Text>
        </TouchableOpacity>
      </View>

      {/* Device List Modal */}
      <Modal
        visible={showDeviceList}
        animationType="slide"
        transparent={true}
        onRequestClose={() => {
          setShowDeviceList(false);
          PrintModule?.stopScan();
          setIsScanning(false);
        }}
      >
        <View style={styles.modalContainer}>
          <View style={styles.modalContent}>
            <View style={styles.modalHeader}>
              <Text style={styles.modalTitle}>选择打印机</Text>
              <TouchableOpacity
                onPress={() => {
                  setShowDeviceList(false);
                  PrintModule?.stopScan();
                  setIsScanning(false);
                }}
              >
                <Text style={styles.closeButton}>关闭</Text>
              </TouchableOpacity>
            </View>

            {isScanning && <ActivityIndicator style={styles.scanningIndicator} />}

            <FlatList
              data={devices}
              keyExtractor={(item) => item.address}
              renderItem={({item}) => (
                <TouchableOpacity
                  style={styles.deviceItem}
                  onPress={() => connectDevice(item)}
                >
                  <Text style={styles.deviceName}>{item.name || '未知设备'}</Text>
                  <Text style={styles.deviceAddress}>{item.address}</Text>
                </TouchableOpacity>
              )}
              ListEmptyComponent={
                !isScanning ? <Text style={styles.emptyText}>未找到设备</Text> : null
              }
            />
          </View>
        </View>
      </Modal>
    </SafeAreaView>
  );
};

const styles = StyleSheet.create({
  modalContainer: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.5)',
    justifyContent: 'flex-end',
  },
  modalContent: {
    backgroundColor: '#fff',
    borderTopLeftRadius: 12,
    borderTopRightRadius: 12,
    height: '60%',
    padding: 16,
  },
  modalHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 16,
  },
  modalTitle: {
    fontSize: 18,
    fontWeight: 'bold',
    color: '#1D2129',
  },
  closeButton: {
    fontSize: 16,
    color: '#86909C',
  },
  deviceItem: {
    paddingVertical: 12,
    borderBottomWidth: 1,
    borderBottomColor: '#F2F3F5',
  },
  deviceName: {
    fontSize: 16,
    color: '#1D2129',
    fontWeight: '500',
  },
  deviceAddress: {
    fontSize: 14,
    color: '#86909C',
    marginTop: 4,
  },
  emptyText: {
    textAlign: 'center',
    marginTop: 20,
    color: '#86909C',
  },
  scanningIndicator: {
    marginVertical: 10,
  },
  container: {
    flex: 1,
    backgroundColor: '#fff',
  },
  header: {
    minHeight: 56,
    flexDirection: 'row',
    alignItems: 'center',
    paddingBottom: 12,
    paddingHorizontal: 16,
    borderBottomWidth: 1,
    borderBottomColor: '#F2F3F5',
  },
  backButton: {
    paddingRight: 16,
  },
  backButtonText: {
    fontSize: 24,
    color: '#1D2129',
  },
  headerTitle: {
    fontSize: 17,
    fontWeight: '500',
    color: '#1D2129',
  },
  content: {
    flex: 1,
  },
  loadingContainer: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    paddingVertical: 40,
  },
  loadingText: {
    marginTop: 12,
    fontSize: 14,
    color: '#86909C',
  },
  divider: {
    height: 1,
    borderTopWidth: 1,
    borderTopColor: '#E5E6EB',
    borderStyle: 'dashed',
    marginVertical: 0,
  },
  section: {
    paddingHorizontal: 16,
    paddingVertical: 16,
  },
  deviceSection: {
    paddingHorizontal: 16,
    paddingVertical: 16,
  },
  infoRow: {
    flexDirection: 'row',
    marginBottom: 12,
    alignItems: 'flex-start',
  },
  infoRowCenter: {
    flexDirection: 'row',
    marginBottom: 12,
    alignItems: 'center',
    justifyContent: 'center',
  },
  infoLabel: {
    fontSize: 15,
    color: '#1D2129',
    minWidth: 100,
    fontWeight: '400',
  },
  infoValue: {
    fontSize: 15,
    color: '#1D2129',
    fontWeight: '400',
  },
  valueWithHighlight: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
  },
  highlightBadge: {
    backgroundColor: '#FFD700',
    borderRadius: 4,
    paddingHorizontal: 6,
    paddingVertical: 2,
    marginLeft: 8,
    minWidth: 20,
    alignItems: 'center',
    justifyContent: 'center',
  },
  highlightText: {
    fontSize: 12,
    color: '#1D2129',
    fontWeight: '500',
  },
  buttonContainer: {
    paddingHorizontal: 16,
    paddingBottom: 16,
    paddingTop: 8,
    alignItems: 'flex-end',
    borderTopWidth: 1,
    borderTopColor: '#F2F3F5',
  },
  printButton: {
    backgroundColor: '#165DFF',
    paddingHorizontal: 32,
    paddingVertical: 12,
    borderRadius: 6,
    minWidth: 100,
    alignItems: 'center',
    justifyContent: 'center',
  },
  printButtonText: {
    color: '#fff',
    fontSize: 16,
    fontWeight: '600',
  },
});

export default PrintScreen;

