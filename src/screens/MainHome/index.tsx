import React, {useState, useEffect, useCallback} from 'react';
import {
  View,
  Text,
  StyleSheet,
  TouchableOpacity,
  ScrollView,
  SafeAreaView,
  StatusBar,
  ActivityIndicator,
  Alert,
} from 'react-native';
import {useNavigation} from '@react-navigation/native';
import {useSafeAreaInsets} from 'react-native-safe-area-context';
import {UserService, UserInfo} from '../../services/UserService';
import {AnnouncementService, NoticeItem} from '../../services/AnnouncementService';
import {getUserInfoFromToken} from '../../utils/jwt';
import {Storage} from '../../utils/storage';

// 公告列表组件
const AnnouncementList = () => {
  const navigation = useNavigation<any>();
  const [notices, setNotices] = useState<NoticeItem[]>([]);
  const [loading, setLoading] = useState(false);

  const fetchNotices = useCallback(async () => {
    try {
      setLoading(true);
      const response = await AnnouncementService.getAnnouncementList({
        pageNum: 1,
        pageSize: 5, // 首页只显示5条
      });
      if (response.code === 200) {
        setNotices(response.rows || []);
      }
    } catch (error) {
      console.error('获取公告列表失败:', error);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchNotices();
  }, [fetchNotices]);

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

  const handleNoticePress = (item: NoticeItem) => {
    navigation.navigate('AnnouncementDetail', {
      noticeId: item.noticeId,
    });
  };

  if (loading) {
    return (
      <View style={styles.noticeLoadingContainer}>
        <ActivityIndicator size="small" color="#165DFF" />
      </View>
    );
  }

  if (notices.length === 0) {
    return (
      <View style={styles.noticeEmptyContainer}>
        <Text style={styles.noticeEmptyText}>暂无公告</Text>
      </View>
    );
  }

  return (
    <View>
      {notices.map((item, index) => (
        <TouchableOpacity
          key={item.noticeId}
          style={[styles.noticeItem, index < notices.length - 1 && styles.noticeItemBorder]}
          onPress={() => handleNoticePress(item)}
          activeOpacity={0.7}>
          <View style={styles.noticeItemContent}>
            <Text style={styles.noticeItemTitle} numberOfLines={1}>
              {item.noticeTitle}
            </Text>
            <Text style={styles.noticeItemTime}>{formatDateTime(item.createTime)}</Text>
          </View>
          <Text style={styles.noticeItemArrow}>›</Text>
        </TouchableOpacity>
      ))}
    </View>
  );
};

const MainHome = () => {
  const navigation = useNavigation<any>();
  const insets = useSafeAreaInsets();
  const [userInfo, setUserInfo] = useState<UserInfo | null>(null);

  useEffect(() => {
    loadUserInfo();
  }, []);

  const loadUserInfo = async () => {
    try {
      // 从 token 中解析用户信息
      const token = await Storage.getToken();
      if (token) {
        const info = getUserInfoFromToken(token);
        if (info) {
          setUserInfo(info);
          // 同时保存到本地存储，以便后续使用
          await Storage.setUserInfo(info);
        } else {
          // 如果 token 解析失败，尝试从 API 获取（降级方案）
          console.warn('⚠️ 从 token 解析用户信息失败，尝试从 API 获取');
          const apiInfo = await UserService.getCurrentUser();
          setUserInfo(apiInfo);
        }
      } else {
        // 如果没有 token，尝试从 API 获取
        console.warn('⚠️ 未找到 token，尝试从 API 获取用户信息');
        const apiInfo = await UserService.getCurrentUser();
        setUserInfo(apiInfo);
      }
    } catch (error) {
      console.error('加载用户信息失败:', error);
      // 如果所有方法都失败，尝试从本地存储获取
      const localInfo = await Storage.getUserInfo();
      setUserInfo(localInfo);
    }
  };

  // 获取用户名
  const getUserName = () => {
    return userInfo?.userName || 'admin';
  };

  // 获取头像文字（取用户名首字符）
  const getAvatarText = () => {
    const name = getUserName();
    if (!name) {
      return '用';
    }
    // 如果是中文，取第一个字符；如果是英文，取第一个字母并转大写
    return name.charAt(0).toUpperCase();
  };

  const menuItems = [
    {
      title: '个人设备',
      icon: '📱',
      route: 'Terminal',
      hasArrow: true, // 第一个卡片有箭头
    },
    {
      title: '终端设备',
      icon: '🔧',
      route: 'AvailableTerminal',
      hasArrow: true,
    },
    {
      title: '数据查询',
      icon: '📊',
      route: 'Data',
    },
    {
      title: '扫码出入库',
      icon: '📷',
      route: 'StockDetail',
    },
    {
      title: '任务管理',
      icon: '📋',
      route: 'TaskManagement',
    },
    {
      title: '蓝牙仪器',
      icon: '🔬',
      route: 'InstrumentBLE',
      hasArrow: true,
    },
    {
      title: 'AI助手',
      icon: '🤖',
      route: 'AI_Assistance',
    },
  ];

  return (
    <SafeAreaView style={styles.container}>
      <StatusBar barStyle="dark-content" backgroundColor="#fff" />
      {/* Header */}
      <View style={[styles.header, {paddingTop: insets.top}]}>
        <Text style={styles.headerTitle}>智慧终端</Text>
        <View style={styles.userInfo}>
          <Text style={styles.userName}>{getUserName()}</Text>
          <View style={styles.userAvatar}>
            <Text style={styles.userAvatarText}>{getAvatarText()}</Text>
          </View>
        </View>
      </View>

      <ScrollView style={styles.content} showsVerticalScrollIndicator={false}>
        {/* Grid Menu */}
        <View style={styles.grid}>
          {menuItems.map((item, index) => (
            <TouchableOpacity
              key={index}
              style={styles.card}
              activeOpacity={0.8}
              onPress={() => {
                if (item.route === 'AI_Assistance') {
                  Alert.alert('提示', '敬请期待');
                  return;
                }
                if (item.route) {
                  navigation.navigate(item.route as any);
                }
              }}>
              {item.hasArrow && (
                <View style={styles.cardArrow}>
                  <Text style={styles.arrowIcon}>↗</Text>
                </View>
              )}
              <View style={styles.iconContainer}>
                <Text style={styles.iconEmoji}>{item.icon}</Text>
              </View>
              <Text style={styles.cardTitle}>{item.title}</Text>
            </TouchableOpacity>
          ))}
        </View>

        {/* System Notice */}
        <TouchableOpacity
          style={styles.noticeContainer}
          onPress={() => navigation.navigate('Announcement')}
          activeOpacity={0.8}>
          <View style={styles.noticeHeader}>
            <Text style={styles.noticeTitle}>系统公告</Text>
            <Text style={styles.moreText}>更多 ›</Text>
          </View>
          <AnnouncementList />
        </TouchableOpacity>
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
    minHeight: 56,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 16,
    paddingBottom: 12,
    backgroundColor: '#fff',
    borderBottomWidth: 1,
    borderBottomColor: '#F2F3F5',
  },
  headerTitle: {
    fontSize: 20,
    fontWeight: '700',
    color: '#1D2129',
  },
  userInfo: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  userName: {
    fontSize: 15,
    color: '#1D2129',
    fontWeight: '500',
    marginRight: 8,
  },
  userAvatar: {
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: '#165DFF',
    alignItems: 'center',
    justifyContent: 'center',
    shadowColor: '#165DFF',
    shadowOffset: {width: 0, height: 2},
    shadowOpacity: 0.1,
    shadowRadius: 4,
    elevation: 2,
  },
  userAvatarText: {
    fontSize: 18,
    color: '#fff',
  },
  content: {
    flex: 1,
    padding: 16,
  },
  grid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'space-between',
    marginBottom:-10,
  },
  card: {
    width: '48%',
    aspectRatio: 1,
    backgroundColor: '#fff',
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 16,
    padding: 20,
    position: 'relative',
    shadowColor: '#000',
    shadowOffset: {width: 0, height: 2},
    shadowOpacity: 0.08,
    shadowRadius: 8,
    elevation: 3,
  },
  cardArrow: {
    position: 'absolute',
    top: 12,
    right: 12,
    width: 24,
    height: 24,
    alignItems: 'center',
    justifyContent: 'center',
  },
  arrowIcon: {
    fontSize: 16,
    color: '#165DFF',
    fontWeight: '600',
  },
  iconContainer: {
    width: 64,
    height: 64,
    borderRadius: 32,
    backgroundColor: '#E8F3FF',
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 16,
  },
  iconEmoji: {
    fontSize: 32,
  },
  cardTitle: {
    fontSize: 16,
    fontWeight: '500',
    color: '#1D2129',
    textAlign: 'center',
  },
  noticeContainer: {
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
  noticeHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 16,
  },
  noticeTitle: {
    fontSize: 17,
    fontWeight: '600',
    color: '#1D2129',
  },
  moreText: {
    fontSize: 14,
    color: '#86909C',
  },
  noticeLoadingContainer: {
    paddingVertical: 20,
    alignItems: 'center',
  },
  noticeEmptyContainer: {
    paddingVertical: 20,
    alignItems: 'center',
  },
  noticeEmptyText: {
    fontSize: 14,
    color: '#86909C',
  },
  noticeItem: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 12,
  },
  noticeItemBorder: {
    borderBottomWidth: 1,
    borderBottomColor: '#F2F3F5',
  },
  noticeItemContent: {
    flex: 1,
  },
  noticeItemTitle: {
    fontSize: 15,
    fontWeight: '500',
    color: '#1D2129',
    marginBottom: 4,
  },
  noticeItemTime: {
    fontSize: 13,
    color: '#86909C',
  },
  noticeItemArrow: {
    fontSize: 20,
    color: '#86909C',
    marginLeft: 12,
  },
});

export default MainHome;
