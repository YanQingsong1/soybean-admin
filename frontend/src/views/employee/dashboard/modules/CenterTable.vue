<script setup lang="tsx">
import { computed } from 'vue';
import { NDataTable, NProgress } from 'naive-ui';
import type { DataTableColumns } from 'naive-ui';

interface CenterRow {
  center: string;
  completion: number;
  target: number;
  basic: number;
  color: string;
  [key: string]: any;
}

interface ColumnDef {
  title: string;
  key: string;
  render?: (row: CenterRow) => string | number;
}

interface Props {
  columns: ColumnDef[];
  data: CenterRow[];
}

const props = defineProps<Props>();

const tableColumns = computed<DataTableColumns<CenterRow>>(() => {
  return [
    {
      title: '区域 / 进度',
      key: 'centerProgress',
      width: 260,
      render(row: CenterRow) {
        const colorMap: Record<string, string> = {
          green: '#34c759',
          yellow: '#ff9f0a',
          red: '#ff3b30',
        };
        const progressColor = colorMap[row.color] || '#86868b';
        const percentage = Math.min(row.completion/row.target*100, 100);
        return (
          <div class="progress-cell">
            <span class="center-name">{row.center}</span>
            <div class="progress-wrapper">
              {/* 关键修改：TSX中使用驼峰命名+大括号传递布尔值 */}
              <NProgress
                percentage={percentage}
                color={progressColor}
                height={8}
                borderRadius={6}
                showIndicator={false}
                class="progress-bar"
              />
            </div>
            <span class="percent-text">{percentage.toFixed(1)}%</span>
          </div>
        );
      },
    },
    ...props.columns.map((col) => ({
      title: col.title,
      key: col.key,
      render: col.render
        ? (row: CenterRow) => col.render!(row)
        : (row: CenterRow) => row[col.key],
      className: 'numeric-cell',
    })),
  ];
});
</script>

<template>
  <NDataTable
    :columns="tableColumns"
    :data="data"
    :bordered="false"
    size="small"
    class="custom-table"
  />
</template>

<style scoped>
.custom-table :deep(.n-data-table) {
  font-variant-numeric: tabular-nums;
}

.custom-table :deep(.n-data-table-th) {
  background-color: rgba(245, 245, 247, 0.7);
  font-weight: 600;
  color: #1d1d1f;
  padding: 14px 12px;
  border-bottom: 1px solid rgba(0, 0, 0, 0.06);
  font-size: 13px;
}

.custom-table :deep(.n-data-table-td) {
  padding: 14px 12px;
  border-bottom: 1px solid rgba(0, 0, 0, 0.04);
  font-size: 14px;
  color: #515154;
}

.custom-table :deep(.n-data-table-tr:hover) .n-data-table-td {
  background-color: rgba(0, 113, 227, 0.04);
  transition: background 0.15s;
}

.numeric-cell {
  font-variant-numeric: tabular-nums;
  text-align: right;
}

.progress-cell {
  display: flex;
  align-items: center;
  gap: 12px;
}

.center-name {
  font-weight: 600;
  min-width: 80px;
  color: #1d1d1f;
  font-size: 14px;
}

.progress-wrapper {
  flex: 1;
  min-width: 100px;
}

.progress-bar {
  border-radius: 10px;
}

.percent-text {
  font-size: 12px;
  font-weight: 500;
  color: #0071e3;
  min-width: 45px;
  text-align: right;
  font-variant-numeric: tabular-nums;
}

/* CSS兜底方案：强制隐藏百分比指示器（所有版本通用） */
.progress-bar :deep(.n-progress__indicator) {
  display: none !important;
}

/* 移除进度条右侧为数字预留的空白，让进度条占满整个宽度 */
.progress-bar :deep(.n-progress-bar) {
  margin-right: 0 !important;
}

:global(html.dark) .custom-table :deep(.n-data-table-th) {
  background-color: rgba(44, 44, 46, 0.4);
  color: #fff;
  border-bottom-color: rgba(255, 255, 255, 0.1);
}
:global(html.dark) .custom-table :deep(.n-data-table-td) {
  border-bottom-color: rgba(255, 255, 255, 0.06);
  color: rgba(255, 255, 255, 0.8);
}
:global(html.dark) .center-name {
  color: #fff;
}
</style>
