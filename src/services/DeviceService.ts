import apiClient from './apiClient';
import {terminalClient} from './TerminalService';

export interface DeviceStatusResponse {
  code: number;
  data: any; // Define more specific type based on actual response
  message: string;
}

export const DeviceService = {
  // Check device online status
  checkStatus: async (deviceId: string) => {
    try {
      const response = await apiClient.get(`/lims/iot/gas-collector-tcp/status/${deviceId}`);
      return response.data;
    } catch (error) {
      throw error;
    }
  },

  // Get firmware version
  getVersion: async (deviceId: string) => {
    try {
      const response = await apiClient.get(`/lims/iot/gas-collector-tcp/version/${deviceId}`);
      return response.data;
    } catch (error) {
      throw error;
    }
  },

  // Read GPS coordinates
  getGps: async (deviceId: string) => {
    try {
      const response = await apiClient.get(`/lims/iot/gas-collector-tcp/gps/${deviceId}`);
      return response.data;
    } catch (error) {
      throw error;
    }
  },

  // Read pressure value
  getPressure: async (deviceId: string) => {
    try {
      const response = await apiClient.get(`/lims/iot/gas-collector-tcp/pressure/${deviceId}`);
      return response.data;
    } catch (error) {
      throw error;
    }
  },

  // Read battery voltage
  getBattery: async (deviceId: string) => {
    try {
      const response = await apiClient.get(`/lims/iot/gas-collector-tcp/battery/${deviceId}`);
      return response.data;
    } catch (error) {
      throw error;
    }
  },

  // Get bucket specification
  getBucketSpec: async (deviceId: string) => {
    try {
      const response = await apiClient.get(`/lims/iot/gas-collector-tcp/bucket-spec/${deviceId}`);
      return response.data;
    } catch (error) {
      throw error;
    }
  },

  // Start collection
  startCollection: async (deviceId: string) => {
    try {
      const response = await apiClient.post(`/lims/iot/gas-collector-tcp/start/${deviceId}`);
      return response.data;
    } catch (error) {
      throw error;
    }
  },

  // Stop collection
  stopCollection: async (deviceId: string) => {
    try {
      const response = await apiClient.post(`/lims/iot/gas-collector-tcp/stop/${deviceId}`);
      return response.data;
    } catch (error) {
      throw error;
    }
  },

  // Start reverse flush
  reverseFlush: async (deviceId: string) => {
    try {
      const response = await apiClient.post(`/lims/iot/gas-collector-tcp/reverse-flush/${deviceId}`);
      return response.data;
    } catch (error) {
      throw error;
    }
  },

  // Set collection time
  setCollectionTime: async (deviceId: string, minutes: number) => {
    try {
      const response = await apiClient.post(
        `/lims/iot/gas-collector-tcp/collect-time/${deviceId}`,
        null,
        { params: { minutes } }
      );
      return response.data;
    } catch (error) {
      throw error;
    }
  },

  // Set system time
  setSystemTime: async (deviceId: string, dateTime: string) => {
    try {
      const response = await apiClient.post(
        `/lims/iot/gas-collector-tcp/system-time/${deviceId}`,
        null,
        { params: { dateTime } }
      );
      return response.data;
    } catch (error) {
      throw error;
    }
  },

  // Detect airtightness
  detectAirtightness: async (deviceId: string) => {
    try {
      const response = await apiClient.post(`/lims/iot/gas-collector-tcp/airtightness/${deviceId}`);
      return response.data;
    } catch (error) {
      throw error;
    }
  },

  // Update verify result (使用 8083 端口和 limsApparatusId)
  updateVerifyResult: async (limsApparatusId: string, verifyResult: {
    collection_location?: string;
    cleaning_times?: string;
    air_tightness?: string;
  }) => {
    try {
      const response = await terminalClient.put(
        `/lims/apparatus/updateVerifyResult/${limsApparatusId}`,
        {
          verifyResult: JSON.stringify(verifyResult),
        }
      );
      return response.data;
    } catch (error) {
      throw error;
    }
  },

  // Create collection record (使用 8083 端口和 limsApparatusId)
  createCollectionRecord: async (params: {
    limsApparatusId: string;
    apparatusName: string;
    apparatusCode: string;
    apparatusFactoryCode: string;
    sessionId?: string;
    collectData: string;
    collectResults: string;
    collectCategories?: number;
    collectStartTime: string;
    collectEndTime: string;
  }) => {
    try {
      const response = await terminalClient.post('/lims/collectionRecords', params);
      return response.data;
    } catch (error) {
      throw error;
    }
  },
};

