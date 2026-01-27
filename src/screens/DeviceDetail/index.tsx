import React, {useState, useEffect, useCallback, useMemo} from 'react';
import {
  View,
  Text,
  StyleSheet,
  TouchableOpacity,
  SafeAreaView,
  ScrollView,
  Alert,
  Modal,
  TextInput,
} from 'react-native';
import {useNavigation, useRoute} from '@react-navigation/native';
import {useSafeAreaInsets} from 'react-native-safe-area-context';
import {DeviceService} from '../../services/DeviceService';
import {ApparatusConsumingItem, DeviceConfigSetting} from '../../services/TerminalService';

const DEFAULT_SPECS = ['1L', '3L', '10L', '20L'] as const;
const DEFAULT_AIRTIGHTNESS_THRESHOLD = 80;
const DEFAULT_CLEANING_NUM = 3;

// 将规格字符串转换为数字（例如 "10L" -> 10）
const specToNumber = (spec: string): number => {
  const numStr = spec.replace('L', '');
  return parseInt(numStr, 10);
};

// 解析配置设置
const parseConfigSetting = (configSettingStr: string | null | undefined): DeviceConfigSetting | null => {
  if (!configSettingStr) {
    console.log('📋 [配置解析] configSettingStr 为空，返回 null');
    return null;
  }
  try {
    const parsed = JSON.parse(configSettingStr) as DeviceConfigSetting;
    console.log('📋 [配置解析] 解析成功:', {
      airTightnessThreshold: parsed.airTightnessThreshold,
      interval_detection_time: parsed.interval_detection_time,
      maximum_detection_time: parsed.maximum_detection_time,
      cleaningNum: parsed.cleaningNum,
      specifications: parsed.specifications,
      flow_velocity: parsed.flow_velocity,
      pressure_threshold: parsed.pressure_threshold,
      pressure_time_interval: parsed.pressure_time_interval,
      pressure_verification: parsed.pressure_verification,
    });
    return parsed;
  } catch (error) {
    console.error('❌ [配置解析] 解析失败:', error);
    console.error('  - 原始字符串:', configSettingStr);
    return null;
  }
};

// 将数字数组转换为规格字符串数组（例如 [1,3,10,20] -> ['1L', '3L', '10L', '20L']）
const numberArrayToSpecs = (specs: number[]): string[] => {
  return specs.map(spec => `${spec}L`);
};

// 根据获取到的桶规格值，过滤可选的规格选项
const getAvailableSpecs = (maxSpec: string, allSpecs: string[]): string[] => {
  if (!maxSpec) {
    return allSpecs; // 如果没有获取到规格，显示所有选项
  }
  const maxNum = specToNumber(maxSpec);
  return allSpecs.filter(spec => {
    const specNum = specToNumber(spec);
    return specNum <= maxNum;
  });
};

const DeviceDetailScreen = () => {
  const navigation = useNavigation();
  const route = useRoute<any>();
  const insets = useSafeAreaInsets();
  const deviceData = route.params?.deviceData as ApparatusConsumingItem | undefined; // 接收传递的设备数据

  // 优先从传递的数据中获取终端号，其次使用路由参数，最后使用默认值
  const getDeviceId = (): string => {
    if (deviceData?.limsApparatusVo?.apparatusFactoryCode) {
      return deviceData.limsApparatusVo.apparatusFactoryCode;
    }
    if (route.params?.deviceId) {
      return route.params.deviceId;
    }
    return ''; // 默认值
  };
  const deviceId = getDeviceId();

  const [deviceStatus, setDeviceStatus] = useState<any>(null);
  const [loading, setLoading] = useState(false);
  const [_deviceVersion, setDeviceVersion] = useState<string>('');
  const [deviceGps, setDeviceGps] = useState<string>('');
  const [pressure, setPressure] = useState<string>('');
  const [battery, setBattery] = useState<string>('');
  const [bucketSpec, setBucketSpec] = useState<string>('');
  // 从传递的数据中初始化气密性（使用配置中的阈值）
  const getInitialAirtightness = (threshold: number): {status: 'qualified' | 'unqualified'; value: string} => {
    if (deviceData?.airtightness !== null && deviceData?.airtightness !== undefined) {
      const value = deviceData.airtightness;
      // 优先使用后端返回的气密性判断结果
      const isQualified = deviceData.airTightnessPassed !== undefined && deviceData.airTightnessPassed !== null
        ? deviceData.airTightnessPassed
        : Math.abs(Number(value)) > Math.abs(threshold);
      return {
        status: isQualified ? 'qualified' : 'unqualified',
        value: `${value}kpa`,
      };
    }
    return {
    status: 'qualified',
    value: '100kpa',
    };
  };
  const [airtightness, setAirtightness] = useState<{status: 'qualified' | 'unqualified'; value: string}>(() => {
    // 先使用默认阈值初始化，后续在useEffect中更新
    return getInitialAirtightness(DEFAULT_AIRTIGHTNESS_THRESHOLD);
  });
  const [operationStatus, setOperationStatus] = useState<string>('');
  const [detecting, setDetecting] = useState(false);
  const [operationProgress, setOperationProgress] = useState<{
    elapsed: number; // 已用时间（秒）
    total: number; // 总时长（秒）
    percentage: number; // 进度百分比
  } | null>(null);
  const operationTimerRef = React.useRef<ReturnType<typeof setInterval> | null>(null);
  const operationStartTimeRef = React.useRef<number | null>(null);
  const isStoppingRef = React.useRef<boolean>(false); // 防止重复调用停止接口
  const isOperatingRef = React.useRef<boolean>(false); // 存储操作状态，用于定时器回调中访问最新值
  const [detectionProgress, setDetectionProgress] = useState<{
    elapsed: number; // 已用时间（秒）
    currentPressure: number | null; // 当前气压值
    isQualified: boolean | null; // 当前是否合格
  } | null>(null);
  const detectionTimerRef = React.useRef<ReturnType<typeof setInterval> | null>(null);
  const detectionStartTimeRef = React.useRef<number | null>(null);
  const detectionCurrentPressureRef = React.useRef<number | null>(null);
  const detectionResultRef = React.useRef<boolean | null>(null); // 存储后端返回的检测结果
  const isDetectingRef = React.useRef<boolean>(false); // 使用 ref 存储检测状态，避免闭包问题
  const isCleaningStoppedRef = React.useRef<boolean>(false); // 标记清洗是否已被停止
  const currentCleaningIndexRef = React.useRef<number>(0); // 当前清洗次数索引
  const isAutoCollectionAfterCleaningRef = React.useRef<boolean>(false); // 标记是否是清洗后的自动采集

  // 从传递的数据中获取设备信息（优先使用传递的数据）
  const deviceName = deviceData?.limsApparatusVo?.apparatusName || '智能采气桶';
  const deviceModel = deviceData?.limsApparatusVo?.apparatusCode || 'SXT_DV10';

  // 解析配置设置（使用useMemo避免重复解析）
  // 注意：configSetting 可能在 deviceData.configSetting 或 deviceData.limsApparatusVo.configSetting 中
  const configSetting = useMemo(() => {
    const configSettingStr = deviceData?.configSetting || deviceData?.limsApparatusVo?.configSetting;
    console.log('📋 [配置解析] 准备解析 configSetting:', {
      'deviceData?.configSetting': deviceData?.configSetting,
      'deviceData?.limsApparatusVo?.configSetting': deviceData?.limsApparatusVo?.configSetting,
      '最终使用的 configSettingStr': configSettingStr,
    });
    return parseConfigSetting(configSettingStr);
  }, [deviceData?.configSetting, deviceData?.limsApparatusVo?.configSetting]);
  const airTightnessThreshold = useMemo(() => configSetting?.airTightnessThreshold || DEFAULT_AIRTIGHTNESS_THRESHOLD, [configSetting]);
  const specsArray = useMemo(() => {
    return configSetting?.specifications
      ? numberArrayToSpecs(configSetting.specifications)
      : Array.from(DEFAULT_SPECS);
  }, [configSetting]);
  const maxCleaningNum = useMemo(() => configSetting?.cleaningNum || DEFAULT_CLEANING_NUM, [configSetting]);
  const maximumDetectionTime = useMemo(() => {
    const value = configSetting?.maximum_detection_time || 120;
    console.log('⏱️ [最大检测时间] 计算:', {
      '配置值': configSetting?.maximum_detection_time,
      '默认值': 120,
      '最终值': value,
      'configSetting存在': !!configSetting,
    });
    return value;
  }, [configSetting]); // 最大检测时间（秒）
  const intervalDetectionTime = useMemo(() => {
    const value = configSetting?.interval_detection_time || 5;
    console.log('⏱️ [检测间隔时间] 计算:', {
      '配置值': configSetting?.interval_detection_time,
      '默认值': 5,
      '最终值': value,
      'configSetting存在': !!configSetting,
      'configSetting内容': configSetting ? JSON.stringify(configSetting) : 'null',
    });
    return value;
  }, [configSetting]); // 检测间隔时间（秒）
  const flowVelocity = useMemo(() => configSetting?.flow_velocity || 10.4, [configSetting]); // 流速（L/min）
  const pressureThreshold = useMemo(() => configSetting?.pressure_threshold || 13, [configSetting]); // 气密性检测-目标负压阈值 (默认13kPa)
  const pressureTimeInterval = useMemo(() => (configSetting?.pressure_time_interval || 1) * 60, [configSetting]); // 气密性检测-保压时间 (分钟转秒，默认1分钟=60秒)
  const pressureVerification = useMemo(() => configSetting?.pressure_verification || 0.16, [configSetting]); // 气密性检测-允许压降阈值 (默认0.16kPa)

  // Operation settings
  const [selectedSpec, setSelectedSpec] = useState('10L');
  const [operationType, setOperationType] = useState<'collect' | 'clean'>('collect');
  const [times, setTimes] = useState(1);
  const [specModalVisible, setSpecModalVisible] = useState(false);
  const [isOperating, setIsOperating] = useState(false);

  // Modal states (kept for future use)
  const [modalVisible, setModalVisible] = useState(false);
  const [collectionTime, setCollectionTime] = useState('');
  const [systemTime, setSystemTime] = useState('');
  const [activeConfigType] = useState<'collection' | 'system' | null>(null);

  // 获取可用的规格列表（使用配置中的规格列表）
  const availableSpecs = getAvailableSpecs(bucketSpec, specsArray);

  const fetchDeviceData = useCallback(async () => {
    setLoading(true);
    try {
      // Fetch Status
      const status = await DeviceService.checkStatus(deviceId);
      setDeviceStatus(status);

      // Fetch Version
      try {
        const versionRes = await DeviceService.getVersion(deviceId);
        if (versionRes.code === 200 && versionRes.data) {
          // 如果返回的是对象，提取fullVersion字段；否则直接使用
          const version = typeof versionRes.data === 'object' && versionRes.data.fullVersion
            ? versionRes.data.fullVersion
            : versionRes.data;
          setDeviceVersion(version || 'Unknown');
        }
      } catch (e) { console.log('Version fetch failed', e); }

      // Fetch GPS
      try {
        const gpsRes = await DeviceService.getGps(deviceId);
        if (gpsRes.code === 200 && gpsRes.data) {
          // 如果返回的是对象，格式化为字符串；否则直接使用
          let gpsText = 'Unknown';
          if (typeof gpsRes.data === 'object' && gpsRes.data.latitude !== undefined && gpsRes.data.longitude !== undefined) {
            gpsText = `${gpsRes.data.latitude}, ${gpsRes.data.longitude}`;
          } else if (typeof gpsRes.data === 'string') {
            gpsText = gpsRes.data;
          }
          setDeviceGps(gpsText);
        }
      } catch (e) {
        console.log('GPS fetch failed', e);
        setDeviceGps('获取失败');
      }

      // Fetch Pressure
      try {
        const pressureRes = await DeviceService.getPressure(deviceId);
        if (pressureRes.code === 200 && pressureRes.data) {
          // 如果返回的是对象，提取pressure字段；否则直接使用
          const pressureValue = typeof pressureRes.data === 'object' && pressureRes.data.pressure !== undefined
            ? `${pressureRes.data.pressure}`
            : pressureRes.data;
          setPressure(pressureValue || 'Unknown');
        }
      } catch (e) { console.log('Pressure fetch failed', e); }

      // Fetch Battery
      try {
        const batteryRes = await DeviceService.getBattery(deviceId);
        if (batteryRes.code === 200 && batteryRes.data) {
          // 如果返回的是对象，提取voltage字段；否则直接使用
          const batteryValue = typeof batteryRes.data === 'object' && batteryRes.data.voltage !== undefined
            ? `${batteryRes.data.voltage}`
            : batteryRes.data;
          setBattery(batteryValue || 'Unknown');
        }
      } catch (e) { console.log('Battery fetch failed', e); }

      // Fetch Bucket Spec
      try {
        const bucketSpecRes = await DeviceService.getBucketSpec(deviceId);
        if (bucketSpecRes.code === 200 && bucketSpecRes.data) {
          // 如果返回的是对象，提取description字段；否则直接使用
          let spec = '';
          if (typeof bucketSpecRes.data === 'object' && bucketSpecRes.data.description) {
            spec = bucketSpecRes.data.description;
          } else if (typeof bucketSpecRes.data === 'string') {
            spec = bucketSpecRes.data;
          }

          if (spec) {
          setBucketSpec(spec);
            // 如果获取到桶规格，自动设置selectedSpec（但不能超过桶规格值）
            if (specsArray.includes(spec)) {
            setSelectedSpec(spec);
            } else {
              // 如果返回的规格不在预设列表中，尝试解析并设置合适的值
              const availableSpecsForSpec = getAvailableSpecs(spec, specsArray);
              if (availableSpecsForSpec.length > 0) {
                // 选择最接近但不大于桶规格的值
                const maxAvailable = availableSpecsForSpec[availableSpecsForSpec.length - 1];
                setSelectedSpec(maxAvailable);
              }
            }
          }
        }
      } catch (e) { console.log('Bucket spec fetch failed', e); }

    } catch (error) {
      console.error('Failed to fetch device data:', error);
    } finally {
      setLoading(false);
    }
  }, [deviceId, specsArray]);

  useEffect(() => {
    // 如果有传递的设备数据，优先使用传递的数据
    if (deviceData) {
      console.log('接收到的设备数据:', deviceData);
      console.log('📋 [设备数据检查] configSetting 位置:', {
        'deviceData.configSetting': deviceData.configSetting,
        'deviceData.limsApparatusVo?.configSetting': deviceData.limsApparatusVo?.configSetting,
        'deviceData完整结构': JSON.stringify(deviceData, null, 2),
      });

      // 如果有气密性值，更新气密性状态（使用配置中的阈值）
      if (deviceData.airtightness !== null && deviceData.airtightness !== undefined) {
        const value = deviceData.airtightness;
        const isQualified = deviceData.airTightnessPassed !== undefined && deviceData.airTightnessPassed !== null
          ? deviceData.airTightnessPassed
          : Math.abs(Number(value)) > Math.abs(airTightnessThreshold);
        setAirtightness({
          status: isQualified ? 'qualified' : 'unqualified',
          value: `${value}kpa`,
        });
      }
    }

    // 仍然调用API获取实时状态数据（如GPS、气压、电池等）
    fetchDeviceData();
  }, [fetchDeviceData, deviceData, airTightnessThreshold]);

  // 监听桶规格变化，如果当前选中的规格超过了新的桶规格值，自动调整
  useEffect(() => {
    if (bucketSpec) {
      const availableSpecsForBucket = getAvailableSpecs(bucketSpec, specsArray);
      const currentSpecNum = specToNumber(selectedSpec);
      const maxSpecNum = specToNumber(bucketSpec);

      // 如果当前选中的规格超过了桶规格值，自动调整为最大可用规格
      if (currentSpecNum > maxSpecNum && availableSpecsForBucket.length > 0) {
        const maxAvailable = availableSpecsForBucket[availableSpecsForBucket.length - 1];
        setSelectedSpec(maxAvailable);
      }
    }
  }, [bucketSpec, selectedSpec, specsArray]);

  // 计算采集时长（分钟转秒）
  const calculateCollectionDuration = (spec: string): number => {
    const specNum = specToNumber(spec); // 规格容量（L）
    const durationMinutes = specNum / flowVelocity; // 采集时长（分钟）
    return Math.ceil(durationMinutes * 60); // 转换为秒并向上取整
  };

  // 计算单次清洗时长（秒）：填充 + 放出 = 采集时长 * 2
  const calculateSingleCleaningDuration = (spec: string): number => {
    const collectionDuration = calculateCollectionDuration(spec); // 单次采集时长（秒）
    return collectionDuration * 2; // 单次清洗时长 = 采集时长 * 2
  };

  // 计算总清洗时长（秒）
  const calculateCleaningDuration = (spec: string, cleaningTimes: number): number => {
    const singleCleaningDuration = calculateSingleCleaningDuration(spec); // 单次清洗时长（秒）
    return singleCleaningDuration * cleaningTimes; // 总清洗时长 = 单次清洗时长 * 清洗次数
  };

  const handleStart = async () => {
    if (isOperating || detecting) {
      console.log('⚠️ [启动] 操作正在进行中，忽略启动请求');
      return;
    }

    console.log('🚀 [启动] 开始操作:', {
      operationType,
      selectedSpec,
      times: operationType === 'clean' ? times : undefined,
      deviceId,
    });

    // 重置停止标志
    isStoppingRef.current = false;
    isOperatingRef.current = true;
    setIsOperating(true);
    isCleaningStoppedRef.current = false; // 重置清洗停止标记
    try {
      // 根据操作类型调用不同的接口
      if (operationType === 'collect') {
        // 采集操作
        console.log('📤 [采集] 调用启动接口...');
        await DeviceService.startCollection(deviceId);
        const totalDuration = calculateCollectionDuration(selectedSpec); // 总时长（秒）
        console.log('✅ [采集] 启动成功，总时长:', totalDuration, '秒');
        setOperationStatus('采集中...');
        operationStartTimeRef.current = Date.now();
        setOperationProgress({
          elapsed: 0,
          total: totalDuration,
          percentage: 0,
        });

        // 启动进度定时器
        operationTimerRef.current = setInterval(() => {
          if (operationStartTimeRef.current) {
            const now = Date.now();
            const elapsed = Math.floor((now - operationStartTimeRef.current) / 1000);
            const percentage = Math.min((elapsed / totalDuration) * 100, 100);

            console.log('📊 [采集] 进度更新:', {
              elapsed,
              totalDuration,
              percentage: percentage.toFixed(2) + '%',
              condition: `${elapsed} >= ${totalDuration}`,
              shouldStop: elapsed >= totalDuration,
              isOperating: isOperatingRef.current,
              isStoppingRef: isStoppingRef.current,
              operationTimerRef: operationTimerRef.current !== null,
            });

            setOperationProgress({
              elapsed,
              total: totalDuration,
              percentage,
            });

            // 如果达到总时长，自动停止
            if (elapsed >= totalDuration) {
              console.log('🛑 [采集] 触发自动停止条件，调用 handleAutoStop');
              handleAutoStop();
            }
          } else {
            console.warn('⚠️ [采集] operationStartTimeRef.current 为 null');
          }
        }, 1000); // 每秒更新一次
      } else {
        // 清洗操作：分段执行每次清洗（填充+放出）
        const totalDuration = calculateCleaningDuration(selectedSpec, times); // 总时长（秒）
        const singleCleaningDuration = calculateSingleCleaningDuration(selectedSpec); // 单次清洗时长（秒）
        console.log('✅ [清洗] 启动成功，总时长:', totalDuration, '秒，单次清洗时长:', singleCleaningDuration, '秒，清洗次数:', times);
        operationStartTimeRef.current = Date.now();
        currentCleaningIndexRef.current = 0; // 重置清洗次数索引
        setOperationStatus(`清洗中... (1/${times}次)`);
        setOperationProgress({
          elapsed: 0,
          total: totalDuration,
          percentage: 0,
        });

        // 执行清洗循环
        currentCleaningIndexRef.current = 0;
        // 重置停止标记
        isCleaningStoppedRef.current = false;
        const executeCleaning = async () => {
          console.log('🔄 [清洗] executeCleaning 被调用', {
            currentCleaningIndex: currentCleaningIndexRef.current,
            times,
            shouldStop: currentCleaningIndexRef.current >= times,
            isStopped: isCleaningStoppedRef.current,
          });

          // 检查是否已被停止
          if (isCleaningStoppedRef.current) {
            console.log('🛑 [清洗] 检测到已停止，退出清洗流程');
            return;
          }

          if (currentCleaningIndexRef.current >= times) {
            // 所有清洗完成
            console.log('✅ [清洗] 所有清洗完成');
            if (operationTimerRef.current) {
              clearInterval(operationTimerRef.current);
              operationTimerRef.current = null;
            }
            isOperatingRef.current = false;
            setIsOperating(false);
            setOperationProgress(null);
            operationStartTimeRef.current = null;
            isStoppingRef.current = false;
            isCleaningStoppedRef.current = false;
            setOperationStatus('清洗完成');

            // 清洗完成后自动执行采集操作
            console.log('🔄 [清洗] 清洗完成，准备自动执行采集操作');
            // 延迟一小段时间确保状态已更新，然后执行采集
            setTimeout(() => {
              startCollectionAfterCleaning().catch(error => {
                console.error('❌ [清洗] 自动执行采集失败:', error);
              });
            }, 500);
            return;
          }

          try {
            const cleaningNumber = currentCleaningIndexRef.current + 1;
            console.log(`📤 [清洗] 开始第 ${cleaningNumber} 次清洗流程...`);
            setOperationStatus(`清洗中... (${cleaningNumber}/${times}次)`);

            // 检查是否已被停止
            if (isCleaningStoppedRef.current) {
              console.log('🛑 [清洗] 检测到已停止，退出清洗流程');
              return;
            }

            // 1. 先调用 start 接口
            console.log(`📤 [清洗] 第 ${cleaningNumber} 次：调用 start 接口...`);
            await DeviceService.startCollection(deviceId);
            console.log(`✅ [清洗] 第 ${cleaningNumber} 次：start 接口调用成功`);

            // 检查是否已被停止
            if (isCleaningStoppedRef.current) {
              console.log('🛑 [清洗] 检测到已停止，退出清洗流程（handleStop已调用stop接口，此处不再重复调用）');
              return;
            }

            // 2. 等待气体充满（类似采集，等待采集时长）
            const collectionDuration = calculateCollectionDuration(selectedSpec); // 采集时长（秒）
            console.log(`⏰ [清洗] 第 ${cleaningNumber} 次：等待气体充满，预计 ${collectionDuration} 秒...`);
            setOperationStatus(`清洗中... (${cleaningNumber}/${times}次) - 充气中`);
            const waitWithCheck = async (duration: number) => {
              const checkInterval = 1000; // 每秒检查一次
              const totalChecks = Math.ceil(duration);
              for (let i = 0; i < totalChecks; i++) {
                if (isCleaningStoppedRef.current) {
                  console.log('🛑 [清洗] 等待过程中检测到已停止，退出等待');
                  return;
                }
                await new Promise<void>(resolve => setTimeout(() => resolve(), checkInterval));
              }
            };
            await waitWithCheck(collectionDuration);

            // 检查是否已被停止
            if (isCleaningStoppedRef.current) {
              console.log('🛑 [清洗] 检测到已停止，退出清洗流程（handleStop已调用stop接口，此处不再重复调用）');
              return;
            }

            // 3. 调用清洗接口（reverseFlush）
            console.log(`📤 [清洗] 第 ${cleaningNumber} 次：调用 reverseFlush 接口...`);
            setOperationStatus(`清洗中... (${cleaningNumber}/${times}次) - 排气中`);
            await DeviceService.reverseFlush(deviceId);
            console.log(`✅ [清洗] 第 ${cleaningNumber} 次：reverseFlush 接口调用成功`);

            // 检查是否已被停止
            if (isCleaningStoppedRef.current) {
              console.log('🛑 [清洗] 检测到已停止，退出清洗流程（handleStop已调用stop接口，此处不再重复调用）');
              return;
            }

            // 4. 等待排气完成（再等待一个采集时长的时长）
            console.log(`⏰ [清洗] 第 ${cleaningNumber} 次：等待排气完成，预计 ${collectionDuration} 秒...`);
            await waitWithCheck(collectionDuration);

            // 检查是否已被停止
            if (isCleaningStoppedRef.current) {
              console.log('🛑 [清洗] 检测到已停止，退出清洗流程（handleStop已调用stop接口，此处不再重复调用）');
              return;
            }

            // 5. 调用 stop 接口
            console.log(`📤 [清洗] 第 ${cleaningNumber} 次：调用 stop 接口...`);
            await DeviceService.stopCollection(deviceId);
            console.log(`✅ [清洗] 第 ${cleaningNumber} 次：stop 接口调用成功`);

            // 检查是否已被停止
            if (isCleaningStoppedRef.current) {
              console.log('🛑 [清洗] 检测到已停止，退出清洗流程');
              return;
            }

            // 6. 调用更新验证结果接口（传递当前已完成的清洗次数）
            console.log(`📤 [清洗] 第 ${cleaningNumber} 次：调用更新验证结果接口...`);
            await updateVerifyResult(cleaningNumber);
            console.log(`✅ [清洗] 第 ${cleaningNumber} 次：更新验证结果接口调用成功（cleaning_times=${cleaningNumber}）`);

            // 检查是否已被停止
            if (isCleaningStoppedRef.current) {
              console.log('🛑 [清洗] 检测到已停止，退出清洗流程');
              return;
            }

            currentCleaningIndexRef.current++;
            console.log(`✅ [清洗] 第 ${cleaningNumber} 次清洗流程完成`);

            // 如果还有下一次清洗，继续执行
            if (currentCleaningIndexRef.current < times && !isCleaningStoppedRef.current) {
              // 继续下一次清洗
              executeCleaning();
            } else {
              // 所有清洗完成或被停止
              if (isCleaningStoppedRef.current) {
                console.log('🛑 [清洗] 清洗已被停止');
              } else {
                console.log('✅ [清洗] 所有清洗完成');
              }
              if (operationTimerRef.current) {
                clearInterval(operationTimerRef.current);
                operationTimerRef.current = null;
              }
              isOperatingRef.current = false;
              setIsOperating(false);
              setOperationProgress(null);
              operationStartTimeRef.current = null;
              isStoppingRef.current = false;
              isCleaningStoppedRef.current = false;
              setOperationStatus(isCleaningStoppedRef.current ? '清洗已停止' : '清洗完成');

              // 只有在清洗未被停止的情况下，才自动执行采集操作
              if (!isCleaningStoppedRef.current) {
                console.log('🔄 [清洗] 清洗完成，准备自动执行采集操作');
                // 延迟一小段时间确保状态已更新，然后执行采集
                setTimeout(() => {
                  startCollectionAfterCleaning().catch(error => {
                    console.error('❌ [清洗] 自动执行采集失败:', error);
                  });
                }, 500);
              }
            }
          } catch (error) {
            console.error(`❌ [清洗] 第 ${currentCleaningIndexRef.current + 1} 次清洗失败:`, error);
            Alert.alert('错误', `第${currentCleaningIndexRef.current + 1}次清洗失败`);
            if (operationTimerRef.current) {
              clearInterval(operationTimerRef.current);
              operationTimerRef.current = null;
            }
            isOperatingRef.current = false;
            setIsOperating(false);
            setOperationProgress(null);
            operationStartTimeRef.current = null;
            isStoppingRef.current = false;
            isCleaningStoppedRef.current = false;
            setOperationStatus('');
          }
        };

        // 启动第一次清洗
        executeCleaning();

        // 启动进度定时器（仅用于显示进度，不触发自动停止）
        // 清洗操作的停止完全由 executeCleaning 函数控制
        operationTimerRef.current = setInterval(() => {
          if (operationStartTimeRef.current && isOperatingRef.current) {
            const now = Date.now();
            const elapsed = Math.floor((now - operationStartTimeRef.current) / 1000);
            const percentage = Math.min((elapsed / totalDuration) * 100, 100);

            console.log('📊 [清洗] 进度更新:', {
              elapsed,
              totalDuration,
              percentage: percentage.toFixed(2) + '%',
              condition: `${elapsed} >= ${totalDuration}`,
              isOperating: isOperatingRef.current,
              isStoppingRef: isStoppingRef.current,
              operationTimerRef: operationTimerRef.current !== null,
              times,
            });

            setOperationProgress({
              elapsed,
              total: totalDuration,
              percentage,
            });

            // 清洗操作不使用进度定时器自动停止，停止完全由 executeCleaning 控制
            // 如果达到总时长，只更新进度，不自动停止
            if (elapsed >= totalDuration) {
              console.log('⏰ [清洗] 达到总时长，但继续等待清洗流程完成');
            }
          } else {
            console.warn('⚠️ [清洗] operationStartTimeRef.current 为 null 或操作已停止');
          }
        }, 1000); // 每秒更新一次
      }
    } catch (error) {
      Alert.alert('失败', operationType === 'collect' ? '启动采集失败' : '启动清洗失败');
      isOperatingRef.current = false;
      setIsOperating(false);
      setOperationStatus('');
      setOperationProgress(null);
      if (operationTimerRef.current) {
        clearInterval(operationTimerRef.current);
        operationTimerRef.current = null;
      }
      operationStartTimeRef.current = null;
      isStoppingRef.current = false;
      if (operationType === 'clean') {
        isCleaningStoppedRef.current = false;
        currentCleaningIndexRef.current = 0;
      }
      console.error(error);
    }
  };

  const handleStop = async () => {
    console.log('🛑 [停止] handleStop 被调用', {
      isStoppingRef: isStoppingRef.current,
      isOperating: isOperatingRef.current,
      isOperatingState: isOperating,
      operationType,
    });

    // 防止重复调用
    if (isStoppingRef.current) {
      console.warn('⚠️ [停止] 正在停止中，忽略重复调用');
      return;
    }

    if (!isOperatingRef.current) {
      console.warn('⚠️ [停止] 操作未在进行中，忽略停止请求');
      return;
    }

    console.log('✅ [停止] 开始执行停止流程');
    isStoppingRef.current = true;

    // 如果是清洗操作，设置停止标记
    if (operationType === 'clean') {
      isCleaningStoppedRef.current = true;
      console.log('🛑 [停止] 设置清洗停止标记');
    }

    // 清理定时器
    if (operationTimerRef.current) {
      console.log('🧹 [停止] 清理定时器');
      clearInterval(operationTimerRef.current);
      operationTimerRef.current = null;
    }

    try {
      // 调用停止接口
      console.log('📤 [停止] 调用停止接口，deviceId:', deviceId);
      await DeviceService.stopCollection(deviceId);
      console.log('✅ [停止] 停止接口调用成功');

      // 根据操作类型处理
      // 如果是清洗后的自动采集，按照采集操作处理
      if (operationType === 'collect' || isAutoCollectionAfterCleaningRef.current) {
        // 采集操作：新增采集记录（成功）
        await createCollectionRecord('success', '采集完成');
        setOperationStatus('采集完成');
        // 重置自动采集标志
        isAutoCollectionAfterCleaningRef.current = false;
      } else {
        // 清洗操作：更新验证结果（使用当前已完成的清洗次数）
        const completedCleaningTimes = currentCleaningIndexRef.current;
        if (completedCleaningTimes > 0) {
          await updateVerifyResult(completedCleaningTimes);
        }
        setOperationStatus('清洗已停止');
      }

      isOperatingRef.current = false;
      setIsOperating(false);
      setOperationProgress(null);
      operationStartTimeRef.current = null;
      console.log('✅ [停止] 状态更新完成');
    } catch (error) {
      console.error('❌ [停止] 停止接口调用失败:', error);

      // 如果是采集操作，记录失败信息
      if (operationType === 'collect' || isAutoCollectionAfterCleaningRef.current) {
        const errorMessage = error instanceof Error ? error.message : '停止失败';
        await createCollectionRecord('failed', errorMessage);
        // 重置自动采集标志
        isAutoCollectionAfterCleaningRef.current = false;
      }

      Alert.alert('失败', '停止失败');
      isOperatingRef.current = false;
      setIsOperating(false);
      setOperationProgress(null);
      operationStartTimeRef.current = null;
    } finally {
      isStoppingRef.current = false;
      console.log('🏁 [停止] handleStop 执行完成');
    }
  };

  // 自动停止包装函数（用于定时器回调）
  const handleAutoStop = () => {
    console.log('🛑 [自动停止] handleAutoStop 被调用', {
      operationType,
      isOperating: isOperatingRef.current,
      isStoppingRef: isStoppingRef.current,
      operationTimerRef: operationTimerRef.current !== null,
    });

    // 清理定时器
    if (operationTimerRef.current) {
      console.log('🧹 [自动停止] 清理定时器');
      clearInterval(operationTimerRef.current);
      operationTimerRef.current = null;
    } else {
      console.warn('⚠️ [自动停止] operationTimerRef.current 已经是 null');
    }

    // 调用停止接口（异步执行，不阻塞）
    console.log('📞 [自动停止] 调用 handleStop...');
    handleStop().catch(error => {
      console.error('❌ [自动停止] handleStop 失败:', error);
    });
  };

  // 清洗完成后自动执行采集操作
  const startCollectionAfterCleaning = useCallback(async () => {
    if (isOperating || detecting) {
      console.log('⚠️ [清洗后采集] 操作正在进行中，跳过自动采集');
      return;
    }

    console.log('🚀 [清洗后采集] 清洗完成，开始自动执行采集操作:', {
      selectedSpec,
      deviceId,
    });

    // 设置自动采集标志
    isAutoCollectionAfterCleaningRef.current = true;

    // 重置停止标志
    isStoppingRef.current = false;
    isOperatingRef.current = true;
    setIsOperating(true);

    try {
      // 采集操作
      console.log('📤 [清洗后采集] 调用启动接口...');
      await DeviceService.startCollection(deviceId);
      const totalDuration = calculateCollectionDuration(selectedSpec); // 总时长（秒）
      console.log('✅ [清洗后采集] 启动成功，总时长:', totalDuration, '秒');
      setOperationStatus('采集中...');
      operationStartTimeRef.current = Date.now();
      setOperationProgress({
        elapsed: 0,
        total: totalDuration,
        percentage: 0,
      });

      // 启动进度定时器
      operationTimerRef.current = setInterval(() => {
        if (operationStartTimeRef.current) {
          const now = Date.now();
          const elapsed = Math.floor((now - operationStartTimeRef.current) / 1000);
          const percentage = Math.min((elapsed / totalDuration) * 100, 100);

          console.log('📊 [清洗后采集] 进度更新:', {
            elapsed,
            totalDuration,
            percentage: percentage.toFixed(2) + '%',
            condition: `${elapsed} >= ${totalDuration}`,
            shouldStop: elapsed >= totalDuration,
            isOperating: isOperatingRef.current,
            isStoppingRef: isStoppingRef.current,
            operationTimerRef: operationTimerRef.current !== null,
          });

          setOperationProgress({
            elapsed,
            total: totalDuration,
            percentage,
          });

          // 如果达到总时长，自动停止
          if (elapsed >= totalDuration) {
            console.log('🛑 [清洗后采集] 触发自动停止条件，调用 handleAutoStop');
            handleAutoStop();
          }
        } else {
          console.warn('⚠️ [清洗后采集] operationStartTimeRef.current 为 null');
        }
      }, 1000); // 每秒更新一次
    } catch (error) {
      console.error('❌ [清洗后采集] 启动采集失败:', error);
      Alert.alert('失败', '清洗后自动启动采集失败');
      isOperatingRef.current = false;
      setIsOperating(false);
      setOperationStatus('');
      setOperationProgress(null);
      if (operationTimerRef.current) {
        clearInterval(operationTimerRef.current);
        operationTimerRef.current = null;
      }
      operationStartTimeRef.current = null;
      isStoppingRef.current = false;
      // 重置自动采集标志
      isAutoCollectionAfterCleaningRef.current = false;
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [deviceId, selectedSpec, isOperating, detecting]);

  // 更新验证结果（在检测和清洗结束时调用）
  const updateVerifyResult = useCallback(async (currentCleaningTimes?: number) => {
    // 获取 limsApparatusId
    const limsApparatusId = deviceData?.limsApparatusId;
    if (!limsApparatusId) {
      console.warn('⚠️ [更新验证结果] 无法获取 limsApparatusId，跳过更新');
      return;
    }

    try {
      // 构建 verifyResult 对象
      const verifyResult: {
        collection_location?: string;
        cleaning_times?: string;
        air_tightness?: string;
      } = {};

      // 采集位置（坐标地址）
      if (deviceGps && deviceGps !== '加载中...' && deviceGps !== 'Unknown') {
        verifyResult.collection_location = deviceGps;
      }

      // 清洗次数（仅在清洗操作时添加）
      // 如果传入了 currentCleaningTimes，使用传入的值（表示当前已完成的清洗次数）
      // 否则使用 times（总清洗次数，用于检测结束时的更新）
      if (operationType === 'clean') {
        if (currentCleaningTimes !== undefined) {
          verifyResult.cleaning_times = String(currentCleaningTimes);
        } else {
          verifyResult.cleaning_times = String(times);
        }
      }

      // 气密性（合格/不合格）
      if (airtightness.status === 'qualified') {
        verifyResult.air_tightness = '合格';
      } else if (airtightness.status === 'unqualified') {
        verifyResult.air_tightness = '不合格';
      }

      console.log('📤 [更新验证结果] 调用接口:', {
        limsApparatusId,
        verifyResult,
      });

      await DeviceService.updateVerifyResult(limsApparatusId, verifyResult);
      console.log('✅ [更新验证结果] 更新成功');
    } catch (error) {
      console.error('❌ [更新验证结果] 更新失败:', error);
      // 不显示错误提示，避免干扰用户操作
    }
  }, [deviceData, deviceGps, operationType, times, airtightness.status]);

  // 格式化时间为 YYYY-MM-DD HH:mm:ss
  const formatDateTime = useCallback((timestamp: number): string => {
    const date = new Date(timestamp);
    const year = date.getFullYear();
    const month = String(date.getMonth() + 1).padStart(2, '0');
    const day = String(date.getDate()).padStart(2, '0');
    const hours = String(date.getHours()).padStart(2, '0');
    const minutes = String(date.getMinutes()).padStart(2, '0');
    const seconds = String(date.getSeconds()).padStart(2, '0');
    return `${year}-${month}-${day} ${hours}:${minutes}:${seconds}`;
  }, []);

  // 新增采集记录（仅在采集结束时调用，包括成功和失败）
  const createCollectionRecord = useCallback(async (status: 'success' | 'failed' = 'success', message?: string) => {
    if (!operationStartTimeRef.current) {
      console.warn('⚠️ [新增采集记录] 无法获取采集开始时间，跳过');
      return;
    }

    const limsApparatusId = deviceData?.limsApparatusId;
    const apparatusVo = deviceData?.limsApparatusVo;
    if (!limsApparatusId || !apparatusVo) {
      console.warn('⚠️ [新增采集记录] 无法获取设备信息或 limsApparatusId，跳过');
      return;
    }

    try {
      const startTime = operationStartTimeRef.current;
      const endTime = Date.now();
      const collectStartTime = formatDateTime(startTime);
      const collectEndTime = formatDateTime(endTime);

      // 构建 collectData JSON字符串
      const collectDataObj = {
        specifications: selectedSpec,
        traffic: String(flowVelocity),
      };
      const collectData = JSON.stringify(collectDataObj);

      // 构建 collectResults JSON字符串
      const collectResultsObj = {
        status,
        message: message || (status === 'success' ? '采集完成' : '采集失败'),
      };
      const collectResults = JSON.stringify(collectResultsObj);

      // 生成 sessionId（8位：时间戳后6位 + 2位随机数）
      const timestamp = Date.now().toString();
      const last6Digits = timestamp.slice(-6); // 取时间戳后6位
      const random2Digits = Math.floor(Math.random() * 100).toString().padStart(2, '0'); // 2位随机数
      const sessionId = `${last6Digits}${random2Digits}`;

      const params = {
        limsApparatusId,
        apparatusName: apparatusVo.apparatusName || deviceName,
        apparatusCode: apparatusVo.apparatusCode || deviceModel,
        apparatusFactoryCode: apparatusVo.apparatusFactoryCode || deviceId,
        sessionId,
        collectData,
        collectResults,
        collectCategories: 1, // 默认值
        collectStartTime,
        collectEndTime,
      };

      console.log('📤 [新增采集记录] 调用接口:', params);

      await DeviceService.createCollectionRecord(params);
      console.log('✅ [新增采集记录] 创建成功');
    } catch (error) {
      console.error('❌ [新增采集记录] 创建失败:', error);
      // 不显示错误提示，避免干扰用户操作
    }
  }, [deviceData, deviceName, deviceModel, deviceId, selectedSpec, flowVelocity, formatDateTime]);

  // 清理检测定时器
  useEffect(() => {
    return () => {
      if (detectionTimerRef.current) {
        clearInterval(detectionTimerRef.current);
        detectionTimerRef.current = null;
      }
      if (operationTimerRef.current) {
        clearInterval(operationTimerRef.current);
        operationTimerRef.current = null;
      }
    };
  }, []);

  // 停止检测的辅助函数（用于自动停止和手动停止）
  const stopDetectionInternal = useCallback(async (reason: 'manual' | 'qualified' | 'timeout') => {
    // 使用 ref 检查状态，避免闭包问题
    if (!isDetectingRef.current) {
      return;
    }

    // 立即设置状态为 false，防止定时器回调继续执行
    isDetectingRef.current = false;
    setDetecting(false);

    // 清理定时器
    if (detectionTimerRef.current) {
      clearInterval(detectionTimerRef.current);
      detectionTimerRef.current = null;
    }

    // 停止采集
    try {
      await DeviceService.stopCollection(deviceId);
    } catch (e) {
      console.error('停止采集失败:', e);
    }

    // 更新验证结果
    await updateVerifyResult();

    // 显示最终结果
    const finalPressure = detectionCurrentPressureRef.current;
    const finalResult = detectionResultRef.current;
    const elapsed = detectionStartTimeRef.current
      ? Math.floor((Date.now() - detectionStartTimeRef.current) / 1000)
      : 0;
    const finalIsQualified = finalResult !== null
      ? finalResult
      : (finalPressure !== null && finalPressure !== undefined
        ? Math.abs(finalPressure) > Math.abs(airTightnessThreshold)
        : null);

    let alertTitle = '检测已停止';
    let alertMessage = `检测时间：${elapsed}秒${finalPressure !== null ? `\n当前气压值：${finalPressure}kpa\n结果：${finalIsQualified ? '合格' : '不合格'}` : ''}`;

    if (reason === 'qualified') {
      alertTitle = '检测完成';
      alertMessage = `检测合格，已自动停止\n检测时间：${elapsed}秒\n最终气压值：${finalPressure}kpa\n结果：合格`;
    } else if (reason === 'timeout') {
      alertTitle = '检测完成';
      alertMessage = `检测时间：${elapsed}秒${finalPressure !== null ? `\n最终气压值：${finalPressure}kpa\n结果：${finalIsQualified ? '合格' : '不合格'}` : ''}`;
    }

    Alert.alert(
      alertTitle,
      alertMessage,
      [
        {
          text: '确定',
          onPress: () => {
            setDetectionProgress(null);
            setOperationStatus('');
            detectionStartTimeRef.current = null;
            detectionCurrentPressureRef.current = null;
            detectionResultRef.current = null;
          },
        },
      ]
    );
  }, [deviceId, airTightnessThreshold, updateVerifyResult]);

  const handleDetectAirtightness = async () => {
    if (detecting || isDetectingRef.current || isOperating) {
      return;
    }

    console.log('🔍 [气密性检测] 开始检测 (新标准):', {
      '设备ID': deviceId,
      '目标负压': pressureThreshold,
      '保压时间(秒)': pressureTimeInterval,
      '允许压降': pressureVerification,
      '最大抽气时间(秒)': maximumDetectionTime,
    });

    isDetectingRef.current = true;
    setDetecting(true);
    setDetectionProgress({
      elapsed: 0,
      currentPressure: null,
      isQualified: null,
    });

    try {
      // 1. 启动抽气
      setOperationStatus('气密性检测：启动抽气...');
      const startResult = await DeviceService.startCollection(deviceId);

      if (startResult.code !== 200) {
        Alert.alert('错误', '启动采集失败，无法进行检测');
        setDetecting(false);
        setDetectionProgress(null);
        isDetectingRef.current = false;
        return;
      }

      detectionStartTimeRef.current = Date.now();
      let reachedThreshold = false;
      let startHoldPressure = 0;

      // 使用异步循环代替 setInterval，以便更好地控制流程阶段
      const runDetectionLoop = async () => {
        const checkInterval = 1000; // 1秒检查一次
        
        // --- 阶段1：抽气 ---
        while (isDetectingRef.current && !reachedThreshold) {
           const now = Date.now();
           const elapsed = Math.floor((now - detectionStartTimeRef.current!) / 1000);
           
           // 超时检查
           if (elapsed >= maximumDetectionTime) {
             console.log('⏰ [检测] 抽气超时，未达到目标负压');
             await stopDetectionInternal('timeout');
             return;
           }

           // 读取气压
           try {
             const res = await DeviceService.getPressure(deviceId);
             const pressure = res.code === 200 ? (typeof res.data === 'object' ? res.data.pressure : res.data) : null;
             
             if (pressure !== null) {
                const currentAbs = Math.abs(pressure);
                const targetAbs = Math.abs(pressureThreshold);
                
                setDetectionProgress({ elapsed, currentPressure: pressure, isQualified: null });
                setOperationStatus(`气密性检测：抽气中 (${Math.abs(pressure)}/${pressureThreshold}kpa)`);
                detectionCurrentPressureRef.current = pressure;

                // 检查是否达到阈值 (负压绝对值 >= 阈值)
                if (currentAbs >= targetAbs) {
                  reachedThreshold = true;
                  startHoldPressure = pressure;
                  console.log(`✅ [检测] 达到目标负压: ${pressure}kpa`);
                  break; 
                }
             }
           } catch (e) {
             console.error('读取气压失败', e);
           }
           
           await new Promise(r => setTimeout(r, checkInterval));
        }
        
        if (!isDetectingRef.current) return; // 被手动停止

        // --- 阶段2：保压验证 ---
        if (reachedThreshold) {
           // 停止抽气
           await DeviceService.stopCollection(deviceId);
           console.log('🛑 [检测] 停止抽气，开始保压验证');
           
           const holdStartTime = Date.now();
           let holdElapsed = 0;
           
           while (isDetectingRef.current && holdElapsed < pressureTimeInterval) {
             holdElapsed = Math.floor((Date.now() - holdStartTime) / 1000);
             const remaining = pressureTimeInterval - holdElapsed;
             const totalElapsed = Math.floor((Date.now() - detectionStartTimeRef.current!) / 1000);

             setOperationStatus(`气密性检测：保压验证中 (剩余${remaining}s)`);
             
             // 保压期间继续读取气压用于显示
             try {
               const res = await DeviceService.getPressure(deviceId);
               const pressure = res.code === 200 ? (typeof res.data === 'object' ? res.data.pressure : res.data) : null;
               if (pressure !== null) {
                 setDetectionProgress({ elapsed: totalElapsed, currentPressure: pressure, isQualified: null });
                 detectionCurrentPressureRef.current = pressure;
               }
             } catch(e) {}

             await new Promise(r => setTimeout(r, 1000));
           }
           
           if (!isDetectingRef.current) return; // 被手动停止

           // --- 阶段3：结算 ---
           const finalPressureRes = await DeviceService.getPressure(deviceId);
           const finalPressure = finalPressureRes.code === 200 ? 
              (typeof finalPressureRes.data === 'object' ? finalPressureRes.data.pressure : finalPressureRes.data) : 
              detectionCurrentPressureRef.current;
           
           if (finalPressure !== null) {
             const drop = Math.abs(startHoldPressure) - Math.abs(finalPressure);
             // 压降 <= 允许值 则合格
             const isQualified = drop <= pressureVerification;
             
             console.log('📊 [检测结果]', { start: startHoldPressure, end: finalPressure, drop, limit: pressureVerification, result: isQualified });
             
             detectionResultRef.current = isQualified;
             detectionCurrentPressureRef.current = finalPressure;
             setAirtightness({
                status: isQualified ? 'qualified' : 'unqualified',
                value: `${finalPressure}kpa`
             });
             
             // 使用 'qualified' 状态来触发“检测完成”的弹窗，虽然可能是不合格，但流程已完成
             // 修改 stopDetectionInternal 以支持自定义结果消息可能更好，但为了最小改动，我们这里沿用
             // 注意：原 stopDetectionInternal 会根据 detectionResultRef.current 来显示合格/不合格
             await stopDetectionInternal(isQualified ? 'qualified' : 'timeout'); 
           } else {
             Alert.alert('错误', '无法获取最终气压值');
             await stopDetectionInternal('manual');
           }
        }
      };

      // 启动循环
      runDetectionLoop();

    } catch (error) {
      console.error('气密性检测失败:', error);
      Alert.alert('错误', '检测启动失败，请重试');

      isDetectingRef.current = false;
      setDetecting(false);
      setDetectionProgress(null);
      setOperationStatus('');
      detectionStartTimeRef.current = null;
      detectionCurrentPressureRef.current = null;
      detectionResultRef.current = null;
    }
  };

  // 停止检测（手动停止）
  const handleStopDetection = async () => {
    await stopDetectionInternal('manual');
  };

  const incrementTimes = () => {
    if (times >= maxCleaningNum) {
      Alert.alert('提示', `清洗次数最多为${maxCleaningNum}次`);
      return;
    }
    setTimes(prev => Math.min(prev + 1, maxCleaningNum));
  };

  const decrementTimes = () => {
    if (times > 1) {
      setTimes(times - 1);
    }
  };

  const handleConfigSubmit = async () => {
    try {
      if (activeConfigType === 'collection') {
        if (!collectionTime) {
          Alert.alert('错误', '请输入采集时间');
          return;
        }
        await DeviceService.setCollectionTime(deviceId, parseInt(collectionTime, 10));
        Alert.alert('成功', '采集时间设置成功');
      } else if (activeConfigType === 'system') {
        if (!systemTime) {
          Alert.alert('错误', '请输入系统时间');
          return;
        }
        await DeviceService.setSystemTime(deviceId, systemTime);
        Alert.alert('成功', '系统时间设置成功');
      }
      setModalVisible(false);
    } catch (error) {
      Alert.alert('失败', '设置失败');
      console.error(error);
    }
  };

  return (
    <SafeAreaView style={styles.container}>
      {/* Header */}
      <View style={[styles.header, {paddingTop: insets.top}]}>
        <TouchableOpacity onPress={() => navigation.goBack()} style={styles.backButton}>
          <Text style={styles.backButtonText}>←</Text>
        </TouchableOpacity>
        <Text style={styles.headerTitle}>设备操控</Text>
      </View>

      <ScrollView
        style={styles.content}
        contentInsetAdjustmentBehavior="never"
        contentContainerStyle={styles.contentContainer}>
        {/* Device Info Card */}
        <View style={styles.infoCard}>
          <View style={styles.infoRow}>
            <Text style={styles.label}>设备名称：</Text>
            <Text style={styles.value}>{deviceName}</Text>
          </View>
          <View style={styles.infoRow}>
            <Text style={styles.label}>设备型号：</Text>
            <Text style={styles.value}>{deviceModel}</Text>
          </View>
          <View style={styles.infoRow}>
            <Text style={styles.label}>设备状态：</Text>
            <Text style={[styles.value, styles.statusOnline]}>
               {loading ? '加载中...' : (deviceStatus?.code === 200 ? '在线' : '离线')}
            </Text>
          </View>
          <View style={styles.infoRow}>
            <Text style={styles.label}>定位位置：</Text>
            <Text style={styles.value}>{deviceGps || '加载中...'}</Text>
          </View>
          <View style={styles.infoRow}>
            <Text style={styles.label}>气压值：</Text>
            <Text style={styles.value}>{pressure || '加载中...'}</Text>
          </View>
          <View style={styles.infoRow}>
            <Text style={styles.label}>电池电压：</Text>
            <Text style={[styles.value, battery && parseFloat(battery) < 3.5 ? styles.batteryLow : null]}>
              {battery ? `${battery}V` : '加载中...'}
            </Text>
          </View>
          <View style={styles.infoRow}>
            <Text style={styles.label}>桶规格：</Text>
            <Text style={styles.value}>{bucketSpec || selectedSpec || '未设置'}</Text>
          </View>
          <View style={[styles.infoRow, styles.airtightnessRow]}>
            <Text style={styles.label}>气密性：</Text>
            <Text style={[
              styles.value,
              airtightness.status === 'qualified' ? styles.airtightnessQualified : styles.airtightnessUnqualified,
            ]}>
              {airtightness.status === 'qualified' ? '合格' : '不合格'}[{airtightness.value}]
            </Text>
            {detecting ? (
              <TouchableOpacity
                style={[styles.detectButton, styles.stopDetectButton]}
                onPress={handleStopDetection}>
                <Text style={styles.detectButtonText}>停止检测</Text>
              </TouchableOpacity>
            ) : (
              <TouchableOpacity
                style={[
                  styles.detectButton,
                  (detecting || isOperating) && styles.detectButtonDisabled,
                ]}
                onPress={handleDetectAirtightness}
                disabled={detecting || isOperating}>
                <Text style={[
                  styles.detectButtonText,
                  (detecting || isOperating) && styles.detectButtonTextDisabled,
                ]}>检测</Text>
              </TouchableOpacity>
            )}
          </View>
          {/* 检测进度显示 */}
          {detectionProgress && (
            <View style={styles.detectionProgressContainer}>
              <Text style={styles.detectionProgressLabel}>
                检测进度：{detectionProgress.elapsed}秒 / {maximumDetectionTime}秒
              </Text>
              {detectionProgress.currentPressure !== null && (
                <Text style={styles.detectionProgressValue}>
                  当前气压：{detectionProgress.currentPressure}kpa
                  {detectionProgress.isQualified !== null && (
                    <Text style={detectionProgress.isQualified ? styles.airtightnessQualified : styles.airtightnessUnqualified}>
                      {' '}({detectionProgress.isQualified ? '合格' : '不合格'})
                    </Text>
                  )}
                </Text>
              )}
            </View>
          )}
        </View>

        {/* Operation Settings Panel */}
        <View style={styles.operationPanel}>
          {/* Specification Dropdown */}
          <View style={styles.specContainer}>
            <Text style={styles.specLabel}>规格</Text>
            <TouchableOpacity
              style={[styles.dropdown, isOperating && styles.disabled]}
              onPress={() => !isOperating && setSpecModalVisible(true)}
              disabled={isOperating}>
              <Text style={[styles.dropdownText, isOperating && styles.disabledText]}>{selectedSpec}</Text>
              <Text style={[styles.dropdownArrow, isOperating && styles.disabledText]}>▼</Text>
            </TouchableOpacity>
          </View>

          <View style={styles.spacer} />

          {/* Operation Type Radio Buttons */}
          <View style={styles.radioGroup}>
            <TouchableOpacity
              style={[styles.radioOption, styles.radioOptionMargin, isOperating && styles.disabled]}
              onPress={() => !isOperating && setOperationType('collect')}
              disabled={isOperating}>
              <View style={[styles.radioButton, operationType === 'collect' && styles.radioSelected, isOperating && styles.radioDisabled]}>
                {operationType === 'collect' && <View style={styles.radioInner} />}
              </View>
              <Text style={[styles.radioLabel, isOperating && styles.disabledText]}>采集</Text>
            </TouchableOpacity>

            <TouchableOpacity
              style={[styles.radioOption, isOperating && styles.disabled]}
              onPress={() => !isOperating && setOperationType('clean')}
              disabled={isOperating}>
              <View style={styles.radioOptionRow}>
                <View style={[styles.radioButton, operationType === 'clean' && styles.radioSelected, isOperating && styles.radioDisabled]}>
                  {operationType === 'clean' && <View style={styles.radioInner} />}
                </View>
                <Text style={[styles.radioLabel, isOperating && styles.disabledText]}>清洗</Text>
                <View
                  style={[styles.timesContainer, operationType !== 'clean' && styles.hidden]}
                  pointerEvents={operationType === 'clean' && !isOperating ? 'auto' : 'none'}>
                  <Text style={styles.timesLabel}>次数：</Text>
                  <View style={[styles.timesSelector, isOperating && styles.disabled]}>
                    <TouchableOpacity
                      style={styles.timesButton}
                      onPress={decrementTimes}
                      disabled={isOperating}>
                      <Text style={[styles.timesButtonText, isOperating && styles.disabledText]}>-</Text>
                    </TouchableOpacity>
                    <Text style={[styles.timesValue, isOperating && styles.disabledText]}>{times}</Text>
                    <TouchableOpacity
                      style={styles.timesButton}
                      onPress={incrementTimes}
                      disabled={isOperating}>
                      <Text style={[styles.timesButtonText, isOperating && styles.disabledText]}>+</Text>
                    </TouchableOpacity>
                  </View>
                </View>
              </View>
            </TouchableOpacity>
          </View>
        </View>

        {/* Operation Status */}
        {operationStatus ? (
          <View style={styles.operationStatusContainer}>
            <Text style={styles.operationStatusLabel}>操作状态：</Text>
            <Text style={styles.operationStatusValue}>{operationStatus}</Text>
          </View>
        ) : null}

        {/* Operation Progress Bar */}
        {operationProgress && (
          <View style={styles.operationProgressContainer}>
            <View style={styles.progressBarContainer}>
              <View style={[styles.progressBar, {width: `${operationProgress.percentage}%`}]} />
            </View>
            <Text style={styles.progressText}>
              {Math.floor(operationProgress.elapsed)}秒 / {Math.floor(operationProgress.total)}秒 ({operationProgress.percentage.toFixed(1)}%)
            </Text>
          </View>
        )}

        {/* Action Buttons */}
        <View style={styles.actionButtons}>
          <TouchableOpacity
            style={[
              styles.actionButton,
              styles.startButton,
              styles.actionButtonMargin,
              (isOperating || detecting) && styles.actionButtonDisabled,
            ]}
            onPress={handleStart}
            disabled={isOperating || detecting}>
            <Text style={[styles.actionButtonText, (isOperating || detecting) && styles.actionButtonTextDisabled]}>启动</Text>
          </TouchableOpacity>
          <TouchableOpacity
            style={[
              styles.actionButton,
              styles.stopButton,
              !isOperating && styles.actionButtonDisabled,
            ]}
            onPress={handleStop}
            disabled={!isOperating}>
            <Text style={[styles.actionButtonText, !isOperating && styles.actionButtonTextDisabled]}>停止</Text>
          </TouchableOpacity>
        </View>
      </ScrollView>

      {/* Spec Selection Modal */}
      <Modal
        animationType="slide"
        transparent={true}
        visible={specModalVisible}
        onRequestClose={() => setSpecModalVisible(false)}
      >
        <View style={styles.modalOverlay}>
          <View style={styles.modalContent}>
            <Text style={styles.modalTitle}>选择规格</Text>
            {availableSpecs.length > 0 ? (
              availableSpecs.map((spec) => (
              <TouchableOpacity
                key={spec}
                style={[styles.specOption, selectedSpec === spec && styles.specOptionSelected]}
                onPress={() => {
                  setSelectedSpec(spec);
                  setSpecModalVisible(false);
                }}>
                <Text style={[styles.specOptionText, selectedSpec === spec && styles.specOptionTextSelected]}>
                  {spec}
                </Text>
              </TouchableOpacity>
              ))
            ) : (
              <View style={styles.specOption}>
                <Text style={styles.specOptionText}>暂无可用规格</Text>
              </View>
            )}
            <TouchableOpacity
              style={[styles.modalButton, styles.cancelButton, styles.specModalCancelButton]}
              onPress={() => setSpecModalVisible(false)}>
              <Text style={styles.cancelButtonText}>取消</Text>
            </TouchableOpacity>
          </View>
        </View>
      </Modal>

      {/* Config Modal */}
      <Modal
        animationType="slide"
        transparent={true}
        visible={modalVisible}
        onRequestClose={() => setModalVisible(false)}
      >
        <View style={styles.modalOverlay}>
          <View style={styles.modalContent}>
            <Text style={styles.modalTitle}>
              {activeConfigType === 'collection' ? '设置采集时间' : '设置系统时间'}
            </Text>

            {activeConfigType === 'collection' && (
              <View>
                <Text style={styles.inputLabel}>采集时间 (分钟)</Text>
                <TextInput
                  style={styles.modalInput}
                  keyboardType="numeric"
                  value={collectionTime}
                  onChangeText={setCollectionTime}
                  placeholder="请输入分钟数"
                />
              </View>
            )}

            {activeConfigType === 'system' && (
              <View>
                <Text style={styles.inputLabel}>系统时间 (YYYY-MM-DD HH:mm:ss)</Text>
                <TextInput
                  style={styles.modalInput}
                  value={systemTime}
                  onChangeText={setSystemTime}
                  placeholder="2025-12-20 12:00:00"
                />
              </View>
            )}

            <View style={styles.modalButtons}>
              <TouchableOpacity style={[styles.modalButton, styles.cancelButton]} onPress={() => setModalVisible(false)}>
                <Text style={styles.cancelButtonText}>取消</Text>
              </TouchableOpacity>
              <TouchableOpacity style={[styles.modalButton, styles.confirmButton]} onPress={handleConfigSubmit}>
                <Text style={styles.confirmButtonText}>确定</Text>
              </TouchableOpacity>
            </View>
          </View>
        </View>
      </Modal>
    </SafeAreaView>
  );
};

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#fff',
  },
  header: {
    minHeight: 56,
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 16,
    paddingBottom: 12,
    borderBottomWidth: 1,
    borderBottomColor: '#F2F3F5',
    backgroundColor: '#fff',
    zIndex: 10,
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
  contentContainer: {
    padding: 16,
  },
  infoCard: {
    backgroundColor: '#fff',
    borderRadius: 8,
    borderWidth: 1,
    borderColor: '#165DFF',
    padding: 20,
    marginBottom: 24,
    gap: 12,
  },
  infoRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    marginBottom: 12,
  },
  airtightnessRow: {
    alignItems: 'center',
  },
  label: {
    fontSize: 15,
    color: '#1D2129',
    minWidth: 80,
  },
  value: {
    fontSize: 15,
    fontWeight: '500',
    color: '#1D2129',
    flex: 1,
  },
  statusOnline: {
    color: '#00B42A',
  },
  detectButton: {
    backgroundColor: '#165DFF',
    paddingHorizontal: 16,
    paddingVertical: 6,
    borderRadius: 4,
    marginLeft: 12,
  },
  detectButtonDisabled: {
    backgroundColor: '#E5E6EB',
    opacity: 0.6,
  },
  detectButtonText: {
    color: '#fff',
    fontSize: 14,
    fontWeight: '500',
  },
  detectButtonTextDisabled: {
    color: '#86909C',
  },
  stopDetectButton: {
    backgroundColor: '#F53F3F',
  },
  detectionProgressContainer: {
    marginTop: 8,
    padding: 12,
    backgroundColor: '#F7F8FA',
    borderRadius: 6,
    borderWidth: 1,
    borderColor: '#E5E6EB',
  },
  detectionProgressLabel: {
    fontSize: 13,
    color: '#1D2129',
    marginBottom: 4,
  },
  detectionProgressValue: {
    fontSize: 14,
    color: '#1D2129',
    fontWeight: '500',
  },
  airtightnessQualified: {
    color: '#00B42A',
  },
  airtightnessUnqualified: {
    color: '#F53F3F',
  },
  batteryLow: {
    color: '#F53F3F',
  },
  operationStatusContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: 12,
    paddingHorizontal: 4,
  },
  operationStatusLabel: {
    fontSize: 15,
    color: '#1D2129',
    marginRight: 8,
  },
  operationStatusValue: {
    fontSize: 15,
    color: '#1D2129',
    fontWeight: '500',
  },
  operationProgressContainer: {
    marginBottom: 24,
    paddingHorizontal: 4,
  },
  progressBarContainer: {
    height: 8,
    backgroundColor: '#E5E6EB',
    borderRadius: 4,
    overflow: 'hidden',
    marginBottom: 8,
  },
  progressBar: {
    height: '100%',
    backgroundColor: '#165DFF',
    borderRadius: 4,
  },
  progressText: {
    fontSize: 13,
    color: '#86909C',
    textAlign: 'center',
  },
  divider: {
    height: 1,
    backgroundColor: '#F2F3F5',
    marginVertical: 16,
  },
  operationPanel: {
    backgroundColor: '#fff',
    borderRadius: 8,
    padding: 16,
    marginBottom: 24,
    borderWidth: 1,
    borderColor: '#E5E6EB',
  },
  settingRow: {
    flexDirection: 'row',
    alignItems: 'center',
    minHeight: 80,
  },
  panelDivider: {
    height: 1,
    backgroundColor: '#F2F3F5',
    marginVertical: 16,
  },
  settingLabel: {
    fontSize: 15,
    color: '#1D2129',
    minWidth: 80,
    marginRight: 12,
  },
  specContainer: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  specLabel: {
    fontSize: 15,
    color: '#1D2129',
    minWidth: 80,
    marginRight: 12,
  },
  spacer: {
    height: 24,
  },
  radioOptionMargin: {
    marginBottom: 20,
  },
  hidden: {
    opacity: 0,
  },
  dropdown: {
    width: 120,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    borderWidth: 1,
    borderColor: '#E5E6EB',
    borderRadius: 6,
    paddingHorizontal: 12,
    paddingVertical: 8,
    backgroundColor: '#fff',
  },
  dropdownText: {
    fontSize: 15,
    color: '#1D2129',
  },
  dropdownArrow: {
    fontSize: 12,
    color: '#86909C',
  },
  radioGroup: {
    flex: 1,
    flexDirection: 'column',
    justifyContent: 'center',
  },
  radioOption: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  radioOptionRow: {
    flexDirection: 'row',
    alignItems: 'center',
    flex: 1,
  },
  radioButton: {
    width: 20,
    height: 20,
    borderRadius: 10,
    borderWidth: 2,
    borderColor: '#E5E6EB',
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: 8,
  },
  radioSelected: {
    borderColor: '#165DFF',
  },
  radioInner: {
    width: 12,
    height: 12,
    borderRadius: 6,
    backgroundColor: '#165DFF',
  },
  radioLabel: {
    fontSize: 15,
    color: '#1D2129',
    marginRight: 12,
  },
  timesContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    marginLeft: 12,
  },
  timesLabel: {
    fontSize: 13,
    color: '#1D2129',
  },
  timesSelector: {
    flexDirection: 'row',
    alignItems: 'center',
    borderWidth: 1,
    borderColor: '#E5E6EB',
    borderRadius: 4,
  },
  timesButton: {
    width: 24,
    height: 24,
    alignItems: 'center',
    justifyContent: 'center',
    borderRightWidth: 1,
    borderRightColor: '#E5E6EB',
  },
  timesButtonText: {
    fontSize: 14,
    color: '#1D2129',
    fontWeight: '500',
  },
  timesValue: {
    minWidth: 32,
    textAlign: 'center',
    fontSize: 13,
    color: '#1D2129',
    paddingHorizontal: 4,
  },
  actionButtons: {
    flexDirection: 'row',
    marginTop: 8,
    marginBottom: 24,
  },
  actionButton: {
    flex: 1,
    height: 44,
    borderRadius: 6,
    alignItems: 'center',
    justifyContent: 'center',
  },
  actionButtonMargin: {
    marginRight: 16,
  },
  startButton: {
    backgroundColor: '#00B42A',
  },
  stopButton: {
    backgroundColor: '#C13232',
  },
  actionButtonText: {
    color: '#fff',
    fontSize: 16,
    fontWeight: '600',
  },
  actionButtonDisabled: {
    backgroundColor: '#E5E6EB',
    opacity: 0.6,
  },
  actionButtonTextDisabled: {
    color: '#86909C',
  },
  disabled: {
    opacity: 0.5,
  },
  disabledText: {
    color: '#86909C',
  },
  radioDisabled: {
    borderColor: '#E5E6EB',
    opacity: 0.5,
  },
  specOption: {
    padding: 16,
    borderBottomWidth: 1,
    borderBottomColor: '#F2F3F5',
  },
  specOptionSelected: {
    backgroundColor: '#E8F3FF',
  },
  specOptionText: {
    fontSize: 16,
    color: '#1D2129',
  },
  specOptionTextSelected: {
    color: '#165DFF',
    fontWeight: '600',
  },
  specModalCancelButton: {
    marginTop: 16,
  },
  modalOverlay: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.5)',
    justifyContent: 'center',
    alignItems: 'center',
  },
  modalContent: {
    width: '80%',
    backgroundColor: '#fff',
    borderRadius: 12,
    padding: 24,
    elevation: 5,
  },
  modalTitle: {
    fontSize: 18,
    fontWeight: '600',
    color: '#1D2129',
    marginBottom: 20,
    textAlign: 'center',
  },
  inputLabel: {
    fontSize: 14,
    color: '#86909C',
    marginBottom: 8,
  },
  modalInput: {
    height: 44,
    borderWidth: 1,
    borderColor: '#E5E6EB',
    borderRadius: 6,
    paddingHorizontal: 12,
    fontSize: 15,
    color: '#1D2129',
    marginBottom: 24,
  },
  modalButtons: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    gap: 12,
  },
  modalButton: {
    flex: 1,
    height: 40,
    borderRadius: 6,
    alignItems: 'center',
    justifyContent: 'center',
  },
  cancelButton: {
    backgroundColor: '#F2F3F5',
  },
  confirmButton: {
    backgroundColor: '#165DFF',
  },
  cancelButtonText: {
    color: '#86909C',
    fontSize: 15,
    fontWeight: '500',
  },
  confirmButtonText: {
    color: '#fff',
    fontSize: 15,
    fontWeight: '500',
  },
});

export default DeviceDetailScreen;

