<script setup lang="tsx">
import { ref, onMounted, watch } from 'vue';
import {
  NButton,
  NSelect,
  NDataTable,
  NInput,
  useMessage,
  NSpace,
} from 'naive-ui';
import type { DataTableColumns, SelectOption } from 'naive-ui';
import {
  fetchTrainingList,
  syncTraining,
  updateTrainingItem,
} from '@/service/api/talent-workbench';

const message = useMessage();

// ---------- 类型与常量 ----------
interface TrainingRecord {
  id: number;
  employeeId: string;
  name: string;
  gender: string;
  entryDate: string;
  center: string;
  position: string;
  educationTag: string | null;
  firstLine: string | null;
  trainingStatus: string | null;
  trainingDirection: string | null;
  trainingStartTime: string;
  remarks: string | null;
}

const tabOptions = ['非操作主管', '操作主管', '新锐生'];
const centerOptions = ['全部', '省区', '郑州', '漯河', '新乡', '商丘'];

const statusOptions: SelectOption[] = [
  { label: '培养中', value: 'TRAINING' },
  { label: '待培养', value: 'PENDING' },
  { label: '放弃培养', value: 'ABANDONED' },
];

// 状态排序优先级（值越小越靠前）
const statusPriority: Record<string, number> = {
  TRAINING: 1,
  PENDING: 2,
  ABANDONED: 3,
};

// ---------- 响应式数据 ----------
const activeTab = ref('非操作主管');
const center = ref('全部');
const statusFilter = ref<string | null>(null);
const data = ref<TrainingRecord[]>([]);
const loading = ref(false);
const pagination = ref({ page: 1, pageSize: 20, itemCount: 0 });

// ---------- 工具函数 ----------
function getRowKey(row: TrainingRecord) {
  return row.id;
}

function onPageChange(page: number) {
  pagination.value.page = page;
  loadData();
}

/** 按培养状态排序，培养中 → 待培养 → 放弃培养 → null */
function sortByStatus(records: TrainingRecord[]): TrainingRecord[] {
  return [...records].sort((a, b) => {
    const pa = statusPriority[a.trainingStatus ?? ''] ?? 4;
    const pb = statusPriority[b.trainingStatus ?? ''] ?? 4;
    return pa - pb;
  });
}

// ---------- 数据加载 ----------
async function loadData() {
  loading.value = true;
  try {
    const res = await fetchTrainingList({
      tab: activeTab.value,
      center: center.value === '全部' ? undefined : center.value,
      status: statusFilter.value || undefined,
      page: pagination.value.page,
      pageSize: pagination.value.pageSize,
    });

    const records = (res.data as any)?.records ?? [];
    const total = (res.data as any)?.total ?? 0;

    data.value = sortByStatus(records);
    pagination.value.itemCount = total;
  } catch {
    message.error('加载数据失败');
  } finally {
    loading.value = false;
  }
}

// ---------- 同步操作 ----------
async function handleSync() {
  try {
    await syncTraining(activeTab.value);
    message.success('同步完成');
    await loadData();
  } catch {
    message.error('同步失败');
  }
}

// ---------- 字段更新（防抖优化可后续加入）----------
async function updateField(id: number, field: string, value: any) {
  try {
    await updateTrainingItem(id, { [field]: value });
    // 本地更新数据
    const item = data.value.find((r) => r.id === id);
    if (item) {
      (item as any)[field] = value;
    }
    message.success('更新成功');
  } catch {
    message.error('更新失败');
  }
}

// ---------- 表格列定义 ----------
const columns: DataTableColumns<TrainingRecord> = [
  { title: '工号', key: 'employeeId', width: 100 },
  { title: '姓名', key: 'name', width: 80 },
  { title: '性别', key: 'gender', width: 60 },
  {
    title: '入职日期',
    key: 'entryDate',
    width: 110,
    render: (row) => (row.entryDate ? row.entryDate.slice(0, 10) : '-'),
  },
  { title: '所在中心', key: 'center', width: 130 },
  { title: '岗位名称', key: 'position', width: 130 },
  { title: '学历标签', key: 'educationTag', width: 100, render: (row) => row.educationTag ?? '-' },
  { title: '一级条线', key: 'firstLine', width: 100, render: (row) => row.firstLine ?? '-' },
  {
    title: '培养状态',
    key: 'trainingStatus',
    width: 140,
    render(row) {
      return (
        <NSelect
          size="small"
          value={row.trainingStatus}
          options={statusOptions}
          clearable
          placeholder="未设置"
          onUpdate:value={(v) => updateField(row.id, 'trainingStatus', v ?? null)}
        />
      );
    },
  },
  {
    title: '培养方向',
    key: 'trainingDirection',
    width: 120,
    render(row) {
      return (
        <NInput
          size="small"
          defaultValue={row.trainingDirection}
          placeholder="输入方向"
          onBlur={(e: FocusEvent) => {
            const val = (e.target as HTMLInputElement).value;
            if (val !== (row.trainingDirection ?? '')) {
              updateField(row.id, 'trainingDirection', val || null);
            }
          }}
        />
      );
    },
  },
  {
    title: '已培养时长',
    key: 'duration',
    width: 110,
    render(row) {
      if (row.trainingStatus === 'TRAINING' && row.trainingStartTime) {
        const days = Math.floor((Date.now() - new Date(row.trainingStartTime).getTime()) / 86400000);
        return `${days}天`;
      }
      return '-';
    },
  },
  {
    title: '备注',
    key: 'remarks',
    width: 180,
    render(row) {
      return (
        <NInput
          size="small"
          defaultValue={row.remarks}
          placeholder="备注"
          onBlur={(e: FocusEvent) => {
            const val = (e.target as HTMLInputElement).value;
            if (val !== (row.remarks ?? '')) {
              updateField(row.id, 'remarks', val || null);
            }
          }}
        />
      );
    },
  },
];

// ---------- 监听筛选变化 ----------
watch([activeTab, center, statusFilter], () => {
  pagination.value.page = 1;
  loadData();
});

onMounted(loadData);
</script>

<template>
  <div class="p-16px">
    <NSpace class="mb-16px" align="center">
      <NSelect
        v-model:value="activeTab"
        :options="tabOptions.map((v) => ({ label: v, value: v }))"
        size="small"
        style="width: 120px"
      />
      <NSelect
        v-model:value="center"
        :options="centerOptions.map((v) => ({ label: v, value: v }))"
        size="small"
        style="width: 100px"
      />
      <NSelect
        v-model:value="statusFilter"
        :options="statusOptions"
        size="small"
        style="width: 120px"
        clearable
        placeholder="全部状态"
      />
      <NButton size="small" type="primary" @click="handleSync">自动同步</NButton>
    </NSpace>

    <div class="card-wrapper p-16px">
      <NDataTable
        :columns="columns"
        :data="data"
        :loading="loading"
        :row-key="getRowKey"
        :pagination="{
          page: pagination.page,
          pageSize: pagination.pageSize,
          itemCount: pagination.itemCount,
          pageSizes: [20, 50, 100],
        }"
        remote
        @update:page="onPageChange"
        size="small"
      />
    </div>
  </div>
</template>
