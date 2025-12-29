import React from 'react';
import {
  View,
  Text,
  StyleSheet,
  TouchableOpacity,
  SafeAreaView,
  ScrollView,
} from 'react-native';
import {useNavigation} from '@react-navigation/native';

interface StockScreenProps {
  title: string;
  buttonText: string;
  deviceData: {
    code: string;
    name: string;
    model: string;
    holder: string;
    specification: string;
    checkoutTime: string;
    quantity: number;
  };
  onAction: () => void;
}

const StockScreen: React.FC<StockScreenProps> = ({
  title,
  buttonText,
  deviceData,
  onAction,
}) => {
  const navigation = useNavigation();

  return (
    <SafeAreaView style={styles.container}>
      {/* Header */}
      <View style={styles.header}>
        <TouchableOpacity
          onPress={() => navigation.goBack()}
          style={styles.backButton}
          activeOpacity={0.7}>
          <Text style={styles.backButtonText}>{'\u2190'}</Text>
        </TouchableOpacity>
        <Text style={styles.headerTitle}>{title}</Text>
      </View>

      <ScrollView style={styles.content} contentContainerStyle={styles.contentContainer}>
        {/* Device Name and Quantity Badge */}
        <View style={styles.titleRow}>
          <Text style={styles.deviceName}>{deviceData.name}</Text>
          <View style={styles.quantityBadge}>
            <Text style={styles.quantityText}>{deviceData.quantity || 1}</Text>
          </View>
        </View>

        {/* Device Info Grid */}
        <View style={styles.infoGrid}>
          {/* Left Column */}
          <View style={styles.leftColumn}>
            <View style={styles.infoRow}>
              <Text style={styles.label}>编号:</Text>
              <Text style={styles.value}>{deviceData.code}</Text>
            </View>
            <View style={styles.infoRow}>
              <Text style={styles.label}>型号:</Text>
              <Text style={styles.value}>{deviceData.model}</Text>
            </View>
            <View style={styles.infoRow}>
              <Text style={styles.label}>出库时间:</Text>
              <Text style={styles.value}>{deviceData.checkoutTime}</Text>
            </View>
          </View>

          {/* Right Column */}
          <View style={styles.rightColumn}>
            <View style={styles.infoRow}>
              <Text style={styles.label}>持有人:</Text>
              <Text style={styles.value}>{deviceData.holder}</Text>
            </View>
            <View style={styles.infoRow}>
              <Text style={styles.label}>规格:</Text>
              <Text style={styles.value}>{deviceData.specification || '10L'}</Text>
            </View>
          </View>
        </View>
      </ScrollView>

      {/* Action Button */}
      <View style={styles.footer}>
        <TouchableOpacity style={styles.actionButton} onPress={onAction}>
          <Text style={styles.actionButtonText}>{buttonText}</Text>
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
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 16,
    borderBottomWidth: 1,
    borderBottomColor: '#F2F3F5',
  },
  backButton: {
    paddingRight: 16,
    minWidth: 40,
    minHeight: 40,
    justifyContent: 'center',
    alignItems: 'flex-start',
  },
  backButtonText: {
    fontSize: 24,
    color: '#1D2129',
    lineHeight: 24,
    includeFontPadding: false,
  },
  headerTitle: {
    fontSize: 17,
    fontWeight: '500',
    color: '#1D2129',
  },
  content: {
    flex: 1,
  },
  contentContainer: {
    padding: 24,
  },
  titleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 40,
  },
  deviceName: {
    fontSize: 18,
    fontWeight: '500',
    color: '#1D2129',
    marginRight: 12,
  },
  quantityBadge: {
    backgroundColor: '#FFB020',
    borderRadius: 4,
    paddingHorizontal: 8,
    paddingVertical: 4,
    minWidth: 32,
    alignItems: 'center',
    justifyContent: 'center',
  },
  quantityText: {
    fontSize: 14,
    fontWeight: '600',
    color: '#fff',
  },
  infoGrid: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    paddingHorizontal: 16,
  },
  leftColumn: {
    flex: 1,
    marginRight: 24,
  },
  rightColumn: {
    flex: 1,
  },
  infoRow: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: 24,
  },
  label: {
    fontSize: 15,
    color: '#86909C',
    marginRight: 8,
    minWidth: 70,
  },
  value: {
    fontSize: 15,
    color: '#1D2129',
    flex: 1,
  },
  footer: {
    borderTopWidth: 1,
    borderTopColor: '#F2F3F5',
    paddingTop: 24,
    paddingBottom: 24,
    paddingHorizontal: 24,
    alignItems: 'center',
  },
  actionButton: {
    width: 120,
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
  actionButtonText: {
    color: '#fff',
    fontSize: 16,
    fontWeight: '500',
  },
});

export default StockScreen;

