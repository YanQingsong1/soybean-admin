<script setup lang="ts">
import { computed } from 'vue';
import { NButton, NInput, NCard, NDatePicker } from 'naive-ui';
import { $t } from '@/locales';

defineOptions({ name: 'ResignedStudentSearch' });

const model = defineModel<Api.ResignedStudent.SearchParams>('model', { required: true });

type Emits = {
  (e: 'reset'): void;
  (e: 'search'): void;
};
const emit = defineEmits<Emits>();

function reset() { emit('reset'); }
function search() { emit('search'); }

const entryDateRange = computed<[string, string] | null>({
  get() {
    return model.entryDateStart && model.entryDateEnd
      ? [model.entryDateStart, model.entryDateEnd]
      : null;
  },
  set(val) {
    if (val) {
      model.entryDateStart = val[0];
      model.entryDateEnd = val[1];
    } else {
      model.entryDateStart = undefined;
      model.entryDateEnd = undefined;
    }
  }
});

const leaveDateRange = computed<[string, string] | null>({
  get() {
    return model.leaveDateStart && model.leaveDateEnd
      ? [model.leaveDateStart, model.leaveDateEnd]
      : null;
  },
  set(val) {
    if (val) {
      model.leaveDateStart = val[0];
      model.leaveDateEnd = val[1];
    } else {
      model.leaveDateStart = undefined;
      model.leaveDateEnd = undefined;
    }
  }
});
</script>

<template>
  <NCard :bordered="false" size="small" class="card-wrapper">
    <div class="search-container">
      <div class="search-fields">
        <div class="search-item">
          <span class="search-label">姓名</span>
          <NInput v-model:value="model.name" placeholder="请输入" clearable size="small" class="search-input" />
        </div>
        <div class="search-item">
          <span class="search-label">中心</span>
          <NInput v-model:value="model.center" placeholder="请输入" clearable size="small" class="search-input" />
        </div>
        <div class="search-item">
          <span class="search-label">标签</span>
          <NInput v-model:value="model.selectionTag" placeholder="请输入" clearable size="small" class="search-input" />
        </div>
        <div class="search-item">
          <span class="search-label">入职日期</span>
          <NDatePicker
            type="daterange"
            v-model:formatted-value="entryDateRange"
            placeholder="选择日期范围"
            clearable
            size="small"
            value-format="yyyy-MM-dd"
            class="search-input date-range"
          />
        </div>
        <div class="search-item">
          <span class="search-label">离职日期</span>
          <NDatePicker
            type="daterange"
            v-model:formatted-value="leaveDateRange"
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
