import { localStg } from '@/utils/storage';

const ACTIVE_PROVINCE_KEY = 'activeProvince' as const;
const PROVINCES_KEY = 'provinces' as const;
const DOMAIN_KEY = 'domain' as const;

/** Get token */
export function getToken() {
  return localStg.get('token') || '';
}

/** Get refreshToken */
export function getRefreshToken() {
  return localStg.get('refreshToken') || '';
}

/**
 * 当前激活省区编码
 * 优先级：localStorage(用户手动切换头模式) → 兜底空串（由后端 JWT 决定）
 */
export function getActiveProvince(): string {
  return localStg.get(ACTIVE_PROVINCE_KEY) || '';
}

/** 仅在请求层保存"当前激活的请求头省区"（前端本地切换用，不会触发后端重签 token） */
export function setActiveProvince(code: string) {
  localStg.set(ACTIVE_PROVINCE_KEY, code || '');
}

/** 当前用户拥有的省区权限列表（来自 getUserInfo） */
export function getProvinces(): string[] {
  const v = localStg.get(PROVINCES_KEY);
  return Array.isArray(v) ? v : [];
}

export function setProvinces(list: string[]) {
  localStg.set(PROVINCES_KEY, Array.isArray(list) ? list : []);
}

/** 当前用户所属业务域（来自 getUserInfo） */
export function getDomain(): string {
  return localStg.get(DOMAIN_KEY) || 'built-in';
}

export function setDomain(domain: string) {
  localStg.set(DOMAIN_KEY, domain || 'built-in');
}

/** Clear auth storage */
export function clearAuthStorage() {
  localStg.remove('token');
  localStg.remove('refreshToken');
  localStg.remove(ACTIVE_PROVINCE_KEY);
  localStg.remove(PROVINCES_KEY);
  localStg.remove(DOMAIN_KEY);
}
