import axios from 'axios';
import {Storage} from '../utils/storage';

const TERMINAL_BASE_URL = 'http://101.126.156.60:8083';
const CLIENT_ID = 'e5cd7e4891bf95d1d19206ce24a7b32e';

export const terminalClient = axios.create({
  baseURL: TERMINAL_BASE_URL,
  timeout: 10000,
  headers: {
    'Content-Type': 'application/json',
    'Accept': 'application/json, text/plain, */*',
    'Accept-Language': 'zh_CN',
    'ClientID': CLIENT_ID,
  },
});

// Request interceptor
terminalClient.interceptors.request.use(
  async (config) => {
    console.log('=== Terminal Request Interceptor Start ===');
    
    // 添加token到请求头
    const token = await Storage.getToken();
    console.log('📝 Token获取结果:');
    console.log('  - Token是否存在:', !!token);
    console.log('  - Token类型:', typeof token);
    console.log('  - Token长度:', token ? token.length : 0);
    console.log('  - Token前20字符:', token ? token.substring(0, 20) + '...' : 'null');
    console.log('  - Token后20字符:', token ? '...' + token.substring(token.length - 20) : 'null');
    
    if (token) {
      const authValue = `Bearer ${token}`;
      config.headers.Authorization = authValue;
      console.log('✅ Authorization header已设置');
      console.log('  - Authorization值:', `Bearer ${token.substring(0, 20)}...`);
    } else {
      console.warn('⚠️ Token为空，未设置Authorization header');
    }

    console.log('📤 完整请求信息:');
    console.log('  - URL:', `${config.baseURL}${config.url}`);
    console.log('  - Method:', config.method?.toUpperCase());
    console.log('  - BaseURL:', config.baseURL);
    console.log('  - Full URL:', config.url);
    console.log('  - ClientID:', config.headers.ClientID);
    const authHeader = config.headers.Authorization;
    const authStr = typeof authHeader === 'string' ? authHeader : String(authHeader || '');
    console.log('  - Authorization:', authStr ? `${authStr.substring(0, 30)}...` : '未设置');
    console.log('  - 所有Headers:', JSON.stringify(config.headers, null, 2));
    console.log('  - Query Params:', JSON.stringify(config.params, null, 2));
    console.log('  - Request Data:', config.data ? JSON.stringify(config.data, null, 2) : 'null');
    console.log('=== Terminal Request Interceptor End ===');
    
    return config;
  },
  (error) => {
    console.error('Terminal Request Error:', error);
    return Promise.reject(error);
  }
);

// Response interceptor
terminalClient.interceptors.response.use(
  (response) => {
    console.log('=== Terminal Response Success ===');
    console.log('  - Status:', response.status);
    console.log('  - StatusText:', response.statusText);
    console.log('  - Headers:', JSON.stringify(response.headers, null, 2));
    console.log('  - Response Data:', JSON.stringify(response.data, null, 2));
    console.log('===================================');
    return response;
  },
  (error) => {
    console.error('=== Terminal Response Error ===');
    console.error('  - Error类型:', error.constructor.name);
    console.error('  - Error Message:', error.message);
    
    if (error.response) {
      console.error('  - Response Status:', error.response.status);
      console.error('  - Response StatusText:', error.response.statusText);
      console.error('  - Response Headers:', JSON.stringify(error.response.headers, null, 2));
      console.error('  - Response Data:', JSON.stringify(error.response.data, null, 2));
      
      // 特别分析401错误
      if (error.response.status === 401) {
        console.error('🔴 401认证失败分析:');
        console.error('  - 可能原因1: Token未设置或为空');
        console.error('  - 可能原因2: Token格式不正确');
        console.error('  - 可能原因3: Token已过期');
        console.error('  - 可能原因4: Token与请求不匹配');
        console.error('  - 错误信息:', error.response.data?.msg || error.response.data?.message || '未知错误');
        
        // 检查请求中的token
        const requestConfig = error.config;
        console.error('  - 请求中的Authorization:', requestConfig.headers?.Authorization ? '已设置' : '未设置');
        if (requestConfig.headers?.Authorization) {
          const authHeader = requestConfig.headers.Authorization;
          console.error('  - Authorization值:', authHeader.substring(0, 50) + '...');
        }
      }
    } else if (error.request) {
      console.error('  - Request对象:', error.request);
      console.error('  - 说明: 请求已发送但未收到响应');
    } else {
      console.error('  - 说明: 请求配置错误');
      console.error('  - Config:', error.config);
    }
    
    console.error('===================================');
    return Promise.reject(error);
  }
);

export interface ApparatusConsumingItem {
  id: string;
  limsApparatusId: string;
  limsApparatusVo: {
    id: string;
    apparatusName: string;
    apparatusCode: string;
    apparatusModel: string | null;
    apparatusFactoryCode: string | null;
    onlineStatus: number | null;
    [key: string]: any;
  };
  consumingUser: string;
  consumingTime: string;
  returnUser: string | null;
  returnTime: string | null;
  remark: string | null;
  airtightness: number | null; // 气密性值
  airTightnessPassed?: boolean | null; // 气密性判断结果
  configSetting?: string | null; // 配置设置JSON字符串
}

// 配置设置接口
export interface DeviceConfigSetting {
  airTightnessThreshold: number; // 气密性阈值
  specifications: number[]; // 规格列表（数字数组，如[1,3,10,20]）
  cleaningNum: number; // 清洗次数限制
  maximum_detection_time?: number; // 最大检测时间（秒）
  interval_detection_time?: number; // 检测间隔时间（秒）
  flow_velocity?: number; // 流速
  pressure_threshold?: number; // 气密性检测-目标负压阈值 (默认13kPa)
  pressure_time_interval?: number; // 气密性检测-保压时间 (分钟，默认1分钟)
  pressure_verification?: number; // 气密性检测-允许压降阈值 (默认0.16kPa)
  intervalHoursList?: number[]; // 间隔时间列表 [2,4,8]
  executionCountList?: number[]; // 执行次数列表 [1,2,3,4]
}

export interface TerminalListResponse {
  total: number;
  rows: ApparatusConsumingItem[];
  code: number;
  msg: string;
}

export interface AvailableApparatusItem {
  id: string;
  apparatusTypeId: string | null;
  apparatusName: string;
  apparatusCode: string; // 型号
  apparatusModel: string | null;
  apparatusFactoryCode: string | null;
  apparatusDepartmentId: string | null;
  deptName: string | null;
  apparatusKeeperId: string | null;
  userName: string | null;
  isOnlineApparatus: number;
  apparatusState: string | null;
  onlineStatus: string | null;
  equCount: number;
  consumingUser: string | null;
  returnUser: string | null;
  returnTime: string | null;
  [key: string]: any;
}

export interface AvailableApparatusListResponse {
  total: number;
  rows: AvailableApparatusItem[];
  code: number;
  msg: string;
}

export interface TerminalListParams {
  pageNum?: number;
  pageSize?: number;
  apparatusCode?: string; // 型号
  status?: string; // 使用状态：在库/出库
}

export const TerminalService = {
  // 获取终端列表
  getTerminalList: async (params: TerminalListParams = {}): Promise<TerminalListResponse> => {
    console.log('🚀 TerminalService.getTerminalList 调用开始');
    console.log('  - 输入参数:', JSON.stringify(params, null, 2));
    
    try {
      // 先检查token
      const token = await Storage.getToken();
      console.log('  - 当前Token状态:', token ? `存在 (长度: ${token.length})` : '不存在');
      
      const {
        pageNum = 1,
        pageSize = 10,
        apparatusCode,
      } = params;

      const queryParams: any = {
        pageNum,
        pageSize,
      };

      // 如果有型号，添加到查询参数
      if (apparatusCode) {
        queryParams.apparatusCode = apparatusCode;
      }

      // 如果有状态，添加到查询参数（根据returnTime判断：有returnTime为"在库"，无returnTime为"出库"）
      // 这个可能需要根据实际API调整

      console.log('  - 最终查询参数:', JSON.stringify(queryParams, null, 2));
      console.log('  - 请求URL: /lims/apparatusConsuming/list');
      
      const response = await terminalClient.get<TerminalListResponse>(
        '/lims/apparatusConsuming/list',
        {params: queryParams}
      );
      
      console.log('✅ TerminalService.getTerminalList 成功');
      console.log('  - 返回数据code:', response.data.code);
      console.log('  - 返回数据msg:', response.data.msg);
      console.log('  - 返回数据total:', response.data.total);
      console.log('  - 返回数据rows数量:', response.data.rows?.length || 0);
      
      return response.data;
    } catch (error: any) {
      console.error('❌ TerminalService.getTerminalList 失败');
      console.error('  - 错误类型:', error.constructor.name);
      console.error('  - 错误消息:', error.message);
      
      if (error.response) {
        console.error('  - 响应状态:', error.response.status);
        console.error('  - 响应数据:', JSON.stringify(error.response.data, null, 2));
        
        // 如果是401错误，返回错误数据以便UI处理
        if (error.response.status === 401) {
          return error.response.data;
        }
      }
      
      throw error;
    }
  },

  // 领用设备（出库）- 从可用设备列表领用
  claimAvailableDevice: async (limsApparatusId: string): Promise<any> => {
    try {
      console.log('🚀 TerminalService.claimAvailableDevice 调用');
      console.log('  - limsApparatusId:', limsApparatusId);

      const response = await terminalClient.post(
        '/lims/apparatusConsuming',
        {
          limsApparatusId,
        }
      );

      console.log('✅ TerminalService.claimAvailableDevice 成功');
      console.log('  - 返回数据:', JSON.stringify(response.data, null, 2));

      return response.data;
    } catch (error: any) {
      console.error('❌ TerminalService.claimAvailableDevice 失败');
      console.error('  - 错误:', error);
      if (error.response) {
        return error.response.data;
      }
      throw error;
    }
  },

  // 领用设备（出库）- 从个人设备列表领用
  claimDevice: async (apparatusConsumingId: string, remark?: string): Promise<any> => {
    try {
      console.log('🚀 TerminalService.claimDevice 调用');
      console.log('  - apparatusConsumingId:', apparatusConsumingId);
      console.log('  - remark:', remark);

      const response = await terminalClient.post(
        '/lims/apparatusConsuming/claim',
        {
          id: apparatusConsumingId,
          remark: remark || '',
        }
      );

      console.log('✅ TerminalService.claimDevice 成功');
      console.log('  - 返回数据:', JSON.stringify(response.data, null, 2));

      return response.data;
    } catch (error: any) {
      console.error('❌ TerminalService.claimDevice 失败');
      console.error('  - 错误:', error);
      if (error.response) {
        return error.response.data;
      }
      throw error;
    }
  },

  // 归还设备（使用DELETE接口）
  returnDevice: async (apparatusConsumingId: string): Promise<any> => {
    try {
      console.log('🚀 TerminalService.returnDevice 调用');
      console.log('  - apparatusConsumingId:', apparatusConsumingId);

      const response = await terminalClient.delete(
        `/lims/apparatusConsuming/back/${apparatusConsumingId}`
      );

      console.log('✅ TerminalService.returnDevice 成功');
      console.log('  - 返回数据:', JSON.stringify(response.data, null, 2));

      return response.data;
    } catch (error: any) {
      console.error('❌ TerminalService.returnDevice 失败');
      console.error('  - 错误:', error);
      if (error.response) {
        return error.response.data;
      }
      throw error;
    }
  },

  // 归还设备（带备注，使用POST接口）
  returnDeviceWithRemark: async (apparatusConsumingId: string, remark?: string): Promise<any> => {
    try {
      console.log('🚀 TerminalService.returnDeviceWithRemark 调用');
      console.log('  - apparatusConsumingId:', apparatusConsumingId);
      console.log('  - remark:', remark);

      const response = await terminalClient.post(
        '/lims/apparatusConsuming/return',
        {
          id: apparatusConsumingId,
          remark: remark || '',
        }
      );

      console.log('✅ TerminalService.returnDeviceWithRemark 成功');
      console.log('  - 返回数据:', JSON.stringify(response.data, null, 2));

      return response.data;
    } catch (error: any) {
      console.error('❌ TerminalService.returnDeviceWithRemark 失败');
      console.error('  - 错误:', error);
      if (error.response) {
        return error.response.data;
      }
      throw error;
    }
  },

  // 移除设备（删除）
  removeDevice: async (apparatusConsumingId: string): Promise<any> => {
    try {
      console.log('🚀 TerminalService.removeDevice 调用');
      console.log('  - apparatusConsumingId:', apparatusConsumingId);

      const response = await terminalClient.delete(
        `/lims/apparatusConsuming/${apparatusConsumingId}`
      );

      console.log('✅ TerminalService.removeDevice 成功');
      console.log('  - 返回数据:', JSON.stringify(response.data, null, 2));

      return response.data;
    } catch (error: any) {
      console.error('❌ TerminalService.removeDevice 失败');
      console.error('  - 错误:', error);
      if (error.response) {
        return error.response.data;
      }
      throw error;
    }
  },

  // 获取设备详情
  getDeviceDetail: async (apparatusCode: string): Promise<any> => {
    try {
      console.log('🚀 TerminalService.getDeviceDetail 调用');
      console.log('  - apparatusCode:', apparatusCode);

      const response = await terminalClient.get(
        `/lims/apparatus/detail/${apparatusCode}`
      );

      console.log('✅ TerminalService.getDeviceDetail 成功');
      console.log('  - 返回数据:', JSON.stringify(response.data, null, 2));

      return response.data;
    } catch (error: any) {
      console.error('❌ TerminalService.getDeviceDetail 失败');
      console.error('  - 错误:', error);
      if (error.response) {
        return error.response.data;
      }
      throw error;
    }
  },

  // 更新气密性
  updateAirtightness: async (id: string, airtightness: number): Promise<any> => {
    try {
      console.log('🚀 TerminalService.updateAirtightness 调用');
      console.log('  - id:', id);
      console.log('  - airtightness:', airtightness);

      const response = await terminalClient.put(
        '/lims/apparatusConsuming',
        {
          id,
          airtightness,
        }
      );

      console.log('✅ TerminalService.updateAirtightness 成功');
      console.log('  - 返回数据:', JSON.stringify(response.data, null, 2));

      return response.data;
    } catch (error: any) {
      console.error('❌ TerminalService.updateAirtightness 失败');
      console.error('  - 错误:', error);
      if (error.response) {
        return error.response.data;
      }
      throw error;
    }
  },

  // 获取可用终端设备列表
  getAvailableTerminalList: async (params: {pageNum?: number; pageSize?: number; apparatusCode?: string} = {}): Promise<any> => {
    try {
      console.log('🚀 TerminalService.getAvailableTerminalList 调用开始');
      console.log('  - 输入参数:', JSON.stringify(params, null, 2));

      const token = await Storage.getToken();
      console.log('  - 当前Token状态:', token ? `存在 (长度: ${token.length})` : '不存在');

      const {
        pageNum = 1,
        pageSize = 10,
        apparatusCode,
      } = params;

      const queryParams: any = {
        pageNum,
        pageSize,
      };

      // 如果有型号，添加到查询参数
      if (apparatusCode) {
        queryParams.apparatusCode = apparatusCode;
      }

      console.log('  - 最终查询参数:', JSON.stringify(queryParams, null, 2));
      console.log('  - 请求URL: /lims/apparatus/available');

      const response = await terminalClient.get(
        '/lims/apparatus/available',
        {params: queryParams}
      );

      console.log('✅ TerminalService.getAvailableTerminalList 成功');
      console.log('  - 返回数据code:', response.data.code);
      console.log('  - 返回数据msg:', response.data.msg);
      console.log('  - 返回数据total:', response.data.total);
      console.log('  - 返回数据rows数量:', response.data.rows?.length || 0);

      return response.data;
    } catch (error: any) {
      console.error('❌ TerminalService.getAvailableTerminalList 失败');
      console.error('  - 错误类型:', error.constructor.name);
      console.error('  - 错误消息:', error.message);

      if (error.response) {
        console.error('  - 响应状态:', error.response.status);
        console.error('  - 响应数据:', JSON.stringify(error.response.data, null, 2));

        if (error.response.status === 401) {
          return error.response.data;
        }
      }

      throw error;
    }
  },
};

