<script setup lang="tsx">
import { ref } from 'vue';
import { NButton, NCard, NDataTable, NTag, NPagination } from 'naive-ui';
import type { DataTableColumns } from 'naive-ui';
import { genderRecord, statusRecord } from '@/constants/business/promotion';
import { fetchGetPromotionList, importPromotion } from '@/service/api/promotion';
import { $t } from '@/locales';
import PromotionSearch from './modules/promotion-search.vue';

const loading = ref(false);
const data = ref<Api.Promotion.Entry[]>([]);
const total = ref(0);
const current = ref(1);
const size = ref(10);

const searchParams = ref<Api.Promotion.SearchParams>({ current: 1, size: 10 });

async function getData() {
  loading.value = true;
  try {
    const res = await fetchGetPromotionList({
      ...searchParams.value,
      current: current.value,
      size: size.value,
    });
    data.value = (res.data as any)?.records ?? [];
    total.value = (res.data as any)?.total ?? 0;
  } finally { loading.value = false; }
}

function handleSearch() { current.value = 1; getData(); }
function handleReset() {
  searchParams.value = { current: 1, size: 10 };
  current.value = 1;
  getData();
}
function handlePageChange(page: number) { current.value = page; getData(); }
function handlePageSizeChange(pageSize: number) { size.value = pageSize; current.value = 1; getData(); }
getData();

const columns: DataTableColumns<Api.Promotion.Entry> = [
  { type: 'selection' },
  { title: $t('common.index'), key: 'index', width: 60, render: (_, rowIndex) => rowIndex + 1 + (current.value - 1) * size.value },
  { title: '工号', key: 'employeeId', width: 120 },
  { title: '姓名', key: 'name', width: 100 },
  {
    title: '性别', key: 'gender', width: 60,
    render: (row) => genderRecord[row.gender] || row.gender,
  },
  { title: '异动日期', key: 'transferDate', width: 120 },
  { title: '异动类型', key: 'transferType', width: 100 },
  { title: '前中心', key: 'preCenter', width: 120 },
  { title: '前职级', key: 'preLevel', width: 80 },
  { title: '前岗位', key: 'prePosition', width: 120 },
  { title: '后中心', key: 'postCenter', width: 120 },
  { title: '后职级', key: 'postLevel', width: 80 },
  { title: '后岗位', key: 'postPosition', width: 120 },
  {
    title: '在职状态', key: 'status', width: 100,
    render: (row) => <NTag type={row.status === 'active' ? 'success' : 'default'}>{statusRecord[row.status] || row.status}</NTag>,
  },
];

const checkedRowKeys = ref<string[]>([]);

function handleImport() {
  const input = document.createElement('input');
  input.type = 'file';
  input.accept = '.xlsx,.xls';
  input.onchange = async (e: Event) => {
    const file = (e.target as HTMLInputElement).files?.[0];
    if (!file) return;
    try {
      const res = await importPromotion(file);
      const result = (res as any).data;
      let msg = `成功导入 ${result.success} 条`;
      if (result.errors?.length) msg += `，失败 ${result.errors.length} 条：${result.errors.join('；')}`;
      window.$message?.success(msg);
      getData();
    } catch { window.$message?.error('导入失败'); }
  };
  input.click();
}
</script>

<template>
  <div class="p-16px fade-in-up">
    <PromotionSearch v-model:model="searchParams" @search="handleSearch" @reset="handleReset" />
    <NCard :bordered="false" class="card-wrapper mt-16px">
      <template #header>
        <div class="flex items-center gap-8px">
          <NButton size="small" @click="handleImport">导入 Excel</NButton>
        </div>
      </template>
      <NDataTable v-model:checked-row-keys="checkedRowKeys" :columns="columns" :data="data" :loading="loading" :row-key="(row) => row.id" remote />
      <div class="flex justify-end mt-16px">
        <NPagination v-model:page="current" v-model:page-size="size" :item-count="total" :page-sizes="[10, 20, 30, 50]" show-size-picker @update:page="handlePageChange" @update:page-size="handlePageSizeChange" />
      </div>
    </NCard>
  </div>
</template>
