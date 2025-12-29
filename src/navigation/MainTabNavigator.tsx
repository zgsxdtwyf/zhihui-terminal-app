import React from 'react';
import {createBottomTabNavigator} from '@react-navigation/bottom-tabs';
import {Text} from 'react-native';

import MainHome from '../screens/MainHome';
import TerminalScreen from '../screens/Terminal';
import AvailableTerminalScreen from '../screens/AvailableTerminal';
import DataScreen from '../screens/DataQuery';
import MineScreen from '../screens/Mine';

const Tab = createBottomTabNavigator();

const MainTabNavigator = () => {
  return (
    <Tab.Navigator
      screenOptions={({route}) => ({
        headerShown: false,
        tabBarActiveTintColor: '#165DFF',
        tabBarInactiveTintColor: '#86909C',
        tabBarStyle: {
          height: 60,
          paddingBottom: 8,
          paddingTop: 8,
        },
        tabBarIcon: ({color}) => {
          let iconName;
          if (route.name === 'Home') {
            iconName = '🏠';
          } else if (route.name === 'Terminal') {
            iconName = '📱';
          } else if (route.name === 'AvailableTerminal') {
            iconName = '🔧';
          } else if (route.name === 'Data') {
            iconName = '📊';
          } else if (route.name === 'Mine') {
            iconName = '👤';
          }
          return <Text style={{fontSize: 24, color}}>{iconName}</Text>;
        },
        tabBarLabelStyle: {
           fontSize: 12,
        }
      })}>
      <Tab.Screen 
        name="Home" 
        component={MainHome} 
        options={{title: '首页'}}
      />
      <Tab.Screen 
        name="Terminal" 
        component={TerminalScreen} 
        options={{title: '个人设备'}}
      />
      <Tab.Screen 
        name="AvailableTerminal" 
        component={AvailableTerminalScreen} 
        options={{title: '终端设备'}}
      />
      <Tab.Screen 
        name="Data" 
        component={DataScreen} 
        options={{title: '数据查询'}}
      />
      <Tab.Screen 
        name="Mine" 
        component={MineScreen} 
        options={{title: '我的'}}
      />
    </Tab.Navigator>
  );
};

export default MainTabNavigator;

