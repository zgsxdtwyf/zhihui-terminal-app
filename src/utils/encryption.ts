import CryptoJS from 'crypto-js';
import JSEncrypt from 'jsencrypt';

const RSA_PUBLIC_KEY = 'MFwwDQYJKoZIhvcNAQEBBQADSwAwSAJBAKoR8mX0rGKLqzcWmOzbfj64K8ZIgOdHnzkXSOVOZbFu/TJhZ7rFAN+eaGkl3C4buccQd/EjEsj9ir7ijT7h96MCAwEAAQ==';
const RSA_PRIVATE_KEY = 'MIIBVAIBADANBgkqhkiG9w0BAQEFAASCAT4wggE6AgEAAkEAmc3CuPiGL/LcIIm7zryCEIbl1SPzBkr75E2VMtxegyZ1lYRD+7TZGAPkvIsBcaMs6Nsy0L78n2qh+lIZMpLH8wIDAQABAkEAk82Mhz0tlv6IVCyIcw/s3f0E+WLmtPFyR9/WtV3Y5aaejUkU60JpX4m5xNR2VaqOLTZAYjW8Wy0aXr3zYIhhQQIhAMfqR9oFdYw1J9SsNc+CrhugAvKTi0+BF6VoL6psWhvbAiEAxPPNTmrkmrXwdm/pQQu3UOQmc2vCZ5tiKpW10CgJi8kCIFGkL6utxw93Ncj4exE/gPLvKcT+1Emnoox+O9kRXss5AiAMtYLJDaLEzPrAWcZeeSgSIzbL+ecokmFKSDDcRske6QIgSMjHedwND1olF8vlKsJUGK3BcdtM8w4Xq7BpSBwsloE=';

function getUuid() {
    return 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, function (c) {
        var r = (Math.random() * 16) | 0,
            v = c == 'x' ? r : (r & 0x3) | 0x8;
        return v.toString(16);
    }).replace(/-/g, '');
}

// Generate AES Key (WordArray) - using 32 char random string as per requirement
export function generateAesKey() {
  return CryptoJS.enc.Utf8.parse(getUuid());
}

// Encrypt string with AES (ECB Mode)
export function encryptWithAes(text: string, aesKey: any) {
  const encrypted = CryptoJS.AES.encrypt(text, aesKey, {
    mode: CryptoJS.mode.ECB,
    padding: CryptoJS.pad.Pkcs7,
  });
  return encrypted.toString();
}

// Decrypt string with AES (ECB Mode)
export function decryptWithAes(text: string, aesKey: any) {
  const decrypted = CryptoJS.AES.decrypt(text, aesKey, {
    mode: CryptoJS.mode.ECB,
    padding: CryptoJS.pad.Pkcs7,
  });
  return decrypted.toString(CryptoJS.enc.Utf8);
}

// Encrypt string with RSA
export function encryptWithRsa(text: string) {
  const encrypt = new JSEncrypt();
  encrypt.setPublicKey(RSA_PUBLIC_KEY);
  return encrypt.encrypt(text);
}

// Decrypt string with RSA
export function decryptWithRsa(text: string) {
  const decrypt = new JSEncrypt();
  decrypt.setPrivateKey(RSA_PRIVATE_KEY);
  return decrypt.decrypt(text);
}

// WordArray to Base64 String
export function encryptBase64(wordArray: any) {
  return CryptoJS.enc.Base64.stringify(wordArray);
}

// Base64 String to WordArray
export function decryptBase64(str: string) {
  return CryptoJS.enc.Base64.parse(str);
}
