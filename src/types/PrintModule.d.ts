export interface PrintData {
  deviceModel: string;
  deviceName: string;
  deviceNumber: string;
  recordNumber: string;
  collectionLocation: string;
  cleaningTimes: string;
  airtightness: string;
  gasBagCapacity: string;
  samplingFlow: string;
  samplingTime: string;
}

export interface BluetoothDevice {
  name: string;
  address: string;
}

export interface PrintModuleInterface {
  printData(printData: PrintData): Promise<boolean>;
  connect(printName: string, printPort: string): Promise<boolean>;
  disconnect(): Promise<boolean>;
  isConnected(): Promise<boolean>;
  getPairedDevices(): Promise<BluetoothDevice[]>;
  getSupportPrinters(): Promise<string[]>;
  scanBluetooth(): Promise<boolean>;
  stopScan(): void;
  checkManageStoragePermission(): Promise<boolean>;
  requestManageStoragePermission(): Promise<boolean>;
}

declare module 'react-native' {
  interface NativeModulesStatic {
    PrintModule: PrintModuleInterface;
  }
}
