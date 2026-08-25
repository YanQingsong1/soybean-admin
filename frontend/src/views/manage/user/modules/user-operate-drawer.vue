<script setup lang="ts">
import { computed, onMounted, reactive, ref, watch } from 'vue';
import { enableStatusOptions } from '@/constants/business';
import type { UserModel } from '@/service/api';
import { createUser, fetchAssignUserRoles, fetchGetAllRoles, fetchGetProvinceList, updateUser } from '@/service/api';
import { useFormRules, useNaiveForm } from '@/hooks/common/form';
import { $t } from '@/locales';

defineOptions({
  name: 'UserOperateDrawer'
});

interface Props {
  operateType: NaiveUI.TableOperateType;
  rowData?: Api.SystemManage.User | null;
}

const props = defineProps<Props>();

interface Emits {
  (e: 'submitted'): void;
}

const emit = defineEmits<Emits>();

const visible = defineModel<boolean>('visible', {
  default: false
});

const { formRef, validate, restoreValidation } = useNaiveForm();
const { defaultRequiredRule } = useFormRules();

const title = computed(() => {
  const titles: Record<NaiveUI.TableOperateType, string> = {
    add: $t('page.manage.user.addUser'),
    edit: $t('page.manage.user.editUser')
  };
  return titles[props.operateType];
});

type UserFormModel = UserModel & { province?: string; provinces: string[]; roleIds: string[] };

const model: UserFormModel = reactive(createDefaultModel());

function createDefaultModel(): UserFormModel {
  return {
    id: '',
    username: '',
    password: '',
    domain: '',
    nickName: '',
    phoneNumber: '',
    email: '',
    status: null,
    province: '',
    provinces: [],
    roleIds: [],
    avatar: null
  } as UserFormModel;
}

type RuleKey = 'username' | 'status';

const rules: Record<RuleKey, App.Global.FormRule> = {
  username: defaultRequiredRule,
  status: defaultRequiredRule
};

/** 省区字典 */
const provinceOptions = ref<{ label: string; value: string }[]>([]);

async function loadProvinceOptions() {
  const { data, error } = await fetchGetProvinceList();
  if (!error && Array.isArray(data)) {
    provinceOptions.value = data.map(p => ({
      label: p.name || p.code,
      value: p.code
    }));
  }
}

/** 角色字典 */
const roleOptions = ref<{ label: string; value: string }[]>([]);

async function loadRoleOptions() {
  const { data, error } = await fetchGetAllRoles();
  if (!error && Array.isArray(data)) {
    roleOptions.value = data.map(r => ({
      label: `${r.name} (${r.code})`,
      value: r.id
    }));
  }
}

onMounted(() => {
  if (provinceOptions.value.length === 0) loadProvinceOptions();
  if (roleOptions.value.length === 0) loadRoleOptions();
});

/**
 * 与角色抽屉完全一致的初始化模式：
 * 1. 先用默认值覆盖（Object.assign 不破坏 reactive 绑定）
 * 2. 再把编辑数据 merge 进去
 */
function handleInitModel() {
  // Step 1: 重置为默认值（用 Object.assign，不要用 delete！）
  Object.assign(model, createDefaultModel());

  // Step 2: 编辑模式下回填数据
  if (props.operateType === 'edit' && props.rowData) {
    const rd = props.rowData as unknown as Record<string, any>;

    // 组装需要的数据结构
    const provinces: string[] = Array.isArray(rd.provinces) && rd.provinces.length > 0
      ? [...rd.provinces]
      : (rd.province ? [rd.province] : []);

    const roleIds: string[] = Array.isArray(rd.roles)
      ? rd.roles.map((r: { id: string }) => r.id)
      : [];

    // 用 Object.assign 合并，保持 reactive 完整
    Object.assign(model, {
      id: rd.id ?? '',
      username: rd.username ?? '',
      nickName: rd.nickName ?? '',
      phoneNumber: rd.phoneNumber ?? '',
      email: rd.email ?? '',
      status: rd.status ?? null,
      domain: rd.domain ?? '',
      avatar: rd.avatar ?? null,
      province: rd.province ?? (provinces[0] ?? ''),
      provinces,
      roleIds
    } satisfies Partial<UserFormModel>);
  }
}

function closeDrawer() {
  visible.value = false;
}

function normalizeSubmitPayload(): UserModel {
  const provinces = Array.isArray(model.provinces) && model.provinces.length > 0
    ? Array.from(new Set(model.provinces))
    : ['henan'];
  const province = provinces[0];
  return {
    ...(model as any),
    province,
    provinces
  } as UserModel;
}

async function handleSubmit() {
  await validate();
  const payload = normalizeSubmitPayload();

  if (props.operateType === 'add') {
    const { data, error } = await createUser(payload);
    if (error) return;
    const userId = data?.id || payload.id;
    if (userId) {
      await fetchAssignUserRoles(userId, model.roleIds);
    }
    window.$message?.success($t('common.addSuccess'));
  } else {
    const { error } = await updateUser(payload);
    if (error) return;
    if (payload.id) {
      await fetchAssignUserRoles(payload.id, model.roleIds);
    }
    window.$message?.success($t('common.updateSuccess'));
  }
  closeDrawer();
  emit('submitted');
}

// 与角色抽屉完全一致的 watch 模式：只监听 visible
watch(visible, () => {
  if (visible.value) {
    handleInitModel();
    restoreValidation();
    if (provinceOptions.value.length === 0) loadProvinceOptions();
    if (roleOptions.value.length === 0) loadRoleOptions();
  }
});
</script>

<template>
  <NDrawer v-model:show="visible" display-directive="show" :width="420">
    <NDrawerContent :title="title" :native-scrollbar="false" closable>
      <NForm ref="formRef" :model="model" :rules="rules">
        <NFormItem :label="$t('page.manage.user.userName')" path="username">
          <NInput v-model:value="model.username" :placeholder="$t('page.manage.user.form.userName')" />
        </NFormItem>
        <NFormItem v-if="operateType === 'add'" label="password" path="password">
          <NInput v-model:value="model.password" type="password" show-password-on="click" :placeholder="$t('page.manage.user.form.password')" />
        </NFormItem>
        <NFormItem v-if="operateType === 'add'" label="domain" path="domain">
          <NInput v-model:value="model.domain" :placeholder="$t('page.manage.user.form.domain')" />
        </NFormItem>
        <NFormItem label="省区权限（多选）" path="provinces">
          <NSelect
            v-model:value="model.provinces"
            multiple
            :options="provinceOptions"
            placeholder="请选择该账号可访问的省区"
            :max-tag-count="6"
          />
        </NFormItem>
        <NFormItem label="角色（多选）" path="roleIds">
          <NSelect
            v-model:value="model.roleIds"
            multiple
            :options="roleOptions"
            placeholder="请选择该用户的角色"
            :max-tag-count="6"
          />
        </NFormItem>
        <NFormItem :label="$t('page.manage.user.nickName')" path="nickName">
          <NInput v-model:value="model.nickName" :placeholder="$t('page.manage.user.form.nickName')" />
        </NFormItem>
        <NFormItem :label="$t('page.manage.user.userPhone')" path="phoneNumber">
          <NInput v-model:value="model.phoneNumber" :placeholder="$t('page.manage.user.form.userPhone')" />
        </NFormItem>
        <NFormItem :label="$t('page.manage.user.userEmail')" path="email">
          <NInput v-model:value="model.email" :placeholder="$t('page.manage.user.form.userEmail')" />
        </NFormItem>
        <NFormItem :label="$t('page.manage.user.userStatus')" path="status">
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
