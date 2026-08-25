<script setup lang="tsx">
import { ref, onMounted, watch } from 'vue';
import {
  NButton,
  NSelect,
  NDataTable,
  NInput,
  NPopconfirm,
  useMessage,
  NSpace,
  NDatePicker,
} from 'naive-ui';
import type { DataTableColumns } from 'naive-ui';
import {
  fetchAppointmentList,
  updateAppointment,
  deleteAppointment,
  syncAppointment,
} from '@/service/api/talent-workbench';
import { fetchGetMyCenters } from '@/service/api/province';
import AppointmentAddDrawer from './modules/AppointmentAddDrawer.vue';

const message = useMessage();

// ---------- 类型定义 ----------
interface AppointmentRecord {
  id: number;
  employeeId: string;
  name: string;
  gender: string;
  entryDate: string;
  center: string;
  position: string;
  educationTag: string | null;
  firstLine: string | null;
  selectionTag: string | null;
  appointmentTime: string | null;
  appointedPosition: string | null;
}

// ---------- 筛选条件 ----------
const center = ref('全部');
const selectionTag = ref('');
const centerOptions = ref<string[]>(['全部', '省区']);
const selectionOptions = [
  { label: '主管级', value: '主管' },
  { label: '经理级', value: '经理' },
  { label: '组长/PT', value: '组长' },
];

// ---------- 动态加载中心列表 ----------
async function loadCenterOptions() {
  try {
    const res = await fetchGetMyCenters();
    const centers = (res.data as Api.Province.CenterRecord[]) ?? [];
    const centerNames = centers.map((c) => c.center);
    centerOptions.value = ['全部', '省区', ...centerNames];
  } catch (e) {
    // 加载失败时保留默认选项
    console.warn('加载中心列表失败，使用默认选项', e);
  }
}

// ---------- 表格数据 ----------
const data = ref<AppointmentRecord[]>([]);
const loading = ref(false);
const pagination = ref({ page: 1, pageSize: 20, itemCount: 0 });

// ---------- 新增抽屉控制 ----------
const showDrawer = ref(false);

// ---------- 工具函数 ----------
function getRowKey(row: AppointmentRecord) {
  return row.id;
}

function onPageChange(page: number) {
  pagination.value.page = page;
  loadData();
}

// ---------- 数据加载 ----------
async function loadData() {
  loading.value = true;
  try {
    const res = await fetchAppointmentList({
      center: center.value === '全部' ? undefined : center.value,
      selectionTag: selectionTag.value || undefined,
      page: pagination.value.page,
      pageSize: pagination.value.pageSize,
    });
    const records = (res.data as any)?.records ?? [];
    const total = (res.data as any)?.total ?? 0;
    data.value = records;
    pagination.value.itemCount = total;
  } catch {
    message.error('加载任命列表失败');
  } finally {
    loading.value = false;
  }
}

// ---------- 字段更新 ----------
async function updateField(id: number, field: string, value: any) {
  try {
    await updateAppointment(id, { [field]: value });
    // 本地更新
    const item = data.value.find((r) => r.id === id);
    if (item) (item as any)[field] = value;
    message.success('更新成功');
  } catch {
    message.error('更新失败');
  }
}

// ---------- 删除 ----------
async function handleDelete(id: number) {
  try {
    await deleteAppointment(id);
    message.success('删除成功');
    // 删除后若当前页无数据且非第一页，则回退一页
    if (data.value.length === 1 && pagination.value.page > 1) {
      pagination.value.page -= 1;
    }
    await loadData();
  } catch {
    message.error('删除失败');
  }
}

// ---------- 新增成功后刷新 ----------
function onCreated() {
  pagination.value.page = 1;
  loadData();
}

// ---------- 同步任命 ----------
const syncing = ref(false);
async function handleSync() {
  syncing.value = true;
  try {
    const res = await syncAppointment();
    const synced = (res.data as any)?.synced ?? 0;
    const removed = (res.data as any)?.removed ?? 0;
    message.success(`同步完成，匹配 ${synced} 条，删除 ${removed} 条`);
    pagination.value.page = 1;
    await loadData();
  } catch {
    message.error('同步失败');
  } finally {
    syncing.value = false;
  }
}

// ---------- 表格列定义 ----------
const columns: DataTableColumns<AppointmentRecord> = [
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
  {
    title: '学历标签',
    key: 'educationTag',
    width: 100,
    render: (row) => row.educationTag || '-',
  },
  {
    title: '一级条线',
    key: 'firstLine',
    width: 100,
    render: (row) => row.firstLine || '-',
  },
  { title: '选拔标签', key: 'selectionTag', width: 100 },
  {
    title: '预任命时间',
    key: 'appointmentTime',
    width: 160,
    render(row) {
      const timestamp = row.appointmentTime ? new Date(row.appointmentTime).getTime() : null;
      return (
        <NDatePicker
          type="date"
          size="small"
          value={timestamp}
          clearable
          onUpdate:value={(v: number | null) =>
            updateField(row.id, 'appointmentTime', v ? new Date(v).toISOString() : null)
          }
        />
      );
    },
  },
  {
    title: '任命岗位',
    key: 'appointedPosition',
    width: 150,
    render(row) {
      return (
        <NInput
          size="small"
          defaultValue={row.appointedPosition}
          placeholder="输入岗位"
          clearable
          onBlur={(e: FocusEvent) => {
            const val = (e.target as HTMLInputElement).value;
            if (val !== (row.appointedPosition ?? '')) {
              updateField(row.id, 'appointedPosition', val || null);
            }
          }}
          onKeydown={(e: KeyboardEvent) => {
            if (e.key === 'Enter') (e.target as HTMLInputElement).blur();
          }}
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
        <NPopconfirm onPositiveClick={() => handleDelete(row.id)}>
          {{
            trigger: () => <NButton size="small" type="error">删除</NButton>,
            default: () => '确认删除该任命记录吗？',
          }}
        </NPopconfirm>
      );
    },
  },
];

// ---------- 生命周期与监听 ----------
watch([center, selectionTag], () => {
  pagination.value.page = 1;
  loadData();
});

onMounted(async () => {
  await loadCenterOptions();
  loadData();
});
</script>

<template>
  <div class="fade-in-up p-16px">
    <!-- 筛选栏 -->
    <NSpace class="mb-16px" align="center">
      <NSelect
        v-model:value="center"
        :options="centerOptions.map((v) => ({ label: v, value: v }))"
        size="small"
        style="width: 100px"
        placeholder="中心"
      />
      <NSelect
        v-model:value="selectionTag"
        :options="selectionOptions"
        size="small"
        style="width: 120px"
        placeholder="选拔标签"
      />
      <NButton size="small" type="primary" @click="showDrawer = true">新增任命</NButton>
      <NButton size="small" type="info" :loading="syncing" @click="handleSync">同步</NButton>
    </NSpace>

    <!-- 数据表格 -->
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

    <!-- 新增抽屉（独立组件，拼音搜索已内建） -->
    <AppointmentAddDrawer v-model:show="showDrawer" @created="onCreated" />
  </div>
</template>
