import {ApparatusConsumingItem} from '../services/TerminalService';

export interface MappedDeviceData {
  code: string;
  name: string;
  model: string;
  holder: string;
  specification: string;
  checkoutTime: string;
  quantity: number;
  // 保留原始数据以便后续使用
  fullItem?: ApparatusConsumingItem;
  apparatusConsumingId?: string;
}

/**
 * 将API返回的设备数据映射为统一的格式
 */
export const mapDeviceData = (routeData: any): MappedDeviceData => {
  const apparatus = routeData.limsApparatusVo || routeData.apparatus || {};
  const item = routeData.fullItem || routeData;

  return {
    code: routeData.code || routeData.apparatusCode || apparatus.apparatusCode || 'CT9001',
    name: routeData.name || routeData.apparatusName || apparatus.apparatusName || '智能采气桶',
    model: routeData.model || routeData.apparatusModel || apparatus.apparatusModel || 'sxt0001',
    holder: routeData.holder || routeData.consumingUser || item.consumingUser || '未知',
    specification: routeData.specification ||
                   routeData.spec ||
                   routeData.apparatusRange ||
                   apparatus.apparatusRange ||
                   '10L',
    checkoutTime: routeData.checkoutTime ||
                  routeData.consumingTime ||
                  item.consumingTime ||
                  new Date().toISOString().split('T')[0],
    quantity: routeData.quantity || 1,
    fullItem: item,
    apparatusConsumingId: item.id || routeData.id,
  };
};

