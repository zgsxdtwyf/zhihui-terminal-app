import React, {useState, useCallback} from 'react';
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
} from 'react-native';
import {useNavigation, useFocusEffect} from '@react-navigation/native';
import {useSafeAreaInsets} from 'react-native-safe-area-context';
import {TerminalService, ApparatusConsumingItem} from '../../services/TerminalService';

const TerminalScreen = () => {
  const navigation = useNavigation<any>();
  const insets = useSafeAreaInsets();
  const [data, setData] = useState<ApparatusConsumingItem[]>([]);
  const [loading, setLoading] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  const [pageNum, setPageNum] = useState(1);
  const [pageSize] = useState(10);
  const [total, setTotal] = useState(0);
  const [searchCode, setSearchCode] = useState('');
  const [returning, setReturning] = useState<string | null>(null);
  const [selectedIds, setSelectedIds] = useState<Set<string>>(new Set());

  // 全选状态
  const isAllSelected = data.length > 0 && selectedIds.size === data.length;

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
      const allIds = new Set(data.map(item => item.id));
      setSelectedIds(allIds);
    }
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

      if (searchCode.trim()) {
        params.apparatusCode = searchCode.trim();
      }

      const response = await TerminalService.getTerminalList(params);

      if (response.code === 200) {
        setData(response.rows || []);
        setTotal(response.total || 0);
        // 刷新数据时重置选择
        setSelectedIds(new Set());
      } else {
        Alert.alert('错误', response.msg || '获取数据失败');
      }
    } catch (error: any) {
      console.error('Fetch terminal list error:', error);
      Alert.alert('错误', error.message || '网络请求失败');
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, [pageNum, pageSize, searchCode]);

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
      handleRefresh();
    }, [handleRefresh])
  );

  // 处理归还设备
  const handleReturnDevice = (item: ApparatusConsumingItem) => {
    const apparatus = item.limsApparatusVo || {};
    const deviceName = apparatus.apparatusName || '设备';
    
    Alert.alert(
      '确认归还',
      `确定要归还"${deviceName}"吗？`,
      [
        {
          text: '取消',
          style: 'cancel',
        },
        {
          text: '确认',
          style: 'destructive',
          onPress: async () => {
            setReturning(item.id);
            try {
              const response = await TerminalService.returnDevice(item.id);
              if (response.code === 200) {
                Alert.alert('成功', '设备已归还');
                // 刷新数据
                fetchData();
              } else {
                Alert.alert('错误', response.msg || '归还失败');
              }
            } catch (error: any) {
              console.error('归还设备失败:', error);
              Alert.alert('错误', error.response?.data?.msg || '归还失败，请重试');
            } finally {
              setReturning(null);
            }
          },
        },
      ]
    );
  };

  const renderItem = ({item, index}: {item: ApparatusConsumingItem; index: number}) => {
    const apparatus = item.limsApparatusVo || {};
    // apparatusCode 代表型号
    const terminalNo = apparatus.apparatusFactoryCode || apparatus.apparatusCode || '-';
    const name = apparatus.apparatusName || '-';
    const model = apparatus.apparatusCode || '-'; // apparatusCode 是型号

    const handleOperate = () => {
      // 跳转到设备操作页面，传递设备编号和完整数据
      // 优先使用终端号（apparatusFactoryCode）作为 deviceId
      navigation.navigate('DeviceDetail', {
        deviceId: terminalNo || apparatus.apparatusCode,
        deviceData: item, // 传递完整的设备数据
      });
    };

    return (
      <View
        style={[
          styles.row,
          {backgroundColor: index % 2 === 0 ? '#F9FAFB' : '#F2F3F5'},
        ]}>
        <View style={[styles.cell, styles.colCheck]}>
          <Checkbox
            checked={selectedIds.has(item.id)}
            onPress={() => toggleSelection(item.id)}
          />
        </View>
        <View style={[styles.cell, styles.col1]}>
          <Text style={styles.cellText}>{terminalNo}</Text>
        </View>
        <View style={[styles.cell, styles.col2]}>
          <Text style={styles.cellText}>{name}</Text>
        </View>
        <View style={[styles.cell, styles.col3]}>
          <Text style={styles.cellText}>{model}</Text>
        </View>
        <View style={[styles.cell, styles.col4, styles.actionContainer, {borderRightWidth: 0}]}>
          <TouchableOpacity
            style={[styles.actionButton, styles.operateButton, styles.actionButtonSpacing]}
            onPress={handleOperate}>
            <Text style={styles.operateButtonText}>操控</Text>
          </TouchableOpacity>
          <TouchableOpacity
            style={[styles.actionButton, styles.removeButton, styles.actionButtonSpacing]}
            onPress={() => handleReturnDevice(item)}
            disabled={returning === item.id}>
            <Text style={styles.removeButtonText}>
              {returning === item.id ? '归还中...' : '归还'}
            </Text>
          </TouchableOpacity>
          <TouchableOpacity
            style={[styles.actionButton, styles.printButton]}
            onPress={() => {
              navigation.navigate('Data', {
                apparatusFactoryCode: terminalNo,
              });
            }}>
            <Text style={styles.printButtonText}>查询</Text>
          </TouchableOpacity>
        </View>
      </View>
    );
  };

  return (
    <SafeAreaView style={styles.container}>
      {/* Header */}
      <View style={[styles.header, {paddingTop: insets.top}]}>
        <Text style={styles.headerTitle}>智慧终端:个人设备</Text>
      </View>

      {/* Filters */}
      <View style={styles.filterContainer}>
        <View style={styles.filterRow}>
          <Text style={styles.label}>型号:</Text>
          <TextInput
            style={styles.input}
            placeholder="请输入型号"
            placeholderTextColor="#86909C"
            value={searchCode}
            onChangeText={setSearchCode}
          />
        </View>
        <View style={styles.buttonRow}>
          <TouchableOpacity
            style={styles.queryButton}
            onPress={handleSearch}
            disabled={loading}>
            <Text style={styles.buttonText}>查询</Text>
          </TouchableOpacity>
          <TouchableOpacity
            style={styles.actionButtonBlue}
            onPress={() => {
              if (selectedIds.size === 0) {
                Alert.alert('提示', '请先选择设备');
                return;
              }
              
              // 获取选中的设备编号和完整数据
              const selectedCodes: string[] = [];
              const selectedDevices: ApparatusConsumingItem[] = [];
              
              data.forEach(item => {
                if (selectedIds.has(item.id)) {
                  selectedDevices.push(item);
                  const apparatus = item.limsApparatusVo || {};
                  const code = apparatus.apparatusFactoryCode || apparatus.apparatusCode || '';
                  if (code) {
                    selectedCodes.push(code);
                  }
                }
              });

              navigation.navigate('TaskSettings', {
                deviceCodes: selectedCodes,
                deviceDataList: selectedDevices,
              });
            }}>
            <Text style={styles.buttonText}>定时任务下发</Text>
          </TouchableOpacity>
        </View>
      </View>

      {/* Table Header */}
      <View style={styles.tableHeader}>
        <TouchableOpacity
          style={[styles.headerCell, styles.colCheck]}
          onPress={toggleSelectAll}
          activeOpacity={0.7}>
          <Text style={[styles.headerCellText, {color: isAllSelected ? '#165DFF' : '#1D2129'}]}>全选</Text>
        </TouchableOpacity>
        <View style={[styles.headerCell, styles.col1]}>
          <Text style={styles.headerCellText}>终端号</Text>
        </View>
        <View style={[styles.headerCell, styles.col2]}>
          <Text style={styles.headerCellText}>名称</Text>
        </View>
        <View style={[styles.headerCell, styles.col3]}>
          <Text style={styles.headerCellText}>型号</Text>
        </View>
        <View style={[styles.headerCell, styles.col4, {borderRightWidth: 0}]}>
          <Text style={[styles.headerCellText, {textAlign: 'center', width: '100%'}]}>操作</Text>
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
  dropdown: {
    minWidth: 100,
    height: 40,
    borderWidth: 1,
    borderColor: '#E5E6EB',
    borderRadius: 4,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 8,
    flexShrink: 0,
  },
  dropdownText: {
    fontSize: 14,
    color: '#1D2129',
    flex: 1,
  },
  dropdownArrow: {
    color: '#86909C',
    fontSize: 12,
  },
  buttonRow: {
    flexDirection: 'row',
    gap: 8,
  },
  queryButton: {
    flex: 1,
    paddingHorizontal: 16,
    height: 32,
    backgroundColor: '#9CA3AF',
    borderRadius: 4,
    alignItems: 'center',
    justifyContent: 'center',
  },
  actionButtonBlue: {
    flex: 1,
    paddingHorizontal: 16,
    height: 32,
    backgroundColor: '#165DFF',
    borderRadius: 4,
    alignItems: 'center',
    justifyContent: 'center',
  },
  buttonMargin: {
    marginRight: 8,
  },
  addButton: {
    flex: 1,
    height: 32,
    backgroundColor: '#9CA3AF',
    borderRadius: 4,
    alignItems: 'center',
    justifyContent: 'center',
  },
  buttonText: {
    color: '#fff',
    fontSize: 14,
    fontWeight: '500',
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
  headerCell: {
    borderRightWidth: 1,
    borderRightColor: '#E5E6EB',
    paddingVertical: 12,
    justifyContent: 'center',
    alignItems: 'flex-start',
  },
  headerCellText: {
    fontSize: 13,
    fontWeight: '500',
    color: '#1D2129',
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
  colCheck: { flex: 0.8, paddingLeft: 8, paddingRight: 4, alignItems: 'center' },
  col1: { flex: 1.2, paddingLeft: 4, paddingRight: 4 },
  col2: { flex: 1.2, paddingLeft: 4, paddingRight: 4 },
  col3: { flex: 1, paddingLeft: 4, paddingRight: 4 },
  col4: { flex: 2.2, paddingLeft: 4, paddingRight: 4 },

  actionContainer: {
     flexDirection: 'column',
     justifyContent: 'center',
     alignItems: 'center',
     paddingVertical: 0,
  },
  actionButton: {
     width: '100%',
     height: 28,
     borderRadius: 4,
     alignItems: 'center',
     justifyContent: 'center',
     paddingHorizontal: 8,
  },
  operateButton: {
     backgroundColor: '#165DFF',
  },
  printButton: {
     backgroundColor: '#F2F3F5',
     borderWidth: 1,
     borderColor: '#E5E6EB',
  },
  actionButtonSpacing: {
     marginBottom: 6,
  },
  operateButtonText: {
     fontSize: 12,
     fontWeight: '500',
     color: '#FFFFFF',
  },
  printButtonText: {
     fontSize: 12,
     fontWeight: '500',
     color: '#1D2129',
  },
  removeButton: {
     backgroundColor: '#F53F3F',
  },
  removeButtonText: {
     fontSize: 12,
     fontWeight: '500',
     color: '#FFFFFF',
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
});

export default TerminalScreen;

