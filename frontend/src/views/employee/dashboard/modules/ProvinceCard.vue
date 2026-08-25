<script setup lang="ts">
import { computed } from 'vue';
import { NProgress, NTooltip } from 'naive-ui';
import { Icon } from '@iconify/vue';

interface Props {
  title: string;
  tooltip: string;
  data: {
    completion: number;
    target: number;
    basic: number;
    numerator?: number;
    denominator?: number;
    collegeCount?: number;   // 新增：大专以上人数
    total?: number;          // 新增：总人数
    supervisors?: number;
    managers?: number;
    color: string;
  };
  isReserveTeam?: boolean;
}

const props = withDefaults(defineProps<Props>(), {
  isReserveTeam: false,
});

const percentage = computed(() => Math.min(props.data.completion/props.data.target*100, 100));

const color = computed(() => {
  const map: Record<string, string> = {
    green: '#34c759',
    yellow: '#ff9f0a',
    red: '#ff3b30',
  };
  return map[props.data.color] || '#86868b';
});

// 兼容字段：优先使用 collegeCount/total，否则回退 numerator/denominator
const qualifiedCount = computed(() => {
  if (props.data.collegeCount !== undefined) return props.data.collegeCount;
  return props.data.numerator ?? 0;
});
const totalCount = computed(() => {
  if (props.data.total !== undefined) return props.data.total;
  return props.data.denominator ?? 0;
});

// 格式化数值，保留两位小数，无效值返回 '-'
const formatNumber = (val: number | undefined | null, decimals = 2): string => {
  if (val === undefined || val === null) return '-';
  const num = Number(val);
  if (isNaN(num)) return '-';
  return num.toFixed(decimals);
};
</script>

<template>
  <div class="province-card">
    <div class="card-header">
      <span class="title">{{ title }}</span>
      <NTooltip v-if="tooltip" :delay="300">
        <template #trigger>
          <Icon icon="ant-design:info-circle-outlined" class="info-icon" />
        </template>
        {{ tooltip }}
      </NTooltip>
    </div>

    <div class="value-area">
      <div class="completion-value">
        {{ isReserveTeam ? data.completion : data.completion.toFixed(1) }}
        <span class="unit" v-if="!isReserveTeam">%</span>
      </div>
      <div class="target-basic">
        <!-- 目标值：后备队不加 %，其余情况加 %，均保留两位小数 -->
        <span class="badge">
          目标 {{ isReserveTeam ? formatNumber(data.target) : formatNumber(data.target) + '%' }}
        </span>
        <span class="badge">
          基础 {{ isReserveTeam ? formatNumber(data.basic) : formatNumber(data.basic) + '%' }}
        </span>
      </div>
    </div>

    <div class="meta-info">
      <template v-if="isReserveTeam">
        <span>👥 主管 {{ data.supervisors || 0 }}人</span>
        <span>📌 经理 {{ data.managers || 0 }}人</span>
      </template>
      <template v-else>
        <!-- 使用兼容字段 -->
        <span>📊 学历符合 <strong>{{ qualifiedCount }}</strong></span>
        <span>📋 总人数 <strong>{{ totalCount }}</strong></span>
      </template>
    </div>

    <div class="progress-section">
      <NProgress
        :percentage="percentage"
        :color="color"
        :height="10"
        :border-radius="6"
        :show-indicator="false"
      />
      <div class="progress-label">
        <span>完成进度</span>
        <strong>{{ percentage.toFixed(1) }}%</strong>
      </div>
    </div>
  </div>
</template>

<style scoped>
.province-card {
  background: rgba(255, 255, 255, 0.8);
  backdrop-filter: blur(20px);
  -webkit-backdrop-filter: blur(20px);
  border-radius: 24px;
  padding: 20px;
  box-shadow: 0 1px 2px rgba(0, 0, 0, 0.04);
  border: 1px solid rgba(255, 255, 255, 0.6);
  transition: transform 0.3s cubic-bezier(0.34, 1.56, 0.64, 1), box-shadow 0.3s ease;
}

.province-card:hover {
  transform: translateY(-3px);
  box-shadow: 0 12px 24px rgba(0, 0, 0, 0.06);
}

.card-header {
  display: flex;
  justify-content: space-between;
  align-items: center;
  margin-bottom: 18px;
}

.title {
  font-weight: 600;
  font-size: 16px;
  color: #1d1d1f;
}

.info-icon {
  color: #86868b;
  font-size: 18px;
  cursor: help;
  transition: color 0.2s;
}

.info-icon:hover {
  color: #0071e3;
}

.value-area {
  margin-bottom: 18px;
}

.completion-value {
  font-size: 36px;
  font-weight: 700;
  color: #1d1d1f;
  line-height: 1.2;
  letter-spacing: -1px;
}

.unit {
  font-size: 18px;
  font-weight: 500;
  color: #86868b;
}

.target-basic {
  display: flex;
  gap: 12px;
  margin-top: 10px;
}

.badge {
  background: rgba(245, 245, 247, 0.8);
  padding: 4px 10px;
  border-radius: 30px;
  font-size: 12px;
  color: #6e6e73;
}

.meta-info {
  background: rgba(242, 242, 247, 0.6);
  padding: 10px 14px;
  border-radius: 16px;
  font-size: 13px;
  color: #515154;
  display: flex;
  gap: 24px;
  margin-bottom: 18px;
}

.meta-info strong {
  color: #1d1d1f;
  font-weight: 700;
}

.progress-section {
  margin-top: 6px;
}

.progress-label {
  display: flex;
  justify-content: space-between;
  font-size: 12px;
  margin-top: 8px;
  color: #86868b;
  font-weight: 500;
}

:global(html.dark) .province-card {
  background: rgba(44, 44, 46, 0.7);
  border-color: rgba(255, 255, 255, 0.1);
}
:global(html.dark) .title,
:global(html.dark) .completion-value,
:global(html.dark) .meta-info strong {
  color: #fff;
}
:global(html.dark) .badge {
  background: rgba(255, 255, 255, 0.08);
  color: rgba(255, 255, 255, 0.7);
}
:global(html.dark) .meta-info {
  background: rgba(255, 255, 255, 0.05);
  color: rgba(255, 255, 255, 0.75);
}
:global(html.dark) .progress-label,
:global(html.dark) .unit {
  color: rgba(255, 255, 255, 0.6);
}
</style>
