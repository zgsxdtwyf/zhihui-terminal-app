import apiClient from './apiClient';
import {Storage} from '../utils/storage';

export interface UserInfo {
  id?: string;
  username?: string;
  userName?: string;
  name?: string;
  phone?: string;
  companyName?: string;
  departmentName?: string;
  deptName?: string;
  role?: string;
  avatar?: string;
}

export const UserService = {
  // 获取当前用户信息
  getCurrentUser: async (): Promise<UserInfo | null> => {
    try {
      console.log('🚀 UserService.getCurrentUser 调用');
      // 尝试从API获取用户信息
      const response = await apiClient.get('/lims/user/info');
      console.log('✅ UserService.getCurrentUser API调用成功');
      console.log('  - 返回数据:', JSON.stringify(response.data, null, 2));

      if (response.data && response.data.data) {
        const userInfo = response.data.data;
        // 保存到本地存储
        await Storage.setUserInfo(userInfo);
        return userInfo;
      } else if (response.data && response.data.code === 200) {
        // 如果数据直接在data中
        const userInfo = response.data.data || response.data;
        await Storage.setUserInfo(userInfo);
        return userInfo;
      }
      return null;
    } catch (error: any) {
      console.log('⚠️ UserService.getCurrentUser API调用失败，尝试从本地存储获取:', error.message);
      // 如果API调用失败，从本地存储获取
      const localUserInfo = await Storage.getUserInfo();
      return localUserInfo;
    }
  },

  // 更新用户信息
  updateUserInfo: async (userInfo: Partial<UserInfo>): Promise<any> => {
    try {
      console.log('🚀 UserService.updateUserInfo 调用');
      console.log('  - 用户信息:', JSON.stringify(userInfo, null, 2));

      // 先尝试调用API更新
      try {
        const response = await apiClient.put('/lims/user/info', userInfo);
        console.log('✅ UserService.updateUserInfo API调用成功');
        console.log('  - 返回数据:', JSON.stringify(response.data, null, 2));

        if (response.data && response.data.data) {
          await Storage.setUserInfo(response.data.data);
          return response.data;
        }
      } catch (apiError: any) {
        console.log('⚠️ UserService.updateUserInfo API调用失败，仅更新本地存储:', apiError.message);
      }

      // 无论如何都更新本地存储
      await Storage.setUserInfo(userInfo);
      return {code: 200, msg: '更新成功', data: userInfo};
    } catch (error) {
      console.error('❌ UserService.updateUserInfo 失败:', error);
      throw error;
    }
  },

  // 修改密码
  changePassword: async (oldPassword: string, newPassword: string): Promise<any> => {
    try {
      console.log('🚀 UserService.changePassword 调用');

      const response = await apiClient.post('/lims/user/change-password', {
        oldPassword,
        newPassword,
      });

      console.log('✅ UserService.changePassword 成功');
      console.log('  - 返回数据:', JSON.stringify(response.data, null, 2));

      return response.data;
    } catch (error: any) {
      console.error('❌ UserService.changePassword 失败');
      console.error('  - 错误:', error);
      if (error.response) {
        return error.response.data;
      }
      throw error;
    }
  },
};

