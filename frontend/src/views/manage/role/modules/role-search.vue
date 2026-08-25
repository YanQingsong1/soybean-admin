<script setup lang="ts">
import { NButton, NInput, NCard, NSelect } from 'naive-ui';
import { enableStatusOptions } from '@/constants/business';
import { translateOptions } from '@/utils/common';
import { $t } from '@/locales';

defineOptions({
  name: 'RoleSearch'
});

const emit = defineEmits<{ (e: 'reset'): void; (e: 'search'): void }>();
const model = defineModel<Api.SystemManage.RoleSearchParams>('model', { required: true });

function reset() { emit('reset'); }
function search() { emit('search'); }
</script>

<template>
  <NCard :bordered="false" size="small" class="card-wrapper">
    <div class="search-container">
      <div class="search-fields">
        <div class="search-item">
          <span class="search-label">{{ $t('page.manage.role.roleName') }}</span>
          <NInput v-model:value="model.name" :placeholder="$t('page.manage.role.form.roleName')" clearable size="small" class="search-input" />
        </div>
        <div class="search-item">
          <span class="search-label">{{ $t('page.manage.role.roleCode') }}</span>
          <NInput v-model:value="model.code" :placeholder="$t('page.manage.role.form.roleCode')" clearable size="small" class="search-input" />
        </div>
        <div class="search-item">
          <span class="search-label">{{ $t('page.manage.role.roleStatus') }}</span>
          <NSelect
            v-model:value="model.status"
            :placeholder="$t('page.manage.role.form.roleStatus')"
            :options="translateOptions(enableStatusOptions)"
            clearable
            size="small"
            class="search-input"
          />
        </div>
      </div>
      <div class="search-actions">
        <NButton size="small" @click="reset">{{ $t('common.reset') }}</NButton>
        <NButton size="small" type="primary" @click="search">{{ $t('common.search') }}</NButton>
      </div>
    </div>
  </NCard>
</template>

<style scoped lang="scss">
.card-wrapper {
  :deep(.n-card__content) { padding: 16px; }
}

.search-container {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 16px;
}

.search-fields {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 16px;
}

.search-item {
  display: flex;
  align-items: center;
  gap: 8px;
  min-width: 200px;
}

.search-label {
  flex-shrink: 0;
  width: 70px;
  text-align: right;
  font-size: 13px;
  color: #86868b;
}

.search-input {
  flex: 1;
  min-width: 140px;
}

.search-actions {
  display: flex;
  align-items: center;
  gap: 8px;
  margin-left: auto;
  flex-shrink: 0;
  white-space: nowrap;
}
</style>