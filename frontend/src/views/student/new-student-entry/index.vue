<script setup lang="tsx">
import { ref } from 'vue';
import {
  NButton,
  NCard,
  NDataTable,
  NPopconfirm,
  NTag,
  NPagination,
} from 'naive-ui';
import type { DataTableColumns } from 'naive-ui';
import { statusRecord, genderRecord } from '@/constants/business/new-student-entry';
import {
  deleteNewStudentEntry,
  fetchGetNewStudentEntryList,
  importNewStudentEntry,
} from '@/service/api/new-student-entry';
import { $t } from '@/locales';
import NewStudentEntryOperateDrawer from './modules/new-student-entry-operate-drawer.vue';
import NewStudentEntrySearch from './modules/new-student-entry-search.vue';

// ---------- 数据与分页 ----------
const loading = ref(false);
const data = ref<Api.NewStudentEntry.Entry[]>([]);
const total = ref(0);
const current = ref(1);
const size = ref(10);

// 查询参数
const searchParams = ref<Api.NewStudentEntry.SearchParams>({
  current: 1,
  size: 10,
});

// 获取数据
async function getData() {
  loading.value = true;
  try {
    const res = await fetchGetNewStudentEntryList({
      ...searchParams.value,
      current: current.value,
      size: size.value,
    });
    // 兼容低版本 JS：不使用可选链和空值合并
    data.value = res.data != null ? res.data.records : [];
    total.value = res.data != null ? res.data.total : 0;
  } finally {
    loading.value = false;
  }
}

// 搜索（重置到第一页）
function handleSearch() {
  current.value = 1;
  getData();
}

// 重置并搜索
function handleReset() {
  searchParams.value = {
    current: 1,
    size: 10,
  };
  current.value = 1;
  getData();
}

// 分页变化
function handlePageChange(page: number) {
  current.value = page;
  getData();
}

function handlePageSizeChange(pageSize: number) {
  size.value = pageSize;
  current.value = 1;
  getData();
}

// 初始化加载
getData();

// ---------- 表格列 ----------
const columns: DataTableColumns<Api.NewStudentEntry.Entry> = [
  { type: 'selection' },
  { title: $t('common.index'), key: 'index', width: 60, render: (_, rowIndex) => rowIndex + 1 + (current.value - 1) * size.value },
  { title: '工号', key: 'employeeId', width: 120 },
  { title: '姓名', key: 'name', width: 100 },
  {
    title: '性别',
    key: 'gender',
    width: 80,
    render: (row) => (genderRecord[row.gender] != null ? genderRecord[row.gender] : row.gender),
  },
  { title: '入职日期', key: 'entryDate', width: 120 },
  {
    title: '在职状态',
    key: 'status',
    width: 100,
    render: (row) => {
      const tagMap: Record<string, 'default' | 'warning' | 'error' | 'success' | 'primary' | 'info'> = {
        active: 'success',
        inactive: 'default',
        probation: 'warning',
        suspended: 'error',
      };
      return <NTag type={tagMap[row.status] || 'default'}>{statusRecord[row.status] != null ? statusRecord[row.status] : row.status}</NTag>;
    },
  },
  { title: '所在中心', key: 'center', width: 150 },
  {
    title: '选拔标签',
    key: 'selectionTag',
    width: 100,
    render: (row) => (row.selectionTag ? <NTag type="info">{row.selectionTag}</NTag> : '-'),
  },
  {
  title: '岗位名称',
  key: 'position',
  width: 120,
  render: (row) => row.position || '-',
  },
  {
    title: $t('common.operate'),
    key: 'actions',
    width: 180,
    render: (row) => (
      <div style="display: flex; gap: 8px;">
        <NButton size="small" type="primary" ghost onClick={() => handleEdit(row)}>
          {$t('common.edit')}
        </NButton>
        <NPopconfirm onPositiveClick={() => handleDelete(row.id)}>
          {{
            default: () => $t('common.confirmDelete'),
            trigger: () => (
              <NButton size="small" type="error" ghost>
                {$t('common.delete')}
              </NButton>
            ),
          }}
        </NPopconfirm>
      </div>
    ),
  },
];

// 多选
const checkedRowKeys = ref<string[]>([]);

// ---------- 新增/编辑抽屉 ----------
const drawerVisible = ref(false);
const operateType = ref<'add' | 'edit'>('add');
const editingData = ref<Api.NewStudentEntry.Entry | null>(null);

function handleAdd() {
  operateType.value = 'add';
  editingData.value = null;
  drawerVisible.value = true;
}

function handleEdit(row: Api.NewStudentEntry.Entry) {
  operateType.value = 'edit';
  editingData.value = { ...row };
  drawerVisible.value = true;
}

function handleDrawerSubmitted() {
  drawerVisible.value = false;
  getData();
}

// ---------- 删除 ----------
async function handleDelete(id: number) {
  await deleteNewStudentEntry(id);
  if (window.$message) {
    window.$message.success($t('common.deleteSuccess'));
  }
  getData();
}

async function handleBatchDelete() {
  const ids = checkedRowKeys.value.map(Number);
  if (ids.length === 0) return;
  await Promise.all(ids.map((id) => deleteNewStudentEntry(id)));
  if (window.$message) {
    window.$message.success($t('common.deleteSuccess'));
  }
  checkedRowKeys.value = [];
  getData();
}

// ---------- Excel 导入 ----------
function handleImport() {
  // 创建临时文件选择器
  const input = document.createElement('input');
  input.type = 'file';
  input.accept = '.xlsx,.xls';
  input.onchange = async (e: Event) => {
    const target = e.target as HTMLInputElement;
    const file = target.files ? target.files[0] : null;
    if (!file) return;
    try {
      const res = await importNewStudentEntry(file);
      if (res.data) {
        const { success, errors } = res.data;
        let msg = `成功导入 ${success} 条`;
        if (errors && errors.length > 0) {
          msg += `，失败 ${errors.length} 条：${errors.join('；')}`;
        }
        if (window.$message) {
          window.$message.success(msg);
        }
        getData(); // 刷新表格
      }
    } catch (err) {
      if (window.$message) {
        window.$message.error('导入失败，请检查文件格式');
      }
    }
  };
  input.click();
}
</script>

<template>
  <div class="p-16px fade-in-up">
    <!-- 搜索区域 -->
    <NewStudentEntrySearch
      v-model:model="searchParams"
      @search="handleSearch"
      @reset="handleReset"
    />

    <!-- 表格卡片 -->
    <NCard :bordered="false" class="card-wrapper mt-16px">
      <template #header>
        <div class="flex items-center gap-8px">
          <NButton type="primary" size="small" @click="handleAdd">
            {{ $t('common.add') }}
          </NButton>
          <NButton
            type="error"
            size="small"
            :disabled="checkedRowKeys.length === 0"
            @click="handleBatchDelete"
          >
            {{ $t('common.batchDelete') }}
          </NButton>
          <!-- 导入按钮 -->
          <NButton size="small" @click="handleImport">
            导入 Excel
          </NButton>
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

    <!-- 编辑抽屉 -->
    <NewStudentEntryOperateDrawer
      v-model:visible="drawerVisible"
      :operate-type="operateType"
      :row-data="editingData"
      @submitted="handleDrawerSubmitted"
    />
  </div>
</template>
