<script setup lang="ts">
import { computed } from 'vue';
import { NButton, NInput, NCard, NDatePicker } from 'naive-ui';
import { $t } from '@/locales';

defineOptions({ name: 'PromotionSearch' });
const model = defineModel<Api.Promotion.SearchParams>('model', { required: true });
const emit = defineEmits<{ (e: 'reset'): void; (e: 'search'): void }>();

function reset() { emit('reset'); }
function search() { emit('search'); }

const transferDateRange = computed<[string, string] | null>({
  get() {
    return model.transferDateStart && model.transferDateEnd
      ? [model.transferDateStart, model.transferDateEnd]
      : null;
  },
  set(val) {
    if (val) {
      model.transferDateStart = val[0];
      model.transferDateEnd = val[1];
    } else {
      model.transferDateStart = undefined;
      model.transferDateEnd = undefined;
    }
  }
});
</script>

<template>
  <NCard :bordered="false" size="small" class="card-wrapper">
    <div class="search-container">
      <div class="search-fields">
        <div class="search-item">
          <span class="search-label">前职级</span>
          <NInput v-model:value="model.preLevel" placeholder="请输入" clearable size="small" class="search-input" />
        </div>
        <div class="search-item">
          <span class="search-label">前岗位</span>
          <NInput v-model:value="model.prePosition" placeholder="请输入" clearable size="small" class="search-input" />
        </div>
        <div class="search-item">
          <span class="search-label">后职级</span>
          <NInput v-model:value="model.postLevel" placeholder="请输入" clearable size="small" class="search-input" />
        </div>
        <div class="search-item">
          <span class="search-label">后岗位</span>
          <NInput v-model:value="model.postPosition" placeholder="请输入" clearable size="small" class="search-input" />
        </div>
        <div class="search-item">
          <span class="search-label">异动日期</span>
          <NDatePicker
            type="daterange"
            v-model:formatted-value="transferDateRange"
            placeholder="选择日期范围"
            clearable
            size="small"
            value-format="yyyy-MM-dd"
            class="search-input date-range"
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
  width: 60px;
  text-align: right;
  font-size: 13px;
  color: #86868b;
}

.search-input {
  flex: 1;
  min-width: 140px;
}

.date-range {
  min-width: 200px;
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
