<script setup lang="ts">
import { ref, computed, onMounted, watch } from 'vue';
import { fetchDashboardSummary } from '@/service/api/dashboard';
import { fetchGetMyCenters } from '@/service/api/province';
import { useAuthStore } from '@/store/modules/auth';
import EntryChart from './modules/entry-chart.vue';
import EntryDetailTable from './modules/entry-detail-table.vue';
import PromotionDistribution from './modules/promotion-distribution.vue';
import SelectionList from './modules/selection-list.vue';
import { NCard, NButtonGroup, NSelect, NButton, NProgress } from 'naive-ui';
import TargetSettingDrawer from './modules/target-setting-drawer.vue';
import AppointmentDetailTable from './modules/appointment-detail-table.vue';

const yearOptions = Array.from({ length: 10 }, (_, i) => ({ label: String(2020 + i), value: 2020 + i }));
const monthOptions = Array.from({ length: 12 }, (_, i) => ({ label: `${i + 1}月`, value: i + 1 }));
const quarterOptions = [
  { label: 'Q1', value: 1 },
  { label: 'Q2', value: 2 },
  { label: 'Q3', value: 3 },
  { label: 'Q4', value: 4 },
];

// 中心筛选选项：动态拉取当前激活省区下的中心，并在头部加上「全部」聚合项。
const ALL_OPTION = { label: '全部', value: '全部' };
const regionOptions = ref<{ label: string; value: string }[]>([ALL_OPTION]);
const region = ref<string>('全部');

const authStore = useAuthStore();

async function loadRegionOptions() {
  try {
    const res = await fetchGetMyCenters();
    const list = (res as any).data || [];
    const centers = list.map((c: any) => ({ label: c.center, value: c.center }));
    regionOptions.value = [ALL_OPTION, ...centers];
  } catch (e) {
    console.error('加载中心列表失败', e);
    regionOptions.value = [ALL_OPTION];
  }
}

// 切换省区后中心列表会变，需要重新拉取并重置 region
watch(
  () => authStore.userInfo.activeProvince,
  async () => {
    region.value = '全部';
    await loadRegionOptions();
  },
);

const period = ref<'month' | 'quarter' | 'year'>('quarter');
const year = ref(new Date().getFullYear());
const month = ref(new Date().getMonth() + 1);
const quarter = ref(Math.ceil((new Date().getMonth() + 1) / 3));

const summary = ref({
  entryCount: 0,
  entryTarget: 0,
  retentionRate: 0,
  retentionTarget: 0,
  appointmentRate: 0,
  appointmentTarget: 0,
});

const targetDrawerVisible = ref(false);

const getPercent = (value: number, target: number) => {
  if (!target || target === 0) return 0;
  const percent = (value / target) * 100;
  return Math.round(percent * 10) / 10; // 保留一位小数
};

const queryParams = computed(() => {
  const p: any = { viewType: period.value, year: year.value, center: region.value };
  if (period.value === 'month') p.month = month.value;
  if (period.value === 'quarter') p.quarter = quarter.value;
  return p;
});

async function loadSummary() {
  try {
    const res = await fetchDashboardSummary(queryParams.value);
    summary.value = (res as any).data;
  } catch (e) {
    console.error('加载看板指标失败', e);
  }
}

onMounted(async () => {
  await loadRegionOptions();
  loadSummary();
});
watch([period, year, month, quarter, region], loadSummary);
</script>

<template>
  <div class="p-6 min-h-screen fade-in-up">
    <div class="mb-6 flex items-center justify-between">
      <h1 class="text-2xl font-bold tracking-tight text-[#1d1d1f] dark:text-white">新锐生数据看板</h1>
      <NButton quaternary circle @click="targetDrawerVisible = true">
        <template #icon><span class="text-xl">⚙️</span></template>
      </NButton>
    </div>

    <NCard :bordered="false" class="card-wrapper mb-6">
      <div class="flex flex-wrap items-center gap-4">
        <NButtonGroup>
          <NButton :type="period === 'month' ? 'primary' : 'default'" @click="period = 'month'">按月</NButton>
          <NButton :type="period === 'quarter' ? 'primary' : 'default'" @click="period = 'quarter'">按季度</NButton>
          <NButton :type="period === 'year' ? 'primary' : 'default'" @click="period = 'year'">按年</NButton>
        </NButtonGroup>
        <NSelect v-model:value="year" :options="yearOptions" style="width: 110px" size="small" />
        <NSelect v-if="period === 'month'" v-model:value="month" :options="monthOptions" style="width: 100px" size="small" />
        <NSelect v-if="period === 'quarter'" v-model:value="quarter" :options="quarterOptions" style="width: 100px" size="small" />
        <NSelect v-model:value="region" :options="regionOptions" style="width: 130px" size="small" />
      </div>
    </NCard>

    <div class="grid grid-cols-1 md:grid-cols-3 gap-6 mb-6">
      <NCard :bordered="false" class="card-wrapper hover:shadow-md transition-shadow indicator-card">
        <div class="flex items-center justify-between">
          <div>
            <div class="text-sm text-[#86868b]">入职人数</div>
            <div class="text-3xl font-bold mt-1 tracking-tight">{{ summary.entryCount }}<span class="text-base text-[#86868b] ml-1">/ {{ summary.entryTarget }}</span></div>
          </div>
          <div class="text-[#0071e3] text-3xl">👥</div>
        </div>
        <NProgress :percentage="getPercent(summary.entryCount, summary.entryTarget)" :height="6" class="mt-3" />
      </NCard>
      <NCard :bordered="false" class="card-wrapper hover:shadow-md transition-shadow">
        <div class="flex items-center justify-between">
          <div>
            <div class="text-sm text-[#86868b]">留存率</div>
            <div class="text-3xl font-bold mt-1 tracking-tight">{{ summary.retentionRate }}%<span class="text-base text-[#86868b] ml-1">/ {{ summary.retentionTarget }}%</span></div>
          </div>
          <div class="text-green-500 text-3xl">📈</div>
        </div>
        <NProgress :percentage="getPercent(summary.retentionRate, summary.retentionTarget)" :height="6" class="mt-3" color="#34c759" />
      </NCard>
      <NCard :bordered="false" class="card-wrapper hover:shadow-md transition-shadow">
        <div class="flex items-center justify-between">
          <div>
            <div class="text-sm text-[#86868b]">任命率</div>
            <div class="text-3xl font-bold mt-1 tracking-tight">{{ summary.appointmentRate }}%<span class="text-base text-[#86868b] ml-1">/ {{ summary.appointmentTarget }}%</span></div>
          </div>
          <div class="text-[#af52de] text-3xl">🎯</div>
        </div>
        <NProgress :percentage="getPercent(summary.appointmentRate, summary.appointmentTarget)" :height="6" class="mt-3" color="#af52de" />
      </NCard>
    </div>

    <div class="grid grid-cols-1 lg:grid-cols-2 gap-6 mb-6">
      <EntryChart :region="region" />
      <EntryDetailTable />
    </div>


    <div class="grid grid-cols-1 lg:grid-cols-2 gap-6">
      <PromotionDistribution :region="region" />
      <AppointmentDetailTable />
      <SelectionList />
    </div>

    <TargetSettingDrawer v-model:visible="targetDrawerVisible" :region="region" @saved="loadSummary" />
  </div>
</template>
