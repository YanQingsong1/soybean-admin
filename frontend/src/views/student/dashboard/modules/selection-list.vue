<template>
  <NCard title="选拔资格表" :bordered="false" class="card-wrapper h-full">
    <template #header-extra>
      <div class="flex items-center gap-2">
        <span class="text-sm text-[#86868b]">下次选拔日期：</span>
        <NDatePicker v-model:formatted-value="selectionDate" type="date" value-format="yyyy-MM-dd" size="small" style="width: 140px" />
        <NButton size="small" type="primary" @click="loadList">确定</NButton>
      </div>
    </template>
    <NDataTable
      :columns="columns"
      :data="list"
      :loading="loading"
      :bordered="false"
      size="small"
      class="mt-2"
    />
    <div v-if="!list.length && !loading" class="py-8 text-center text-[#86868b]">暂无符合选拔资格的员工</div>
  </NCard>
</template>

<script setup lang="ts">
import { ref, onMounted } from 'vue';
import { NDatePicker, NButton, NCard, NDataTable } from 'naive-ui';
import { fetchSelectionEligible } from '@/service/api/dashboard';

const defaultDate = new Date();
defaultDate.setDate(defaultDate.getDate() + 90);
const selectionDate = ref(defaultDate.toISOString().slice(0, 10));

interface EligibleItem {
  center: string;
  employeeId: string;
  entryDate: string;
  name: string;
}
const list = ref<EligibleItem[]>([]);
const loading = ref(false);

const columns = [
  { title: '中心', key: 'center', width: 120 },
  { title: '工号', key: 'employeeId', width: 150 },
  { title: '入职日期', key: 'entryDate', width: 120 },
  { title: '姓名', key: 'name' },
];

async function loadList() {
  loading.value = true;
  try {
    const res = await fetchSelectionEligible(selectionDate.value);
    list.value = (res as any).data || [];
  } catch (e) {
    console.error('获取选拔资格列表失败', e);
  } finally {
    loading.value = false;
  }
}

onMounted(loadList);
</script>
