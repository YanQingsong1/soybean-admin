<script setup lang="ts">
import { computed, reactive, watch } from 'vue';
import { enableStatusOptions } from '@/constants/business';
import { createProvince, updateProvince } from '@/service/api';
import { useFormRules, useNaiveForm } from '@/hooks/common/form';
import { $t } from '@/locales';

defineOptions({ name: 'ProvinceOperateDrawer' });

interface Props {
  operateType: NaiveUI.TableOperateType;
  rowData?: Api.Province.ProvinceRecord | null;
}

const props = defineProps<Props>();

interface Emits {
  (e: 'submitted'): void;
}

const emit = defineEmits<Emits>();

const visible = defineModel<boolean>('visible', { default: false });

const { formRef, validate, restoreValidation } = useNaiveForm();
const { defaultRequiredRule } = useFormRules();

const title = computed(() => {
  const titles: Record<NaiveUI.TableOperateType, string> = {
    add: '新增省区',
    edit: '编辑省区',
  };
  return titles[props.operateType];
});

interface ProvinceFormModel {
  id: string;
  code: string;
  name: string;
  description: string | null;
  sortOrder: number;
  status: Api.Common.EnableStatus;
}

const model = reactive<ProvinceFormModel>(createDefaultModel());

function createDefaultModel(): ProvinceFormModel {
  return {
    id: '',
    code: '',
    name: '',
    description: null,
    sortOrder: 0,
    status: 'ENABLED',
  };
}

type RuleKey = Extract<keyof ProvinceFormModel, 'id' | 'code' | 'name'>;

const rules: Record<RuleKey, App.Global.FormRule> = {
  id: defaultRequiredRule,
  code: defaultRequiredRule,
  name: defaultRequiredRule,
};

function handleInitModel() {
  Object.assign(model, createDefaultModel());
  if (props.operateType === 'edit' && props.rowData) {
    Object.assign(model, {
      id: props.rowData.id,
      code: props.rowData.code,
      name: props.rowData.name,
      description: props.rowData.description,
      sortOrder: props.rowData.sortOrder,
      status: props.rowData.status || 'ENABLED',
    });
  }
}

function closeDrawer() {
  visible.value = false;
}

async function handleSubmit() {
  await validate();
  if (props.operateType === 'add') {
    const { error } = await createProvince({
      id: model.id,
      code: model.code,
      name: model.name,
      description: model.description || undefined,
      sortOrder: model.sortOrder,
    });
    if (error) return;
    window.$message?.success($t('common.addSuccess'));
  } else {
    const { error } = await updateProvince(model.id, {
      name: model.name,
      description: model.description || undefined,
      sortOrder: model.sortOrder,
      status: model.status,
    });
    if (error) return;
    window.$message?.success($t('common.updateSuccess'));
  }
  closeDrawer();
  emit('submitted');
}

watch(visible, () => {
  if (visible.value) {
    handleInitModel();
    restoreValidation();
  }
});
</script>

<template>
  <NDrawer v-model:show="visible" display-directive="show" :width="400">
    <NDrawerContent :title="title" :native-scrollbar="false" closable>
      <NForm ref="formRef" :model="model" :rules="rules" label-placement="top">
        <NFormItem label="省区ID" path="id">
          <NInput
            v-model:value="model.id"
            placeholder="如：henan-province"
            :disabled="operateType === 'edit'"
          />
        </NFormItem>
        <NFormItem label="省区编码" path="code">
          <NInput
            v-model:value="model.code"
            placeholder="如：henan / shandong"
            :disabled="operateType === 'edit'"
          />
        </NFormItem>
        <NFormItem label="省区名称" path="name">
          <NInput v-model:value="model.name" placeholder="如：河南省区" />
        </NFormItem>
        <NFormItem label="排序" path="sortOrder">
          <NInputNumber v-model:value="model.sortOrder" :min="0" class="w-full" />
        </NFormItem>
        <NFormItem v-if="operateType === 'edit'" label="状态" path="status">
          <NRadioGroup v-model:value="model.status">
            <NRadio v-for="item in enableStatusOptions" :key="item.value" :value="item.value" :label="$t(item.label)" />
          </NRadioGroup>
        </NFormItem>
        <NFormItem label="描述" path="description">
          <NInput v-model:value="model.description" type="textarea" :rows="2" />
        </NFormItem>
      </NForm>
      <template #footer>
        <NSpace :size="16">
          <NButton @click="closeDrawer">{{ $t('common.cancel') }}</NButton>
          <NButton type="primary" @click="handleSubmit">{{ $t('common.confirm') }}</NButton>
        </NSpace>
      </template>
    </NDrawerContent>
  </NDrawer>
</template>

<style scoped></style>
