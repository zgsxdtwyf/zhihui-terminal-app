import AsyncStorage from '@react-native-async-storage/async-storage';

const TOKEN_KEY = '@auth_token';
const USER_INFO_KEY = '@user_info';

export const Storage = {
  // Token管理
  async setToken(token: string): Promise<void> {
    try {
      console.log('💾 Storage.setToken 调用');
      console.log('  - Token Key:', TOKEN_KEY);
      console.log('  - Token长度:', token.length);
      console.log('  - Token前30字符:', token.substring(0, 30) + '...');
      console.log('  - Token后30字符:', '...' + token.substring(token.length - 30));
      await AsyncStorage.setItem(TOKEN_KEY, token);
      console.log('✅ Token保存成功');
    } catch (error) {
      console.error('❌ Storage.setToken 错误:', error);
    }
  },

  async getToken(): Promise<string | null> {
    try {
      console.log('📦 Storage.getToken 调用');
      console.log('  - Token Key:', TOKEN_KEY);
      const token = await AsyncStorage.getItem(TOKEN_KEY);
      console.log('  - 获取结果:', token ? `存在 (长度: ${token.length})` : '不存在');
      if (token) {
        console.log('  - Token前30字符:', token.substring(0, 30) + '...');
        console.log('  - Token后30字符:', '...' + token.substring(token.length - 30));
      }
      return token;
    } catch (error) {
      console.error('❌ Storage.getToken 错误:', error);
      return null;
    }
  },

  async removeToken(): Promise<void> {
    try {
      await AsyncStorage.removeItem(TOKEN_KEY);
    } catch (error) {
      console.error('Error removing token:', error);
    }
  },

  // 用户信息管理
  async setUserInfo(userInfo: any): Promise<void> {
    try {
      await AsyncStorage.setItem(USER_INFO_KEY, JSON.stringify(userInfo));
    } catch (error) {
      console.error('Error saving user info:', error);
    }
  },

  async getUserInfo(): Promise<any | null> {
    try {
      const userInfo = await AsyncStorage.getItem(USER_INFO_KEY);
      return userInfo ? JSON.parse(userInfo) : null;
    } catch (error) {
      console.error('Error getting user info:', error);
      return null;
    }
  },

  async removeUserInfo(): Promise<void> {
    try {
      await AsyncStorage.removeItem(USER_INFO_KEY);
    } catch (error) {
      console.error('Error removing user info:', error);
    }
  },

  // 清除所有认证相关数据
  async clearAuth(): Promise<void> {
    try {
      await Promise.all([
        this.removeToken(),
        this.removeUserInfo(),
      ]);
    } catch (error) {
      console.error('Error clearing auth:', error);
    }
  },
};

