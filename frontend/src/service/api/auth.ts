import { request } from '../request';

/**
 * Login
 *
 * @param identifier User name
 * @param password
 */
export function fetchLogin(identifier: string, password: string) {
  return request<Api.Auth.LoginToken>({
    url: '/auth/login',
    method: 'post',
    data: {
      identifier,
      password
    }
  });
}

/** Get user info */
export function fetchGetUserInfo() {
  return request<Api.Auth.UserInfo>({ url: '/auth/getUserInfo' });
}

/**
 * Refresh token
 *
 * @param refreshToken Refresh token
 */
export function fetchRefreshToken(refreshToken: string) {
  return request<Api.Auth.LoginToken>({
    url: '/auth/refreshToken',
    method: 'post',
    data: {
      refreshToken
    }
  });
}

/**
 * 切换激活省区（需要当前用户已分配目标省区权限）
 *
 * 返回新的 token / refreshToken + 新的 activeProvince
 */
export function fetchSwitchProvince(province: string) {
  return request<Api.Auth.SwitchProvinceResult>({
    url: `/auth/switch-province/${encodeURIComponent(province)}`,
    method: 'post'
  });
}

/**
 * return custom backend error
 *
 * @param code error code
 * @param msg error message
 */
export function fetchCustomBackendError(code: string, msg: string) {
  return request({ url: '/auth/error', params: { code, msg } });
}
