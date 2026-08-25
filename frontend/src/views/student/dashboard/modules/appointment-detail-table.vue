<template>
  <NCard title="任命明细" :bordered="false" class="card-wrapper h-full">
    <template #header-extra>
      <div class="flex items-center gap-3">
        <NButtonGroup size="small">
          <NButton :type="viewMode === 'month' ? 'primary' : 'default'" @click="viewMode = 'month'">本月</NButton>
          <NButton :type="viewMode === 'quarter' ? 'primary' : 'default'" @click="viewMode = 'quarter'">本季</NButton>
          <NButton :type="viewMode === 'year' ? 'primary' : 'default'" @click="viewMode = 'year'">本年</NButton>
        </NButtonGroup>
        <NSelect
          v-model:value="currentYear"
          :options="yearOptions"
          size="small"
          style="width: 100px"
        />
      </div>
    </template>

    <div v-if="loading" class="py-12 text-center text-[#86868b]">加载中...</div>

    <template v-else>
      <NTabs v-model:value="activeTab" type="line" animated>
        <NTabPane
          v-for="city in cities"
          :key="city"
          :name="city"
          :tab="`${city} (${cityData[city]?.count ?? 0})`"
        >
          <NDataTable
            :columns="columns"
            :data="cityData[city]?.list || []"
            :bordered="false"
            size="small"
            class="mt-3"
          />
          <div v-if="!cityData[city]?.list?.length" class="py-8 text-center text-[#86868b]">
            暂无任命数据
          </div>
        </NTabPane>
      </NTabs>
    </template>
  </NCard>
</template>

<script setup lang="ts">
import { ref, watch, onMounted, computed } from 'vue';
import { NCard, NButtonGroup, NButton, NSelect, NTabs, NTabPane, NDataTable } from 'naive-ui';
import { fetchAppointmentDetails, fetchDashboardSummary } from '@/service/api/dashboard';
import { fetchGetMyCenters } from '@/service/api/province';
import { useAuthStore } from '@/store/modules/auth';

interface AppointmentItem {
  employeeId: string;
  date: string;
  name: string;
  postPosition: string;
}

interface CityInfo {
  count: number;
  target: number;
  list: AppointmentItem[];
}

// 动态中心列表：从当前激活省区拉取，不再硬编码郑州/漯河/商丘/新乡
const cities = ref<string[]>([]);
const activeTab = ref<string>('');
const viewMode = ref<'month' | 'quarter' | 'year'>('quarter');
const loading = ref(false);

const currentYear = ref(new Date().getFullYear());
const currentMonth = ref(new Date().getMonth() + 1);
const currentQuarter = ref(Math.ceil((new Date().getMonth() + 1) / 3));

const yearOptions = computed(() =>
  Array.from({ length: 5 }, (_, i) => ({
    label: String(currentYear.value - 2 + i),
    value: currentYear.value - 2 + i,
  })),
);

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
  { title: '任命日期', key: 'date', width: 120 },
  { title: '姓名', key: 'name' },
  { title: '任命岗位', key: 'postPosition', width: 150 },
];

function cleanCenter(name: string): string {
  return (name || '').replace(/转运中心$/, '');
}

async function loadData() {
  if (cities.value.length === 0) return;
  loading.value = true;
  try {
    const params: any = { year: currentYear.value };
    if (viewMode.value === 'month') params.month = currentMonth.value;
    else if (viewMode.value === 'quarter') params.quarter = currentQuarter.value;

    const detailsRes = await fetchAppointmentDetails(params);
    const detailsData: any[] = (detailsRes as any)?.data || [];

    const newData: Record<string, CityInfo> = {};
    cities.value.forEach(city => {
      newData[city] = { count: 0, list: [] };
    });

    for (const item of detailsData) {
      const normalized = cleanCenter(item.center);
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
        ...(targetViewType === 'month' ? { month: currentMonth.value } : {}),
        ...(targetViewType === 'quarter' ? { quarter: currentQuarter.value } : {}),
      }),
    );
    const targetResults = await Promise.all(targetPromises);
    targetResults.forEach((res: any, index) => {
      const data = res?.data;
      if (data && newData[cities.value[index]]) {
        newData[cities.value[index]].target = data.appointmentTarget || 0;
      }
    });

    cityData.value = newData;
  } catch (error) {
    console.error('加载任命明细失败', error);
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

watch([viewMode, currentYear], () => loadData());
onMounted(async () => {
  await loadCities();
  loadData();
});
</script>
