import React, {useState, useEffect, useCallback} from 'react';
import {
  View,
  Text,
  StyleSheet,
  TouchableOpacity,
  SafeAreaView,
  ScrollView,
  ActivityIndicator,
  Alert,
} from 'react-native';
import {useNavigation, useRoute} from '@react-navigation/native';
import {useSafeAreaInsets} from 'react-native-safe-area-context';
import {AnnouncementService, NoticeItem} from '../../services/AnnouncementService';

const AnnouncementDetailScreen = () => {
  const navigation = useNavigation();
  const route = useRoute<any>();
  const insets = useSafeAreaInsets();
  const [loading, setLoading] = useState(false);
  const [noticeData, setNoticeData] = useState<NoticeItem | null>(null);

  const noticeId = route.params?.noticeId;

  const fetchDetail = useCallback(async () => {
    if (!noticeId) {
      return;
    }

    try {
      setLoading(true);
      console.log('📥 [公告详情] 获取公告详情，ID:', noticeId);

      const response = await AnnouncementService.getAnnouncementDetail(noticeId);
      console.log('✅ [公告详情] 获取公告详情成功:', response);

      if (response.code === 200 && response.data) {
        setNoticeData(response.data);
      } else {
        Alert.alert('错误', response.msg || '获取公告详情失败');
        navigation.goBack();
      }
    } catch (error: any) {
      console.error('❌ [公告详情] 获取公告详情失败:', error);
      Alert.alert('错误', error.response?.data?.msg || error.message || '获取公告详情失败');
      navigation.goBack();
    } finally {
      setLoading(false);
    }
  }, [noticeId, navigation]);

  useEffect(() => {
    if (noticeId) {
      fetchDetail();
    }
  }, [noticeId, fetchDetail]);

  // 格式化日期时间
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

  return (
    <SafeAreaView style={styles.container}>
      {/* Header */}
      <View style={[styles.header, {paddingTop: insets.top}]}>
        <TouchableOpacity
          onPress={() => navigation.goBack()}
          style={styles.backButton}>
          <Text style={styles.backButtonText}>←</Text>
        </TouchableOpacity>
        <Text style={styles.headerTitle}>公告详情</Text>
      </View>

      {loading ? (
        <View style={styles.loadingContainer}>
          <ActivityIndicator size="large" color="#165DFF" />
          <Text style={styles.loadingText}>加载中...</Text>
        </View>
      ) : noticeData ? (
        <ScrollView style={styles.content} contentContainerStyle={styles.contentContainer}>
          <View style={styles.titleContainer}>
            <Text style={styles.title}>{noticeData.noticeTitle}</Text>
          </View>
          <View style={styles.metaContainer}>
            <Text style={styles.metaText}>发布时间: {formatDateTime(noticeData.createTime)}</Text>
            <Text style={styles.metaText}>发布人: {noticeData.createByName || '-'}</Text>
          </View>
          <View style={styles.divider} />
          <View style={styles.contentContainer}>
            <Text style={styles.contentText}>
              {noticeData.noticeContent.replace(/<[^>]*>/g, '').replace(/&nbsp;/g, ' ')}
            </Text>
          </View>
        </ScrollView>
      ) : null}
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
  content: {
    flex: 1,
  },
  contentContainer: {
    padding: 16,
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
  titleContainer: {
    paddingHorizontal: 16,
    paddingTop: 16,
    paddingBottom: 12,
  },
  title: {
    fontSize: 20,
    fontWeight: '600',
    color: '#1D2129',
    lineHeight: 28,
  },
  metaContainer: {
    paddingHorizontal: 16,
    paddingBottom: 12,
  },
  metaText: {
    fontSize: 13,
    color: '#86909C',
    marginBottom: 4,
  },
  divider: {
    height: 1,
    backgroundColor: '#E5E6EB',
    marginHorizontal: 16,
    marginVertical: 12,
  },
  contentText: {
    fontSize: 15,
    color: '#1D2129',
    lineHeight: 24,
  },
});

export default AnnouncementDetailScreen;

