<script setup lang="ts">
import { computed } from 'vue';
import { NTag, NProgress } from 'naive-ui';

interface ReviewStats {
  recommend: number;
  inspect: number;
  eliminate: number;
}

interface OverviewData {
  completion: number;
  basic: number;
  target: number;
  color: string;
  basicElimination: number;
  targetElimination: number;
  reviewStats: ReviewStats;
  progress: string;
}

interface Props {
  title: string;
  overview: OverviewData | null;
}

const props = defineProps<Props>();

// 状态标签
const statusLabel = computed(() => {
  if (!props.overview) return { text: '', type: 'default' as const };
  const { completion, basic, target } = props.overview;
  if (completion >= target) return { text: '已达目标', type: 'success' as const };
  if (completion >= basic) return { text: '接近目标', type: 'warning' as const };
  return { text: '距目标较远', type: 'error' as const };
});

// 柱状图数据（Apple 色板：青绿/琥珀/珊瑚红）
const reviewChartData = computed(() => {
  if (!props.overview) return [];
  const { recommend, inspect, eliminate } = props.overview.reviewStats;
  const max = Math.max(recommend, inspect, eliminate, 1);
  return [
    { label: '推荐选拔', value: recommend, percent: (recommend / max) * 100, color: '#30b0c8' },
    { label: '考察中', value: inspect, percent: (inspect / max) * 100, color: '#ff9500' },
    { label: '汰换中', value: eliminate, percent: (eliminate / max) * 100, color: '#ff3b30' },
  ];
});

// 格式化：最多保留2位小数
function formatMetric(val: number | undefined | null): string {
  if (val === undefined || val === null) return '0';
  const rounded = Math.round(val * 100) / 100;
  return rounded.toString();
}

// 完成值颜色：Apple 色板（达成绿 #34c759 / 接近琥珀 #ff9500 / 未达珊瑚红 #ff3b30）
function completionColor(completion: number, basic: number, target: number): string {
  if (completion >= target) return 'apple-green';
  if (completion >= basic) return 'apple-amber';
  return 'apple-red';
}

// 汰换人数颜色：大于0红色，否则绿色
function eliminationColor(val: number): string {
  return val > 0 ? 'apple-red' : 'apple-green';
}
</script>

<template>
  <div class="progress-overview space-y-16px">
    <!-- 指标完成值卡片 -->
    <div class="metric-card sub-glass">
      <div class="flex items-center justify-between mb-8px">
        <span class="text-sm text-[#86868b] font-medium">{{ title }}</span>
        <NTag :type="statusLabel.type" size="small" round>{{ statusLabel.text }}</NTag>
      </div>
      <div
        class="metric-value text-5xl font-bold mb-2 tracking-tight"
        :class="overview ? completionColor(overview.completion, overview.basic, overview.target) : 'apple-ink'"
      >
        {{ formatMetric(overview?.completion) }}%
      </div>
      <div class="text-sm text-[#86868b]">
        基础 {{ formatMetric(overview?.basic) }}% · 目标 {{ formatMetric(overview?.target) }}%
      </div>
    </div>

    <!-- 汰换情况卡片 -->
    <div class="elimination-card grid grid-cols-2 gap-12px">
      <div class="basic-elimination sub-glass sub-glass--green">
        <div class="flex items-center gap-6px mb-8px">
          <span class="icon-badge icon-badge--green">⚡</span>
          <span class="text-sm text-[#86868b]">基础汰换</span>
        </div>
        <div
          class="text-3xl font-bold tracking-tight"
          :class="overview?.basicElimination !== undefined ? eliminationColor(overview.basicElimination) : 'apple-ink'"
        >
          {{ formatMetric(overview?.basicElimination) }}
        </div>
        <div class="text-xs text-[#86868b] mt-4px">
          {{ overview?.basicElimination < 0 ? '已超额完成' : '距目标还差' }}
        </div>
      </div>

      <div class="target-elimination sub-glass sub-glass--amber">
        <div class="flex items-center gap-6px mb-8px">
          <span class="icon-badge icon-badge--amber">🎯</span>
          <span class="text-sm text-[#86868b]">目标汰换</span>
        </div>
        <div
          class="text-3xl font-bold tracking-tight"
          :class="overview?.targetElimination !== undefined ? eliminationColor(overview.targetElimination) : 'apple-ink'"
        >
          {{ formatMetric(overview?.targetElimination) }}
        </div>
        <div class="text-xs text-[#86868b] mt-4px">
          {{ overview?.targetElimination < 0 ? '已超额完成' : '距目标还差' }}
        </div>
      </div>
    </div>

    <!-- 评估统计 -->
    <div class="review-stats-card sub-glass">
      <div class="text-sm text-[#86868b] mb-16px font-medium">评估统计</div>
      <div class="chart-container space-y-12px">
        <div v-for="item in reviewChartData" :key="item.label" class="chart-item">
          <div class="flex items-center justify-between mb-4px">
            <span class="text-sm text-[#1d1d1f] dark:text-white">{{ item.label }}</span>
            <span class="text-sm font-bold" :style="{ color: item.color }">
              {{ item.value }}
            </span>
          </div>
          <div class="chart-track">
            <div
              class="chart-fill"
              :style="{
                width: item.percent + '%',
                background: `linear-gradient(90deg, ${item.color}, ${item.color}dd)`,
              }"
            ></div>
          </div>
        </div>
      </div>
    </div>
  </div>
</template>

<style scoped>
.progress-overview {
  font-family: -apple-system, 'SF Pro Display', 'SF Pro Text', 'PingFang SC', system-ui, sans-serif;
}

/* ============ Apple 文字色 ============ */
.apple-ink { color: #1d1d1f; }
.apple-green { color: #34c759; }
.apple-amber { color: #ff9500; }
.apple-red { color: #ff3b30; }

/* ============ 子级毛玻璃卡片 ============ */
.sub-glass {
  background: rgba(255, 255, 255, 0.6);
  backdrop-filter: blur(16px) saturate(180%);
  -webkit-backdrop-filter: blur(16px) saturate(180%);
  border-radius: 20px;
  border: 1px solid rgba(255, 255, 255, 0.5);
  box-shadow: 0 2px 12px rgba(0, 0, 0, 0.03);
  padding: 20px;
  transition: transform 0.4s var(--ease-smooth, cubic-bezier(0.25, 1, 0.5, 1)),
              box-shadow 0.4s var(--ease-smooth, cubic-bezier(0.25, 1, 0.5, 1));
}

.sub-glass:hover {
  transform: translateY(-1px);
  box-shadow: 0 6px 20px rgba(0, 0, 0, 0.05);
}

.metric-card {
  background: linear-gradient(135deg, rgba(0, 113, 227, 0.06) 0%, rgba(162, 210, 255, 0.1) 100%);
  border-color: rgba(0, 113, 227, 0.12);
}

.sub-glass--green {
  background: linear-gradient(135deg, rgba(52, 199, 89, 0.06) 0%, rgba(52, 199, 89, 0.1) 100%);
  border-color: rgba(52, 199, 89, 0.15);
}

.sub-glass--amber {
  background: linear-gradient(135deg, rgba(255, 149, 0, 0.06) 0%, rgba(255, 149, 0, 0.1) 100%);
  border-color: rgba(255, 149, 0, 0.15);
}

/* ============ 图标徽章 ============ */
.icon-badge {
  width: 24px;
  height: 24px;
  border-radius: 8px;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  font-size: 12px;
  line-height: 1;
}

.icon-badge--green {
  background: linear-gradient(135deg, #34c759, #30b94e);
  box-shadow: 0 2px 6px rgba(52, 199, 89, 0.3);
}

.icon-badge--amber {
  background: linear-gradient(135deg, #ff9500, #ff7a00);
  box-shadow: 0 2px 6px rgba(255, 149, 0, 0.3);
}

/* ============ 进度条轨道 ============ */
.chart-track {
  height: 10px;
  background: rgba(0, 0, 0, 0.04);
  border-radius: 999px;
  overflow: hidden;
}

.chart-fill {
  height: 100%;
  border-radius: 999px;
  transition: width 0.8s var(--ease-smooth, cubic-bezier(0.25, 1, 0.5, 1));
}

/* ============ 暗色模式 ============ */
html.dark .sub-glass {
  background: rgba(44, 44, 46, 0.6);
  border-color: rgba(255, 255, 255, 0.08);
}

html.dark .apple-ink { color: #fff; }

html.dark .chart-track {
  background: rgba(255, 255, 255, 0.08);
}
</style>
