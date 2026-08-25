<script setup lang="ts">
import { ref, watch, computed } from 'vue';
import {
  NButton,
  NDatePicker,
  NDrawer,
  NDrawerContent,
  NForm,
  NFormItem,
  NInput,
  NSelect,
  NSpace,
  NSpin,
} from 'naive-ui';
import type { SelectOption } from 'naive-ui';
import { $t } from '@/locales';
import { createNewStudentEntry, updateNewStudentEntry } from '@/service/api/new-student-entry';

defineOptions({ name: 'NewStudentEntryOperateDrawer' });

type OperateType = 'add' | 'edit';

interface Props {
  visible: boolean;
  operateType: OperateType;
  rowData?: Api.NewStudentEntry.Entry | null;
}

const props = defineProps<Props>();

interface Emits {
  (e: 'update:visible', visible: boolean): void;
  (e: 'submitted'): void;
}

const emit = defineEmits<Emits>();

const visible = computed({
  get: () => props.visible,
  set: (value: boolean) => emit('update:visible', value),
});

const loading = ref(false);
const formRef = ref<InstanceType<typeof NForm>>();
const model = ref<Api.NewStudentEntry.CreateParams>({
  employeeId: '',
  name: '',
  gender: 'male',
  entryDate: '',
  status: 'active',
  center: '',
  selectionTag: '',
});

// 日期选择器绑定的值（时间戳形式）
const entryDateValue = ref<number | null>(null);

// 监听日期时间戳变化，转为字符串存入 model
watch(entryDateValue, (val) => {
  if (val) {
    const date = new Date(val);
    const y = date.getFullYear();
    const m = String(date.getMonth() + 1).padStart(2, '0');
    const d = String(date.getDate()).padStart(2, '0');
    model.value.entryDate = `${y}-${m}-${d}`;
  } else {
    model.value.entryDate = '';
  }
});

const rules = {
  employeeId: { required: true, message: '请输入工号', trigger: 'blur' },
  name: { required: true, message: '请输入姓名', trigger: 'blur' },
  gender: { required: true, message: '请选择性别', trigger: 'change' },
  entryDate: { required: true, message: '请选择入职日期', trigger: 'change' },
  center: { required: true, message: '请输入所在中心', trigger: 'blur' },
};

const genderOptions: SelectOption[] = [
  { label: '男', value: 'male' },
  { label: '女', value: 'female' },
];

const statusOptions: SelectOption[] = [
  { label: '在职', value: 'active' },
  { label: '离职', value: 'inactive' },
  { label: '试用期', value: 'probation' },
  { label: '停薪留职', value: 'suspended' },
];

const title = computed(() => {
  const titles: Record<OperateType, string> = {
    add: '新增新锐生入职信息',
    edit: '编辑新锐生入职信息',
  };
  return titles[props.operateType];
});

function closeDrawer() {
  visible.value = false;
}

function initModel() {
  if (props.operateType === 'edit' && props.rowData) {
    model.value = {
      employeeId: props.rowData.employeeId,
      name: props.rowData.name,
      gender: props.rowData.gender,
      entryDate: props.rowData.entryDate,
      status: props.rowData.status,
      center: props.rowData.center,
      selectionTag: props.rowData.selectionTag || '',
    };
    // 将字符串日期转为时间戳
    if (props.rowData.entryDate) {
      entryDateValue.value = new Date(props.rowData.entryDate).getTime();
    } else {
      entryDateValue.value = null;
    }
  } else {
    model.value = {
      employeeId: '',
      name: '',
      gender: 'male',
      entryDate: '',
      status: 'active',
      center: '',
      selectionTag: '',
    };
    entryDateValue.value = null;
  }
}

async function handleSubmit() {
  try {
    // 替换可选链：先判断 formRef.value 是否存在
    if (formRef.value) {
      await formRef.value.validate();
    }
    loading.value = true;
    if (props.operateType === 'add') {
      await createNewStudentEntry(model.value);
    } else if (props.operateType === 'edit' && props.rowData) {
      await updateNewStudentEntry(props.rowData.id, model.value);
    }
    // 替换可选链
    if (window.$message) {
      window.$message.success(
        props.operateType === 'add' ? $t('common.addSuccess') : $t('common.updateSuccess'),
      );
    }
    closeDrawer();
    emit('submitted');
  } catch (error) {
    console.error(error);
  } finally {
    loading.value = false;
  }
}

watch(
  () => props.visible,
  (val) => {
    if (val) {
      initModel();
    }
  },
);
</script>

<template>
  <NDrawer v-model:show="visible" :width="480">
    <NDrawerContent :title="title" :native-scrollbar="false" closable>
      <NSpin :show="loading">
        <NForm ref="formRef" :model="model" :rules="rules" label-placement="left" label-width="100">
          <NFormItem label="工号" path="employeeId">
            <NInput
              v-model:value="model.employeeId"
              placeholder="请输入工号"
              :disabled="operateType === 'edit'"
            />
          </NFormItem>
          <NFormItem label="姓名" path="name">
            <NInput v-model:value="model.name" placeholder="请输入姓名" />
          </NFormItem>
          <NFormItem label="性别" path="gender">
            <NSelect
              v-model:value="model.gender"
              :options="genderOptions"
              placeholder="请选择性别"
            />
          </NFormItem>
          <NFormItem label="入职日期" path="entryDate">
            <NDatePicker
              v-model:value="entryDateValue"
              type="date"
              placeholder="请选择入职日期"
              clearable
            />
          </NFormItem>
          <NFormItem label="在职状态" path="status">
            <NSelect
              v-model:value="model.status"
              :options="statusOptions"
              placeholder="请选择在职状态"
            />
          </NFormItem>
          <NFormItem label="所在中心" path="center">
            <NInput v-model:value="model.center" placeholder="请输入所在中心" />
          </NFormItem>
          <NFormItem label="选拔标签" path="selectionTag">
            <NInput v-model:value="model.selectionTag" placeholder="请输入选拔标签" />
          </NFormItem>
        </NForm>
      </NSpin>
      <template #footer>
        <NSpace justify="end">
          <NButton @click="closeDrawer">{{ $t('common.cancel') }}</NButton>
          <NButton type="primary" :loading="loading" @click="handleSubmit">
            {{ $t('common.confirm') }}
          </NButton>
        </NSpace>
      </template>
    </NDrawerContent>
  </NDrawer>
</template>
