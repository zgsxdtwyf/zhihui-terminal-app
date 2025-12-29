import React from 'react';
import {GestureHandlerRootView} from 'react-native-gesture-handler';
import {createNativeStackNavigator} from '@react-navigation/native-stack';

import LoginScreen from '../screens/Login';
import MainTabNavigator from './MainTabNavigator';
import DeviceDetailScreen from '../screens/DeviceDetail';
import StockDetailScreen from '../screens/StockDetail';
import StockOutScreen from '../screens/StockOut';
import StockInScreen from '../screens/StockIn';
import PrintScreen from '../screens/Print';
import AnnouncementScreen from '../screens/Announcement';
import AnnouncementDetailScreen from '../screens/AnnouncementDetail';
import {ApparatusConsumingItem} from '../services/TerminalService';

// Keep old screens accessible if needed, or remove them
// import Ledger from '../screens/Ledger';
// import Settings from '../screens/Settings';

export type TRootStackParamList = {
  Login: undefined;
  MainTabs: undefined;
  DeviceDetail: {deviceId?: string; deviceData?: ApparatusConsumingItem};
  StockDetail: undefined;
  StockOut: {deviceData?: any};
  StockIn: {deviceData?: any};
  Print: {
    recordId?: string; // 采集记录ID
    number?: string; // 兼容旧参数
    location?: string;
    time?: string;
    airtightness?: string;
    capacity?: string;
  };
  Announcement: undefined;
  AnnouncementDetail: {
    noticeId: string;
  };
};

const Stack = createNativeStackNavigator<TRootStackParamList>();

const AppNavigator = () => {
  return (
    <GestureHandlerRootView style={{flex: 1}}>
      <Stack.Navigator
        initialRouteName="Login"
        screenOptions={{headerShown: false}}>
        <Stack.Screen name="Login" component={LoginScreen} />
        <Stack.Screen name="MainTabs" component={MainTabNavigator} />
        <Stack.Screen name="DeviceDetail" component={DeviceDetailScreen} />
        <Stack.Screen name="StockDetail" component={StockDetailScreen} />
        <Stack.Screen name="StockOut" component={StockOutScreen} />
        <Stack.Screen name="StockIn" component={StockInScreen} />
        <Stack.Screen name="Print" component={PrintScreen} />
        <Stack.Screen name="Announcement" component={AnnouncementScreen} />
        <Stack.Screen name="AnnouncementDetail" component={AnnouncementDetailScreen} />
      </Stack.Navigator>
    </GestureHandlerRootView>
  );
};

export default AppNavigator;
