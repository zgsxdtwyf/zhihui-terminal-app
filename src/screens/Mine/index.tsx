import React, {useState, useEffect} from 'react';
import {
  View,
  Text,
  StyleSheet,
  TouchableOpacity,
  SafeAreaView,
  ScrollView,
  Alert,
  ActivityIndicator,
} from 'react-native';
import {useNavigation} from '@react-navigation/native';
import {useSafeAreaInsets} from 'react-native-safe-area-context';
import {AuthService} from '../../services/AuthService';
import {UserService, UserInfo} from '../../services/UserService';

const MineScreen = () => {
  const navigation = useNavigation<any>();
  const insets = useSafeAreaInsets();
  const [userInfo, setUserInfo] = useState<UserInfo | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    loadUserInfo();
  }, []);

  const loadUserInfo = async () => {
    try {
      setLoading(true);
      const info = await UserService.getCurrentUser();
      setUserInfo(info);
    } catch (error) {
      console.error('加载用户信息失败:', error);
    } finally {
      setLoading(false);
    }
  };

  // 格式化手机号（脱敏）
  const formatPhone = (phone?: string) => {
    if (!phone) {
      return '';
    }
    if (phone.length === 11) {
      return phone.substring(0, 3) + '****' + phone.substring(7);
    }
    return phone;
  };

  const handleLogout = () => {
    Alert.alert(
      '退出登录',
      '确定要退出登录吗？',
      [
        {
          text: '取消',
          style: 'cancel',
        },
        {
          text: '确定',
          style: 'destructive',
          onPress: async () => {
            try {
              await AuthService.logout();
              // 导航回登录页面
              navigation.reset({
                index: 0,
                routes: [{name: 'Login'}],
              });
            } catch (error) {
              console.error('Logout error:', error);
              Alert.alert('错误', '退出登录失败，请重试');
            }
          },
        },
      ],
    );
  };

  return (
    <SafeAreaView style={styles.container}>
      {/* Header */}
      <View style={[styles.header, {paddingTop: insets.top}]}>
        <Text style={styles.headerTitle}>智慧终端:我的</Text>
      </View>

      <ScrollView style={styles.content}>
        {loading ? (
          <View style={styles.loadingContainer}>
            <ActivityIndicator size="large" color="#165DFF" />
          </View>
        ) : (
          <>
            {/* User Profile Section */}
            <View style={styles.profileSection}>
              <View style={styles.avatar}>
                <View style={styles.avatarIconContainer}>
                  <View style={styles.avatarHead} />
                  <View style={styles.avatarBody} />
                </View>
              </View>
              <View style={styles.userInfo}>
                <Text style={styles.username}>
                  {userInfo?.name || userInfo?.username || '未设置'}
                </Text>
                <Text style={styles.phone}>
                  {formatPhone(userInfo?.phone) || '未设置'}
                </Text>
              </View>
            </View>

            {/* User Details Card */}
            <View style={styles.detailsCard}>
              {[
                {icon: 'company', text: userInfo?.companyName || '未设置'},
                {icon: 'department', text: userInfo?.departmentName || '未设置'},
                {icon: 'role', text: userInfo?.role || '未设置'},
              ].map((item, index, array) => (
                <View
                  key={index}
                  style={[
                    styles.detailItem,
                    index === array.length - 1 && styles.detailItemLast,
                  ]}>
                  <View style={styles.detailIcon}>
                    {item.icon === 'company' && (
                      <Text style={styles.iconText}>👥</Text>
                    )}
                    {item.icon === 'department' && (
                      <Text style={styles.iconText}>📦</Text>
                    )}
                    {item.icon === 'role' && (
                      <Text style={styles.iconText}>🔧</Text>
                    )}
                  </View>
                  <Text style={styles.detailText}>{item.text}</Text>
                </View>
              ))}
            </View>
          </>
        )}

        {/* Menu Items */}
        <View style={styles.menuGroup}>
           <TouchableOpacity style={styles.menuItem}>
              <Text style={styles.menuText}>个人信息</Text>
              <Text style={styles.arrow}>›</Text>
           </TouchableOpacity>
           <TouchableOpacity style={styles.menuItem}>
              <Text style={styles.menuText}>修改密码</Text>
              <Text style={styles.arrow}>›</Text>
           </TouchableOpacity>
        </View>

        <View style={styles.menuGroup}>
           <TouchableOpacity style={styles.menuItem}>
              <Text style={styles.menuText}>关于应用</Text>
              <Text style={styles.arrow}>›</Text>
           </TouchableOpacity>
           <TouchableOpacity style={styles.menuItem} onPress={handleLogout}>
              <Text style={[styles.menuText, styles.logoutText]}>退出登录</Text>
              <Text style={styles.arrow}>›</Text>
           </TouchableOpacity>
        </View>

      </ScrollView>
    </SafeAreaView>
  );
};

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#F2F3F5',
  },
  header: {
    minHeight: 56,
    justifyContent: 'center',
    paddingHorizontal: 16,
    paddingBottom: 12,
    backgroundColor: '#fff',
    borderBottomWidth: 1,
    borderBottomColor: '#E5E6EB',
  },
  headerTitle: {
    fontSize: 17,
    fontWeight: '600',
    color: '#1D2129',
  },
  content: {
    flex: 1,
  },
  loadingContainer: {
    padding: 40,
    alignItems: 'center',
    justifyContent: 'center',
  },
  profileSection: {
    backgroundColor: '#E8F0F5',
    padding: 20,
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: 12,
  },
  avatar: {
    width: 60,
    height: 60,
    borderRadius: 30,
    backgroundColor: '#fff',
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: 16,
    borderWidth: 1,
    borderColor: '#D9D9D9',
  },
  avatarIconContainer: {
    width: 32,
    height: 32,
    alignItems: 'center',
    justifyContent: 'center',
  },
  avatarHead: {
    width: 16,
    height: 16,
    borderRadius: 8,
    borderWidth: 1.5,
    borderColor: '#1D2129',
    backgroundColor: 'transparent',
    marginBottom: 2,
  },
  avatarBody: {
    width: 20,
    height: 12,
    borderWidth: 1.5,
    borderColor: '#1D2129',
    backgroundColor: 'transparent',
    borderTopLeftRadius: 10,
    borderTopRightRadius: 10,
    borderBottomLeftRadius: 0,
    borderBottomRightRadius: 0,
  },
  userInfo: {
    flex: 1,
    justifyContent: 'center',
  },
  username: {
    fontSize: 20,
    fontWeight: 'bold',
    color: '#1D2129',
    marginBottom: 6,
  },
  phone: {
    fontSize: 14,
    color: '#86909C',
  },
  detailsCard: {
    backgroundColor: '#fff',
    borderRadius: 8,
    padding: 16,
    marginBottom: 12,
  },
  detailItem: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 12,
    borderBottomWidth: 1,
    borderBottomColor: '#F2F3F5',
  },
  detailItemLast: {
    borderBottomWidth: 0,
  },
  detailIcon: {
    width: 32,
    height: 32,
    borderRadius: 16,
    backgroundColor: '#F2F3F5',
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: 12,
  },
  iconText: {
    fontSize: 18,
  },
  detailText: {
    flex: 1,
    fontSize: 16,
    color: '#1D2129',
  },
  menuGroup: {
    backgroundColor: '#fff',
    marginTop: 12,
  },
  menuItem: {
    height: 50,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 16,
    borderBottomWidth: 1,
    borderBottomColor: '#F2F3F5',
  },
  menuText: {
    fontSize: 16,
    color: '#1D2129',
  },
  logoutText: {
    color: '#F53F3F',
  },
  arrow: {
    fontSize: 20,
    color: '#86909C',
  },
});

export default MineScreen;

