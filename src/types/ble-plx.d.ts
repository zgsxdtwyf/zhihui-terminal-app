declare module 'react-native-ble-plx' {
  export enum State {
    Unknown = 'Unknown',
    Resetting = 'Resetting',
    Unsupported = 'Unsupported',
    Unauthorized = 'Unauthorized',
    PoweredOff = 'PoweredOff',
    PoweredOn = 'PoweredOn',
  }

  export interface Device {
    id: string;
    name: string | null;
    connect(): Promise<Device>;
    cancelConnection(): Promise<Device>;
    discoverAllServicesAndCharacteristics(): Promise<Device>;
    writeCharacteristicWithResponseForService(
      serviceUUID: string,
      characteristicUUID: string,
      valueBase64: string,
    ): Promise<any>;
    monitorCharacteristicForService(
      serviceUUID: string,
      characteristicUUID: string,
      listener: (error: any, characteristic: {value?: string} | null) => void,
    ): {remove: () => void};
  }

  export class BleManager {
    constructor();
    destroy(): void;
    /** 同步为 State，部分版本为 () => Promise<State> */
    state: State | (() => Promise<State>);
    onStateChange(listener: (state: State) => void, emitCurrentState?: boolean): void;
    startDeviceScan(
      uuids: string[] | null,
      options: {allowDuplicates?: boolean},
      listener: (error: any, device: Device | null) => void,
    ): void;
    stopDeviceScan(): void;
  }
}
