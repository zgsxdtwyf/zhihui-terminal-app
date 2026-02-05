import React, {useState, useEffect} from 'react';
import {
  View,
  Text,
  StyleSheet,
  TouchableOpacity,
  SafeAreaView,
  ScrollView,
  Alert,
  Modal,
  Platform,
} from 'react-native';
import {useNavigation, useRoute} from '@react-navigation/native';
import {useSafeAreaInsets} from 'react-native-safe-area-context';
import {ApparatusConsumingItem, DeviceConfigSetting} from '../../services/TerminalService';
import {TaskService} from '../../services/TaskService';

// 条件导入日期选择器
let DateTimePicker: any = null;
try {
  DateTimePicker = require('@react-native-community/datetimepicker').default;
} catch (e) {
  console.warn('DateTimePicker not available');
}

const TaskSettingsScreen = () => {
  const navigation = useNavigation();
  const route = useRoute<any>();
  const insets = useSafeAreaInsets();
  
  // 获取路由参数中的设备列表
  const {deviceCodes = [], deviceDataList = []} = route.params || {};

  // 从第一个选中的设备中获取配置，用于初始化选项
  // 实际上可能需要考虑所有选中设备的配置是否一致，这里简化为取第一个
  const firstDevice = deviceDataList[0] as ApparatusConsumingItem | undefined;
  
  const [intervalOptions, setIntervalOptions] = useState<{label: string; value: string}[]>([]);
  const [countOptions, setCountOptions] = useState<{label: string; value: string}[]>([]);
  
  const [taskTime, setTaskTime] = useState<Date | null>(null);
  const [showTimePicker, setShowTimePicker] = useState(false);
  const [tempDate, setTempDate] = useState<Date>(new Date());
  const [pickerMode, setPickerMode] = useState<'date' | 'time'>('date');
  
  const [interval, setInterval] = useState<{label: string; value: string} | null>(null);
  const [showIntervalPicker, setShowIntervalPicker] = useState(false);
  
  const [count, setCount] = useState<{label: string; value: string} | null>(null);
  const [showCountPicker, setShowCountPicker] = useState(false);

  useEffect(() => {
    // 解析配置
    if (firstDevice?.configSetting) {
      try {
        const config = JSON.parse(firstDevice.configSetting) as DeviceConfigSetting;
        
        // 解析间隔时间
        if (config.intervalHoursList && Array.isArray(config.intervalHoursList)) {
          const opts = config.intervalHoursList.map(h => ({
            label: `${h}h`,
            value: `${h}h`
          }));
          setIntervalOptions(opts);
          if (opts.length > 0) {
            setInterval(opts[0]);
          }
        } else {
          // 默认值
          const defaultOpts = [
            {label: '2h', value: '2h'},
            {label: '4h', value: '4h'},
            {label: '8h', value: '8h'},
            {label: '12h', value: '12h'},
            {label: '24h', value: '24h'},
          ];
          setIntervalOptions(defaultOpts);
          setInterval(defaultOpts[0]);
        }

        // 解析执行次数
        if (config.executionCountList && Array.isArray(config.executionCountList)) {
          const opts = config.executionCountList.map(c => ({
            label: c === -1 ? '无限循环' : `${c}次`,
            value: String(c)
          }));
          setCountOptions(opts);
          if (opts.length > 0) {
            setCount(opts[0]);
          }
        } else {
           // 默认值
           const defaultOpts = [
            {label: '1次', value: '1'},
            {label: '2次', value: '2'},
            {label: '3次', value: '3'},
            {label: '5次', value: '5'},
            {label: '无限循环', value: '-1'},
          ];
          setCountOptions(defaultOpts);
          setCount(defaultOpts[0]);
        }

      } catch (e) {
        console.warn('解析设备配置失败:', e);
        // 使用默认值
        useDefaultOptions();
      }
    } else {
      useDefaultOptions();
    }
  }, [firstDevice]);

  const useDefaultOptions = () => {
    const defaultIntervals = [
      {label: '2h', value: '2h'},
      {label: '4h', value: '4h'},
      {label: '8h', value: '8h'},
      {label: '12h', value: '12h'},
      {label: '24h', value: '24h'},
    ];
    setIntervalOptions(defaultIntervals);
    setInterval(defaultIntervals[0]);

    const defaultCounts = [
      {label: '1次', value: '1'},
      {label: '2次', value: '2'},
      {label: '3次', value: '3'},
      {label: '5次', value: '5'},
      {label: '无限循环', value: '-1'},
    ];
    setCountOptions(defaultCounts);
    setCount(defaultCounts[0]);
  };

  // 格式化日期显示
  const formatTimeDisplay = (date: Date | null) => {
    if (!date) return '请选择时间';
    const year = date.getFullYear();
    const month = String(date.getMonth() + 1).padStart(2, '0');
    const day = String(date.getDate()).padStart(2, '0');
    const hours = String(date.getHours()).padStart(2, '0');
    const minutes = String(date.getMinutes()).padStart(2, '0');
    return `${year}-${month}-${day} ${hours}:${minutes}`;
  };

  const handleTimeChange = (event: any, selectedDate?: Date) => {
    if (Platform.OS === 'android') {
      setShowTimePicker(false);
      
      // event.type === 'set' 表示用户点击了确定
      if (event.type === 'set' && selectedDate) {
        setTempDate(selectedDate);
        
        if (pickerMode === 'date') {
          // 如果刚刚选择了日期，接着选择时间
          setPickerMode('time');
          setTimeout(() => {
            setShowTimePicker(true);
          }, 100);
        } else {
          // 如果刚刚选择了时间，完成设置
          setTaskTime(selectedDate);
        }
      }
    } else {
      if (selectedDate) {
        setTempDate(selectedDate);
      }
    }
  };

  const handleConfirmTime = () => {
    setTaskTime(tempDate);
    setShowTimePicker(false);
  };

  const handleSetTask = async () => {
    if (!taskTime) {
      Alert.alert('提示', '请选择任务时间');
      return;
    }
    
    if (!interval) {
      Alert.alert('提示', '请选择间隔时间');
      return;
    }

    if (!count) {
      Alert.alert('提示', '请选择执行次数');
      return;
    }

    try {
      // 提取间隔小时数 (例如 "2h" -> 2)
      const intervalHours = parseInt(interval.value.replace('h', ''), 10);
      
      // 提取执行次数 (-1 表示无限循环，其他为具体次数)
      const executionCount = parseInt(count.value, 10);

      // 格式化开始时间 (YYYY-MM-DD HH:mm:ss)
      const formatDate = (date: Date): string => {
        const year = date.getFullYear();
        const month = String(date.getMonth() + 1).padStart(2, '0');
        const day = String(date.getDate()).padStart(2, '0');
        const hours = String(date.getHours()).padStart(2, '0');
        const minutes = String(date.getMinutes()).padStart(2, '0');
        const seconds = String(date.getSeconds()).padStart(2, '0');
        return `${year}-${month}-${day} ${hours}:${minutes}:${seconds}`;
      };

      const params = {
        apparatusFactoryCodes: deviceCodes,
        startTime: formatDate(taskTime),
        intervalHours,
        executionCount,
      };

      console.log('📤 [任务设置] 下发任务参数:', params);

      const response = await TaskService.batchCreateTask(params);

      if (response.code === 200) {
        Alert.alert('成功', '定时任务设置成功', [
          {
            text: '确定',
            onPress: () => navigation.goBack(),
          },
        ]);
      } else {
        Alert.alert('错误', response.msg || '任务设置失败');
      }
    } catch (error: any) {
      console.error('❌ [任务设置] 下发失败:', error);
      Alert.alert('错误', error.message || '网络请求失败');
    }
  };

  return (
    <SafeAreaView style={styles.container}>
      {/* Header */}
      <View style={[styles.header, {paddingTop: insets.top}]}>
        <TouchableOpacity
          onPress={() => navigation.goBack()}
          style={styles.backButton}
          activeOpacity={0.7}>
          <Text style={styles.backButtonText}>{'\u2190'}</Text>
        </TouchableOpacity>
        <Text style={styles.headerTitle}>任务设置</Text>
      </View>

      <ScrollView style={styles.content}>
        <View style={styles.card}>
          <View style={[styles.row, {alignItems: 'flex-start', minHeight: undefined, paddingVertical: 12}]}>
            <Text style={[styles.label, {marginTop: 0}]}>已选设备编号：</Text>
            <View style={{flex: 1}}>
              {deviceCodes.map((code, index) => (
                <Text key={index} style={[styles.value, {marginBottom: 4}]}>
                  {code}
                </Text>
              ))}
            </View>
          </View>

          <View style={styles.row}>
            <Text style={styles.label}>任务时间：</Text>
            <TouchableOpacity 
              style={styles.pickerButton}
              onPress={() => {
                setTempDate(taskTime || new Date());
                if (Platform.OS === 'android') {
                  setPickerMode('date');
                }
                setShowTimePicker(true);
              }}>
              <Text style={[styles.pickerText, !taskTime && styles.placeholderText]}>
                {formatTimeDisplay(taskTime)}
              </Text>
            </TouchableOpacity>
          </View>

          <View style={styles.row}>
            <Text style={styles.label}>间隔时间：</Text>
            <TouchableOpacity 
              style={styles.pickerButton}
              onPress={() => setShowIntervalPicker(true)}>
              <Text style={styles.pickerText}>{interval?.label || '请选择'}</Text>
              <Text style={styles.arrowIcon}>▼</Text>
            </TouchableOpacity>
          </View>

          <View style={styles.row}>
            <Text style={styles.label}>执行次数：</Text>
            <TouchableOpacity 
              style={styles.pickerButton}
              onPress={() => setShowCountPicker(true)}>
              <Text style={styles.pickerText}>{count?.label || '请选择'}</Text>
              <Text style={styles.arrowIcon}>▼</Text>
            </TouchableOpacity>
          </View>
        </View>

        <View style={styles.footer}>
          <TouchableOpacity style={styles.confirmButton} onPress={handleSetTask}>
            <Text style={styles.buttonText}>设置</Text>
          </TouchableOpacity>
          <TouchableOpacity style={styles.cancelButton} onPress={() => navigation.goBack()}>
            <Text style={styles.buttonText}>取消</Text>
          </TouchableOpacity>
        </View>
      </ScrollView>

      {/* Interval Picker Modal */}
      <Modal
        visible={showIntervalPicker}
        transparent={true}
        animationType="fade"
        onRequestClose={() => setShowIntervalPicker(false)}>
        <TouchableOpacity
          style={styles.modalOverlay}
          activeOpacity={1}
          onPress={() => setShowIntervalPicker(false)}>
          <View style={styles.modalContent}>
            <Text style={styles.modalTitle}>选择间隔时间</Text>
            {intervalOptions.map((item) => (
              <TouchableOpacity
                key={item.value}
                style={styles.modalItem}
                onPress={() => {
                  setInterval(item);
                  setShowIntervalPicker(false);
                }}>
                <Text style={[
                  styles.modalItemText, 
                  interval?.value === item.value && styles.modalItemTextSelected
                ]}>
                  {item.label}
                </Text>
                {interval?.value === item.value && (
                  <Text style={styles.modalCheck}>✓</Text>
                )}
              </TouchableOpacity>
            ))}
          </View>
        </TouchableOpacity>
      </Modal>

      {/* Count Picker Modal */}
      <Modal
        visible={showCountPicker}
        transparent={true}
        animationType="fade"
        onRequestClose={() => setShowCountPicker(false)}>
        <TouchableOpacity
          style={styles.modalOverlay}
          activeOpacity={1}
          onPress={() => setShowCountPicker(false)}>
          <View style={styles.modalContent}>
            <Text style={styles.modalTitle}>选择执行次数</Text>
            {countOptions.map((item) => (
              <TouchableOpacity
                key={item.value}
                style={styles.modalItem}
                onPress={() => {
                  setCount(item);
                  setShowCountPicker(false);
                }}>
                <Text style={[
                  styles.modalItemText, 
                  count?.value === item.value && styles.modalItemTextSelected
                ]}>
                  {item.label}
                </Text>
                {count?.value === item.value && (
                  <Text style={styles.modalCheck}>✓</Text>
                )}
              </TouchableOpacity>
            ))}
          </View>
        </TouchableOpacity>
      </Modal>

      {/* Date Picker Modal (iOS & Android implementation wrapper) */}
      {DateTimePicker && showTimePicker && (
        Platform.OS === 'ios' ? (
          <Modal
            visible={showTimePicker}
            transparent={true}
            animationType="slide">
            <View style={styles.datePickerModal}>
              <View style={styles.datePickerContainer}>
                <View style={styles.datePickerHeader}>
                  <TouchableOpacity onPress={() => setShowTimePicker(false)}>
                    <Text style={styles.datePickerCancel}>取消</Text>
                  </TouchableOpacity>
                  <Text style={styles.datePickerTitle}>选择任务时间</Text>
                  <TouchableOpacity onPress={handleConfirmTime}>
                    <Text style={styles.datePickerConfirm}>确定</Text>
                  </TouchableOpacity>
                </View>
                <DateTimePicker
                  value={tempDate}
                  mode="datetime"
                  display="spinner"
                  onChange={handleTimeChange}
                />
              </View>
            </View>
          </Modal>
        ) : (
          <DateTimePicker
            value={tempDate}
            mode={pickerMode}
            display="default"
            onChange={handleTimeChange}
          />
        )
      )}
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
    backgroundColor: '#fff',
    borderBottomWidth: 1,
    borderBottomColor: '#F2F3F5',
  },
  headerTitle: {
    fontSize: 17,
    fontWeight: '500',
    color: '#1D2129',
  },
  backButton: {
    paddingRight: 16,
    minWidth: 40,
    minHeight: 40,
    justifyContent: 'center',
    alignItems: 'flex-start',
  },
  backButtonText: {
    fontSize: 24,
    color: '#1D2129',
    lineHeight: 24,
    includeFontPadding: false,
  },
  content: {
    flex: 1,
    padding: 16,
  },
  card: {
    backgroundColor: '#fff',
    borderRadius: 8,
    borderWidth: 1,
    borderColor: '#3B82F6',
    padding: 20,
    marginBottom: 40,
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: 20,
    minHeight: 40,
  },
  label: {
    fontSize: 16,
    color: '#1D2129',
    width: 110,
  },
  value: {
    fontSize: 16,
    color: '#1D2129',
    flex: 1,
    lineHeight: 24,
  },
  pickerButton: {
    flex: 1,
    height: 40,
    borderWidth: 1,
    borderColor: '#C9CDD4',
    borderRadius: 4,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 12,
  },
  pickerText: {
    fontSize: 16,
    color: '#1D2129',
  },
  placeholderText: {
    color: '#86909C',
  },
  arrowIcon: {
    fontSize: 12,
    color: '#86909C',
  },
  footer: {
    flexDirection: 'row',
    justifyContent: 'space-around',
    paddingHorizontal: 20,
  },
  confirmButton: {
    width: 120,
    height: 44,
    backgroundColor: '#386e2b', // Greenish
    borderRadius: 4,
    alignItems: 'center',
    justifyContent: 'center',
  },
  cancelButton: {
    width: 120,
    height: 44,
    backgroundColor: '#C93535', // Reddish
    borderRadius: 4,
    alignItems: 'center',
    justifyContent: 'center',
  },
  buttonText: {
    color: '#fff',
    fontSize: 16,
    fontWeight: '500',
  },
  // Modal Styles
  modalOverlay: {
    flex: 1,
    backgroundColor: 'rgba(0, 0, 0, 0.5)',
    justifyContent: 'center',
    alignItems: 'center',
  },
  modalContent: {
    width: '80%',
    backgroundColor: '#fff',
    borderRadius: 8,
    padding: 16,
    maxHeight: '60%',
  },
  modalTitle: {
    fontSize: 16,
    fontWeight: '600',
    color: '#1D2129',
    marginBottom: 16,
    textAlign: 'center',
  },
  modalItem: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingVertical: 12,
    borderBottomWidth: 1,
    borderBottomColor: '#F2F3F5',
  },
  modalItemText: {
    fontSize: 15,
    color: '#1D2129',
  },
  modalItemTextSelected: {
    color: '#165DFF',
    fontWeight: '500',
  },
  modalCheck: {
    color: '#165DFF',
    fontSize: 16,
  },
  // Date Picker Modal
  datePickerModal: {
    flex: 1,
    justifyContent: 'flex-end',
    backgroundColor: 'rgba(0, 0, 0, 0.5)',
  },
  datePickerContainer: {
    backgroundColor: '#fff',
    borderTopLeftRadius: 16,
    borderTopRightRadius: 16,
    paddingBottom: 20,
  },
  datePickerHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingHorizontal: 16,
    paddingVertical: 12,
    borderBottomWidth: 1,
    borderBottomColor: '#F2F3F5',
  },
  datePickerCancel: {
    fontSize: 16,
    color: '#86909C',
  },
  datePickerTitle: {
    fontSize: 16,
    fontWeight: '600',
    color: '#1D2129',
  },
  datePickerConfirm: {
    fontSize: 16,
    color: '#165DFF',
    fontWeight: '500',
  },
});

export default TaskSettingsScreen;
