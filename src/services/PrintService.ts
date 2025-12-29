import apiClient from './apiClient';

export interface PrintData {
  number: string; // 编号
  location: string; // 地点
  time: string; // 时间
  airtightness: string; // 气密性
  capacity: string; // 气袋容量
  apparatusCode?: string; // 设备编码
  collectionId?: string; // 采集ID
}

export const PrintService = {
  // 打印采集信息
  printCollectionInfo: async (printData: PrintData): Promise<any> => {
    try {
      console.log('🚀 PrintService.printCollectionInfo 调用');
      console.log('  - 打印数据:', JSON.stringify(printData, null, 2));

      const response = await apiClient.post('/lims/print/collection', {
        apparatusCode: printData.apparatusCode || printData.number,
        location: printData.location,
        collectionTime: printData.time,
        airtightness: printData.airtightness,
        capacity: printData.capacity,
        collectionId: printData.collectionId,
      });

      console.log('✅ PrintService.printCollectionInfo 成功');
      console.log('  - 返回数据:', JSON.stringify(response.data, null, 2));

      return response.data;
    } catch (error: any) {
      console.error('❌ PrintService.printCollectionInfo 失败');
      console.error('  - 错误:', error);
      if (error.response) {
        return error.response.data;
      }
      throw error;
    }
  },

  // 获取打印模板
  getPrintTemplate: async (templateType: string = 'collection'): Promise<any> => {
    try {
      console.log('🚀 PrintService.getPrintTemplate 调用');
      console.log('  - 模板类型:', templateType);

      const response = await apiClient.get(`/lims/print/template/${templateType}`);

      console.log('✅ PrintService.getPrintTemplate 成功');
      console.log('  - 返回数据:', JSON.stringify(response.data, null, 2));

      return response.data;
    } catch (error: any) {
      console.error('❌ PrintService.getPrintTemplate 失败');
      console.error('  - 错误:', error);
      if (error.response) {
        return error.response.data;
      }
      throw error;
    }
  },
};

