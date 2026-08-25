<script setup lang="ts">
import { computed, ref, watch } from 'vue';
import { fetchGetProvinceList } from '@/service/api';
import { fetchGetUserInfo } from '@/service/api/auth';
import { useAuthStore } from '@/store/modules/auth';
import { useLoading } from '@sa/hooks';
import { useAppStore } from '@/store/modules/app';

defineOptions({
  name: 'ProvinceSwitcher'
});

const auth = useAuthStore();
const appStore = useAppStore();

const { loading, startLoading, endLoading } = useLoading();

/** 后端所有省区字典（用于把 code 翻译成中文） */
const provinceMap = ref<Map<string, string>>(new Map());

/**
 * 用户拥有的省区编码列表（以最新一次 "直查 DB" 的 getUserInfo 为准）
 *  - 不再完全相信 auth.userInfo.provinces（它可能是登录时 JWT 缓存的旧分配）
 *  - 只要组件 mount 或「登录状态 / 切换省区回调」变化，就再调一次 getUserInfo 拿到实时数据
 */
const userProvinces = ref<string[]>([]);

/** 真正渲染到下拉里的选项（code -> 中文字典映射） */
const options = computed(() => {
  const list = userProvinces.value.length > 0 ? userProvinces.value : (auth.userInfo?.activeProvince ? [auth.userInfo.activeProvince] : []);
  return list.map(code => ({
    label: provinceMap.value.get(code) || code,
    value: code
  }));
});

/** 只有未登录才禁用 */
const disabled = computed(() => !auth.isLogin);

const currentValue = computed({
  get: () => auth.userInfo?.activeProvince || '',
  set: (val: string) => {
    if (!val) return;
    if (val === auth.userInfo?.activeProvince) return;
    auth.switchProvince(val).then(ok => {
      if (ok) {
        appStore.reloadPage();
        const label = provinceMap.value.get(val) || val;
        window.$message?.success(`已切换至「${label}」`);
      }
    });
  }
});

/** 兜底：每次点击触发区（获取焦点）时再拉一次最新的用户省区数据，避免抽屉刚保存、Header 还没感知 */
async function ensureUserProvincesFresh() {
  if (!auth.isLogin) return;
  try {
    const { data, error } = await fetchGetUserInfo();
    if (error) return;
    if (Array.isArray((data as any)?.provinces) && (data as any).provinces.length > 0) {
      const list = (data as any).provinces as string[];
      userProvinces.value = list;
      // 同步更新 auth store（省得其他组件再跑 getUserInfo）
      if (auth.userInfo) {
        const activeProvince = (data as any).activeProvince || list[0];
        auth.userInfo.provinces = list;
        if (activeProvince) auth.userInfo.activeProvince = activeProvince;
        // 同步写入 localStorage，供请求拦截器使用
        if (typeof window !== 'undefined') {
          try {
            localStorage.setItem('provinces', JSON.stringify(list));
            if (activeProvince) localStorage.setItem('activeProvince', activeProvince);
          } catch (_) {}
        }
      }
    }
  } catch (_) {}
}

async function loadProvinces() {
  startLoading();
  try {
    const { data, error } = await fetchGetProvinceList();
    if (!error && Array.isArray(data)) {
      const map = new Map<string, string>();
      for (const p of data) {
        if (p && p.code) {
          map.set(p.code, p.name || p.code);
        }
      }
      provinceMap.value = map;
    }
  } finally {
    endLoading();
  }
}

watch(
  () => [auth.isLogin, auth.userInfo?.userId, auth.userInfo?.activeProvince],
  () => {
    if (!auth.isLogin) {
      userProvinces.value = [];
      return;
    }
    // 初始化：用 auth store 已有值（避免等待 http 时显示空），随后立即用 getUserInfo 补全最新
    const existing = Array.isArray(auth.userInfo?.provinces) && auth.userInfo!.provinces.length > 0
      ? auth.userInfo!.provinces
      : (auth.userInfo?.activeProvince ? [auth.userInfo.activeProvince] : []);
    if (existing.length > 0) userProvinces.value = existing;
    loadProvinces();
    ensureUserProvincesFresh();
  },
  { immediate: true }
);
</script>

<template>
  <div class="province-switcher h-full flex-y-center" @click.capture="ensureUserProvincesFresh">
    <n-select
      v-model:value="currentValue"
      :options="options"
      :loading="loading"
      :disabled="disabled"
      :bordered="false"
      size="small"
      placement="bottom-end"
      :clearable="false"
      filterable
      show-arrow
      placeholder="当前省区（可搜索切换）"
      :max-tag-count="1"
      :virtual-scroll="false"
      :teleported="true"
      :z-index="6000"
      class="province-select"
    />
  </div>
</template>

<style scoped>
.province-switcher {
  padding: 0 4px;
  position: relative;
  z-index: 1;
}
:deep(.province-select) {
  min-width: 128px;
  max-width: 240px;
  cursor: pointer;
}
:deep(.province-select .n-base-selection) {
  height: 32px;
  padding-left: 8px;
  padding-right: 8px;
  background: transparent;
  transition: background-color 0.2s ease, box-shadow 0.2s ease;
  border-radius: 6px;
}
:deep(.province-select .n-base-selection:hover) {
  background-color: var(--n-color-hover);
}
:deep(.province-select .n-base-selection-label) {
  font-weight: 500;
  letter-spacing: 0.2px;
  user-select: none;
}
</style>
