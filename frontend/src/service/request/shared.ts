import { useAuthStore } from '@/store/modules/auth';
import { getDomain } from '@/store/modules/auth/shared';
import { localStg } from '@/utils/storage';
import { fetchRefreshToken } from '../api';
import type { RequestInstanceState } from './type';

export function getAuthorization() {
  const token = localStg.get('token');
  const Authorization = token ? `Bearer ${token}` : null;

  return Authorization;
}

/** 获取当前应注入请求头的「激活省区」编码
 *  优先级：localStorage 保存的用户手动切换值 → 用户 store 内 activeProvince
 *  如果当前省区不在用户拥有的 provinces 列表里 → 返回空（避免请求被后端拒绝）
 */
export function getActiveProvinceHeader(): string {
  const fallback = localStg.get('activeProvince') || '';
  try {
    const auth = useAuthStore();
    const provinces = Array.isArray(auth.userInfo?.provinces) ? auth.userInfo.provinces : [];
    const candidate = fallback || auth.userInfo?.activeProvince || '';
    if (!candidate) return '';
    if (provinces.length === 0) return candidate;
    return provinces.includes(candidate) ? candidate : provinces[0] || '';
  } catch {
    // useAuthStore 调用在 Pinia 初始化前（极端情况），直接返回 localStorage 值
    return fallback;
  }
}

/** 获取当前用户所属业务域编码
 *  优先从 auth store 读取 userInfo.domain，降级到 localStorage
 */
export function getCurrentDomain(): string {
  try {
    const auth = useAuthStore();
    return auth.userInfo?.domain || getDomain();
  } catch {
    return getDomain();
  }
}

/** refresh token */
async function handleRefreshToken() {
  const { resetStore } = useAuthStore();

  const rToken = localStg.get('refreshToken') || '';
  const { error, data } = await fetchRefreshToken(rToken);
  if (!error) {
    localStg.set('token', data.token);
    localStg.set('refreshToken', data.refreshToken);
    return true;
  }

  resetStore();

  return false;
}

export async function handleExpiredRequest(state: RequestInstanceState) {
  if (!state.refreshTokenFn) {
    state.refreshTokenFn = handleRefreshToken();
  }

  const success = await state.refreshTokenFn;

  setTimeout(() => {
    state.refreshTokenFn = null;
  }, 1000);

  return success;
}

export function showErrorMsg(state: RequestInstanceState, message: string) {
  if (!state.errMsgStack?.length) {
    state.errMsgStack = [];
  }

  const isExist = state.errMsgStack.includes(message);

  if (!isExist) {
    state.errMsgStack.push(message);

    window.$message?.error(message, {
      onLeave: () => {
        state.errMsgStack = state.errMsgStack.filter(msg => msg !== message);

        setTimeout(() => {
          state.errMsgStack = [];
        }, 5000);
      }
    });
  }
}
