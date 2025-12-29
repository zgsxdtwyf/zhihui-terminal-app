import axios from 'axios';
import {Storage} from '../utils/storage';

// Default config
const DEFAULT_BASE_URL = 'http://101.126.156.60:8085';

const apiClient = axios.create({
  baseURL: DEFAULT_BASE_URL,
  timeout: 10000,
  headers: {
    'Content-Type': 'application/json',
  },
});

// Request interceptor
apiClient.interceptors.request.use(
  async (config) => {
    // 添加token到请求头
    const token = await Storage.getToken();
    if (token) {
      config.headers.Authorization = `Bearer ${token}`;
    }

    console.log('--- Request ---');
    console.log(`URL: ${config.baseURL}${config.url}`);
    console.log(`Method: ${config.method?.toUpperCase()}`);
    console.log('Headers:', config.headers);
    console.log('Params:', config.params);
    console.log('Data:', config.data);
    console.log('---------------');
    return config;
  },
  (error) => {
    console.error('Request Error:', error);
    return Promise.reject(error);
  }
);

// Response interceptor
apiClient.interceptors.response.use(
  (response) => {
    console.log('--- Response ---');
    console.log(`Status: ${response.status}`);
    console.log('Data:', JSON.stringify(response.data, null, 2));
    console.log('----------------');
    return response;
  },
  (error) => {
    console.log('--- Response Error ---');
    if (error.response) {
      console.log(`Status: ${error.response.status}`);
      console.log('Data:', error.response.data);
    } else {
      console.log('Error Message:', error.message);
    }
    console.log('----------------------');
    return Promise.reject(error);
  }
);

export const setBaseUrl = (url: string) => {
  apiClient.defaults.baseURL = url;
};

export default apiClient;

