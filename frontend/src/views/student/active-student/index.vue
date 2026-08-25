<script setup lang="tsx">
import { ref } from 'vue';
import { NButton, NCard, NDataTable, NTag, NPagination } from 'naive-ui';
import type { DataTableColumns } from 'naive-ui';
import { genderRecord } from '@/constants/business/active-student';
import { fetchGetActiveStudentList, syncActiveStudent } from '@/service/api/active-student';
import { $t } from '@/locales';
import ActiveStudentSearch from './modules/active-student-search.vue';
import ActiveStudentChart from './modules/active-student-chart.vue';

const loading = ref(false);
const data = ref<Api.ActiveStudent.Entry[]>([]);
const total = ref(0);
const current = ref(1);
const size = ref(10);

const searchParams = ref<Api.ActiveStudent.SearchParams>({ current: 1, size: 10 });

async function getData() {
  loading.value = true;
  try {
    const res = await fetchGetActiveStudentList({
      ...searchParams.value,
      current: current.value,
      size: size.value,
    });
    data.value = res.data != null ? res.data.records : [];
    total.value = res.data != null ? res.data.total : 0;
  } finally {
    loading.value = false;
  }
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

const columns: DataTableColumns<Api.ActiveStudent.Entry> = [
  { type: 'selection' },
  { title: $t('common.index'), key: 'index', width: 60, render: (_, rowIndex) => rowIndex + 1 + (current.value - 1) * size.value },
  { title: '工号', key: 'employeeId', width: 120 },
  { title: '姓名', key: 'name', width: 100 },
  {
    title: '性别', key: 'gender', width: 80,
    render: (row) => genderRecord[row.gender] != null ? genderRecord[row.gender] : row.gender,
  },
  { title: '入职日期', key: 'entryDate', width: 120 },
  { title: '所在中心', key: 'center', width: 150 },
  {
    title: '选拔标签', key: 'selectionTag', width: 100,
    render: (row) => (row.selectionTag ? <NTag type="info">{row.selectionTag}</NTag> : '-'),
  },
  {
    title: '岗位名称',
    key: 'position',
    width: 120,
    render: (row) => row.position || '-',
  },
  {
    title: '最新在职记录',
    key: 'latestRecordDate',
    width: 140,
    render: (row) => row.latestRecordDate ? row.latestRecordDate.slice(0,10) : '-',
  },
];

const checkedRowKeys = ref<string[]>([]);
const syncing = ref(false);

async function handleSync() {
  syncing.value = true;
  try {
    const res = await syncActiveStudent();
    const result = (res as any).data;
    window.$message?.success(
      `同步完成，新增/更新 ${result.synced} 条，删除 ${result.removed} 条`
    );
    getData();
  } catch {
    window.$message?.error('同步失败');
  } finally {
    syncing.value = false;
  }
}
</script>

<template>
  <div class="p-16px fade-in-up">
    <ActiveStudentChart />
    <ActiveStudentSearch v-model:model="searchParams" @search="handleSearch" @reset="handleReset" />
    <NCard :bordered="false" class="card-wrapper mt-16px">
      <template #header>
        <div class="flex items-center gap-8px">
          <NButton size="small" :loading="syncing" @click="handleSync">同步数据</NButton>
        </div>
      </template>
      <NDataTable
        v-model:checked-row-keys="checkedRowKeys"
        :columns="columns"
        :data="data"
        :loading="loading"
        :row-key="(row) => row.id"
        remote
      />
      <div class="flex justify-end mt-16px">
        <NPagination
          v-model:page="current"
          v-model:page-size="size"
          :item-count="total"
          :page-sizes="[10, 20, 30, 50]"
          show-size-picker
          @update:page="handlePageChange"
          @update:page-size="handlePageSizeChange"
        />
      </div>
    </NCard>
  </div>
</template>
