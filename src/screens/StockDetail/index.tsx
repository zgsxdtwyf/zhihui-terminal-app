import React, {useState, useEffect} from 'react';
import {
  View,
  Text,
  StyleSheet,
  TouchableOpacity,
  SafeAreaView,
  ActivityIndicator,
  Alert,
  TextInput,
} from 'react-native';
import {useNavigation, useRoute} from '@react-navigation/native';
import {useSafeAreaInsets} from 'react-native-safe-area-context';
import {TerminalService, ApparatusConsumingItem} from '../../services/TerminalService';
import {mapDeviceData} from '../../utils/deviceDataMapper';

const StockDetailScreen = () => {
  const navigation = useNavigation<any>();
  const route = useRoute<any>();
  const insets = useSafeAreaInsets();
  const [loading, setLoading] = useState(false);
  const [deviceCode, setDeviceCode] = useState(route.params?.deviceCode || '');
  const [deviceData, setDeviceData] = useState<ApparatusConsumingItem | null>(null);
  const [isClaimed, setIsClaimed] = useState(false);

  // 查询设备信息
  const fetchDeviceInfo = async (code: string) => {
    if (!code.trim()) {
      return;
    }

    setLoading(true);
    try {
      const response = await TerminalService.getTerminalList({
        apparatusCode: code.trim(),
        pageNum: 1,
        pageSize: 1,
      });

      if (response.code === 200 && response.rows && response.rows.length > 0) {
        const item = response.rows[0];
        setDeviceData(item);
        // 判断是否已领用：无 returnTime 表示已领用（出库），有 returnTime 表示未领用（在库）
        const claimed = !item.returnTime;
        setIsClaimed(claimed);

        // 如果未领用，则先进入入库页面
        if (!claimed) {
          const mappedData = mapDeviceData({
            ...item,
            fullItem: item,
          });
          navigation.replace('StockIn', {deviceData: mappedData});
        }
      } else {
        Alert.alert('提示', '未找到该设备信息');
        setDeviceData(null);
      }
    } catch (error: any) {
      console.error('Fetch device info error:', error);
      Alert.alert('错误', error.message || '查询设备信息失败');
      setDeviceData(null);
    } finally {
      setLoading(false);
    }
  };

  // 如果有路由参数传入的设备编号，自动查询
  useEffect(() => {
    if (route.params?.deviceCode) {
      fetchDeviceInfo(route.params.deviceCode);
    }
  }, [route.params?.deviceCode]);

  // 处理入库按钮点击
  const handleStockIn = () => {
    if (!deviceData) {
      Alert.alert('提示', '请先查询设备信息');
      return;
    }

    const mappedData = mapDeviceData({
      ...deviceData,
      fullItem: deviceData,
    });
    navigation.navigate('StockIn', {deviceData: mappedData});
  };

  // 处理查询按钮点击
  const handleSearch = () => {
    fetchDeviceInfo(deviceCode);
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
        <Text style={styles.headerTitle}>智慧终端:出入库</Text>
      </View>

      <View style={styles.content}>
        {/* 设备编号输入 */}
        <View style={styles.searchContainer}>
          <TextInput
            style={styles.input}
            placeholder="请输入设备编号"
            placeholderTextColor="#86909C"
            value={deviceCode}
            onChangeText={setDeviceCode}
            onSubmitEditing={handleSearch}
          />
          <TouchableOpacity
            style={styles.searchButton}
            onPress={handleSearch}
            disabled={loading || !deviceCode.trim()}>
            <Text style={styles.searchButtonText}>查询</Text>
          </TouchableOpacity>
        </View>

        {loading ? (
          <View style={styles.loadingContainer}>
            <ActivityIndicator size="large" color="#165DFF" />
            <Text style={styles.loadingText}>查询中...</Text>
          </View>
        ) : deviceData ? (
          <View style={styles.card}>
            <Text style={styles.cardTitle}>桶的信息</Text>
            
            <View style={styles.infoGrid}>
              <View style={styles.infoItem}>
                <Text style={styles.label}>编号:</Text>
                <Text style={styles.value}>
                  {deviceData.limsApparatusVo?.apparatusCode || '-'}
                </Text>
              </View>
              <View style={[styles.infoItem, {justifyContent: 'flex-end'}]}>
                <Text style={styles.label}>持有人:</Text>
                <Text style={styles.value}>{deviceData.consumingUser || '-'}</Text>
              </View>
              
              <View style={[styles.infoItem, {gridColumn: 'span 2', width: '100%'}]}>
                <Text style={styles.label}>型号:</Text>
                <Text style={styles.value}>
                  {deviceData.limsApparatusVo?.apparatusModel || '-'}
                </Text>
              </View>
              
              <View style={[styles.infoItem, {gridColumn: 'span 2', width: '100%'}]}>
                <Text style={styles.label}>状态:</Text>
                <Text style={styles.value}>
                  {isClaimed ? '已领用（出库）' : '未领用（在库）'}
                </Text>
              </View>
              
              <View style={[styles.infoItem, {gridColumn: 'span 2', width: '100%'}]}>
                <Text style={styles.label}>
                  {isClaimed ? '出库时间:' : '入库时间:'}
                </Text>
                <Text style={styles.value}>
                  {isClaimed
                    ? deviceData.consumingTime || '-'
                    : deviceData.returnTime || '-'}
                </Text>
              </View>
            </View>
          </View>
        ) : (
          <View style={styles.emptyContainer}>
            <Text style={styles.emptyText}>请输入设备编号进行查询</Text>
          </View>
        )}
        
        {/* 如果已领用，显示入库按钮 */}
        {deviceData && isClaimed && (
          <View style={styles.footer}>
            <TouchableOpacity style={styles.actionButton} onPress={handleStockIn}>
              <Text style={styles.actionButtonText}>入库</Text>
            </TouchableOpacity>
          </View>
        )}
      </View>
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
  content: {
    flex: 1,
    padding: 24,
  },
  searchContainer: {
    flexDirection: 'row',
    marginBottom: 24,
  },
  input: {
    flex: 1,
    height: 44,
    borderWidth: 1,
    borderColor: '#E5E6EB',
    borderRadius: 6,
    paddingHorizontal: 12,
    fontSize: 15,
    color: '#1D2129',
    marginRight: 12,
  },
  searchButton: {
    height: 44,
    paddingHorizontal: 24,
    backgroundColor: '#165DFF',
    borderRadius: 6,
    alignItems: 'center',
    justifyContent: 'center',
  },
  searchButtonText: {
    color: '#fff',
    fontSize: 15,
    fontWeight: '500',
  },
  loadingContainer: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 40,
  },
  loadingText: {
    marginTop: 12,
    fontSize: 14,
    color: '#86909C',
  },
  emptyContainer: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 40,
  },
  emptyText: {
    fontSize: 14,
    color: '#86909C',
  },
  card: {
    alignItems: 'center',
    marginBottom: 32,
  },
  cardTitle: {
    fontSize: 18,
    fontWeight: '500',
    color: '#86909C',
    marginBottom: 40,
  },
  infoGrid: {
    width: '100%',
    flexDirection: 'row',
    flexWrap: 'wrap',
  },
  infoItem: {
    flexDirection: 'row',
    alignItems: 'center',
    width: '45%',
    marginBottom: 24,
  },
  label: {
    fontSize: 15,
    color: '#86909C',
    marginRight: 8,
  },
  value: {
    fontSize: 15,
    color: '#1D2129',
  },
  footer: {
    borderTopWidth: 1,
    borderTopColor: '#F2F3F5',
    paddingTop: 24,
    paddingBottom: 24,
    paddingHorizontal: 24,
    alignItems: 'center',
  },
  actionButton: {
    width: 120,
    height: 44,
    backgroundColor: '#165DFF',
    borderRadius: 6,
    alignItems: 'center',
    justifyContent: 'center',
    shadowColor: '#165DFF',
    shadowOffset: {width: 0, height: 4},
    shadowOpacity: 0.3,
    shadowRadius: 8,
    elevation: 4,
  },
  actionButtonText: {
    color: '#fff',
    fontSize: 16,
    fontWeight: '500',
  },
});

export default StockDetailScreen;

