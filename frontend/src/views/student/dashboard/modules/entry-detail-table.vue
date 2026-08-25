<template>
  <NCard title="入职明细" :bordered="false" class="card-wrapper h-full">
    <template #header-extra>
      <NButtonGroup size="small">
        <NButton :type="viewMode === 'month' ? 'primary' : 'default'" @click="viewMode = 'month'">本月</NButton>
        <NButton :type="viewMode === 'quarter' ? 'primary' : 'default'" @click="viewMode = 'quarter'">本季度</NButton>
      </NButtonGroup>
    </template>

    <NSpace vertical v-if="!loading">
      <NTabs v-model:value="activeTab" type="line" animated>
        <NTabPane v-for="city in cities" :key="city" :name="city" :tab="`${city} (${cityData[city]?.count ?? 0} / ${cityData[city]?.target ?? 0})`">
          <NDataTable
            :columns="columns"
            :data="cityData[city]?.list || []"
            :bordered="false"
            :loading="loading"
            size="small"
            class="mt-2"
          />
          <div v-if="!cityData[city]?.list?.length" class="py-8 text-center text-[#86868b]">暂无入职数据</div>
        </NTabPane>
      </NTabs>
    </NSpace>
    <div v-else class="py-12 text-center text-[#86868b]">加载中...</div>
  </NCard>
</template>

<script setup lang="ts">
import { ref, reactive, watch, onMounted } from 'vue';
import { NButtonGroup, NButton, NCard, NTabs, NTabPane, NDataTable, NSpace } from 'naive-ui';
import { fetchEntryDetails, fetchDashboardSummary } from '@/service/api/dashboard';
import { fetchGetMyCenters } from '@/service/api/province';
import { useAuthStore } from '@/store/modules/auth';

interface EntryItem {
  employeeId: string;
  date: string;
  name: string;
}

interface CityInfo {
  count: number;
  target: number;
  list: EntryItem[];
}

// 动态中心列表：从当前激活省区拉取，不再硬编码郑州/漯河/商丘/新乡
const cities = ref<string[]>([]);
const activeTab = ref<string>('');
const viewMode = ref<'month' | 'quarter'>('quarter');
const loading = ref(false);

const now = new Date();
const currentYear = ref(now.getFullYear());
const currentMonth = ref(now.getMonth() + 1);
const currentQuarter = ref(Math.floor(now.getMonth() / 3) + 1);

const cityData = ref<Record<string, CityInfo>>({});

const authStore = useAuthStore();

async function loadCities() {
  try {
    const res = await fetchGetMyCenters();
    const list = (res as any).data || [];
    cities.value = list.map((c: any) => c.center as string);
    if (cities.value.length > 0) activeTab.value = cities.value[0];
  } catch (e) {
    console.error('加载中心列表失败', e);
    cities.value = [];
  }
}

const columns = [
  { title: '工号', key: 'employeeId', width: 150 },
  { title: '入职日期', key: 'date', width: 120 },
  { title: '姓名', key: 'name' },
  { title: '岗位', key: 'position' },
];

function cleanCenter(name: string): string {
  return (name || '').replace(/转运中心$/, '');
}

async function loadData() {
  if (cities.value.length === 0) return;
  loading.value = true;
  try {
    const detailParams: any = { year: currentYear.value };
    if (viewMode.value === 'month') detailParams.month = currentMonth.value;
    else detailParams.quarter = currentQuarter.value;

    const detailsRes = await fetchEntryDetails(detailParams);
    const detailsData: any[] = (detailsRes as any)?.data || [];

    const newData: Record<string, CityInfo> = {};
    cities.value.forEach(city => {
      newData[city] = { count: 0, target: 0, list: [] };
    });

    for (const item of detailsData) {
      const rawCenter = item.center || '';
      const normalized = cleanCenter(rawCenter);
      if (newData[normalized]) {
        newData[normalized].count = item.count ?? 0;
        newData[normalized].list = item.list ?? [];
      }
    }

    const targetViewType = viewMode.value;
    const targetPromises = cities.value.map(center =>
      fetchDashboardSummary({
        viewType: targetViewType,
        year: currentYear.value,
        center,
        ...(targetViewType === 'month' ? { month: currentMonth.value } : { quarter: currentQuarter.value }),
      })
    );
    const targetResults = await Promise.all(targetPromises);
    targetResults.forEach((res: any, index) => {
      const data = res?.data;
      if (data && newData[cities.value[index]]) {
        newData[cities.value[index]].target = data.entryTarget || 0;
      }
    });

    cityData.value = newData;
  } catch (error) {
    console.error('加载入职详情失败:', error);
  } finally {
    loading.value = false;
  }
}

// 用户切换省区后重新拉取中心列表与数据
watch(
  () => authStore.userInfo.activeProvince,
  async () => {
    await loadCities();
    loadData();
  },
);

watch(viewMode, loadData);
onMounted(async () => {
  await loadCities();
  loadData();
});
</script>
