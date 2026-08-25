<script setup lang="ts">
import { computed, reactive, watch } from 'vue';
import { enableStatusOptions } from '@/constants/business';
import { createCenter, updateCenter } from '@/service/api';
import { useFormRules, useNaiveForm } from '@/hooks/common/form';
import { $t } from '@/locales';

defineOptions({ name: 'CenterOperateDrawer' });

interface Props {
  operateType: NaiveUI.TableOperateType;
  rowData?: Api.Province.CenterRecord | null;
  province: Api.Province.ProvinceRecord | null;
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
    add: '新增中心',
    edit: '编辑中心',
  };
  return titles[props.operateType];
});

interface CenterFormModel {
  center: string;
  centerCode: string | null;
  sortOrder: number;
  status: Api.Common.EnableStatus;
}

const model = reactive<CenterFormModel>(createDefaultModel());

function createDefaultModel(): CenterFormModel {
  return {
    center: '',
    centerCode: null,
    sortOrder: 0,
    status: 'ENABLED',
  };
}

type RuleKey = Extract<keyof CenterFormModel, 'center'>;

const rules: Record<RuleKey, App.Global.FormRule> = {
  center: defaultRequiredRule,
};

function handleInitModel() {
  Object.assign(model, createDefaultModel());
  if (props.operateType === 'edit' && props.rowData) {
    Object.assign(model, {
      center: props.rowData.center,
      centerCode: props.rowData.centerCode,
      sortOrder: props.rowData.sortOrder,
      status: props.rowData.status || 'ENABLED',
    });
  }
}

function closeDrawer() {
  visible.value = false;
}

async function handleSubmit() {
  if (!props.province) {
    window.$message?.error('未选择省区');
    return;
  }
  await validate();
  if (props.operateType === 'add') {
    const { error } = await createCenter({
      province: props.province.code,
      center: model.center,
      centerCode: model.centerCode || undefined,
      sortOrder: model.sortOrder,
    });
    if (error) return;
    window.$message?.success($t('common.addSuccess'));
  } else if (props.rowData) {
    const { error } = await updateCenter(props.rowData.id, {
      center: model.center,
      centerCode: model.centerCode || undefined,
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
        <NFormItem label="所属省区">
          <NInput :value="province ? `${province.name} (${province.code})` : '-'" disabled />
        </NFormItem>
        <NFormItem label="中心名称" path="center">
          <NInput v-model:value="model.center" placeholder="如：郑州" />
        </NFormItem>
        <NFormItem label="中心编码" path="centerCode">
          <NInput v-model:value="model.centerCode" placeholder="可选" />
        </NFormItem>
        <NFormItem label="排序" path="sortOrder">
          <NInputNumber v-model:value="model.sortOrder" :min="0" class="w-full" />
        </NFormItem>
        <NFormItem v-if="operateType === 'edit'" label="状态" path="status">
          <NRadioGroup v-model:value="model.status">
            <NRadio v-for="item in enableStatusOptions" :key="item.value" :value="item.value" :label="$t(item.label)" />
          </NRadioGroup>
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
