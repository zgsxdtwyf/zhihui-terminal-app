import React, {useState, useCallback} from 'react';
import {
  View,
  Text,
  StyleSheet,
  SafeAreaView,
  TouchableOpacity,
  TextInput,
  FlatList,
  Modal,
  Alert,
  ActivityIndicator,
} from 'react-native';
import {useNavigation, useFocusEffect} from '@react-navigation/native';
import {useSafeAreaInsets} from 'react-native-safe-area-context';
import {TaskService, TaskItem} from '../../services/TaskService';

// 任务类型定义（用于UI显示）
interface Task {
  id: string;
  terminalCode: string;
  executeTime: string;
  status: '待执行' | '执行中' | '执行成功' | '执行失败' | '已取消';
  originalItem: TaskItem; // 保留原始数据
}

// 状态映射：API状态码 -> 显示文本
const STATUS_MAP: Record<string, '待执行' | '执行中' | '执行成功' | '执行失败' | '已取消'> = {
  '0': '执行成功',
  '1': '待执行',
  '2': '已取消',
};

// 状态选项（用于筛选）
const STATUS_OPTIONS = [
  {label: '全部状态', value: 'all'},
  {label: '待执行', value: '1'},
  {label: '执行成功', value: '0'},
  {label: '已取消', value: '2'},
];

// 格式化时间：将 "2026-01-27 10:00:00" 转换为 "2026/01/27 10:00"
const formatTime = (timeStr: string): string => {
  if (!timeStr) {
    return '-';
  }
  return timeStr.replace(/-/g, '/').substring(0, 16);
};

// 自定义复选框组件
const Checkbox = ({checked, onPress, disabled = false}: {checked: boolean; onPress: () => void; disabled?: boolean}) => (
  <TouchableOpacity
    onPress={onPress}
    disabled={disabled}
    style={[
      styles.checkbox,
      checked && styles.checkboxChecked,
      disabled && styles.checkboxDisabled,
    ]}>
    {checked && <Text style={styles.checkmark}>✓</Text>}
  </TouchableOpacity>
);

const TaskManagement = () => {
  const navigation = useNavigation<any>();
  const insets = useSafeAreaInsets();

  // 筛选状态
  const [queryTerminalCode, setQueryTerminalCode] = useState('');
  const [queryStatus, setQueryStatus] = useState(STATUS_OPTIONS[0]);
  const [showStatusPicker, setShowStatusPicker] = useState(false);

  // 列表数据状态
  const [tasks, setTasks] = useState<Task[]>([]);
  const [selectedIds, setSelectedIds] = useState<Set<string>>(new Set());
  const [loading, setLoading] = useState(false);

  // 全选状态
  const isAllSelected = tasks.length > 0 && selectedIds.size === tasks.length;

  // 将API数据转换为UI显示格式
  const transformTaskData = useCallback((items: TaskItem[]): Task[] => {
    return items.map(item => ({
      id: String(item.id),
      terminalCode: item.apparatusFactoryCode || '-',
      executeTime: formatTime(item.jobStartTime || ''),
      status: STATUS_MAP[item.status] || '待执行',
      originalItem: item,
    }));
  }, []);

  // 获取任务列表
  const fetchTaskList = useCallback(async () => {
    try {
      setLoading(true);
      const params: any = {
        pageNum: 1,
        pageSize: 100, // 获取更多数据，后续可以支持分页
        orderByColumn: 'jobStartTime',
        isAsc: 'desc',
      };

      if (queryTerminalCode) {
        params.apparatusFactoryCode = queryTerminalCode;
      }
      if (queryStatus.value !== 'all') {
        params.status = queryStatus.value;
      }

      const response = await TaskService.getTaskList(params);
      if (response.code === 200) {
        const transformedTasks = transformTaskData(response.rows || []);
        setTasks(transformedTasks);
      } else {
        Alert.alert('提示', response.msg || '获取任务列表失败');
        setTasks([]);
      }
    } catch (error: any) {
      console.error('获取任务列表失败:', error);
      Alert.alert('错误', error.response?.data?.msg || error.message || '获取任务列表失败，请稍后重试');
      setTasks([]);
    } finally {
      setLoading(false);
    }
  }, [queryTerminalCode, queryStatus, transformTaskData]);

  // 页面聚焦时刷新数据
  useFocusEffect(
    useCallback(() => {
      fetchTaskList();
    }, [fetchTaskList])
  );

  // 查询功能
  const handleSearch = () => {
    fetchTaskList();
    setSelectedIds(new Set()); // 重置选择
  };

  // 取消任务功能
  const handleCancelTasks = () => {
    if (selectedIds.size === 0) {
      Alert.alert('提示', '请先选择要取消的任务');
      return;
    }

    Alert.alert('确认', `确定要取消选中的 ${selectedIds.size} 个任务吗？`, [
      {text: '取消', style: 'cancel'},
      {
        text: '确定',
        style: 'destructive',
        onPress: async () => {
          try {
            setLoading(true);
            // 批量更新任务状态为已取消（status: "2"）
            const updatePromises = Array.from(selectedIds).map(taskId => {
              const task = tasks.find(t => t.id === taskId);
              if (task) {
                return TaskService.updateTaskStatus({
                  id: task.originalItem.id,
                  status: '2', // 已取消
                });
              }
              return Promise.resolve();
            });

            await Promise.all(updatePromises);
            Alert.alert('成功', '已取消选中任务');
            setSelectedIds(new Set());
            // 刷新列表
            await fetchTaskList();
          } catch (error: any) {
            console.error('取消任务失败:', error);
            Alert.alert('错误', error.response?.data?.msg || error.message || '取消任务失败，请稍后重试');
          } finally {
            setLoading(false);
          }
        },
      },
    ]);
  };

  // 切换单个选择
  const toggleSelection = (id: string) => {
    const newSet = new Set(selectedIds);
    if (newSet.has(id)) {
      newSet.delete(id);
    } else {
      newSet.add(id);
    }
    setSelectedIds(newSet);
  };

  // 切换全选
  const toggleSelectAll = () => {
    if (isAllSelected) {
      setSelectedIds(new Set());
    } else {
      const allIds = new Set(tasks.map(t => t.id));
      setSelectedIds(allIds);
    }
  };

  // 打印功能：优先使用 collectionRecordsId 请求 /lims/collectionRecords/{id}
  const handlePrint = (item: Task) => {
    console.log('🖨️ [打印] 打印任务:', item);
    const recordId =
      item.originalItem?.collectionRecordsId ??
      item.originalItem?.sessionId ??
      item.id;
    navigation.navigate('Print', {
      recordId: String(recordId),
    });
  };

  // 自定义复选框组件
  /*
  const Checkbox = ({checked, onPress, disabled = false}: {checked: boolean; onPress: () => void; disabled?: boolean}) => (
    <TouchableOpacity
      onPress={onPress}
      disabled={disabled}
      style={[
        styles.checkbox,
        checked && styles.checkboxChecked,
        disabled && styles.checkboxDisabled,
      ]}>
      {checked && <Text style={styles.checkmark}>✓</Text>}
    </TouchableOpacity>
  );
  */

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
        <Text style={styles.headerTitle}>任务管理</Text>
      </View>

      <View style={styles.mainContent}>
        {/* 筛选区域 */}
        <View style={styles.filterCard}>
          <View style={styles.inputRow}>
            <Text style={styles.inputLabel}>终端号：</Text>
            <TextInput
              style={styles.input}
              placeholder="请输入终端号"
              value={queryTerminalCode}
              onChangeText={setQueryTerminalCode}
              placeholderTextColor="#C9CDD4"
            />
          </View>
          <View style={styles.inputRow}>
            <Text style={styles.inputLabel}>执行状态：</Text>
            <TouchableOpacity
              style={styles.selectInput}
              onPress={() => setShowStatusPicker(true)}>
              <Text style={[styles.selectText, queryStatus.value === 'all' && styles.placeholderText]}>
                {queryStatus.label}
              </Text>
              <Text style={styles.selectIcon}>▼</Text>
            </TouchableOpacity>
          </View>

          <View style={styles.buttonRow}>
            <TouchableOpacity style={styles.searchButton} onPress={handleSearch}>
              <Text style={styles.buttonText}>查询</Text>
            </TouchableOpacity>
            <View style={styles.spacer20} />
            <TouchableOpacity style={styles.cancelButton} onPress={handleCancelTasks}>
              <Text style={styles.buttonText}>取消任务</Text>
            </TouchableOpacity>
          </View>
        </View>

        {/* 表格区域 */}
        <View style={styles.tableContainer}>
          {/* 表头 */}
          <View style={styles.tableHeader}>
            <TouchableOpacity
              style={[styles.headerCell, styles.colCheck]}
              onPress={toggleSelectAll}
              activeOpacity={0.7}>
              <Text style={styles.headerCellText}>全选</Text>
            </TouchableOpacity>
            <View style={[styles.headerCell, styles.colTerminal]}>
              <Text style={styles.headerCellText}>终端号</Text>
            </View>
            <View style={[styles.headerCell, styles.colTime]}>
              <Text style={styles.headerCellText}>执行时间</Text>
            </View>
            <View style={[styles.headerCell, styles.colStatus]}>
              <Text style={styles.headerCellText}>执行状态</Text>
            </View>
            <View style={[styles.headerCell, styles.colPrint]}>
              <Text style={[styles.headerCellText, styles.headerCellTextCenter]}>操作</Text>
            </View>
          </View>

          {/* 列表 */}
          {loading ? (
            <View style={styles.loadingContainer}>
              <ActivityIndicator size="large" color="#165DFF" />
              <Text style={styles.loadingText}>加载中...</Text>
            </View>
          ) : (
            <FlatList
              data={tasks}
              keyExtractor={item => item.id}
              renderItem={({item}) => (
              <View style={styles.tableRow}>
                <View style={[styles.cell, styles.colCheck]}>
                  <Checkbox
                    checked={selectedIds.has(item.id)}
                    onPress={() => toggleSelection(item.id)}
                  />
                </View>
                <View style={[styles.cell, styles.colTerminal]}>
                  <Text style={styles.cellText}>{item.terminalCode}</Text>
                </View>
                <View style={[styles.cell, styles.colTime]}>
                  <Text style={styles.cellText}>{item.executeTime.split(' ')[0]}</Text>
                  <Text style={styles.cellText}>{item.executeTime.split(' ')[1]}</Text>
                </View>
                <View style={[styles.cell, styles.colStatus]}>
                  <Text style={[
                    styles.cellText,
                    item.status === '待执行' && styles.statusPending,
                    item.status === '执行中' && styles.statusRunning,
                    item.status === '执行成功' && styles.statusSuccess,
                    item.status === '执行失败' && styles.statusFail,
                    item.status === '已取消' && styles.statusCancel,
                  ]}>
                    {item.status}
                  </Text>
                </View>
                <View style={[styles.cell, styles.colPrint, styles.actionContainer]}>
                  <TouchableOpacity
                    onPress={() => item.status === '执行成功' && handlePrint(item)}
                    disabled={item.status !== '执行成功'}
                    activeOpacity={item.status === '执行成功' ? 0.7 : 1}>
                    <Text
                      style={[
                        styles.printButtonText,
                        item.status !== '执行成功' && styles.printButtonTextDisabled,
                      ]}>
                      打印
                    </Text>
                  </TouchableOpacity>
                </View>
              </View>
            )}
            ListEmptyComponent={
              <View style={styles.emptyContainer}>
                <Text style={styles.emptyText}>暂无任务数据</Text>
              </View>
            }
          />
          )}
        </View>
      </View>

      {/* 状态选择弹窗 */}
      <Modal
        visible={showStatusPicker}
        transparent={true}
        animationType="fade"
        onRequestClose={() => setShowStatusPicker(false)}>
        <TouchableOpacity
          style={styles.modalOverlay}
          activeOpacity={1}
          onPress={() => setShowStatusPicker(false)}>
          <View style={styles.modalContent}>
            <Text style={styles.modalTitle}>选择执行状态</Text>
            {STATUS_OPTIONS.map((option) => (
              <TouchableOpacity
                key={option.value}
                style={styles.modalItem}
                onPress={() => {
                  setQueryStatus(option);
                  setShowStatusPicker(false);
                }}>
                <Text style={[
                  styles.modalItemText,
                  queryStatus.value === option.value && styles.modalItemTextSelected,
                ]}>
                  {option.label}
                </Text>
                {queryStatus.value === option.value && (
                  <Text style={styles.modalCheck}>✓</Text>
                )}
              </TouchableOpacity>
            ))}
          </View>
        </TouchableOpacity>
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
    backgroundColor: '#fff',
    borderBottomWidth: 1,
    borderBottomColor: '#F2F3F5',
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
  headerTitle: {
    fontSize: 17,
    fontWeight: '500',
    color: '#1D2129',
  },
  mainContent: {
    flex: 1,
    padding: 16,
  },
  filterCard: {
    backgroundColor: '#fff',
    borderRadius: 8,
    borderWidth: 1,
    borderColor: '#3B82F6', // 蓝色边框
    padding: 16,
    marginBottom: 20,
    shadowColor: '#3B82F6',
    shadowOffset: {width: 0, height: 2},
    shadowOpacity: 0.1,
    shadowRadius: 4,
    elevation: 2,
  },
  inputRow: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: 12,
    width: '100%',
  },
  inputLabel: {
    width: 80,
    fontSize: 15,
    color: '#1D2129',
    textAlign: 'right',
    marginRight: 8,
    flexShrink: 0,
  },
  input: {
    flex: 1,
    minWidth: 0,
    height: 40,
    borderWidth: 1,
    borderColor: '#C9CDD4',
    borderRadius: 2,
    paddingHorizontal: 10,
    paddingVertical: 8,
    fontSize: 14,
    color: '#1D2129',
    textAlignVertical: 'center',
  },
  selectInput: {
    flex: 1,
    minWidth: 0,
    height: 40,
    borderWidth: 1,
    borderColor: '#C9CDD4',
    borderRadius: 2,
    paddingHorizontal: 10,
    paddingVertical: 8,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  selectText: {
    fontSize: 14,
    color: '#1D2129',
  },
  placeholderText: {
    color: '#1D2129', // 选中"全部"也显示深色
  },
  selectIcon: {
    fontSize: 12,
    color: '#86909C',
  },
  buttonRow: {
    flexDirection: 'row',
    justifyContent: 'center',
    marginTop: 8,
  },
  searchButton: {
    backgroundColor: '#408034', // 绿色
    paddingHorizontal: 32,
    paddingVertical: 8,
    borderRadius: 4,
  },
  cancelButton: {
    backgroundColor: '#C93535', // 红色
    paddingHorizontal: 24,
    paddingVertical: 8,
    borderRadius: 4,
  },
  buttonText: {
    color: '#fff',
    fontSize: 15,
    fontWeight: '500',
  },
  // 表格样式
  tableContainer: {
    flex: 1,
    backgroundColor: '#fff',
  },
  tableHeader: {
    flexDirection: 'row',
    height: 44,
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
  tableRow: {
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
  headerCell: {
    borderRightWidth: 1,
    borderRightColor: '#E5E6EB',
    paddingVertical: 12,
    justifyContent: 'center',
    alignItems: 'flex-start',
  },
  cell: {
    borderRightWidth: 1,
    borderRightColor: '#E5E6EB',
    paddingVertical: 12,
    justifyContent: 'center',
    alignItems: 'flex-start',
  },
  colCheck: { flex: 0.8, paddingLeft: 8, paddingRight: 4, alignItems: 'center' },
  colTerminal: { flex: 1.2, paddingLeft: 4, paddingRight: 4 },
  colTime: { flex: 1.8, paddingLeft: 4, paddingRight: 4 },
  colStatus: { flex: 1.4, paddingLeft: 4, paddingRight: 4 },
  colPrint: { flex: 0.8, paddingLeft: 4, paddingRight: 4, alignItems: 'center', borderRightWidth: 0 },

  headerCellText: {
    fontSize: 13,
    fontWeight: '500',
    color: '#1D2129',
  },
  headerCellTextCenter: {
    textAlign: 'center',
    width: '100%',
  },
  cellText: {
    fontSize: 13,
    color: '#1D2129',
    textAlign: 'left',
  },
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
  printButtonTextDisabled: {
    color: '#C9CDD4',
  },
  // 复选框
  checkbox: {
    width: 18,
    height: 18,
    borderWidth: 1,
    borderColor: '#3B82F6', // 蓝色边框
    borderRadius: 2,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#fff',
  },
  checkboxChecked: {
    backgroundColor: '#3B82F6',
  },
  checkboxDisabled: {
    borderColor: '#C9CDD4',
    backgroundColor: '#F2F3F5',
  },
  checkmark: {
    color: '#fff',
    fontSize: 12,
    fontWeight: 'bold',
    marginTop: -2,
  },
  // 状态颜色
  statusPending: { color: '#FF7D00' },
  statusRunning: { color: '#165DFF' },
  statusSuccess: { color: '#00B42A' },
  statusFail: { color: '#F53F3F' },
  statusCancel: { color: '#86909C' },

  emptyContainer: {
    padding: 20,
    alignItems: 'center',
  },
  emptyText: {
    color: '#86909C',
    fontSize: 14,
  },
  loadingContainer: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    paddingVertical: 40,
  },
  loadingText: {
    marginTop: 12,
    color: '#86909C',
    fontSize: 14,
  },
  // Modal 样式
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
  spacer20: {
    width: 20,
  },
  spacer4: {
    marginTop: 4,
  },
});

export default TaskManagement;
