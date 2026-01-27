import CryptoJS from 'crypto-js';

/**
 * JWT Token 解析工具
 */

/**
 * 将 base64url 字符串转换为 base64 字符串
 */
function base64UrlToBase64(base64Url: string): string {
  // base64url 使用 - 和 _ 替代 + 和 /，并且去掉末尾的 =
  let base64 = base64Url.replace(/-/g, '+').replace(/_/g, '/');

  // 补齐末尾的 = 号
  while (base64.length % 4) {
    base64 += '=';
  }

  return base64;
}

/**
 * 解码 base64 字符串为 UTF-8 字符串
 */
function decodeBase64(base64: string): string {
  try {
    // 使用 crypto-js 来解码 base64
    const words = CryptoJS.enc.Base64.parse(base64);
    const decoded = CryptoJS.enc.Utf8.stringify(words);
    return decoded;
  } catch (error) {
    console.error('Base64 decode error:', error);
    throw error;
  }
}

/**
 * 解析 JWT Token
 * @param token JWT token 字符串
 * @returns 解析后的 payload 对象，如果解析失败返回 null
 */
export function parseJWT(token: string): any | null {
  try {
    if (!token || typeof token !== 'string') {
      console.warn('JWT token 无效: token 为空或不是字符串');
      return null;
    }

    // JWT token 格式: header.payload.signature
    const parts = token.split('.');

    if (parts.length !== 3) {
      console.warn('JWT token 格式错误: 应该包含3个部分，实际包含', parts.length);
      return null;
    }

    // 解析 payload (第二部分)
    const payloadBase64Url = parts[1];

    // 转换为标准 base64
    const payloadBase64 = base64UrlToBase64(payloadBase64Url);

    // 解码 base64
    const payloadStr = decodeBase64(payloadBase64);

    // 解析 JSON
    const payload = JSON.parse(payloadStr);

    console.log('✅ JWT Token 解析成功');
    console.log('  - Payload:', JSON.stringify(payload, null, 2));

    return payload;
  } catch (error) {
    console.error('❌ JWT Token 解析失败:', error);
    return null;
  }
}

/**
 * 从 JWT Token 中提取用户信息
 * @param token JWT token 字符串
 * @returns 用户信息对象
 */
export function getUserInfoFromToken(token: string): {
  id?: string;
  username?: string;
  userName?: string;
  name?: string;
  phone?: string;
  companyName?: string;
  departmentName?: string;
  deptName?: string;
  role?: string;
  avatar?: string;
} | null {
  const payload = parseJWT(token);

  if (!payload) {
    return null;
  }

  // 从 payload 中提取用户信息
  // 根据实际的 JWT payload 结构来映射字段
  const userInfo: any = {};

  // 常见的 JWT payload 字段映射
  if (payload.sub || payload.userId || payload.id) {
    userInfo.id = payload.sub || payload.userId || payload.id;
  }

  if (payload.username || payload.user_name || payload.preferred_username) {
    userInfo.username = payload.username || payload.user_name || payload.preferred_username;
  }

  if (payload.userName) {
    userInfo.userName = payload.userName;
  }

  if (payload.name || payload.full_name || payload.real_name) {
    userInfo.name = payload.name || payload.full_name || payload.real_name;
  }

  if (payload.phone || payload.phone_number || payload.mobile) {
    userInfo.phone = payload.phone || payload.phone_number || payload.mobile;
  }

  if (payload.companyName || payload.company_name || payload.company) {
    userInfo.companyName = payload.companyName || payload.company_name || payload.company;
  }

  if (payload.departmentName || payload.department_name || payload.department) {
    userInfo.departmentName = payload.departmentName || payload.department_name || payload.department;
  }

  if (payload.deptName) {
    userInfo.deptName = payload.deptName;
  }

  if (payload.role || payload.role_name || payload.roles) {
    // roles 可能是数组，取第一个
    if (Array.isArray(payload.roles) && payload.roles.length > 0) {
      userInfo.role = payload.roles[0];
    } else {
      userInfo.role = payload.role || payload.role_name;
    }
  }

  if (payload.avatar || payload.avatar_url || payload.picture) {
    userInfo.avatar = payload.avatar || payload.avatar_url || payload.picture;
  }

  // 如果 payload 中有其他字段，也尝试直接使用
  // 有些 JWT 可能直接包含用户信息字段
  if (payload.userInfo) {
    Object.assign(userInfo, payload.userInfo);
  }

  console.log('✅ 从 Token 中提取的用户信息:', JSON.stringify(userInfo, null, 2));

  return Object.keys(userInfo).length > 0 ? userInfo : null;
}
