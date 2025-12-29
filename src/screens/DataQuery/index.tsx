import React, {useState, useEffect, useCallback} from 'react';
import {
  View,
  Text,
  StyleSheet,
  TextInput,
  TouchableOpacity,
  SafeAreaView,
  FlatList,
  ActivityIndicator,
  Alert,
  RefreshControl,
  Modal,
  Platform,
} from 'react-native';
import {useSafeAreaInsets} from 'react-native-safe-area-context';
import {useNavigation, useRoute, useFocusEffect} from '@react-navigation/native';
import {DataService, CollectionRecordItem} from '../../services/DataService';
import {TerminalService} from '../../services/TerminalService';

// 条件导入日期选择器
let DateTimePicker: any = null;
try {
  DateTimePicker = require('@react-native-community/datetimepicker').default;
} catch (e) {
  console.warn('DateTimePicker not available, please install @react-native-community/datetimepicker');
}

const DataScreen = () => {
  const insets = useSafeAreaInsets();
  const navigation = useNavigation<any>();
  const route = useRoute<any>();
  const [data, setData] = useState<CollectionRecordItem[]>([]);
  const [loading, setLoading] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  const [pageNum, setPageNum] = useState(1);
  const [pageSize] = useState(10);
  const [total, setTotal] = useState(0);
  const [selectedTerminal, setSelectedTerminal] = useState<string>('');
  const [terminalList, setTerminalList] = useState<Array<{id: string; code: string; name: string}>>([]);
  const [showTerminalModal, setShowTerminalModal] = useState(false);
  const [isTerminalManuallyChanged, setIsTerminalManuallyChanged] = useState(false);
  const [dateMonth] = useState('');
  const [dateDay] = useState('');
  const [startDate, setStartDate] = useState<Date | null>(null);
  const [endDate, setEndDate] = useState<Date | null>(null);
  const [showStartDatePicker, setShowStartDatePicker] = useState(false);
  const [showEndDatePicker, setShowEndDatePicker] = useState(false);
  const [tempStartDate, setTempStartDate] = useState<Date>(new Date());
  const [tempEndDate, setTempEndDate] = useState<Date>(new Date());

  // 获取终端列表
  const fetchTerminalList = useCallback(async () => {
    try {
      const response = await TerminalService.getTerminalList({pageNum: 1, pageSize: 1000});
      if (response.code === 200 && response.rows) {
        const terminals = [
          {id: 'all', code: '全部', name: '全部'},
          ...response.rows.map((item: any) => ({
            id: item.id || item.apparatusFactoryCode || '',
            code: item.apparatusFactoryCode || item.apparatusCode || '',
            name: item.apparatusName || item.apparatusCode || '',
          })),
        ];
        
        // 如果路由参数中有 apparatusFactoryCode，且不在列表中，则添加
        const routeParams = route.params || {};
        if (routeParams.apparatusFactoryCode) {
          const exists = terminals.find(t => t.code === routeParams.apparatusFactoryCode);
          if (!exists) {
            terminals.push({
              id: routeParams.apparatusFactoryCode,
              code: routeParams.apparatusFactoryCode,
              name: routeParams.apparatusFactoryCode,
            });
          }
        }
        
        setTerminalList(terminals);
        
        // 如果路由参数中有 apparatusFactoryCode，设置选中项
        if (routeParams.apparatusFactoryCode) {
          setSelectedTerminal(routeParams.apparatusFactoryCode);
        }
      }
    } catch (error) {
      console.error('Fetch terminal list error:', error);
    }
  }, [route.params]);

  const fetchData = useCallback(async (isRefresh = false) => {
    try {
      if (isRefresh) {
        setRefreshing(true);
      } else {
        setLoading(true);
      }

      const params: any = {
        pageNum,
        pageSize,
      };

      // 终端筛选逻辑
      const routeParams = route.params || {};
      const trimmedTerminal = selectedTerminal.trim();
      
      // 如果用户手动输入了终端号（不为空），使用输入的终端号
      if (trimmedTerminal !== '') {
        params.apparatusFactoryCode = trimmedTerminal;
      } else if (!isTerminalManuallyChanged && routeParams.apparatusFactoryCode) {
        // 如果用户没有手动修改输入框，且从个人设备页面跳转过来，使用路由参数
        params.apparatusFactoryCode = routeParams.apparatusFactoryCode;
      }
      // 如果用户手动清空了输入框（trimmedTerminal === '' 且 isTerminalManuallyChanged === true），
      // 不传递 apparatusFactoryCode，查询所有终端
      
      console.log('🔍 [终端筛选] 筛选逻辑:', {
        selectedTerminal,
        trimmedTerminal,
        isTerminalManuallyChanged,
        routeApparatusFactoryCode: routeParams.apparatusFactoryCode,
        finalApparatusFactoryCode: params.apparatusFactoryCode,
        willQueryAll: !params.apparatusFactoryCode,
      });

      // 日期筛选：优先使用日历选择的日期范围
      // 接口需要 beginCollectStartTime 和 endCollectStartTime 格式：YYYY-MM-DD HH:mm:ss
      if (startDate && endDate) {
        // 使用日历选择的日期范围
        const formatDate = (date: Date): string => {
          const year = date.getFullYear();
          const month = String(date.getMonth() + 1).padStart(2, '0');
          const day = String(date.getDate()).padStart(2, '0');
          return `${year}-${month}-${day}`;
        };
        params.beginCollectStartTime = `${formatDate(startDate)} 00:00:00`;
        params.endCollectStartTime = `${formatDate(endDate)} 23:59:59`;
      } else if (dateMonth) {
        // 兼容旧的日期输入方式
        if (dateDay) {
          // 查询指定日期，从 00:00:00 到 23:59:59
          const dateStr = `${dateMonth}-${dateDay.padStart(2, '0')}`;
          params.beginCollectStartTime = `${dateStr} 00:00:00`;
          params.endCollectStartTime = `${dateStr} 23:59:59`;
        } else {
          // 查询整个月份，从月初 00:00:00 到月末 23:59:59
          const [year, month] = dateMonth.split('-');
          const lastDay = new Date(parseInt(year, 10), parseInt(month, 10), 0).getDate();
          params.beginCollectStartTime = `${dateMonth}-01 00:00:00`;
          params.endCollectStartTime = `${dateMonth}-${lastDay.toString().padStart(2, '0')} 23:59:59`;
        }
      }

      console.log('📤 [数据查询] 调用接口，参数:', JSON.stringify(params, null, 2));

      const response = await DataService.queryCollectionRecords(params);

      console.log('📥 [数据查询] 接口返回:', JSON.stringify(response, null, 2));
      console.log('📥 [数据查询] 返回数据示例（第一条）:', response.rows?.[0] ? JSON.stringify(response.rows[0], null, 2) : '无数据');

      if (response.code === 200) {
        setData(response.rows || []);
        setTotal(response.total || 0);
      } else {
        Alert.alert('错误', response.msg || '获取数据失败');
      }
    } catch (error: any) {
      console.error('❌ [数据查询] 获取数据失败:', error);
      Alert.alert('错误', error.message || '网络请求失败');
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, [pageNum, pageSize, selectedTerminal, dateMonth, dateDay, startDate, endDate, route.params, isTerminalManuallyChanged]);

  useEffect(() => {
    fetchTerminalList();
  }, [fetchTerminalList]);

  // 当路由参数变化时，更新输入的终端号（仅在首次加载时）
  useEffect(() => {
    const routeParams = route.params || {};
    if (routeParams.apparatusFactoryCode && !isTerminalManuallyChanged) {
      setSelectedTerminal(routeParams.apparatusFactoryCode);
    }
  }, [route.params, isTerminalManuallyChanged]);

  const handleSearch = () => {
    setPageNum(1);
    fetchData();
  };

  const handleRefresh = useCallback(() => {
    fetchData(true);
  }, [fetchData]);

  // 页面获得焦点时自动刷新
  useFocusEffect(
    useCallback(() => {
      // 先确保路由参数已经设置到 selectedTerminal
      const routeParams = route.params || {};
      if (routeParams.apparatusFactoryCode && !isTerminalManuallyChanged) {
        // 先设置终端号
        setSelectedTerminal(routeParams.apparatusFactoryCode);
        // 延迟刷新，确保状态已更新
        const timer = setTimeout(() => {
          handleRefresh();
        }, 100);
        return () => clearTimeout(timer);
      } else {
        // 如果没有路由参数，直接刷新
        handleRefresh();
      }
    }, [handleRefresh, route.params, isTerminalManuallyChanged])
  );

  // 格式化日期时间：将 "2025-12-05 12:08:00" 转换为 "2025/12/5 12:08"
  const formatDateTime = (dateTimeStr: string): string => {
    if (!dateTimeStr) return '-';
    try {
      // 处理格式：2025-12-05 12:08:00 或 2025-12-05 12:08
      const [datePart, timePart] = dateTimeStr.split(' ');
      if (!datePart) return '-';
      
      const [year, month, day] = datePart.split('-');
      if (!year || !month || !day) return dateTimeStr;
      
      // 移除前导零
      const dayNum = parseInt(day, 10);
      const timeStr = timePart ? timePart.substring(0, 5) : ''; // 只取 HH:mm
      
      return `${year}/${month}/${dayNum}${timeStr ? ' ' + timeStr : ''}`;
    } catch (e) {
      return dateTimeStr;
    }
  };

  const handlePrint = (item: CollectionRecordItem) => {
    console.log('🖨️ [打印] 打印记录:', item);
    // 跳转到打印页面，传递记录ID
    navigation.navigate('Print', {
      recordId: item.id,
    });
  };

  // 格式化日期显示
  const formatDateDisplay = (date: Date | null): string => {
    if (!date) return '选择日期';
    const year = date.getFullYear();
    const month = String(date.getMonth() + 1).padStart(2, '0');
    const day = String(date.getDate()).padStart(2, '0');
    return `${year}-${month}-${day}`;
  };

  // 处理开始日期选择
  const handleStartDateChange = (event: any, selectedDate?: Date) => {
    if (Platform.OS === 'android') {
      setShowStartDatePicker(false);
    }
    if (selectedDate) {
      setTempStartDate(selectedDate);
      if (Platform.OS === 'ios') {
        setStartDate(selectedDate);
      } else {
        setStartDate(selectedDate);
      }
    }
  };

  // 处理结束日期选择
  const handleEndDateChange = (event: any, selectedDate?: Date) => {
    if (Platform.OS === 'android') {
      setShowEndDatePicker(false);
    }
    if (selectedDate) {
      setTempEndDate(selectedDate);
      if (Platform.OS === 'ios') {
        setEndDate(selectedDate);
      } else {
        setEndDate(selectedDate);
      }
    }
  };

  // 确认日期选择（iOS）
  const handleConfirmDate = (type: 'start' | 'end') => {
    if (type === 'start') {
      setStartDate(tempStartDate);
      setShowStartDatePicker(false);
    } else {
      setEndDate(tempEndDate);
      setShowEndDatePicker(false);
    }
  };

  const renderItem = ({item, index}: {item: CollectionRecordItem; index: number}) => {
    // 解析 collectData 获取气袋容量和采样流量
    let gasBagCapacity = '-';
    let samplingFlow = '-';
    
    if (item.collectData) {
      try {
        const collectDataObj = JSON.parse(item.collectData);
        // 气袋容量可能来自 specifications 字段
        gasBagCapacity = collectDataObj.specifications || collectDataObj.gasBagCapacity || '-';
        // 采样流量可能来自 traffic 字段
        samplingFlow = collectDataObj.traffic || collectDataObj.samplingFlow || '-';
      } catch (e) {
        console.warn('解析 collectData 失败:', e);
      }
    }

    // 设备编号
    const deviceId = item.apparatusFactoryCode || '-';
    // 记录编号
    const recordId = item.sessionId || item.id || '-';
    // 采气时间
    const collectionTime = formatDateTime(item.collectEndTime || item.collectStartTime || '');

    return (
      <View
        style={[
          styles.row,
          {backgroundColor: index % 2 === 0 ? '#F9FAFB' : '#F2F3F5'},
        ]}>
        <View style={[styles.cell, styles.col1]}>
          <Text style={styles.cellText}>{deviceId}</Text>
        </View>
        <View style={[styles.cell, styles.col2]}>
          <Text style={styles.cellText}>{recordId}</Text>
        </View>
        <View style={[styles.cell, styles.col3]}>
          <Text style={styles.cellText}>{gasBagCapacity}</Text>
        </View>
        <View style={[styles.cell, styles.col4]}>
          <Text style={styles.cellText}>{samplingFlow}</Text>
        </View>
        <View style={[styles.cell, styles.col5]}>
          <Text style={styles.cellText}>{collectionTime}</Text>
        </View>
        <View style={[styles.cell, styles.col6, styles.actionContainer, {borderRightWidth: 0}]}>
          <TouchableOpacity
            onPress={() => handlePrint(item)}>
            <Text style={styles.printButtonText}>打印</Text>
          </TouchableOpacity>
        </View>
      </View>
    );
  };

  return (
    <SafeAreaView style={styles.container}>
      {/* Header */}
      <View style={[styles.header, {paddingTop: insets.top}]}>
        <Text style={styles.headerTitle}>智慧终端:数据查询</Text>
      </View>

      {/* Filters */}
      <View style={styles.filterContainer}>
        <View style={styles.filterRow}>
          <Text style={styles.label}>终端:</Text>
          <TextInput
            style={styles.terminalInput}
            placeholder="请输入终端号（留空查询全部）"
            placeholderTextColor="#86909C"
            value={selectedTerminal}
            onChangeText={(text) => {
              setSelectedTerminal(text);
              setIsTerminalManuallyChanged(true);
            }}
          />
        </View>
        <View style={styles.filterRow}>
          <Text style={styles.label}>日期:</Text>
          <View style={styles.dateRangeContainer}>
            <TouchableOpacity
              style={styles.dateButton}
              onPress={() => setShowStartDatePicker(true)}>
              <Text style={styles.dateButtonText}>{formatDateDisplay(startDate)}</Text>
            </TouchableOpacity>
            <Text style={styles.dateRangeSeparator}>至</Text>
            <TouchableOpacity
              style={styles.dateButton}
              onPress={() => setShowEndDatePicker(true)}>
              <Text style={styles.dateButtonText}>{formatDateDisplay(endDate)}</Text>
            </TouchableOpacity>
          </View>
          <TouchableOpacity
            style={styles.queryButton}
            onPress={handleSearch}
            disabled={loading}>
            <Text style={styles.queryButtonText}>查询</Text>
          </TouchableOpacity>
        </View>
      </View>

      {/* Terminal Selection Modal */}
      <Modal
        visible={showTerminalModal}
        transparent={true}
        animationType="fade"
        onRequestClose={() => setShowTerminalModal(false)}>
        <TouchableOpacity
          style={styles.modalOverlay}
          activeOpacity={1}
          onPress={() => setShowTerminalModal(false)}>
          <View style={styles.modalContent}>
            <Text style={styles.modalTitle}>选择终端</Text>
            <FlatList
              data={terminalList}
              keyExtractor={item => item.id}
              renderItem={({item}) => (
                <TouchableOpacity
                  style={styles.modalItem}
                  onPress={() => {
                    setSelectedTerminal(item.code === '全部' ? '全部' : item.code);
                    setShowTerminalModal(false);
                  }}>
                  <Text style={styles.modalItemText}>{item.name}</Text>
                  {selectedTerminal === item.code && (
                    <Text style={styles.modalItemCheck}>✓</Text>
                  )}
                </TouchableOpacity>
              )}
            />
          </View>
        </TouchableOpacity>
      </Modal>

      {/* Start Date Picker */}
      {DateTimePicker && (
        Platform.OS === 'ios' ? (
          <Modal
            visible={showStartDatePicker}
            transparent={true}
            animationType="slide"
            onRequestClose={() => setShowStartDatePicker(false)}>
            <View style={styles.datePickerModal}>
              <View style={styles.datePickerContainer}>
                <View style={styles.datePickerHeader}>
                  <TouchableOpacity onPress={() => setShowStartDatePicker(false)}>
                    <Text style={styles.datePickerCancel}>取消</Text>
                  </TouchableOpacity>
                  <Text style={styles.datePickerTitle}>选择开始日期</Text>
                  <TouchableOpacity onPress={() => handleConfirmDate('start')}>
                    <Text style={styles.datePickerConfirm}>确定</Text>
                  </TouchableOpacity>
                </View>
                <DateTimePicker
                  value={tempStartDate}
                  mode="date"
                  display="spinner"
                  onChange={handleStartDateChange}
                  maximumDate={endDate || undefined}
                />
              </View>
            </View>
          </Modal>
        ) : (
          showStartDatePicker && (
            <DateTimePicker
              value={tempStartDate}
              mode="date"
              display="default"
              onChange={handleStartDateChange}
              maximumDate={endDate || undefined}
            />
          )
        )
      )}

      {/* End Date Picker */}
      {DateTimePicker && (
        Platform.OS === 'ios' ? (
          <Modal
            visible={showEndDatePicker}
            transparent={true}
            animationType="slide"
            onRequestClose={() => setShowEndDatePicker(false)}>
            <View style={styles.datePickerModal}>
              <View style={styles.datePickerContainer}>
                <View style={styles.datePickerHeader}>
                  <TouchableOpacity onPress={() => setShowEndDatePicker(false)}>
                    <Text style={styles.datePickerCancel}>取消</Text>
                  </TouchableOpacity>
                  <Text style={styles.datePickerTitle}>选择结束日期</Text>
                  <TouchableOpacity onPress={() => handleConfirmDate('end')}>
                    <Text style={styles.datePickerConfirm}>确定</Text>
                  </TouchableOpacity>
                </View>
                <DateTimePicker
                  value={tempEndDate}
                  mode="date"
                  display="spinner"
                  onChange={handleEndDateChange}
                  minimumDate={startDate || undefined}
                />
              </View>
            </View>
          </Modal>
        ) : (
          showEndDatePicker && (
            <DateTimePicker
              value={tempEndDate}
              mode="date"
              display="default"
              onChange={handleEndDateChange}
              minimumDate={startDate || undefined}
            />
          )
        )
      )}

      {/* Table Header */}
      <View style={styles.tableHeader}>
        <View style={[styles.headerCell, styles.col1]}>
          <Text style={styles.headerCellText} numberOfLines={2}>设备编号</Text>
        </View>
        <View style={[styles.headerCell, styles.col2]}>
          <Text style={styles.headerCellText} numberOfLines={2}>记录编号</Text>
        </View>
        <View style={[styles.headerCell, styles.col3]}>
          <Text style={styles.headerCellText} numberOfLines={2}>气袋容量</Text>
        </View>
        <View style={[styles.headerCell, styles.col4]}>
          <Text style={styles.headerCellText} numberOfLines={2}>采样流量</Text>
        </View>
        <View style={[styles.headerCell, styles.col5]}>
          <Text style={styles.headerCellText} numberOfLines={2}>采气时间</Text>
        </View>
        <View style={[styles.headerCell, styles.col6, {alignItems: 'center', borderRightWidth: 0}]}>
          <Text style={styles.headerCellText}>操作</Text>
        </View>
      </View>

      {loading && data.length === 0 ? (
        <View style={styles.loadingContainer}>
          <ActivityIndicator size="large" color="#165DFF" />
          <Text style={styles.loadingText}>加载中...</Text>
        </View>
      ) : (
        <FlatList
          data={data}
          renderItem={renderItem}
          keyExtractor={item => item.id}
          style={styles.list}
          refreshControl={
            <RefreshControl
              refreshing={refreshing}
              onRefresh={handleRefresh}
              colors={['#165DFF']}
            />
          }
          ListEmptyComponent={
            <View style={styles.emptyContainer}>
              <Text style={styles.emptyText}>暂无数据</Text>
            </View>
          }
        />
      )}

      {/* Pagination */}
      {total > 0 && (
        <View style={styles.pagination}>
          <TouchableOpacity
            style={[styles.pageButton, pageNum === 1 && styles.pageButtonDisabled]}
            onPress={() => {
              if (pageNum > 1) {
                setPageNum(pageNum - 1);
              }
            }}
            disabled={pageNum === 1}>
            <Text style={[styles.pageText, pageNum === 1 && styles.pageTextDisabled]}>上一页</Text>
          </TouchableOpacity>
          <Text style={styles.pageInfo}>
            {pageNum} / {Math.ceil(total / pageSize)}
          </Text>
          <TouchableOpacity
            style={[styles.pageButton, pageNum >= Math.ceil(total / pageSize) && styles.pageButtonDisabled]}
            onPress={() => {
              if (pageNum < Math.ceil(total / pageSize)) {
                setPageNum(pageNum + 1);
              }
            }}
            disabled={pageNum >= Math.ceil(total / pageSize)}>
            <Text style={[styles.pageText, pageNum >= Math.ceil(total / pageSize) && styles.pageTextDisabled]}>下一页</Text>
          </TouchableOpacity>
        </View>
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
    justifyContent: 'center',
    paddingHorizontal: 16,
    paddingBottom: 12,
    borderBottomWidth: 1,
    borderBottomColor: '#F2F3F5',
  },
  headerTitle: {
    fontSize: 17,
    fontWeight: '600',
    color: '#1D2129',
  },
  filterContainer: {
    padding: 16,
    borderBottomWidth: 1,
    borderBottomColor: '#E5E6EB',
    backgroundColor: '#fff',
  },
  filterRow: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: 12,
    flexWrap: 'wrap',
  },
  label: {
    fontSize: 14,
    color: '#1D2129',
    marginRight: 8,
    minWidth: 60,
    flexShrink: 0,
    fontWeight: '400',
  },
  input: {
    flex: 1,
    minWidth: 120,
    height: 40,
    borderWidth: 1,
    borderColor: '#E5E6EB',
    borderRadius: 4,
    paddingHorizontal: 12,
    fontSize: 14,
    color: '#1D2129',
    backgroundColor: '#fff',
    marginRight: 12,
  },
  terminalInput: {
    flex: 1,
    minWidth: 120,
    height: 40,
    borderWidth: 1,
    borderColor: '#E5E6EB',
    borderRadius: 4,
    paddingHorizontal: 12,
    fontSize: 14,
    color: '#1D2129',
    backgroundColor: '#fff',
    marginRight: 12,
  },
  dateRangeContainer: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    minWidth: 200,
  },
  dateButton: {
    flex: 1,
    height: 40,
    borderWidth: 1,
    borderColor: '#E5E6EB',
    borderRadius: 4,
    paddingHorizontal: 12,
    justifyContent: 'center',
    backgroundColor: '#fff',
  },
  dateButtonText: {
    fontSize: 14,
    color: '#1D2129',
  },
  dateRangeSeparator: {
    marginHorizontal: 8,
    fontSize: 14,
    color: '#86909C',
  },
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
  buttonRow: {
    flexDirection: 'row',
    justifyContent: 'flex-end',
    marginTop: 8,
  },
  queryButton: {
    flex: 1,
    height: 32,
    backgroundColor: '#9CA3AF',
    borderRadius: 4,
    alignItems: 'center',
    justifyContent: 'center',
    marginLeft: 8,
  },
  modalOverlay: {
    flex: 1,
    backgroundColor: 'rgba(0, 0, 0, 0.5)',
    justifyContent: 'center',
    alignItems: 'center',
  },
  modalContent: {
    backgroundColor: '#fff',
    borderRadius: 8,
    width: '80%',
    maxHeight: '70%',
    padding: 16,
  },
  modalTitle: {
    fontSize: 16,
    fontWeight: 'bold',
    color: '#1D2129',
    marginBottom: 16,
  },
  modalItem: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingVertical: 12,
    borderBottomWidth: 1,
    borderBottomColor: '#F2F2F2',
  },
  modalItemText: {
    fontSize: 14,
    color: '#1D2129',
  },
  modalItemCheck: {
    fontSize: 16,
    color: '#165DFF',
  },
  queryButtonText: {
    color: '#fff',
    fontSize: 14,
    fontWeight: '500',
  },
  tableHeader: {
    flexDirection: 'row',
    minHeight: 50,
    backgroundColor: '#F2F3F5',
    alignItems: 'stretch',
    borderTopWidth: 1,
    borderTopColor: '#E5E6EB',
    borderBottomWidth: 1,
    borderBottomColor: '#E5E6EB',
    borderLeftWidth: 1,
    borderLeftColor: '#E5E6EB',
    borderRightWidth: 1,
    borderRightColor: '#E5E6EB',
  },
  headerCell: {
    borderRightWidth: 1,
    borderRightColor: '#E5E6EB',
    paddingVertical: 8,
    paddingHorizontal: 4,
    justifyContent: 'center',
    alignItems: 'flex-start',
    flexWrap: 'wrap',
  },
  headerCellText: {
    fontSize: 12,
    fontWeight: '500',
    color: '#1D2129',
    lineHeight: 16,
  },
  row: {
    flexDirection: 'row',
    minHeight: 52,
    alignItems: 'stretch',
    borderBottomWidth: 1,
    borderBottomColor: '#E5E6EB',
    borderLeftWidth: 1,
    borderLeftColor: '#E5E6EB',
    borderRightWidth: 1,
    borderRightColor: '#E5E6EB',
  },
  cell: {
    borderRightWidth: 1,
    borderRightColor: '#E5E6EB',
    paddingVertical: 12,
    justifyContent: 'center',
    alignItems: 'flex-start',
  },
  cellText: {
    fontSize: 13,
    color: '#1D2129',
    textAlign: 'left',
  },
  col1: { flex: 1.1, paddingLeft: 8, paddingRight: 4 },
  col2: { flex: 1.8, paddingLeft: 4, paddingRight: 4 },
  col3: { flex: 1.3, paddingLeft: 4, paddingRight: 4 },
  col4: { flex: 1, paddingLeft: 4, paddingRight: 4 },
  col5: { flex: 1.2, paddingLeft: 4, paddingRight: 4 },
  col6: { flex: 0.6, paddingLeft: 4, paddingRight: 4, alignItems: 'center' },
  actionContainer: {
    flexDirection: 'row',
    justifyContent: 'center',
    alignItems: 'center',
    paddingVertical: 0,
  },
  printButtonText: {
    fontSize: 13,
    fontWeight: '500',
    color: '#165DFF',
  },
  list: {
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
  emptyContainer: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    paddingVertical: 60,
  },
  emptyText: {
    fontSize: 14,
    color: '#86909C',
  },
  pagination: {
    flexDirection: 'row',
    justifyContent: 'center',
    alignItems: 'center',
    marginTop: 20,
    marginBottom: 16,
    paddingHorizontal: 16,
  },
  pageButton: {
    minWidth: 80,
    height: 36,
    borderWidth: 1,
    borderColor: '#165DFF',
    borderRadius: 6,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 12,
  },
  pageButtonDisabled: {
    borderColor: '#E5E6EB',
    opacity: 0.5,
  },
  pageText: {
    color: '#165DFF',
    fontSize: 14,
    fontWeight: '500',
  },
  pageTextDisabled: {
    color: '#86909C',
  },
  pageInfo: {
    marginHorizontal: 16,
    fontSize: 14,
    color: '#1D2129',
    fontWeight: '500',
  },
});

export default DataScreen;

