<script setup lang="ts">
import { ref, watch, onMounted } from 'vue';
import { useEcharts } from '@/hooks/common/echarts';
import { fetchEntryTrend } from '@/service/api/dashboard';
import { fetchGetMyCenters } from '@/service/api/province';
import { useAuthStore } from '@/store/modules/auth';
import { NDatePicker, NButtonGroup, NButton, NCard, NSpace } from 'naive-ui';

const props = defineProps({
  region: { type: String, default: '全部' },
  startDate: { type: String, default: '' },
  endDate: { type: String, default: '' },
});

const getDefaultStart = () => {
  const d = new Date();
  d.setDate(1);
  return d.toISOString().slice(0, 10);
};
const getDefaultEnd = () => new Date().toISOString().slice(0, 10);

const startDate = ref(props.startDate || getDefaultStart());
const endDate = ref(props.endDate || getDefaultEnd());

watch(() => props.startDate, (val) => { if (val) startDate.value = val; });
watch(() => props.endDate, (val) => { if (val) endDate.value = val; });

const setThisMonth = () => {
  const d = new Date();
  d.setDate(1);
  startDate.value = d.toISOString().slice(0, 10);
  endDate.value = new Date().toISOString().slice(0, 10);
};
const setThisQuarter = () => {
  const now = new Date();
  const q = Math.floor(now.getMonth() / 3);
  const qStart = new Date(now.getFullYear(), q * 3, 1);
  startDate.value = qStart.toISOString().slice(0, 10);
  endDate.value = now.toISOString().slice(0, 10);
};
const setThisYear = () => {
  const y = new Date().getFullYear();
  startDate.value = `${y}-01-01`;
  endDate.value = new Date().toISOString().slice(0, 10);
};

// 动态中心列表：从当前激活省区拉取，并在头部插入「全部」聚合项
const centers = ref<string[]>(['全部']);
const authStore = useAuthStore();

async function loadCenters() {
  try {
    const res = await fetchGetMyCenters();
    const list = (res as any).data || [];
    const fetched = list.map((c: any) => c.center as string);
    centers.value = ['全部', ...fetched];
    // 重建 series / legend
    updateOptions((opts) => {
      opts.legend.data = centers.value;
      opts.series = centers.value.map((name) => ({
        name,
        type: 'bar',
        barWidth: '30%',
        itemStyle: { borderRadius: [4, 4, 0, 0] },
        data: [],
      }));
      return opts;
    });
  } catch (e) {
    console.error('加载中心列表失败', e);
    centers.value = ['全部'];
  }
}

const { domRef, updateOptions } = useEcharts(() => ({
  tooltip: { trigger: 'axis', axisPointer: { type: 'shadow' } },
  legend: { data: ['全部'], left: 'left', itemWidth: 25 },
  grid: { left: '3%', right: '4%', containLabel: true },
  xAxis: { type: 'time', name: '日期' },
  yAxis: { type: 'value', name: '入职人数' },
  series: [
    { name: '全部', type: 'bar', barWidth: '30%', itemStyle: { borderRadius: [4, 4, 0, 0] }, data: [] },
  ],
}));

async function loadTrend() {
  const list = centers.value;
  const res = await fetchEntryTrend({
    startDate: startDate.value,
    endDate: endDate.value,
    centers: list.join(','),
  });
  const data = (res as any).data || [];

  updateOptions((opts) => {
    opts.series.forEach((serie, index) => {
      if (index < list.length) {
        const centerData = data.find((d: any) => d.center === list[index]);
        serie.data = (centerData?.data || []).map((d: any) => [d.date, d.count]);
      }
    });
    return opts;
  });
}

// 用户切换省区后，中心列表会变，重新拉取并刷新图表
watch(
  () => authStore.userInfo.activeProvince,
  async () => {
    await loadCenters();
    loadTrend();
  },
);

watch([startDate, endDate, () => props.region], loadTrend);
onMounted(async () => {
  await loadCenters();
  loadTrend();
});
</script>

<template>
  <NCard title="入职趋势" :bordered="false" class="card-wrapper h-full">
    <template #header-extra>
      <NSpace align="center">
        <NButtonGroup size="small">
          <NButton @click="setThisMonth">本月</NButton>
          <NButton @click="setThisQuarter">本季</NButton>
          <NButton @click="setThisYear">本年</NButton>
        </NButtonGroup>
        <NDatePicker v-model:formatted-value="startDate" type="date" value-format="yyyy-MM-dd" size="small" style="width: 130px" />
        <span>-</span>
        <NDatePicker v-model:formatted-value="endDate" type="date" value-format="yyyy-MM-dd" size="small" style="width: 130px" />
      </NSpace>
    </template>
    <div ref="domRef" class="h-360px w-full"></div>
  </NCard>
</template>
