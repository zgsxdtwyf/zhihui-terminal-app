import axios from 'axios';
import {Storage} from '../utils/storage';

// 任务相关接口使用独立 baseURL（与浏览器请求一致：prod-api 前缀）
const JOB_BASE_URL = 'https://lims.shsxt.cn/prod-api';
const JOB_CLIENT_ID = 'e5cd7e4891bf95d1d19206ce24a7b32e';

export const jobClient = axios.create({
  baseURL: JOB_BASE_URL,
  timeout: 10000,
  headers: {
    'Content-Type': 'application/json;charset=UTF-8',
    'Accept': 'application/json, text/plain, */*',
    'Accept-Language': 'zh_CN',
    'Content-Language': 'zh_CN',
    'ClientID': JOB_CLIENT_ID,
  },
});

// Request interceptor
jobClient.interceptors.request.use(
  async (config) => {
    console.log('=== [任务/Job] Request Interceptor Start ===');

    const token = await Storage.getToken();
    console.log('📝 [任务/Job] Token获取结果:');
    console.log('  - Token是否存在:', !!token);
    console.log('  - Token类型:', typeof token);
    console.log('  - Token长度:', token ? token.length : 0);
    console.log('  - Token前20字符:', token ? token.substring(0, 20) + '...' : 'null');
    console.log('  - Token后20字符:', token ? '...' + token.substring(token.length - 20) : 'null');

    if (token) {
      config.headers.Authorization = `Bearer ${token}`;
      console.log('✅ [任务/Job] Authorization header已设置');
      console.log('  - Authorization值:', `Bearer ${token.substring(0, 20)}...`);
    } else {
      console.warn('⚠️ [任务/Job] Token为空，未设置Authorization header');
    }

    console.log('📤 [任务/Job] 完整请求信息:');
    console.log('  - 完整URL:', `${config.baseURL}${config.url}`);
    console.log('  - Method:', config.method?.toUpperCase());
    console.log('  - BaseURL:', config.baseURL);
    console.log('  - Path:', config.url);
    console.log('  - ClientID:', config.headers.ClientID);
    const authHeader = config.headers.Authorization;
    const authStr = typeof authHeader === 'string' ? authHeader : String(authHeader || '');
    console.log('  - Authorization:', authStr ? `${authStr.substring(0, 30)}...` : '未设置');
    console.log('  - Headers:', JSON.stringify(config.headers, null, 2));
    console.log('  - Query Params:', JSON.stringify(config.params, null, 2));
    console.log('  - Request Body:', config.data ? JSON.stringify(config.data, null, 2) : 'null');
    console.log('=== [任务/Job] Request Interceptor End ===');

    return config;
  },
  (error) => {
    console.error('❌ [任务/Job] Request Interceptor Error:', error);
    return Promise.reject(error);
  }
);

// Response interceptor
jobClient.interceptors.response.use(
  (response) => {
    console.log('=== [任务/Job] Response Success ===');
    console.log('  - URL:', response.config?.url);
    console.log('  - Status:', response.status);
    console.log('  - StatusText:', response.statusText);
    console.log('  - Response Headers:', JSON.stringify(response.headers, null, 2));
    console.log('  - Response Data:', JSON.stringify(response.data, null, 2));
    console.log('===================================');
    return response;
  },
  (error) => {
    console.error('=== [任务/Job] Response Error ===');
    console.error('  - Error类型:', error.constructor?.name);
    console.error('  - Error Message:', error.message);

    if (error.response) {
      console.error('  - Response Status:', error.response.status);
      console.error('  - Response StatusText:', error.response.statusText);
      console.error('  - Response Headers:', JSON.stringify(error.response.headers, null, 2));
      console.error('  - Response Data:', JSON.stringify(error.response.data, null, 2));

      if (error.response.status === 401) {
        console.error('🔴 [任务/Job] 401认证失败分析:');
        console.error('  - 可能原因1: Token未设置或为空');
        console.error('  - 可能原因2: Token格式不正确');
        console.error('  - 可能原因3: Token已过期');
        console.error('  - 错误信息:', error.response.data?.msg || error.response.data?.message || '未知错误');
        const requestConfig = error.config;
        console.error('  - 请求中Authorization:', requestConfig?.headers?.Authorization ? '已设置' : '未设置');
      }
    } else if (error.request) {
      console.error('  - 说明: 请求已发送但未收到响应');
      console.error('  - Request:', error.request);
    } else {
      console.error('  - 说明: 请求配置错误');
      console.error('  - Config:', error.config);
    }
    console.error('===================================');
    return Promise.reject(error);
  }
);

// 任务查询参数
export interface TaskListParams {
  apparatusFactoryCode?: string; // 仪器出厂编码（终端号）
  status?: string; // 状态：0-执行成功 1-待执行 2-已取消
  pageNum?: number; // 页码，默认1
  pageSize?: number; // 每页条数，默认10
  orderByColumn?: string; // 排序字段
  isAsc?: string; // 排序方式：asc-升序 desc-降序
}

// 任务项
export interface TaskItem {
  id: number; // 主键ID（任务ID）
  tenantId: string; // 租户ID
  apparatusId: number; // 设备ID
  apparatusName: string; // 仪器名称
  apparatusCode: string; // 仪器编号
  apparatusFactoryCode: string; // 仪器出厂编码（终端号）
  sessionId: string | null; // 实验sessionid
  jobData: string; // 任务数据
  status: string; // 状态：0-执行成功 1-待执行 2-已取消
  jobStartTime: string; // 开始时间
  jobCancelTime?: string | null; // 取消时间
  collectionRecordsId?: string | null; // 采集记录ID，打印时用于请求 /lims/collectionRecords/{id}
  createDept: number; // 创建部门
  createBy: string; // 创建人
  createTime: string; // 创建时间
  updateBy: string; // 更新人
  updateTime: string; // 更新时间
}

// 任务列表响应
export interface TaskListResponse {
  code: number; // 响应码：200-成功
  msg: string; // 响应消息
  rows: TaskItem[]; // 数据列表
  total: number; // 总记录数
}

// 更新任务状态请求参数
export interface UpdateTaskStatusParams {
  id: number; // 任务ID
  status: string; // 状态：0-执行成功 1-待执行 2-已取消
}

// 通用响应
export interface CommonResponse {
  code: number; // 响应码：200-成功
  msg: string; // 响应消息
}

export const TaskService = {
  // 获取任务列表
  getTaskList: async (params: TaskListParams = {}): Promise<TaskListResponse> => {
    const requestParams = {
      pageNum: params.pageNum || 1,
      pageSize: params.pageSize || 10,
      orderByColumn: params.orderByColumn || 'jobStartTime',
      isAsc: params.isAsc || 'desc',
      ...(params.apparatusFactoryCode && {apparatusFactoryCode: params.apparatusFactoryCode}),
      ...(params.status && {status: params.status}),
    };
    try {
      console.log('📋 [任务管理] getTaskList 开始');
      console.log('  - 接口: GET /lims/job/list');
      console.log('  - 请求参数:', JSON.stringify(requestParams, null, 2));
      const response = await jobClient.get<TaskListResponse>('/lims/job/list', {
        params: requestParams,
      });
      const data = response.data;
      console.log('✅ [任务管理] getTaskList 成功');
      console.log('  - code:', data.code);
      console.log('  - msg:', data.msg);
      console.log('  - total:', data.total);
      console.log('  - rows 条数:', data.rows?.length ?? 0);
      if (data.rows?.length) {
        console.log('  - 首条数据摘要:', JSON.stringify(data.rows[0], null, 2));
      }
      return data;
    } catch (error: any) {
      console.error('❌ [任务管理] getTaskList 失败');
      console.error('  - 请求参数:', JSON.stringify(requestParams, null, 2));
      console.error('  - error.message:', error.message);
      console.error('  - error.response?.status:', error.response?.status);
      console.error('  - error.response?.data:', error.response?.data);
      throw error;
    }
  },

  // 更新任务状态（请求体与 curl 一致：id 为字符串）
  updateTaskStatus: async (params: UpdateTaskStatusParams): Promise<CommonResponse> => {
    const body = {id: String(params.id), status: params.status};
    try {
      console.log('📝 [任务管理] updateTaskStatus 开始');
      console.log('  - 接口: PUT /lims/job');
      console.log('  - 请求体:', JSON.stringify(body, null, 2));
      const response = await jobClient.put<CommonResponse>('/lims/job', body);
      const data = response.data;
      console.log('✅ [任务管理] updateTaskStatus 成功');
      console.log('  - code:', data.code);
      console.log('  - msg:', data.msg);
      return data;
    } catch (error: any) {
      console.error('❌ [任务管理] updateTaskStatus 失败');
      console.error('  - 请求体:', JSON.stringify(body, null, 2));
      console.error('  - error.message:', error.message);
      console.error('  - error.response?.status:', error.response?.status);
      console.error('  - error.response?.data:', error.response?.data);
      throw error;
    }
  },

  // 批量创建任务
  batchCreateTask: async (params: {
    apparatusFactoryCodes: string[];
    startTime: string;
    intervalHours: number;
    executionCount: number;
  }): Promise<CommonResponse> => {
    try {
      console.log('📝 [任务管理] batchCreateTask 开始');
      console.log('  - 接口: POST /lims/job/batchCreate');
      console.log('  - 请求体:', JSON.stringify(params, null, 2));
      const response = await jobClient.post<CommonResponse>('/lims/job/batchCreate', params);
      const data = response.data;
      console.log('✅ [任务管理] batchCreateTask 成功');
      console.log('  - code:', data.code);
      console.log('  - msg:', data.msg);
      return data;
    } catch (error: any) {
      console.error('❌ [任务管理] batchCreateTask 失败');
      console.error('  - 请求体:', JSON.stringify(params, null, 2));
      console.error('  - error.message:', error.message);
      console.error('  - error.response?.status:', error.response?.status);
      console.error('  - error.response?.data:', error.response?.data);
      throw error;
    }
  },
};
