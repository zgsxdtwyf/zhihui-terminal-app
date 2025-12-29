import axios from 'axios';
import {
  generateAesKey,
  encryptWithAes,
  decryptWithAes,
  encryptWithRsa,
  encryptBase64,
  decryptWithRsa,
  decryptBase64,
} from '../utils/encryption';

const AUTH_BASE_URL = 'http://101.126.156.60:8083';
const CLIENT_ID = 'e5cd7e4891bf95d1d19206ce24a7b32e';

const authClient = axios.create({
  baseURL: AUTH_BASE_URL,
  timeout: 10000,
  headers: {
    'Content-Type': 'application/json',
    ClientID: CLIENT_ID,
  },
});

// Request Interceptor: Encrypt
authClient.interceptors.request.use(
  (config) => {
    console.log('--- Auth Request Start ---');
    console.log(`URL: ${config.baseURL}${config.url}`);
    console.log('Original Data:', config.data);

    // Encrypt logic
    if (config.method?.toUpperCase() === 'POST' || config.method?.toUpperCase() === 'PUT') {
      const aesKey = generateAesKey(); // WordArray
      
      // 1. Encrypt AES Key with RSA
      // Convert WordArray to Base64 String first
      const aesKeyBase64 = encryptBase64(aesKey);
      const encryptedKey = encryptWithRsa(aesKeyBase64);
      
      if (encryptedKey) {
        config.headers['encrypt-key'] = encryptedKey;
        console.log('Encrypted AES Key (Header):', encryptedKey);
      } else {
        console.error('Failed to encrypt AES key with RSA');
      }

      // 2. Encrypt Data with AES
      if (config.data) {
        // Ensure data is stringified before encryption
        const dataStr = typeof config.data === 'string' ? config.data : JSON.stringify(config.data);
        const encryptedData = encryptWithAes(dataStr, aesKey);
        
        // Replace body with encrypted string
        config.data = encryptedData;
        console.log('Encrypted Body:', encryptedData);
      }
    }
    
    console.log('Final Headers:', config.headers);
    console.log('--- Auth Request End ---');
    return config;
  },
  (error) => {
    console.error('Auth Request Error:', error);
    return Promise.reject(error);
  }
);

// Response Interceptor: Decrypt
authClient.interceptors.response.use(
  (response) => {
    console.log('--- Auth Response Start ---');
    console.log(`Status: ${response.status}`);
    
    const encryptKey = response.headers['encrypt-key'];
    if (encryptKey) {
      console.log('Received Encrypted Key:', encryptKey);
      
      // 1. Decrypt AES Key with RSA Private Key
      const base64AesKey = decryptWithRsa(encryptKey);
      
      if (base64AesKey) {
        // Convert Base64 string back to WordArray for AES
        const aesKey = decryptBase64(base64AesKey);
        
        // 2. Decrypt Data with AES Key
        if (typeof response.data === 'string') {
          console.log('Encrypted Response Body:', response.data);
          const decryptedData = decryptWithAes(response.data, aesKey);
          console.log('Decrypted Response Body String:', decryptedData);
          try {
            response.data = JSON.parse(decryptedData);
            console.log('Parsed Response Data:', response.data);
          } catch (e) {
            console.error('JSON Parse Error after decryption:', e);
            response.data = decryptedData;
          }
        }
      } else {
        console.error('Failed to decrypt AES key from response header');
      }
    } else {
      console.log('No encrypt-key in response header, returning raw data:', response.data);
    }
    
    console.log('--- Auth Response End ---');
    return response;
  },
  (error) => {
    console.error('--- Auth Response Error ---');
    if (error.response) {
        console.error('Status:', error.response.status);
        console.error('Data:', error.response.data);
        console.error('Headers:', error.response.headers);
    } else {
        console.error('Error Message:', error.message);
    }
    console.error('---------------------------');
    return Promise.reject(error);
  }
);

export default authClient;
