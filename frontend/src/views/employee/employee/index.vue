<script setup lang="tsx">
import { ref, onMounted, watch } from 'vue';
import {
  NButton,
  NCard,
  NDataTable,
  NTag,
  NPagination,
  NModal,
  NForm,
  NFormItem,
  NInput,
  NInputNumber,
  NSelect,
  NDatePicker,
  NSpace,
  useMessage,
} from 'naive-ui';
import type { DataTableColumns } from 'naive-ui';
import { useRoute, useRouter } from 'vue-router';
import { genderRecord, genderOptions } from '@/constants/business/employee';
import {
  fetchGetEmployeeList,
  createEmployee,
  updateEmployee,
  deleteEmployee,
  batchDeleteEmployees,
  importEmployee,
  importSelectionTag,
} from '@/service/api/employee';
import { $t } from '@/locales';
import EmployeeSearch from './modules/employee-search.vue';

const route = useRoute();
const router = useRouter();
const message = useMessage();

const loading = ref(false);
const data = ref<Api.Employee.Entry[]>([]);
const total = ref(0);
const current = ref(1);
const size = ref(10);

// 搜索参数，包含新增字段（若类型声明未更新，先用 as any）
const searchParams = ref<Api.Employee.SearchParams>({
  current: 1,
  size: 10,
  educationExclude: undefined,
  educationInclude: undefined,
  selectionTag: undefined,
} as any);

async function getData() {
  loading.value = true;
  try {
    const res = await fetchGetEmployeeList({
      ...searchParams.value,
      current: current.value,
      size: size.value,
    });
    data.value = (res.data as any)?.records ?? [];
    total.value = (res.data as any)?.total ?? 0;
  } finally {
    loading.value = false;
  }
}

function handleSearch() {
  current.value = 1;
  getData();
}

function handleReset() {
  searchParams.value = {
    current: 1,
    size: 10,
    educationExclude: undefined,
    educationInclude: undefined,
    selectionTag: undefined,
  } as any;
  current.value = 1;
  getData();
}

function handlePageChange(page: number) {
  current.value = page;
  getData();
}

function handlePageSizeChange(pageSize: number) {
  size.value = pageSize;
  current.value = 1;
  getData();
}

// ---------- 弹窗相关 ----------
const showModal = ref(false);
const isEdit = ref(false);

// ---------- 导入选拔标签弹窗 ----------
const showSelectionTagImportModal = ref(false);
const selectionTagStartDate = ref<number | null>(null);
const formData = ref<Api.Employee.CreateParams & { id?: number }>({
  employeeId: '',
  name: '',
  age: undefined,
  gender: 'male',
  entryDate: '',
  center: '',
  selectionTag: '',
  jobLevel: '',
  position: '',
  educationTag: '',
  major: '',
  firstLine: '',
  elimination: '',
});
const formRef = ref();

function openCreateModal() {
  isEdit.value = false;
  formData.value = {
    employeeId: '',
    name: '',
    age: undefined,
    gender: 'male',
    entryDate: '',
    center: '',
    selectionTag: '',
    jobLevel: '',
    position: '',
    educationTag: '',
    major: '',
    firstLine: '',
    elimination: '',
  };
  showModal.value = true;
}

function openEditModal(row: Api.Employee.Entry) {
  isEdit.value = true;
  formData.value = {
    id: row.id,
    employeeId: row.employeeId,
    name: row.name,
    age: row.age ?? undefined,
    gender: row.gender,
    entryDate: row.entryDate?.slice(0, 10),
    center: row.center,
    selectionTag: row.selectionTag || '',
    jobLevel: row.jobLevel,
    position: row.position,
    educationTag: row.educationTag || '',
    major: row.major || '',
    firstLine: row.firstLine || '',
    elimination: row.elimination || '',
  };
  showModal.value = true;
}

async function handleSubmit() {
  await formRef.value?.validate();
  if (isEdit.value) {
    await updateEmployee(formData.value.id!, {
      name: formData.value.name,
      age: formData.value.age,
      gender: formData.value.gender,
      entryDate: formData.value.entryDate,
      center: formData.value.center,
      selectionTag: formData.value.selectionTag,
      jobLevel: formData.value.jobLevel,
      position: formData.value.position,
      educationTag: formData.value.educationTag,
      major: formData.value.major,
      firstLine: formData.value.firstLine,
      elimination: formData.value.elimination,
    });
    message.success('更新成功');
  } else {
    await createEmployee({
      ...formData.value,
    });
    message.success('新增成功');
  }
  showModal.value = false;
  getData();
}

async function handleDelete(id: number) {
  await deleteEmployee(id);
  message.success('删除成功');
  getData();
}

// ---------- 批量删除 ----------
const checkedRowKeys = ref<number[]>([]);

function handleBatchDelete() {
  if (checkedRowKeys.value.length === 0) {
    message.warning('请先勾选要删除的记录');
    return;
  }
  window.$dialog?.warning({
    title: '批量删除确认',
    content: `确认删除选中的 ${checkedRowKeys.value.length} 条在职记录？`,
    positiveText: '删除',
    negativeText: '取消',
    onPositiveClick: async () => {
      const res = await batchDeleteEmployees(checkedRowKeys.value);
      const result = (res as any).data;
      message.success(`删除成功，共删除 ${result?.deleted ?? 0} 条`);
      checkedRowKeys.value = [];
      getData();
    },
  });
}

function handleImport() {
  const input = document.createElement('input');
  input.type = 'file';
  input.accept = '.xlsx,.xls';
  input.onchange = async (e: Event) => {
    const file = (e.target as HTMLInputElement).files?.[0];
    if (!file) return;
    try {
      const res = await importEmployee(file);
      const result = (res as any).data;
      let msg = `成功导入 ${result.success} 条`;
      if (result.errors?.length) {
        msg += `，失败 ${result.errors.length} 条：${result.errors.join('；')}`;
      }
      message.success(msg);
      getData();
    } catch {
      message.error('导入失败');
    }
  };
  input.click();
}

function handleImportSelectionTag() {
  selectionTagStartDate.value = null;
  showSelectionTagImportModal.value = true;
}

async function confirmSelectionTagImport() {
  showSelectionTagImportModal.value = false;
  const input = document.createElement('input');
  input.type = 'file';
  input.accept = '.xlsx,.xls';
  input.onchange = async (e: Event) => {
    const file = (e.target as HTMLInputElement).files?.[0];
    if (!file) return;
    try {
      const startDate = selectionTagStartDate.value
        ? new Date(selectionTagStartDate.value).toISOString().slice(0, 10)
        : undefined;
      const res = await importSelectionTag(file, startDate);
      const result = (res as any).data;
      let msg = `成功更新 ${result.success} 条`;
      if (result.skipped) {
        msg += `，跳过 ${result.skipped} 条（工号不存在）`;
      }
      if (result.errors?.length) {
        msg += `，失败 ${result.errors.length} 条：${result.errors.join('；')}`;
      }
      message.success(msg);
      getData();
    } catch {
      message.error('导入失败');
    }
  };
  input.click();
}

// ---------- 看板联动：解析 URL 参数并触发查询 ----------
function applyRouteQuery() {
  const query = route.query;
  const params: any = { ...searchParams.value };
  if (query.center) params.center = query.center as string;
  if (query.position) params.position = query.position as string;
  if (query.jobLevel) params.jobLevel = query.jobLevel as string;
  if (query.educationExclude) params.educationExclude = query.educationExclude as string;
  if (query.educationInclude) params.educationInclude = query.educationInclude as string;
  if (query.selectionTag) params.selectionTag = query.selectionTag as string;
  Object.assign(searchParams.value, params);
  handleSearch();
}

onMounted(() => {
  if (Object.keys(route.query).length > 0) {
    applyRouteQuery();
  } else {
    getData();
  }
});

watch(() => route.query, () => {
  applyRouteQuery();
});

// ---------- 表格列定义 ----------
const columns: DataTableColumns<Api.Employee.Entry> = [
  { type: 'selection' },
  {
    title: $t('common.index'),
    key: 'index',
    width: 60,
    render: (_, rowIndex) => rowIndex + 1 + (current.value - 1) * size.value,
  },
  { title: '工号', key: 'employeeId', width: 120 },
  { title: '姓名', key: 'name', width: 100 },
  {
    title: '年龄',
    key: 'age',
    width: 80,
    render: (row) => (row.age !== null && row.age !== undefined ? row.age : '-'),
  },
  {
    title: '性别',
    key: 'gender',
    width: 80,
    render: (row) => genderRecord[row.gender] || row.gender,
  },
  {
    title: '入职日期',
    key: 'entryDate',
    width: 120,
    render: (row) => row.entryDate?.slice(0, 10),
  },
  { title: '所在中心', key: 'center', width: 150 },
  {
    title: '选拔标签',
    key: 'selectionTag',
    width: 100,
    render: (row) =>
      row.selectionTag ? <NTag type="info">{row.selectionTag}</NTag> : '-',
  },
  { title: '职级', key: 'jobLevel', width: 100 },
  { title: '岗位名称', key: 'position', width: 120 },
  {
    title: '学历标签',
    key: 'educationTag',
    width: 100,
    render: (row) => row.educationTag || '-',
  },
  {
    title: '专业',
    key: 'major',
    width: 150,
    render: (row) => row.major || '-',
  },
  {
    title: '一级条线',
    key: 'firstLine',
    width: 120,
    render: (row) => row.firstLine || '-',
  },
  {
    title: '育汰',
    key: 'elimination',
    width: 80,
    render: (row) => row.elimination || '-',
  },
  {
    title: '操作',
    key: 'actions',
    render(row) {
      return (
        <NSpace>
          <NButton size="small" onClick={() => openEditModal(row)}>
            编辑
          </NButton>
          <NButton size="small" type="error" onClick={() => handleDelete(row.id)}>
            删除
          </NButton>
        </NSpace>
      );
    },
  },
];
</script>

<template>
  <div class="p-16px fade-in-up">
    <EmployeeSearch v-model:model="searchParams" @search="handleSearch" @reset="handleReset" />
    <NCard :bordered="false" class="card-wrapper mt-16px">
      <template #header>
        <div class="flex items-center gap-8px">
          <NButton size="small" type="primary" @click="openCreateModal">
            新增
          </NButton>
          <NButton size="small" @click="handleImport">导入 Excel</NButton>
          <NButton size="small" type="primary" @click="handleImportSelectionTag">导入选拔标签</NButton>
          <NButton
            size="small"
            type="error"
            :disabled="checkedRowKeys.length === 0"
            @click="handleBatchDelete"
          >
            批量删除{{ checkedRowKeys.length ? `(${checkedRowKeys.length})` : '' }}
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

    <NModal
      v-model:show="showModal"
      preset="card"
      :title="isEdit ? '编辑在职信息' : '新增在职信息'"
      :mask-closable="false"
    >
      <NForm
        ref="formRef"
        :model="formData"
        label-placement="left"
        :rules="{
          employeeId: { required: true, message: '请输入工号' },
          name: { required: true, message: '请输入姓名' },
          gender: { required: true, message: '请选择性别' },
          entryDate: { required: true, message: '请选择入职日期' },
          center: { required: true, message: '请输入所在中心' },
          jobLevel: { required: true, message: '请输入职级' },
          position: { required: true, message: '请输入岗位名称' },
        }"
      >
        <NFormItem label="工号" path="employeeId">
          <NInput v-model:value="formData.employeeId" :disabled="isEdit" />
        </NFormItem>
        <NFormItem label="姓名" path="name">
          <NInput v-model:value="formData.name" />
        </NFormItem>
        <NFormItem label="年龄" path="age">
          <NInputNumber
            v-model:value="formData.age"
            :min="0"
            :max="200"
            placeholder="选填"
            style="width: 100%;"
          />
        </NFormItem>
        <NFormItem label="性别" path="gender">
          <NSelect v-model:value="formData.gender" :options="genderOptions" />
        </NFormItem>
        <NFormItem label="入职日期" path="entryDate">
          <NDatePicker v-model:formatted-value="formData.entryDate" type="date" value-format="yyyy-MM-dd" />
        </NFormItem>
        <NFormItem label="所在中心" path="center">
          <NInput v-model:value="formData.center" />
        </NFormItem>
        <NFormItem label="选拔标签" path="selectionTag">
          <NInput v-model:value="formData.selectionTag" placeholder="选填" />
        </NFormItem>
        <NFormItem label="职级" path="jobLevel">
          <NInput v-model:value="formData.jobLevel" />
        </NFormItem>
        <NFormItem label="岗位名称" path="position">
          <NInput v-model:value="formData.position" />
        </NFormItem>
        <NFormItem label="学历标签" path="educationTag">
          <NInput v-model:value="formData.educationTag" placeholder="选填" />
        </NFormItem>
        <NFormItem label="专业" path="major">
          <NInput v-model:value="formData.major" placeholder="选填" />
        </NFormItem>
        <NFormItem label="一级条线" path="firstLine">
          <NInput v-model:value="formData.firstLine" placeholder="选填" />
        </NFormItem>
        <NFormItem label="育汰" path="elimination">
          <NInput v-model:value="formData.elimination" placeholder="选填" />
        </NFormItem>
      </NForm>
      <template #footer>
        <NSpace justify="end">
          <NButton @click="showModal = false">取消</NButton>
          <NButton type="primary" @click="handleSubmit">保存</NButton>
        </NSpace>
      </template>
    </NModal>

    <NModal
      v-model:show="showSelectionTagImportModal"
      preset="card"
      title="导入选拔标签"
      :mask-closable="false"
      style="width: 480px;"
    >
      <NForm label-placement="left">
        <NFormItem label="起始日期">
          <NDatePicker
            v-model:value="selectionTagStartDate"
            type="date"
            clearable
            placeholder="留空则导入全部数据"
            style="width: 100%;"
          />
        </NFormItem>
        <div style="color: #999; font-size: 12px;">
          仅导入"任职资格获得时间"在所选日期之后（含当天）的数据；不选日期则导入全部。
        </div>
      </NForm>
      <template #footer>
        <NSpace justify="end">
          <NButton @click="showSelectionTagImportModal = false">取消</NButton>
          <NButton type="primary" @click="confirmSelectionTagImport">选择文件导入</NButton>
        </NSpace>
      </template>
    </NModal>
  </div>
</template>
