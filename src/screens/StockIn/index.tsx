import React, {useState} from 'react';
import {useRoute, useNavigation} from '@react-navigation/native';
import {Alert} from 'react-native';
import StockScreen from '../../components/StockScreen';
import {TerminalService} from '../../services/TerminalService';
import {mapDeviceData} from '../../utils/deviceDataMapper';

const StockInScreen = () => {
  const navigation = useNavigation();
  const route = useRoute<any>();
  const routeData = route.params?.deviceData || {};
  const deviceData = mapDeviceData(routeData);
  const [loading, setLoading] = useState(false);

  const handleReturn = async () => {
    if (loading) {
      return;
    }

    if (!deviceData.apparatusConsumingId) {
      Alert.alert('错误', '设备ID不存在，无法归还');
      return;
    }

    setLoading(true);
    try {
      const result = await TerminalService.returnDevice(deviceData.apparatusConsumingId);

      if (result.code === 200) {
        Alert.alert('成功', '设备归还成功', [
          {
            text: '确定',
            onPress: () => {
              // 返回上一页并刷新数据
              navigation.goBack();
            },
          },
        ]);
      } else {
        Alert.alert('失败', result.msg || '归还失败，请重试');
      }
    } catch (error: any) {
      console.error('归还设备错误:', error);
      Alert.alert('错误', error.message || '网络请求失败，请重试');
    } finally {
      setLoading(false);
    }
  };

  return (
    <StockScreen
      title="智慧终端:入库"
      buttonText={loading ? '归还中...' : '归还'}
      deviceData={deviceData}
      onAction={handleReturn}
    />
  );
};

export default StockInScreen;

