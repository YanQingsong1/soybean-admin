<script setup lang="ts">
import { computed } from 'vue';
import { NButton, NInput, NCard, NDynamicTags, NDatePicker } from 'naive-ui';
import { $t } from '@/locales';

defineOptions({ name: 'EmployeeSearch' });

const model = defineModel<{
  current?: number;
  size?: number;
  name?: string;
  center?: string;
  position?: string;
  jobLevel?: string;
  entryDateStart?: string;
  entryDateEnd?: string;
  educationExclude?: string;
  educationInclude?: string;
  selectionTag?: string;
}>('model', { required: true });

const emit = defineEmits<{ (e: 'reset'): void; (e: 'search'): void }>();

function splitToTags(str?: string): string[] {
  if (!str) return [];
  return str.split(',').map(s => s.trim()).filter(Boolean);
}
function tagsToString(tags: string[]): string {
  return tags.join(',');
}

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
          <span class="search-label">岗位</span>
          <NInput
            v-model:value="model.position"
            placeholder="多个用逗号分隔"
            clearable
            size="small"
            class="search-input"
          />
        </div>
        <div class="search-item">
          <span class="search-label">职级</span>
          <NInput
            v-model:value="model.jobLevel"
            placeholder="多个用逗号分隔"
            clearable
            size="small"
            class="search-input"
          />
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
        <div class="search-item tags-item">
          <span class="search-label">学历排除</span>
          <NDynamicTags
            :value="splitToTags(model.educationExclude)"
            @update:value="(tags: string[]) => model.educationExclude = tagsToString(tags)"
            placeholder="输入后回车"
            size="small"
            class="search-input tags-input"
          />
        </div>
        <div class="search-item tags-item">
          <span class="search-label">学历包含</span>
          <NDynamicTags
            :value="splitToTags(model.educationInclude)"
            @update:value="(tags: string[]) => model.educationInclude = tagsToString(tags)"
            placeholder="输入后回车"
            size="small"
            class="search-input tags-input"
          />
        </div>
        <div class="search-item">
          <span class="search-label">选拔标签</span>
          <NInput v-model:value="model.selectionTag" placeholder="如：经理、主管" clearable size="small" class="search-input" />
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

.tags-item {
  align-items: flex-start;
}

.search-label {
  flex-shrink: 0;
  width: 60px;
  text-align: right;
  font-size: 13px;
  color: #86868b;
  line-height: 30px;
}

.tags-item .search-label {
  line-height: 1.4;
  padding-top: 4px;
}

.search-input {
  flex: 1;
  min-width: 140px;
}

.tags-input {
  min-width: 200px;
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
