<script setup lang="tsx">
import { ref, onMounted, watch } from 'vue';
import {
  NTabs,
  NTabPane,
  NSelect,
  NButton,
  NDataTable,
  NInput,
  NPopconfirm,
  useMessage,
  NSpace,
  NDatePicker,
  NSwitch,
} from 'naive-ui';
import type { DataTableColumns } from 'naive-ui';
import {
  fetchEliminationList,
  deleteElimination,
  updateElimination,
  fetchEliminationPoolList,
  syncEliminationPool,
  markEliminated,
  cancelEliminated,
} from '@/service/api/talent-workbench';
import Drawer from './Drawer.vue'; // 淘汰中新增抽屉

const message = useMessage();

// ==================== 辅助函数 ====================
function getRowKey(row: any) {
  return row.id;
}

// ==================== 淘汰中模块 ====================
const eliCenter = ref('全部');
const eliTab = ref('主管');
const eliData = ref<any[]>([]);
const eliLoading = ref(false);
const eliPagination = ref({ page: 1, pageSize: 20, itemCount: 0 });

const centerOptions = ['全部', '省区', '郑州', '漯河', '新乡', '商丘'];
const eliTabOptions = ['主管', '组长', '四化人才'];
const showEliDrawer = ref(false);

const eliColumns: DataTableColumns<any> = [
  { title: '工号', key: 'employeeId', width: 100 },
  { title: '姓名', key: 'name', width: 80 },
  {
    title: '入职日期',
    key: 'entryDate',
    width: 110,
    render: (row) => (row.entryDate ? row.entryDate.slice(0, 10) : '-'),
  },
  { title: '中心', key: 'center', width: 100 },
  { title: '岗位', key: 'position', width: 120 },
  { title: '学历标签', key: 'educationTag', width: 100 },
  { title: '一级条线', key: 'firstLine', width: 100 },
  {
    title: '淘汰进度',
    key: 'eliminationProgress',
    width: 120,
    render(row) {
      return (
        <NInput
          size="small"
          defaultValue={row.eliminationProgress}
          onBlur={(e: FocusEvent) => {
            const val = (e.target as HTMLInputElement).value;
            updateEliField(row.id, 'eliminationProgress', val);
          }}
        />
      );
    },
  },
  {
    title: '预计时间',
    key: 'expectedDate',
    width: 160,
    render(row) {
      const timestamp = row.expectedDate ? new Date(row.expectedDate).getTime() : null;
      return (
        <NDatePicker
          type="date"
          size="small"
          value={timestamp}
          clearable                     // 允许清除
          onUpdate:value={(v: number | null) =>
            updateEliField(row.id, 'expectedDate', v ? new Date(v).toISOString() : null)
          }
        />
      );
    },
  },
  {
    title: '操作',
    key: 'actions',
    width: 80,
    render(row) {
      return (
        <NPopconfirm onPositiveClick={() => handleDeleteEli(row.id)}>
          {{
            trigger: () => <NButton size="small" type="error">删除</NButton>,
            default: () => '确认删除？',
          }}
        </NPopconfirm>
      );
    },
  },
];

async function loadEliData() {
  eliLoading.value = true;
  const res = await fetchEliminationList({
    tabCategory: eliTab.value,
    center: eliCenter.value === '全部' ? undefined : eliCenter.value,
    page: eliPagination.value.page,
    pageSize: eliPagination.value.pageSize,
  });
  eliData.value = res.data?.records ?? [];
  eliPagination.value.itemCount = res.data?.total ?? 0;
  eliLoading.value = false;
}

async function handleDeleteEli(id: number) {
  await deleteElimination(id);
  loadEliData();
}

async function updateEliField(id: number, field: string, value: any) {
  try {
    await updateElimination(id, { [field]: value });
    const item = eliData.value.find((r) => r.id === id);
    if (item) item[field] = value;
    message.success('更新成功');
  } catch {
    message.error('更新失败');
  }
}

function onEliPageChange(page: number) {
  eliPagination.value.page = page;
  loadEliData();
}

function onEliCreated() {
  loadEliData();
}

// ==================== 淘汰池模块 ====================
const poolCenter = ref('全部');
const poolTab = ref('主管');
const poolData = ref<any[]>([]);
const poolLoading = ref(false);
const poolPagination = ref({ page: 1, pageSize: 20, itemCount: 0 });

const poolColumns: DataTableColumns<any> = [
  { title: '工号', key: 'employeeId', width: 100 },
  { title: '姓名', key: 'name', width: 80 },
  {
    title: '入职日期',
    key: 'entryDate',
    width: 110,
    render: (row) => (row.entryDate ? row.entryDate.slice(0, 10) : '-'),
  },
  { title: '中心', key: 'center', width: 100 },
  { title: '岗位', key: 'position', width: 120 },
  { title: '学历标签', key: 'educationTag', width: 100 },
  { title: '一级条线', key: 'firstLine', width: 100 },
  {
    title: '是否淘汰',
    key: 'isEliminated',
    width: 100,
    render(row) {
      return (
        <NSwitch
          value={row.isEliminated}
          onUpdate:value={(v: boolean) => handleEliminatedToggle(row.id, v)}
        />
      );
    },
  },
];

async function loadPoolData() {
  poolLoading.value = true;
  const res = await fetchEliminationPoolList({
    tabCategory: poolTab.value,
    center: poolCenter.value === '全部' ? undefined : poolCenter.value,
    page: poolPagination.value.page,
    pageSize: poolPagination.value.pageSize,
  });
  poolData.value = res.data?.records ?? [];
  poolPagination.value.itemCount = res.data?.total ?? 0;
  poolLoading.value = false;
}

async function handlePoolSync() {
  await syncEliminationPool(poolTab.value);
  message.success('同步完成');
  loadPoolData();
}

function onPoolPageChange(page: number) {
  poolPagination.value.page = page;
  loadPoolData();
}

async function handleEliminatedToggle(id: number, value: boolean) {
  try {
    if (value) {
      await markEliminated(id);
    } else {
      await cancelEliminated(id);
    }
    const item = poolData.value.find((r) => r.id === id);
    if (item) item.isEliminated = value;
    message.success(value ? '已标记为淘汰' : '已取消淘汰');
  } catch {
    message.error('操作失败');
  }
}

// ==================== 生命周期与监听 ====================
onMounted(() => {
  loadEliData();
  loadPoolData();
});

watch([eliTab, eliCenter], () => {
  eliPagination.value.page = 1;
  loadEliData();
});

watch([poolTab, poolCenter], () => {
  poolPagination.value.page = 1;
  loadPoolData();
});
</script>

<template>
  <NTabs type="line">
    <NTabPane name="eliminating" tab="淘汰中">
      <div class="p-16px">
        <NSpace class="mb-16px">
          <NSelect
            v-model:value="eliTab"
            :options="eliTabOptions.map((v) => ({ label: v, value: v }))"
            size="small"
            style="width: 100px"
          />
          <NSelect
            v-model:value="eliCenter"
            :options="centerOptions.map((v) => ({ label: v, value: v }))"
            size="small"
            style="width: 100px"
          />
          <NButton size="small" type="primary" @click="showEliDrawer = true">新增</NButton>
        </NSpace>
        <div class="card-wrapper p-16px">
          <NDataTable
            :columns="eliColumns"
            :data="eliData"
            :loading="eliLoading"
            :row-key="getRowKey"
            :pagination="{
              page: eliPagination.page,
              pageSize: eliPagination.pageSize,
              itemCount: eliPagination.itemCount,
              pageSizes: [20, 50, 100],
            }"
            remote
            @update:page="onEliPageChange"
            size="small"
          />
        </div>
        <Drawer v-model:show="showEliDrawer" @created="onEliCreated" />
      </div>
    </NTabPane>
    <NTabPane name="pool" tab="淘汰池">
      <div class="p-16px">
        <NSpace class="mb-16px">
          <NSelect
            v-model:value="poolTab"
            :options="eliTabOptions.map((v) => ({ label: v, value: v }))"
            size="small"
            style="width: 100px"
          />
          <NSelect
            v-model:value="poolCenter"
            :options="centerOptions.map((v) => ({ label: v, value: v }))"
            size="small"
            style="width: 100px"
          />
          <NButton size="small" type="primary" @click="handlePoolSync">更新</NButton>
        </NSpace>
        <div class="card-wrapper p-16px">
          <NDataTable
            :columns="poolColumns"
            :data="poolData"
            :loading="poolLoading"
            :row-key="getRowKey"
            :pagination="{
              page: poolPagination.page,
              pageSize: poolPagination.pageSize,
              itemCount: poolPagination.itemCount,
              pageSizes: [20, 50, 100],
            }"
            remote
            @update:page="onPoolPageChange"
            size="small"
          />
        </div>
      </div>
    </NTabPane>
  </NTabs>
</template>
