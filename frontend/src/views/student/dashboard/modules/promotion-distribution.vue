<script setup lang="ts">
import { ref, watch, onMounted, computed } from 'vue';
import { NSelect, NCard, NButtonGroup, NButton } from 'naive-ui';
import { useEcharts } from '@/hooks/common/echarts';
import { request } from '@/service/request'; // 直接使用 request
import { fetchGetMyCenters } from '@/service/api/province';
import { useAuthStore } from '@/store/modules/auth';

const props = defineProps<{ region: string }>();
const ALL_OPTION = { label: '全部', value: '全部' };
const regionVal = ref(props.region || '全部');
const regionOptions = ref<{ label: string; value: string }[]>([ALL_OPTION]);

const authStore = useAuthStore();

async function loadRegionOptions() {
  try {
    const res = await fetchGetMyCenters();
    const list = (res as any).data || [];
    regionOptions.value = [ALL_OPTION, ...list.map((c: any) => ({ label: c.center, value: c.center }))];
  } catch {
    regionOptions.value = [ALL_OPTION];
  }
}

// 父组件切换省区或选择变化时同步
watch(
  () => props.region,
  v => { regionVal.value = v || '全部'; },
);
// 用户激活省区切换后重新拉取中心
watch(
  () => authStore.userInfo.activeProvince,
  async () => {
    regionVal.value = '全部';
    await loadRegionOptions();
  },
);

const viewMode = ref<'month' | 'quarter' | 'year'>('year');
const currentYear = ref(new Date().getFullYear());
const currentMonth = ref(new Date().getMonth() + 1);
const currentQuarter = ref(Math.ceil((new Date().getMonth() + 1) / 3));

const yearOptions = computed(() =>
  Array.from({ length: 5 }, (_, i) => ({
    label: String(currentYear.value - 2 + i),
    value: currentYear.value - 2 + i,
  })),
);

const { domRef, updateOptions } = useEcharts(() => ({
  tooltip: { trigger: 'item', formatter: (params: any) => `${params.name}: ${params.value} 人` },
  legend: { orient: 'vertical', left: 'left', textStyle: { fontSize: 12 }, selectedMode: true },
  color: ['#5470c6', '#fac858', '#ee6666', '#73c0de', '#3ba272', '#9a60b4', '#ea7ccc'],
  series: [{
    name: '任命岗位分布',
    type: 'pie',
    radius: ['40%', '70%'],
    label: { show: false, formatter: (params: any) => `${params.name}: ${params.value} 人`, fontSize: 12 },
    emphasis: { scale: false, label: { show: false, fontWeight: 'bold' } },
    data: [],
  }],
}));

async function loadData() {
  // 构建扁平参数
  const params: any = {
    center: regionVal.value,
    year: currentYear.value,
  };
  if (viewMode.value === 'month') {
    params.month = currentMonth.value;
  } else if (viewMode.value === 'quarter') {
    params.quarter = currentQuarter.value;
  }

  try {
    // 直接使用 request 发送 GET 请求，params 会被正确序列化为查询字符串
    const res = await request({
      url: '/dashboard/appointment-distribution',
      method: 'get',
      params,
    });
    const data = (res as any).data || [];
    updateOptions((opts) => {
      opts.series[0].data = data.map((d: any) => ({ value: d.count, name: d.position }));
      return opts;
    });
  } catch (error) {
    console.error('加载任命分布失败', error);
  }
}

watch(
  [regionVal, viewMode, currentYear, currentMonth, currentQuarter],
  loadData,
  { deep: true }
);
onMounted(async () => {
  await loadRegionOptions();
  loadData();
});
</script>

<template>
  <NCard title="任命岗位分布" :bordered="false" class="card-wrapper h-full">
    <template #header-extra>
      <div class="flex items-center gap-3">
        <NButtonGroup size="small">
          <NButton :type="viewMode === 'month' ? 'primary' : 'default'" @click="viewMode = 'month'">本月</NButton>
          <NButton :type="viewMode === 'quarter' ? 'primary' : 'default'" @click="viewMode = 'quarter'">本季</NButton>
          <NButton :type="viewMode === 'year' ? 'primary' : 'default'" @click="viewMode = 'year'">本年</NButton>
        </NButtonGroup>
        <NSelect v-model:value="currentYear" :options="yearOptions" size="small" style="width: 100px" />
        <NSelect v-model:value="regionVal" :options="regionOptions" size="small" style="width: 120px" />
      </div>
    </template>
    <div ref="domRef" class="h-320px w-full"></div>
  </NCard>
</template>
