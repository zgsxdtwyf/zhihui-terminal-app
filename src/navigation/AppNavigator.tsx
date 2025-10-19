import React from 'react';
import {GestureHandlerRootView} from 'react-native-gesture-handler';
import {createNativeStackNavigator} from '@react-navigation/native-stack';

import MainHome from '../screens/MainHome';
import Ledger from '../screens/Ledger';
import Settings from '../screens/Settings';

export type TRootStackParamList = {
  MainHome: undefined;
  Ledger: undefined;
  Settings: undefined;
};

const Stack = createNativeStackNavigator<TRootStackParamList>();

const AppNavigator = () => {
  return (
    <GestureHandlerRootView style={{flex: 1}}>
      <Stack.Navigator
        initialRouteName="MainHome"
        screenOptions={{headerShown: false}}>
        <Stack.Screen name="MainHome" component={MainHome} />
        <Stack.Screen name="Ledger" component={Ledger} />
        <Stack.Screen name="Settings" component={Settings} />
      </Stack.Navigator>
    </GestureHandlerRootView>
  );
};

export default AppNavigator;
