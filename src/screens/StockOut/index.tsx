import React, {useState} from 'react';
import {useRoute, useNavigation} from '@react-navigation/native';
import {Alert} from 'react-native';
import StockScreen from '../../components/StockScreen';
import {TerminalService} from '../../services/TerminalService';
import {mapDeviceData} from '../../utils/deviceDataMapper';

const StockOutScreen = () => {
  const navigation = useNavigation();
  const route = useRoute<any>();
  const routeData = route.params?.deviceData || {};
  const deviceData = mapDeviceData(routeData);
  const [loading, setLoading] = useState(false);

  const handleClaim = async () => {
    if (loading) {
      return;
    }

    if (!deviceData.apparatusConsumingId) {
      Alert.alert('错误', '设备ID不存在，无法领用');
      return;
    }

    setLoading(true);
    try {
      const result = await TerminalService.claimDevice(deviceData.apparatusConsumingId);

      if (result.code === 200) {
        Alert.alert('成功', '设备领用成功', [
          {
            text: '确定',
            onPress: () => {
              // 返回上一页并刷新数据
              navigation.goBack();
            },
          },
        ]);
      } else {
        Alert.alert('失败', result.msg || '领用失败，请重试');
      }
    } catch (error: any) {
      console.error('领用设备错误:', error);
      Alert.alert('错误', error.message || '网络请求失败，请重试');
    } finally {
      setLoading(false);
    }
  };

  return (
    <StockScreen
      title="智慧终端:出库"
      buttonText={loading ? '领用中...' : '领用'}
      deviceData={deviceData}
      onAction={handleClaim}
    />
  );
};

export default StockOutScreen;

