import React, {useState} from 'react';
import {
  View,
  Text,
  TextInput,
  TouchableOpacity,
  StyleSheet,
  SafeAreaView,
  StatusBar,
  Alert,
  ActivityIndicator,
  Image,
} from 'react-native';
import {useNavigation} from '@react-navigation/native';
import {useSafeAreaInsets} from 'react-native-safe-area-context';
import {AuthService} from '../../services/AuthService';

const LoginScreen = () => {
  const navigation = useNavigation<any>();
  const insets = useSafeAreaInsets();
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [rememberPassword, setRememberPassword] = useState(false);
  const [loading, setLoading] = useState(false);

  const handleLogin = async () => {
    if (!username || !password) {
      Alert.alert('提示', '请输入用户名和密码');
      return;
    }

    setLoading(true);
    console.log('Login attempt start:', { username, password });

    try {
      console.log('Calling AuthService.login...');
      const result = await AuthService.login(username, password);
      console.log('AuthService.login result:', JSON.stringify(result, null, 2));

      // 检查登录成功：code === 200 且存在 access_token（可能在 data 或 data.data 中）
      const hasToken = result.access_token || (result.data && result.data.access_token);
      if (result.code === 200 && hasToken) {
         console.log('Login success, navigating to MainTabs');
         // Success - only navigate on success
         navigation.replace('MainTabs');
      } else {
         console.log('Login failed with result:', result);
         Alert.alert('登录失败', result.msg || result.message || '用户名或密码错误');
         // Do not navigate on failure
      }
    } catch (error: any) {
      console.error('Login caught error:', error);
      if (error.response) {
        console.error('Error response status:', error.response.status);
        console.error('Error response data:', error.response.data);
        console.error('Error response headers:', error.response.headers);
      } else if (error.request) {
        console.error('Error request:', error.request);
      } else {
        console.error('Error message:', error.message);
      }
      Alert.alert('登录错误', error.response?.data?.msg || error.message || '网络请求失败');
      // Do not navigate on error
    } finally {
      console.log('Login attempt finished, loading false');
      setLoading(false);
    }
  };

  return (
    <SafeAreaView style={styles.container}>
      <StatusBar barStyle="dark-content" backgroundColor="#fff" />

      {/* Title Bar (Simulated or just use standard header) */}
      <View style={[styles.header, {paddingTop: insets.top}]}>
        <Text style={styles.headerTitle}></Text>
      </View>

      <View style={styles.content}>
        {/* Logo */}
        <View style={styles.logoContainer}>
          <Image
            source={require('../../assets/images/logo.jpg')}
            style={styles.logoImage}
            resizeMode="contain"
          />
        </View>

        <Text style={styles.title}>AI智慧实验室一站式服务</Text>

        <View style={styles.form}>
          <TextInput
            style={styles.input}
            placeholder="请输入用户名"
            placeholderTextColor="#86909C"
            value={username}
            onChangeText={setUsername}
          />
          <TextInput
            style={styles.input}
            placeholder="请输入密码"
            placeholderTextColor="#86909C"
            secureTextEntry
            value={password}
            onChangeText={setPassword}
          />
        </View>

        <TouchableOpacity
          style={styles.checkboxContainer}
          onPress={() => setRememberPassword(!rememberPassword)}>
          <View style={[styles.checkbox, rememberPassword && styles.checked]}>
            {rememberPassword && <View style={styles.checkboxInner} />}
          </View>
          <Text style={styles.checkboxLabel}>记住密码</Text>
        </TouchableOpacity>

        <TouchableOpacity
          style={[styles.loginButton, loading && styles.disabledButton]}
          onPress={handleLogin}
          disabled={loading}>
          {loading ? (
            <ActivityIndicator color="#fff" />
          ) : (
            <Text style={styles.loginButtonText}>登录</Text>
          )}
        </TouchableOpacity>

        <TouchableOpacity style={styles.forgotPassword}>
          <Text style={styles.forgotPasswordText}>忘记密码</Text>
        </TouchableOpacity>
      </View>
    </SafeAreaView>
  );
};

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#fff',
  },
  header: {
    height: 56,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#fff',
  },
  headerTitle: {
    fontSize: 17,
    fontWeight: '500',
    color: '#000',
  },
  content: {
    flex: 1,
    paddingHorizontal: 32,
    justifyContent: 'center',
    alignItems: 'center',
    marginTop: -80, // Offset to match visual balance
  },
  logoContainer: {
    width: 200,
    height: 200,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: -25,
  },
  logoImage: {
    width: '100%',
    height: '100%',
  },
  title: {
    fontSize: 24,
    fontWeight: '600',
    color: '#1D2129',
    marginBottom: 40,
  },
  form: {
    width: '100%',
    gap: 16,
    marginBottom: 16,
  },
  input: {
    width: '100%',
    height: 44,
    borderWidth: 1,
    borderColor: '#E5E6EB',
    borderRadius: 6,
    paddingHorizontal: 12,
    fontSize: 15,
    color: '#1D2129',
  },
  checkboxContainer: {
    width: '100%',
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: 24,
  },
  checkbox: {
    width: 16,
    height: 16,
    borderWidth: 1,
    borderColor: '#E5E6EB', // Gray-300
    borderRadius: 4,
    marginRight: 8,
    alignItems: 'center',
    justifyContent: 'center',
  },
  checked: {
    borderColor: '#165DFF',
  },
  checkboxInner: {
    width: 10,
    height: 10,
    backgroundColor: '#165DFF',
    borderRadius: 2,
  },
  checkboxLabel: {
    fontSize: 13,
    color: '#86909C',
  },
  loginButton: {
    width: '100%',
    height: 44,
    backgroundColor: '#165DFF',
    borderRadius: 6,
    alignItems: 'center',
    justifyContent: 'center',
    shadowColor: '#165DFF',
    shadowOffset: {width: 0, height: 4},
    shadowOpacity: 0.3,
    shadowRadius: 8,
    elevation: 4,
  },
  disabledButton: {
    backgroundColor: '#94BFFF',
  },
  loginButtonText: {
    color: '#fff',
    fontSize: 16,
    fontWeight: '500',
  },
  forgotPassword: {
    marginTop: 16,
  },
  forgotPasswordText: {
    fontSize: 13,
    color: '#86909C',
  },
});

export default LoginScreen;

