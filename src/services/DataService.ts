import apiClient from './apiClient';
import {terminalClient} from './TerminalService';

export interface DataQueryParams {
  pageNum?: number;
  pageSize?: number;
  apparatusCode?: string; // 终端号
  startDate?: string; // 开始日期
  endDate?: string; // 结束日期
}

export interface CollectionRecordParams {
  pageNum?: number;
  pageSize?: number;
  apparatusName?: string; // 设备名称
  apparatusCode?: string; // 设备型号
  apparatusFactoryCode?: string; // 设备工厂代码（终端号）
  startDate?: string; // 开始日期（格式：YYYY-MM-DD）
  endDate?: string; // 结束日期（格式：YYYY-MM-DD）
  beginCollectStartTime?: string; // 开始采集时间（格式：YYYY-MM-DD HH:mm:ss）
  endCollectStartTime?: string; // 结束采集时间（格式：YYYY-MM-DD HH:mm:ss）
}

export interface CollectionRecordItem {
  id: string;
  apparatusName?: string; // 设备名称
  apparatusCode?: string; // 设备型号
  apparatusFactoryCode?: string; // 设备工厂代码（终端号）
  sessionId?: string; // 会话ID
  collectData?: string; // 采集数据JSON字符串
  collectResults?: string; // 采集结果JSON字符串
  collectCategories?: number; // 采集类别
  collectStartTime?: string; // 采集开始时间
  collectEndTime?: string; // 采集结束时间
  // 解析后的字段（用于显示）
  terminalNo?: string; // 终端号
  model?: string; // 型号
  spec?: string; // 规格
  gas?: string; // 采气
  date?: string; // 日期
  status?: string; // 状态
  message?: string; // 消息
}

export interface CollectionRecordResponse {
  total: number;
  rows: CollectionRecordItem[];
  code: number;
  msg: string;
}

export interface DataQueryItem {
  id: string;
  terminalNo: string; // 终端号
  model: string; // 型号
  spec: string; // 规格(L)
  gas: string; // 采气(袋)
  date: string; // 采气日期
  apparatusCode?: string;
  apparatusModel?: string;
  specification?: string;
  gasCount?: number;
  collectionDate?: string;
}

export interface DataQueryResponse {
  total: number;
  rows: DataQueryItem[];
  code: number;
  msg: string;
}

export const DataService = {
  // 查询采集数据
  queryCollectionData: async (params: DataQueryParams = {}): Promise<DataQueryResponse> => {
    try {
      console.log('🚀 DataService.queryCollectionData 调用');
      console.log('  - 查询参数:', JSON.stringify(params, null, 2));

      const {
        pageNum = 1,
        pageSize = 10,
        apparatusCode,
        startDate,
        endDate,
      } = params;

      const queryParams: any = {
        pageNum,
        pageSize,
      };

      if (apparatusCode) {
        queryParams.apparatusCode = apparatusCode;
      }
      if (startDate) {
        queryParams.startDate = startDate;
      }
      if (endDate) {
        queryParams.endDate = endDate;
      }

      const response = await apiClient.get<DataQueryResponse>(
        '/lims/data/collection/list',
        {params: queryParams}
      );

      console.log('✅ DataService.queryCollectionData 成功');
      console.log('  - 返回数据:', JSON.stringify(response.data, null, 2));

      // 数据映射：将API返回的数据格式转换为UI需要的格式
      if (response.data.rows) {
        response.data.rows = response.data.rows.map((item: any) => ({
          id: item.id || item.collectionId || '',
          terminalNo: item.apparatusCode || item.terminalNo || '-',
          model: item.apparatusModel || item.model || '-',
          spec: item.specification || item.spec || '-',
          gas: String(item.gasCount || item.gas || 0),
          date: item.collectionDate || item.date || '-',
          // 保留原始数据
          ...item,
        }));
      }

      return response.data;
    } catch (error: any) {
      console.error('❌ DataService.queryCollectionData 失败');
      console.error('  - 错误:', error);
      if (error.response) {
        return error.response.data;
      }
      throw error;
    }
  },

  // 获取数据统计
  getDataStatistics: async (params: {
    apparatusCode?: string;
    startDate?: string;
    endDate?: string;
  }): Promise<any> => {
    try {
      console.log('🚀 DataService.getDataStatistics 调用');
      console.log('  - 查询参数:', JSON.stringify(params, null, 2));

      const response = await apiClient.get('/lims/data/collection/statistics', {
        params,
      });

      console.log('✅ DataService.getDataStatistics 成功');
      console.log('  - 返回数据:', JSON.stringify(response.data, null, 2));

      return response.data;
    } catch (error: any) {
      console.error('❌ DataService.getDataStatistics 失败');
      console.error('  - 错误:', error);
      if (error.response) {
        return error.response.data;
      }
      throw error;
    }
  },

  // 查询采集记录
  queryCollectionRecords: async (params: CollectionRecordParams = {}): Promise<CollectionRecordResponse> => {
    try {
      console.log('🚀 DataService.queryCollectionRecords 调用');
      console.log('  - 查询参数:', JSON.stringify(params, null, 2));

      const {
        pageNum = 1,
        pageSize = 10,
        apparatusName,
        apparatusCode,
        apparatusFactoryCode,
        startDate,
        endDate,
        beginCollectStartTime,
        endCollectStartTime,
      } = params;

      const queryParams: any = {
        pageNum,
        pageSize,
      };

      if (apparatusName) {
        queryParams.apparatusName = apparatusName;
      }
      if (apparatusCode) {
        queryParams.apparatusCode = apparatusCode;
      }
      if (apparatusFactoryCode) {
        queryParams.apparatusFactoryCode = apparatusFactoryCode;
      }

      // 优先使用 beginCollectStartTime 和 endCollectStartTime
      if (beginCollectStartTime) {
        queryParams.beginCollectStartTime = beginCollectStartTime;
      } else if (startDate) {
        // 如果没有提供完整时间，将日期转换为开始时间（00:00:00）
        queryParams.beginCollectStartTime = `${startDate} 00:00:00`;
      }

      if (endCollectStartTime) {
        queryParams.endCollectStartTime = endCollectStartTime;
      } else if (endDate) {
        // 如果没有提供完整时间，将日期转换为结束时间（23:59:59）
        queryParams.endCollectStartTime = `${endDate} 23:59:59`;
      }

      const response = await terminalClient.get<CollectionRecordResponse>(
        '/lims/collectionRecords/list',
        {params: queryParams}
      );

      console.log('✅ DataService.queryCollectionRecords 成功');
      console.log('  - 返回数据:', JSON.stringify(response.data, null, 2));

      // 数据映射：解析JSON字符串并转换为UI需要的格式
      if (response.data.rows) {
        response.data.rows = response.data.rows.map((item: any) => {
          // 解析 collectData JSON字符串
          let collectDataObj: any = {};
          if (item.collectData) {
            try {
              collectDataObj = JSON.parse(item.collectData);
            } catch (e) {
              console.warn('解析 collectData 失败:', e);
            }
          }

          // 解析 collectResults JSON字符串
          let collectResultsObj: any = {};
          if (item.collectResults) {
            try {
              collectResultsObj = JSON.parse(item.collectResults);
            } catch (e) {
              console.warn('解析 collectResults 失败:', e);
            }
          }

          // 提取日期（使用采集结束时间，如果没有则使用开始时间）
          const dateStr = item.collectEndTime || item.collectStartTime || '';
          const date = dateStr ? dateStr.split(' ')[0] : '-';

          return {
            ...item,
            // 显示字段
            terminalNo: item.apparatusFactoryCode || '-',
            model: item.apparatusCode || '-',
            spec: collectDataObj.specifications || '-',
            gas: collectDataObj.gasCount || collectDataObj.gas || '-',
            date,
            status: collectResultsObj.status || '-',
            message: collectResultsObj.message || '',
          };
        });
      }

      return response.data;
    } catch (error: any) {
      console.error('❌ DataService.queryCollectionRecords 失败');
      console.error('  - 错误:', error);
      if (error.response) {
        return error.response.data;
      }
      throw error;
    }
  },

  // 根据ID查询采集记录详情
  getCollectionRecordDetail: async (id: string): Promise<CollectionRecordItem> => {
    try {
      console.log('🚀 DataService.getCollectionRecordDetail 调用');
      console.log('  - 记录ID:', id);

      const response = await terminalClient.get<{
        code: number;
        msg: string;
        data: CollectionRecordItem;
      }>(`/lims/collectionRecords/${id}`);

      console.log('✅ DataService.getCollectionRecordDetail 成功');
      console.log('  - 返回数据:', JSON.stringify(response.data, null, 2));

      if (response.data.code === 200 && response.data.data) {
        const item = response.data.data;
        // 解析 collectData JSON字符串
        let collectDataObj: any = {};
        if (item.collectData) {
          try {
            collectDataObj = JSON.parse(item.collectData);
          } catch (e) {
            console.warn('解析 collectData 失败:', e);
          }
        }

        // 解析 collectResults JSON字符串
        let collectResultsObj: any = {};
        if (item.collectResults) {
          try {
            collectResultsObj = JSON.parse(item.collectResults);
          } catch (e) {
            console.warn('解析 collectResults 失败:', e);
          }
        }

        return {
          ...item,
          // 解析后的字段
          terminalNo: item.apparatusFactoryCode || '-',
          model: item.apparatusCode || '-',
          spec: collectDataObj.specifications || '-',
          gas: collectDataObj.gasCount || collectDataObj.gas || '-',
          status: collectResultsObj.status || '-',
          message: collectResultsObj.message || '',
        };
      }

      throw new Error(response.data.msg || '获取详情失败');
    } catch (error: any) {
      console.error('❌ DataService.getCollectionRecordDetail 失败');
      console.error('  - 错误:', error);
      if (error.response) {
        throw new Error(error.response.data?.msg || '获取详情失败');
      }
      throw error;
    }
  },
};

