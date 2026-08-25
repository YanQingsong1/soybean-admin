<script setup lang="ts">
import { onMounted, ref } from 'vue';
import { NButton, NInput, NCard, NSelect } from 'naive-ui';
import { enableStatusOptions } from '@/constants/business';
import { fetchGetProvinceList } from '@/service/api';
import { translateOptions } from '@/utils/common';
import { $t } from '@/locales';

defineOptions({
  name: 'UserSearch'
});

const emit = defineEmits<{ (e: 'reset'): void; (e: 'search'): void }>();
const model = defineModel<Api.SystemManage.UserSearchParams>('model', { required: true });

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

onMounted(() => {
  if (provinceOptions.value.length === 0) loadProvinceOptions();
});

function reset() { emit('reset'); }
function search() { emit('search'); }
</script>

<template>
  <NCard :bordered="false" size="small" class="card-wrapper">
    <div class="search-container">
      <div class="search-fields">
        <div class="search-item">
          <span class="search-label">{{ $t('page.manage.user.userName') }}</span>
          <NInput v-model:value="model.username" :placeholder="$t('page.manage.user.form.userName')" clearable size="small" class="search-input" />
        </div>
        <div class="search-item">
          <span class="search-label">{{ $t('page.manage.user.nickName') }}</span>
          <NInput v-model:value="model.nickName" :placeholder="$t('page.manage.user.form.nickName')" clearable size="small" class="search-input" />
        </div>
        <div class="search-item">
          <span class="search-label">省区</span>
          <NSelect
            v-model:value="model.province"
            placeholder="按激活省区过滤"
            :options="provinceOptions"
            clearable
            size="small"
            class="search-input"
          />
        </div>
        <div class="search-item">
          <span class="search-label">{{ $t('page.manage.user.userPhone') }}</span>
          <NInput v-model:value="model.phoneNumber" :placeholder="$t('page.manage.user.form.userPhone')" clearable size="small" class="search-input" />
        </div>
        <div class="search-item">
          <span class="search-label">{{ $t('page.manage.user.userEmail') }}</span>
          <NInput v-model:value="model.email" :placeholder="$t('page.manage.user.form.userEmail')" clearable size="small" class="search-input" />
        </div>
        <div class="search-item">
          <span class="search-label">{{ $t('page.manage.user.userStatus') }}</span>
          <NSelect
            v-model:value="model.status"
            :placeholder="$t('page.manage.user.form.userStatus')"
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
  min-width: 220px;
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
