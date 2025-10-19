import React from 'react';
import {Platform} from 'react-native';
import 'react-native-gesture-handler';
import {SafeAreaProvider} from 'react-native-safe-area-context';
import {DefaultTheme, NavigationContainer} from '@react-navigation/native';

import AppNavigator from './src/navigation/AppNavigator';

const customTheme = {
  ...DefaultTheme,
  colors: {
    ...DefaultTheme.colors,
    background: '#FFFFFF',
    primary: '#613EEA',
  },
};

export default () => {
  return (
    <SafeAreaProvider>
      <NavigationContainer theme={customTheme}>
        <AppNavigator />
      </NavigationContainer>
    </SafeAreaProvider>
  );
};
