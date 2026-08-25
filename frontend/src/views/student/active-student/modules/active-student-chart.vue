<script setup lang="ts">
import { ref } from 'vue';
import { NDatePicker, NButton, NSpace } from 'naive-ui';
import { useEcharts } from '@/hooks/common/echarts';
import { fetchActiveStudentCount } from '@/service/api/active-student';

defineOptions({ name: 'ActiveStudentChart' });

const startDate = ref(getDefaultStartDate());
const endDate = ref(getDefaultEndDate());

function getDefaultStartDate() {
  const d = new Date();
  d.setMonth(d.getMonth() - 1);
  return d.toISOString().slice(0, 10);
}
function getDefaultEndDate() {
  return new Date().toISOString().slice(0, 10);
}

const { domRef, updateOptions } = useEcharts(() => ({
  tooltip: {
    trigger: 'axis',
  },
  legend: {
    data: ['郑州', '漯河', '商丘', '新乡', '全部'],
  },
  grid: {
    left: '3%',
    right: '4%',
    bottom: '3%',
    containLabel: true,
  },
  xAxis: {
    type: 'category',   // 使用分类轴，直接展示日期
    data: [],
  },
  yAxis: {
    type: 'value',
  },
  series: [
    { name: '郑州', type: 'line', smooth: true, data: [] },
    { name: '漯河', type: 'line', smooth: true, data: [] },
    { name: '商丘', type: 'line', smooth: true, data: [] },
    { name: '新乡', type: 'line', smooth: true, data: [] },
    { name: '全部', type: 'line', smooth: true, data: [] },
  ],
}));

async function loadData() {
  try {
    const res = await fetchActiveStudentCount(startDate.value, endDate.value);
    // 根据项目封装的返回值，数据可能在 res.data 中
    const list = (res as any).data || [];

    const dates = list.map((item: any) => item.date);
    const centers = ['郑州', '漯河', '商丘', '新乡', '全部'];

    updateOptions((opts) => {
      opts.xAxis.data = dates;
      opts.series.forEach((s, index) => {
        if (index < centers.length) {
          s.data = list.map((item: any) => item[centers[index]] || 0);
        }
      });
      return opts;
    });
  } catch (e) {
    console.error('加载在职人数统计失败', e);
  }
}

function handleSearch() {
  loadData();
}

loadData();
</script>

<template>
  <div class="card-wrapper p-16px mb-16px">
    <NSpace align="center" class="mb-8px">
      <span class="text-[#86868b]">开始日期：</span>
      <NDatePicker v-model:formatted-value="startDate" type="date" value-format="yyyy-MM-dd" size="small" />
      <span class="text-[#86868b]">结束日期：</span>
      <NDatePicker v-model:formatted-value="endDate" type="date" value-format="yyyy-MM-dd" size="small" />
      <NButton size="small" type="primary" @click="handleSearch">查询</NButton>
    </NSpace>
    <div ref="domRef" class="h-350px w-full"></div>
  </div>
</template>
