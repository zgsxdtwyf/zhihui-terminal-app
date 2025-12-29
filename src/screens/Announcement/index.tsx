import React, {useState, useEffect, useCallback} from 'react';
import {
  View,
  Text,
  StyleSheet,
  TouchableOpacity,
  SafeAreaView,
  FlatList,
  ActivityIndicator,
  Alert,
  RefreshControl,
} from 'react-native';
import {useNavigation} from '@react-navigation/native';
import {useSafeAreaInsets} from 'react-native-safe-area-context';
import {AnnouncementService, NoticeItem} from '../../services/AnnouncementService';

const AnnouncementScreen = () => {
  const navigation = useNavigation<any>();
  const insets = useSafeAreaInsets();
  const [data, setData] = useState<NoticeItem[]>([]);
  const [loading, setLoading] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  const [pageNum, setPageNum] = useState(1);
  const [pageSize] = useState(10);
  const [total, setTotal] = useState(0);

  const fetchData = useCallback(async (isRefresh = false) => {
    try {
      if (isRefresh) {
        setRefreshing(true);
      } else {
        setLoading(true);
      }

      const params = {
        pageNum,
        pageSize,
      };

      const response = await AnnouncementService.getAnnouncementList(params);

      if (response.code === 200) {
        setData(response.rows || []);
        setTotal(response.total || 0);
      } else {
        Alert.alert('错误', response.msg || '获取数据失败');
      }
    } catch (error: any) {
      console.error('获取公告列表失败:', error);
      Alert.alert('错误', error.message || '网络请求失败');
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, [pageNum, pageSize]);

  useEffect(() => {
    fetchData();
  }, [fetchData]);

  const handleRefresh = () => {
    setPageNum(1);
    fetchData(true);
  };

  // 格式化日期时间：将 "2025-12-28 19:12:44" 转换为 "2025/12/28 19:12"
  const formatDateTime = (dateTimeStr: string): string => {
    if (!dateTimeStr) {
      return '-';
    }
    try {
      const [datePart, timePart] = dateTimeStr.split(' ');
      if (!datePart) {
        return '-';
      }

      const [year, month, day] = datePart.split('-');
      if (!year || !month || !day) {
        return dateTimeStr;
      }

      const dayNum = parseInt(day, 10);
      const timeStr = timePart ? timePart.substring(0, 5) : '';

      return `${year}/${month}/${dayNum}${timeStr ? ' ' + timeStr : ''}`;
    } catch (e) {
      return dateTimeStr;
    }
  };

  const handleItemPress = (item: NoticeItem) => {
    navigation.navigate('AnnouncementDetail', {
      noticeId: item.noticeId,
    });
  };

  const renderItem = ({item, index}: {item: NoticeItem; index: number}) => {
    return (
      <TouchableOpacity
        style={[
          styles.item,
          {backgroundColor: index % 2 === 0 ? '#F9FAFB' : '#F2F3F5'},
        ]}
        onPress={() => handleItemPress(item)}
        activeOpacity={0.7}>
        <View style={styles.itemContent}>
          <Text style={styles.itemTitle} numberOfLines={2}>
            {item.noticeTitle}
          </Text>
          <Text style={styles.itemTime}>{formatDateTime(item.createTime)}</Text>
        </View>
        <Text style={styles.arrowIcon}>›</Text>
      </TouchableOpacity>
    );
  };

  return (
    <SafeAreaView style={styles.container}>
      {/* Header */}
      <View style={[styles.header, {paddingTop: insets.top}]}>
        <TouchableOpacity
          onPress={() => navigation.goBack()}
          style={styles.backButton}>
          <Text style={styles.backButtonText}>←</Text>
        </TouchableOpacity>
        <Text style={styles.headerTitle}>系统公告</Text>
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
          keyExtractor={item => item.noticeId}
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
              <Text style={styles.emptyText}>暂无公告</Text>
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
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 16,
    paddingBottom: 12,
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
    fontWeight: '600',
    color: '#1D2129',
  },
  list: {
    flex: 1,
  },
  item: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 16,
    paddingVertical: 16,
    borderBottomWidth: 1,
    borderBottomColor: '#E5E6EB',
  },
  itemContent: {
    flex: 1,
  },
  itemTitle: {
    fontSize: 15,
    fontWeight: '500',
    color: '#1D2129',
    marginBottom: 8,
  },
  itemTime: {
    fontSize: 13,
    color: '#86909C',
  },
  arrowIcon: {
    fontSize: 24,
    color: '#86909C',
    marginLeft: 12,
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

export default AnnouncementScreen;

