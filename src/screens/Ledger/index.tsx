import React from 'react';
import {
  View,
  Text,
  StyleSheet,
  TouchableOpacity,
  SafeAreaView,
  StatusBar,
  FlatList,
  Alert,
} from 'react-native';
import {useNavigation} from '@react-navigation/native';
import {NativeStackNavigationProp} from '@react-navigation/native-stack';
import {TRootStackParamList} from '../../navigation/AppNavigator';

type NavigationProp = NativeStackNavigationProp<TRootStackParamList>;

// 交易记录类型定义
interface Transaction {
  id: string;
  category: string;
  categoryIcon: string;
  categoryColor: string;
  amount: number;
  type: 'income' | 'expense';
  date: string;
  time: string;
  relativeTime: string;
}

const Ledger = () => {
  const navigation = useNavigation<NavigationProp>();

  // 示例数据 - 实际项目中这些数据应该从状态管理或API获取
  const monthlyIncome = 8240.00;
  const monthlyExpense = 5670.00;
  const balance = monthlyIncome - monthlyExpense;

  // 示例交易记录数据
  const transactions: Transaction[] = [
    {
      id: '1',
      category: '餐饮',
      categoryIcon: '🍽️',
      categoryColor: '#9C27B0',
      amount: 68.50,
      type: 'expense',
      date: '今天',
      time: '18:30',
      relativeTime: '今天 18:30',
    },
    {
      id: '2',
      category: '工资',
      categoryIcon: '💰',
      categoryColor: '#4CAF50',
      amount: 12000.00,
      type: 'income',
      date: '昨天',
      time: '17:00',
      relativeTime: '昨天 17:00',
    },
    {
      id: '3',
      category: '购物',
      categoryIcon: '🛒',
      categoryColor: '#FF9800',
      amount: 299.00,
      type: 'expense',
      date: '昨天',
      time: '15:45',
      relativeTime: '昨天 15:45',
    },
    {
      id: '4',
      category: '交通',
      categoryIcon: '🚌',
      categoryColor: '#9C27B0',
      amount: 12.00,
      type: 'expense',
      date: '前天',
      time: '08:15',
      relativeTime: '前天 08:15',
    },
    {
      id: '5',
      category: '娱乐',
      categoryIcon: '❤️',
      categoryColor: '#E91E63',
      amount: 158.00,
      type: 'expense',
      date: '前天',
      time: '20:30',
      relativeTime: '前天 20:30',
    },
    {
      id: '6',
      category: '医疗',
      categoryIcon: '🏥',
      categoryColor: '#FF5722',
      amount: 350.00,
      type: 'expense',
      date: '3天前',
      time: '14:20',
      relativeTime: '3天前 14:20',
    },
    {
      id: '7',
      category: '教育',
      categoryIcon: '📚',
      categoryColor: '#3F51B5',
      amount: 1200.00,
      type: 'expense',
      date: '3天前',
      time: '10:00',
      relativeTime: '3天前 10:00',
    },
    {
      id: '8',
      category: '住房',
      categoryIcon: '🏠',
      categoryColor: '#795548',
      amount: 2800.00,
      type: 'expense',
      date: '4天前',
      time: '09:00',
      relativeTime: '4天前 09:00',
    },
    {
      id: '9',
      category: '投资',
      categoryIcon: '📈',
      categoryColor: '#00BCD4',
      amount: 5000.00,
      type: 'income',
      date: '5天前',
      time: '16:30',
      relativeTime: '5天前 16:30',
    },
    {
      id: '10',
      category: '其他',
      categoryIcon: '📝',
      categoryColor: '#607D8B',
      amount: 85.50,
      type: 'expense',
      date: '6天前',
      time: '19:45',
      relativeTime: '6天前 19:45',
    },
  ];

  // 获取金额颜色
  const getAmountColor = (type: 'income' | 'expense') => {
    return type === 'income' ? '#4CAF50' : '#F44336';
  };

  // 拍照功能
  const handleCameraPress = () => {
    Alert.alert('拍照功能', '拍照记账功能即将推出！');
  };

  // 语音功能
  const handleVoicePress = () => {
    Alert.alert('语音功能', '语音记账功能即将推出！');
  };

  // AI聊天功能
  const handleChatPress = () => {
    Alert.alert('AI聊天', 'AI智能记账助手即将推出！');
  };

  // 渲染交易记录项
  const renderTransactionItem = ({item}: {item: Transaction}) => (
    <View style={styles.transactionCard}>
      <View style={styles.transactionLeft}>
        <View style={[styles.categoryIcon, {backgroundColor: item.categoryColor}]}>
          <Text style={styles.categoryIconText}>{item.categoryIcon}</Text>
        </View>
        <View style={styles.transactionInfo}>
          <Text style={styles.transactionCategory}>{item.category}</Text>
          <Text style={styles.transactionTime}>{item.relativeTime}</Text>
        </View>
      </View>
      <Text style={[
        styles.transactionAmount,
        {color: getAmountColor(item.type)},
      ]}>
        {item.type === 'income' ? '+' : '-'}¥{item.amount.toFixed(2)}
      </Text>
    </View>
  );

  return (
    <SafeAreaView style={styles.container}>
      <StatusBar barStyle="dark-content" backgroundColor="#FFFFFF" />
      {/* 头部 */}
      <View style={styles.header}>
        <TouchableOpacity onPress={() => navigation.goBack()}>
          <Text style={styles.backButton}>← 返回</Text>
        </TouchableOpacity>
        <Text style={styles.title}>叮咚AI记账</Text>
        <View style={styles.placeholder} />
      </View>

      {/* 财务概览卡片 */}
      <View style={styles.balanceCard}>
        {/* 收入和支出行 */}
        <View style={styles.incomeExpenseRow}>
          <View style={styles.incomeSection}>
            <Text style={styles.incomeLabel}>本月收入</Text>
            <Text style={styles.incomeAmount}>¥ {monthlyIncome.toLocaleString('zh-CN', {minimumFractionDigits: 2})}</Text>
          </View>
          <View style={styles.expenseSection}>
            <Text style={styles.expenseLabel}>本月支出</Text>
            <Text style={styles.expenseAmount}>¥ {monthlyExpense.toLocaleString('zh-CN', {minimumFractionDigits: 2})}</Text>
          </View>
        </View>

        {/* 分隔线 */}
        <View style={styles.divider} />

        {/* 结余行 */}
        <View style={styles.balanceSection}>
          <Text style={styles.balanceLabel}>结余</Text>
          <Text style={styles.balanceAmount}>¥ {balance.toLocaleString('zh-CN', {minimumFractionDigits: 2})}</Text>
        </View>
      </View>

      {/* 记账记录列表 */}
      <View style={styles.recordsSection}>
        <Text style={styles.recordsTitle}>记账记录</Text>
        <FlatList
          data={transactions}
          renderItem={renderTransactionItem}
          keyExtractor={(item) => item.id}
          style={styles.transactionList}
          showsVerticalScrollIndicator={false}
          contentContainerStyle={styles.transactionListContent}
        />
      </View>

      {/* 底部功能栏 - 整合版本 */}
      <View style={styles.bottomBar}>
        <TouchableOpacity style={styles.cameraButton} onPress={handleCameraPress}>
          <Text style={styles.cameraIcon}>📷</Text>
        </TouchableOpacity>
        <TouchableOpacity style={styles.chatInput} onPress={handleChatPress}>
          <Text style={styles.chatPlaceholder}>和你的AI账本聊聊...</Text>
        </TouchableOpacity>
        <TouchableOpacity style={styles.voiceButton} onPress={handleVoicePress}>
          <Text style={styles.voiceIcon}>🎤</Text>
        </TouchableOpacity>
      </View>
    </SafeAreaView>
  );
};

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#F5F5F5',
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 20,
    paddingVertical: 15,
    backgroundColor: '#FFFFFF',
    borderBottomWidth: 1,
    borderBottomColor: '#E0E0E0',
  },
  backButton: {
    fontSize: 16,
    color: '#613EEA',
  },
  title: {
    fontSize: 18,
    fontWeight: 'bold',
    color: '#333333',
  },
  placeholder: {
    width: 40,
  },
  balanceCard: {
    backgroundColor: '#FFFFFF',
    margin: 20,
    padding: 20,
    borderRadius: 12,
    shadowColor: '#000',
    shadowOffset: {width: 0, height: 2},
    shadowOpacity: 0.1,
    shadowRadius: 4,
    elevation: 3,
  },
  incomeExpenseRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    marginBottom: 15,
  },
  incomeSection: {
    flex: 1,
    alignItems: 'flex-start',
  },
  expenseSection: {
    flex: 1,
    alignItems: 'flex-end',
  },
  incomeLabel: {
    fontSize: 14,
    color: '#666666',
    marginBottom: 5,
  },
  incomeAmount: {
    fontSize: 20,
    fontWeight: 'bold',
    color: '#4CAF50',
  },
  expenseLabel: {
    fontSize: 14,
    color: '#666666',
    marginBottom: 5,
  },
  expenseAmount: {
    fontSize: 20,
    fontWeight: 'bold',
    color: '#F44336',
  },
  divider: {
    height: 1,
    backgroundColor: '#E0E0E0',
    marginVertical: 15,
  },
  balanceSection: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  balanceLabel: {
    fontSize: 14,
    color: '#666666',
  },
  balanceAmount: {
    fontSize: 24,
    fontWeight: 'bold',
    color: '#333333',
  },
  recordsSection: {
    flex: 1,
    paddingHorizontal: 20,
    marginBottom: 20,
  },
  transactionList: {
    flex: 1,
  },
  transactionListContent: {
    paddingBottom: 20,
  },
  recordsTitle: {
    fontSize: 18,
    fontWeight: 'bold',
    color: '#333333',
    marginBottom: 15,
  },
  transactionCard: {
    backgroundColor: '#FFFFFF',
    borderRadius: 12,
    padding: 15,
    marginBottom: 10,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    shadowColor: '#000',
    shadowOffset: {width: 0, height: 1},
    shadowOpacity: 0.1,
    shadowRadius: 2,
    elevation: 2,
  },
  transactionLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    flex: 1,
  },
  categoryIcon: {
    width: 40,
    height: 40,
    borderRadius: 8,
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: 12,
  },
  categoryIconText: {
    fontSize: 20,
  },
  transactionInfo: {
    flex: 1,
  },
  transactionCategory: {
    fontSize: 16,
    fontWeight: '600',
    color: '#333333',
    marginBottom: 2,
  },
  transactionTime: {
    fontSize: 12,
    color: '#666666',
  },
  transactionAmount: {
    fontSize: 16,
    fontWeight: 'bold',
  },
  bottomBar: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 15,
    paddingHorizontal: 20,
    backgroundColor: '#FFFFFF',
    borderTopWidth: 1,
    borderTopColor: '#E0E0E0',
    gap: 12,
  },
  cameraButton: {
    width: 50,
    height: 50,
    borderRadius: 25,
    backgroundColor: '#F5F5F5',
    alignItems: 'center',
    justifyContent: 'center',
  },
  cameraIcon: {
    fontSize: 20,
    color: '#666666',
  },
  chatInput: {
    flex: 1,
    backgroundColor: '#F5F5F5',
    borderRadius: 20,
    paddingHorizontal: 16,
    paddingVertical: 12,
    alignItems: 'flex-start',
    justifyContent: 'center',
    minHeight: 40,
  },
  chatPlaceholder: {
    fontSize: 16,
    color: '#999999',
  },
  voiceButton: {
    width: 50,
    height: 50,
    borderRadius: 25,
    backgroundColor: '#613EEA',
    alignItems: 'center',
    justifyContent: 'center',
  },
  voiceIcon: {
    fontSize: 20,
    color: '#FFFFFF',
  },
});

export default Ledger;
