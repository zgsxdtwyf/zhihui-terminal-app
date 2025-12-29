import authClient from './authClient';
import {Storage} from '../utils/storage';

export interface LoginResult {
  access_token: string;
  client_id: string;
  expire_in: number;
  message?: string;
  code?: number;
}

export const AuthService = {
  login: async (username: string, password: string): Promise<LoginResult | any> => {
    try {
      const response = await authClient.post('/auth/login', {
        username,
        password,
        grantType: 'password',
        tenantId: '864713', // 正确的租户ID
        clientId: 'e5cd7e4891bf95d1d19206ce24a7b32e',
      });

      // 保存token和用户信息
      console.log('🔐 AuthService.login 处理登录响应');
      console.log('  - Response Data:', JSON.stringify(response.data, null, 2));

      // 检查响应结构：可能是 response.data.access_token 或 response.data.data.access_token
      let accessToken = null;
      let clientId = null;
      let expireIn = null;

      if (response.data.access_token) {
        // 直接在 data 中
        accessToken = response.data.access_token;
        clientId = response.data.client_id;
        expireIn = response.data.expire_in;
        console.log('  - Token位置: response.data.access_token');
      } else if (response.data.data && response.data.data.access_token) {
        // 在 data.data 中
        accessToken = response.data.data.access_token;
        clientId = response.data.data.client_id;
        expireIn = response.data.data.expire_in;
        console.log('  - Token位置: response.data.data.access_token');
      }

      if (accessToken) {
        console.log('  - ✅ 检测到access_token，准备保存');
        console.log('  - access_token长度:', accessToken.length);
        console.log('  - access_token前50字符:', accessToken.substring(0, 50) + '...');
        console.log('  - access_token后50字符:', '...' + accessToken.substring(accessToken.length - 50));

        await Storage.setToken(accessToken);

        // 验证token是否保存成功
        const savedToken = await Storage.getToken();
        console.log('  - Token保存验证:', savedToken ? '✅ 成功' : '❌ 失败');
        if (savedToken) {
          const isMatch = savedToken === accessToken;
          console.log('  - 保存的Token与返回的Token是否一致:', isMatch ? '✅ 是' : '❌ 否');
          if (!isMatch) {
            console.error('  - ⚠️ Token不匹配！');
            console.error('  - 返回的Token:', accessToken.substring(0, 50) + '...');
            console.error('  - 保存的Token:', savedToken.substring(0, 50) + '...');
          }
        }

        // 尝试从响应中提取更多用户信息
        const userInfoData: any = {
          username,
          client_id: clientId,
          expire_in: expireIn,
        };

        // 如果响应中包含用户详细信息，也保存下来
        const responseData = response.data.data || response.data;
        if (responseData) {
          // 尝试提取常见的用户信息字段
          if (responseData.name) {
            userInfoData.name = responseData.name;
          }
          if (responseData.phone) {
            userInfoData.phone = responseData.phone;
          }
          if (responseData.mobile) {
            userInfoData.phone = responseData.mobile;
          }
          if (responseData.companyName) {
            userInfoData.companyName = responseData.companyName;
          }
          if (responseData.company) {
            userInfoData.companyName = responseData.company;
          }
          if (responseData.departmentName) {
            userInfoData.departmentName = responseData.departmentName;
          }
          if (responseData.department) {
            userInfoData.departmentName = responseData.department;
          }
          if (responseData.role) {
            userInfoData.role = responseData.role;
          }
          if (responseData.roleName) {
            userInfoData.role = responseData.roleName;
          }
          if (responseData.avatar) {
            userInfoData.avatar = responseData.avatar;
          }
        }

        await Storage.setUserInfo(userInfoData);
        console.log('  - ✅ 用户信息已保存:', Object.keys(userInfoData));
      } else {
        console.warn('  - ⚠️ 响应中未找到access_token');
        console.warn('  - 响应数据结构:', Object.keys(response.data));
        if (response.data.data) {
          console.warn('  - data对象结构:', Object.keys(response.data.data));
        }
      }

      return response.data;
    } catch (error: any) {
      console.error('AuthService login error:', error);
      if (error.response) {
        return error.response.data;
      }
      return { message: error.message };
    }
  },

  logout: async (): Promise<void> => {
    try {
      // 清除本地存储的认证信息
      await Storage.clearAuth();
      console.log('Logout successful, auth data cleared');
    } catch (error) {
      console.error('AuthService logout error:', error);
    }
  },

  getToken: async (): Promise<string | null> => {
    return await Storage.getToken();
  },

  isAuthenticated: async (): Promise<boolean> => {
    const token = await Storage.getToken();
    return !!token;
  },
};
