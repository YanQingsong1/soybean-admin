import { computed, reactive, ref } from 'vue';
import { useRoute } from 'vue-router';
import { defineStore } from 'pinia';
import { useLoading } from '@sa/hooks';
import { fetchGetUserInfo, fetchLogin, fetchSwitchProvince } from '@/service/api';
import { useRouterPush } from '@/hooks/common/router';
import { localStg } from '@/utils/storage';
import { SetupStoreId } from '@/enum';
import { $t } from '@/locales';
import { useRouteStore } from '../route';
import { useTabStore } from '../tab';
import {
  clearAuthStorage,
  getActiveProvince,
  getDomain,
  getProvinces,
  getToken,
  setActiveProvince,
  setDomain,
  setProvinces
} from './shared';

export const useAuthStore = defineStore(SetupStoreId.Auth, () => {
  const route = useRoute();
  const routeStore = useRouteStore();
  const tabStore = useTabStore();
  const { toLogin, redirectFromLogin } = useRouterPush(false);
  const { loading: loginLoading, startLoading, endLoading } = useLoading();

  const token = ref(getToken());

  const defaultActiveProvince = getActiveProvince() || 'henan';
  const defaultProvinces = getProvinces().length ? getProvinces() : ['henan'];

  const userInfo = reactive<Api.Auth.UserInfo>({
    userId: '',
    userName: '',
    domain: getDomain(),
    roles: [],
    buttons: [],
    activeProvince: defaultActiveProvince,
    provinces: defaultProvinces,
    province: ''
  });

  /** 前端本地切换模式：强制走 server 模式：切省区必须更新 DB + JWT，否则 DB 的 activeProvince 仍是旧值，
   *  下次 refreshToken / 登录后就会回退到旧激活，同时隔离钩子会导致查分配时只查到新激活的一条，
   *  造成「切到湖北之后再也切不回河南」。
   */
  const switchMode: 'header' | 'server' = 'server';

  /** is super role in static route */
  const isStaticSuper = computed(() => {
    const { VITE_AUTH_ROUTE_MODE, VITE_STATIC_SUPER_ROLE } = import.meta.env;

    return VITE_AUTH_ROUTE_MODE === 'static' && userInfo.roles.includes(VITE_STATIC_SUPER_ROLE);
  });

  /** Is login */
  const isLogin = computed(() => Boolean(token.value));

  /** 用户是否拥有多个省区（决定 Header 是否显示省区切换下拉） */
  const hasMultiProvinces = computed(() => Array.isArray(userInfo.provinces) && userInfo.provinces.length > 1);

  /** Reset auth store */
  async function resetStore() {
    const authStore = useAuthStore();

    clearAuthStorage();

    authStore.$reset();

    if (!route.meta.constant) {
      await toLogin();
    }

    tabStore.cacheTabs();
    routeStore.resetStore();
  }

  /**
   * Login
   *
   * @param identifier User name
   * @param password Password
   * @param [redirect=true] Whether to redirect after login. Default is `true`
   */
  async function login(identifier: string, password: string, redirect = true) {
    startLoading();

    const { data: loginToken, error } = await fetchLogin(identifier, password);

    if (!error) {
      const pass = await loginByToken(loginToken);

      if (pass) {
        await redirectFromLogin(redirect);

        window.$notification?.success({
          title: $t('page.login.common.loginSuccess'),
          content: $t('page.login.common.welcomeBack', { userName: userInfo.userName }),
          duration: 4500
        });
      }
    } else {
      resetStore();
    }

    endLoading();
  }

  async function loginByToken(loginToken: Api.Auth.LoginToken) {
    // 1. stored in the localStorage, the later requests need it in headers
    localStg.set('token', loginToken.token);
    localStg.set('refreshToken', loginToken.refreshToken);

    // 2. get user info
    const pass = await getUserInfo();

    if (pass) {
      token.value = loginToken.token;

      return true;
    }

    return false;
  }

  async function getUserInfo() {
    const { data: info, error } = await fetchGetUserInfo();

    if (!error) {
      // 兼容后端两种字段写法：优先 new 字段，兜底 province
      const provinces: string[] = Array.isArray(info?.provinces) && info.provinces.length > 0
        ? info.provinces
        : [info?.province || 'henan'];
      const activeProvince: string = info?.activeProvince || info?.province || provinces[0] || 'henan';

      // 持久化权限列表 & 默认激活省区 & 业务域
      setProvinces(provinces);
      if (info?.domain) {
        setDomain(info.domain);
      }
      const currentActive = getActiveProvince();
      if (!currentActive || !provinces.includes(currentActive)) {
        setActiveProvince(activeProvince);
      }

      // update store
      Object.assign(userInfo, info || ({} as any));
      userInfo.provinces = provinces;
      userInfo.activeProvince = getActiveProvince() || activeProvince;
      if (info?.province !== undefined) {
        userInfo.province = info.province;
      } else if (!userInfo.province) {
        userInfo.province = userInfo.activeProvince;
      }

      return true;
    }

    return false;
  }

  async function initUserInfo() {
    const hasToken = getToken();

    if (hasToken) {
      const pass = await getUserInfo();

      if (!pass) {
        resetStore();
      }
    }
  }

  /**
   * 切换激活省区（强制走 server）：
   *  - 后端落库 sys_user.province + 重签新 JWT；
   *  - 返回结构同时带 provinces / activeProvince，立刻写回 Pinia store 与 localStorage；
   *  - 保证"切到湖北后仍能再次切回河南"：响应体里的 provinces 永远是完整分配（不被前端旧缓存污染）。
   */
  async function switchProvince(targetProvince: string) {
    const currentProvinces: string[] =
      Array.isArray(userInfo.provinces) && userInfo.provinces.length > 0 ? userInfo.provinces : ['henan'];
    const combined: string[] = Array.from(new Set(currentProvinces));

    if (!combined.includes(targetProvince)) {
      window.$message?.warning(`当前账号未分配省区「${targetProvince}」的权限`);
      return false;
    }

    // 先写本地激活，请求拦截器随后会带上 x-active-province=新值
    setActiveProvince(targetProvince);
    userInfo.activeProvince = targetProvince;

    const { data, error } = await fetchSwitchProvince(targetProvince);
    if (error || !data) {
      // 服务端失败：把本地激活回滚，避免下次再打开下拉显示错误选中
      const originalActive = currentProvinces[0] || 'henan';
      setActiveProvince(originalActive);
      userInfo.activeProvince = originalActive;
      return false;
    }

    // 1) tokens：用新 JWT，下次请求/鉴权里的 activeProvince 都会是新值
    if (data.token) localStg.set('token', data.token);
    if (data.refreshToken) localStg.set('refreshToken', data.refreshToken);
    if (data.token) token.value = data.token;

    // 2) provinces：优先用响应里的最新分配（必是全量，含两个省区）
    const returnedProvinces = Array.isArray((data as any).provinces) && (data as any).provinces.length > 0
      ? (data as any).provinces as string[]
      : combined;
    const returnedActive: string =
      (data as any).activeProvince ||
      ((data as any).province as string) ||
      targetProvince;

    const finalProvinces: string[] = Array.from(new Set(returnedProvinces));
    const finalActive: string = finalProvinces.includes(returnedActive)
      ? returnedActive
      : finalProvinces[0] || targetProvince;

    setProvinces(finalProvinces);
    setActiveProvince(finalActive);

    userInfo.provinces = finalProvinces;
    userInfo.activeProvince = finalActive;
    userInfo.province = finalActive;

    return true;
  }

  return {
    token,
    userInfo,
    isStaticSuper,
    isLogin,
    hasMultiProvinces,
    loginLoading,
    resetStore,
    login,
    initUserInfo,
    getUserInfo,
    switchProvince
  };
});
