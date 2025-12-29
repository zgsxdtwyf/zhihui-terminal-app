import {terminalClient} from './TerminalService';

export interface NoticeItem {
  noticeId: string;
  noticeTitle: string;
  noticeType: string;
  noticeContent: string;
  status: string;
  remark: string | null;
  createBy: string;
  createByName: string;
  createTime: string;
}

export interface NoticeListResponse {
  total: number;
  rows: NoticeItem[];
  code: number;
  msg: string;
}

export const AnnouncementService = {
  // 获取系统公告列表
  getAnnouncementList: async (params: {
    pageNum?: number;
    pageSize?: number;
  } = {}): Promise<NoticeListResponse> => {
    try {
      console.log('🚀 AnnouncementService.getAnnouncementList 调用');
      console.log('  - 查询参数:', JSON.stringify(params, null, 2));

      const {
        pageNum = 1,
        pageSize = 10,
      } = params;

      const response = await terminalClient.get<NoticeListResponse>(
        '/system/notice/list',
        {
          params: {
            pageNum,
            pageSize,
          },
        }
      );

      console.log('✅ AnnouncementService.getAnnouncementList 成功');
      console.log('  - 返回数据:', JSON.stringify(response.data, null, 2));

      return response.data;
    } catch (error: any) {
      console.error('❌ AnnouncementService.getAnnouncementList 失败');
      console.error('  - 错误:', error);
      if (error.response) {
        return error.response.data;
      }
      throw error;
    }
  },

  // 获取公告详情
  getAnnouncementDetail: async (id: string): Promise<{
    code: number;
    msg: string;
    data: NoticeItem;
  }> => {
    try {
      console.log('🚀 AnnouncementService.getAnnouncementDetail 调用');
      console.log('  - 公告ID:', id);
      console.log('  - 请求URL: /system/notice/' + id);

      const response = await terminalClient.get<{
        code: number;
        msg: string;
        data: NoticeItem;
      }>(`/system/notice/${id}`);

      console.log('✅ AnnouncementService.getAnnouncementDetail 成功');
      console.log('  - 响应状态:', response.status);
      console.log('  - 响应数据:', JSON.stringify(response.data, null, 2));
      console.log('  - code:', response.data?.code);
      console.log('  - msg:', response.data?.msg);
      console.log('  - data:', JSON.stringify(response.data?.data, null, 2));

      return response.data;
    } catch (error: any) {
      console.error('❌ AnnouncementService.getAnnouncementDetail 失败');
      console.error('  - 错误类型:', error.constructor.name);
      console.error('  - 错误消息:', error.message);
      if (error.response) {
        console.error('  - 响应状态:', error.response.status);
        console.error('  - 响应数据:', JSON.stringify(error.response.data, null, 2));
        return error.response.data;
      }
      throw error;
    }
  },
};

