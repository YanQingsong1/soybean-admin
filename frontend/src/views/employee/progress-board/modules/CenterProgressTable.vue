<script setup lang="tsx">
import { ref, computed, watch, nextTick } from 'vue';
import { NButton, NDataTable, NInput, NTag } from 'naive-ui';
import type { DataTableColumns } from 'naive-ui';
import {
  diffProgress,
  parseProgressText,
  CATEGORY_STYLES,
  type CategoryName,
  type DiffCenter,
} from '../utils/progress-parser';

interface CenterItem {
  center: string;
  completion: number | null;
  qualifiedCount: number | null;
  totalCount: number | null;
  basic?: number | null;
  target?: number | null;
  basicElimination: number | null;
  targetElimination: number | null;
  progress: string;
  /** 对比用的旧值：传入后会在条目级做绿色高亮（新增/变更内容），未变更黑色 */
  oldProgress?: string;
}

interface Props {
  data: CenterItem[];
  basic: number;
  target: number;
  loading?: boolean;
}

interface Emits {
  (e: 'save-progress', center: string | null, progress: string): void;
}

const props = withDefaults(defineProps<Props>(), { loading: false });
const emit = defineEmits<Emits>();

/**
 * 本地行数据：独立的 ref（非 computed），确保本地编辑不会因父组件传入新引用而丢失。
 * 每次 props.data 变化时会同步新数据，但保留已编辑过的 progress/oldProgress。
 */
interface LocalRow extends CenterItem {}
const localRows = ref<LocalRow[]>([]);

function syncPropsToLocal(next: CenterItem[]) {
  const prev = localRows.value;
  const prevMap = new Map<string, LocalRow>();
  prev.forEach((r) => prevMap.set(r.center, r));
  localRows.value = next.map((c) => {
    const old = prevMap.get(c.center);
    if (old && old.progress !== c.progress) {
      // 本地有未刷新的编辑，保留本地值（旧进度快照 oldProgress 也保留）
      return { ...c, progress: old.progress, oldProgress: old.oldProgress ?? c.oldProgress };
    }
    return { ...c };
  });
}

watch(
  () => props.data,
  (next) => syncPropsToLocal(next ?? []),
  { immediate: true, deep: true },
);

/** 正在编辑的 center 主键（字符串 key，不依赖对象引用） */
const editingCenter = ref<string | null>(null);
const editingValue = ref('');
const beforeEditOldValue = ref<string>('');
const isSubmitting = ref(false);
let blurTimer: ReturnType<typeof setTimeout> | null = null;

function findRowByCenter(center: string | null): LocalRow | undefined {
  if (center === null) return undefined;
  return localRows.value.find((r) => r.center === center);
}

function startEdit(row: LocalRow) {
  if (editingCenter.value !== null && editingCenter.value !== row.center) {
    cancelEdit();
  }
  editingCenter.value = row.center;
  editingValue.value = row.progress || '';
  beforeEditOldValue.value = row.progress || '';
}

function cancelEdit() {
  if (blurTimer) {
    clearTimeout(blurTimer);
    blurTimer = null;
  }
  isSubmitting.value = true;
  editingCenter.value = null;
  editingValue.value = '';
  nextTick(() => { isSubmitting.value = false; });
}

async function finishEdit() {
  if (blurTimer) {
    clearTimeout(blurTimer);
    blurTimer = null;
  }
  if (editingCenter.value === null || isSubmitting.value) return;
  const row = findRowByCenter(editingCenter.value);
  if (!row) return;
  isSubmitting.value = true;
  const newVal = editingValue.value;
  const centerKey = editingCenter.value;
  row.oldProgress = beforeEditOldValue.value;
  row.progress = newVal;
  editingCenter.value = null;
  // "省区" 行 emit null 以便父组件正确保存
  const emitCenter = centerKey === '省区' ? null : centerKey;
  emit('save-progress', emitCenter, newVal);
  nextTick(() => { isSubmitting.value = false; });
}

function handleBlur() {
  if (isSubmitting.value || editingCenter.value === null) return;
  blurTimer = setTimeout(() => {
    finishEdit();
    blurTimer = null;
  }, 120);
}

function handleKeydown(e: KeyboardEvent) {
  if (e.key === 'Enter' && !e.shiftKey) {
    e.preventDefault();
    finishEdit();
  } else if (e.key === 'Escape') {
    e.preventDefault();
    cancelEdit();
  }
}

// 格式化：最多保留2位小数
function formatMetric(val: number | undefined | null): string {
  if (val === undefined || val === null) return '0';
  const rounded = Math.round(val * 100) / 100;
  return rounded.toString();
}

// Apple 色板：达成绿 #34c759 / 接近琥珀 #ff9500 / 未达珊瑚红 #ff3b30
const APPLE_GREEN = '#34c759';
const APPLE_AMBER = '#ff9500';
const APPLE_RED = '#ff3b30';
const APPLE_INK = '#1d1d1f';
const APPLE_GRAY = '#86868b';

function completionColor(completion: number, basic: number, target: number): string {
  if (completion >= target) return APPLE_GREEN;
  if (completion >= basic) return APPLE_AMBER;
  return APPLE_RED;
}

function eliminationColor(val: number): string {
  return val > 0 ? APPLE_RED : APPLE_GREEN;
}

/**
 * 渲染进度文本为【彩色分类标签 + 条目】形式
 * 支持 oldText 对比高亮：
 *   - 新增/变更条目：绿色加粗
 *   - 未变更条目：黑色 (#1d2129)
 */
function renderProgressTags(newText: string, oldText?: string) {
  if (!newText || !newText.trim()) {
    return <span class="text-gray-400 text-sm">点击输入进度...</span>;
  }

  // 有对比基线时使用 diff 引擎
  if (oldText !== undefined && oldText !== null) {
    const diffs: DiffCenter[] = diffProgress(newText, oldText);
    return renderDiffNodes(diffs, newText);
  }

  // 无对比时普通标签化渲染（全黑）
  return renderPlainNodes(newText);
}

/** 无对比时的纯标签化渲染 */
function renderPlainNodes(text: string) {
  const parsed = parseProgressText(text);
  const fragments: any[] = [];

  if (!parsed.length || (!parsed[0].categories.length && parsed.length === 1)) {
    // 完全没解析到分类，直接原文本
    return <span class="text-gray-800 text-sm">{text}</span>;
  }

  parsed.forEach((pc: any, pIdx: number) => {
    if (parsed.length > 1) {
      fragments.push(
        <div class="progress-center-title" key={`center-${pIdx}`}>
          {pc.centerLabel}
        </div>,
      );
    }
    if (!pc.categories.length) {
      fragments.push(
        <div key={`nocat-${pIdx}`} class="text-gray-800 text-sm">
          （未分类内容）
        </div>,
      );
      return;
    }
    pc.categories.forEach((cat: any, cIdx: number) => {
      fragments.push(
        renderCategoryRow(
          pIdx,
          cIdx,
          cat.category,
          cat.items,
          cat.rawValue,
          // 无对比时，所有条目 isChanged=false
          cat.items.map(() => false),
        ),
      );
    });
  });

  return fragments;
}

/** 有对比时按 diff 渲染 */
function renderDiffNodes(diffs: DiffCenter[], rawText: string) {
  const fragments: any[] = [];
  if (!diffs.length) {
    return <span class="text-gray-800 text-sm">{rawText}</span>;
  }

  // 如果所有中心都没有任何分类条目，降级为纯文本
  const hasAnyCategory = diffs.some((dc) => dc.categories.length > 0);
  if (!hasAnyCategory) {
    return <span class="text-gray-800 text-sm">{rawText}</span>;
  }

  diffs.forEach((dc, pIdx) => {
    if (diffs.length > 1) {
      fragments.push(
        <div class="progress-center-title" key={`center-${pIdx}`}>
          {dc.centerLabel}
        </div>,
      );
    }
    if (!dc.categories.length) return;
    dc.categories.forEach((cat, cIdx) => {
      const changedArr = cat.diffItems.map((d) => d.isChanged);
      const textArr = cat.diffItems.map((d) => d.text);
      fragments.push(
        renderCategoryRow(
          pIdx,
          cIdx,
          cat.category,
          textArr,
          cat.rawValue,
          changedArr,
        ),
      );
    });
  });
  return fragments;
}

/** 渲染单条分类行 */
function renderCategoryRow(
  pIdx: number,
  cIdx: number,
  category: CategoryName,
  items: string[],
  rawValue: string,
  changedArr: boolean[],
) {
  const style = CATEGORY_STYLES[category];
  return (
    <div class="progress-category-row" key={`row-${pIdx}-${cIdx}`}>
      <NTag class="progress-category-tag" type={style.tagType as any} round size="small">
        {style.label}
      </NTag>
      <span class="progress-category-content">
        {items && items.length > 0 ? (
          items.map((it, iIdx) => (
            <span
              key={iIdx}
              class={changedArr[iIdx] ? 'changed-item' : 'unchanged-item'}
            >
              {iIdx > 0 ? '，' : ''}
              {it}
            </span>
          ))
        ) : (
          <span class="unchanged-item">{rawValue}</span>
        )}
      </span>
    </div>
  );
}

const columns = computed<DataTableColumns<LocalRow>>(() => [
  {
    title: '单位',
    key: 'center',
    width: 80,
    fixed: 'left',
    render(row) {
      return <span class="font-semibold" style={{ color: APPLE_INK }}>{row.center}</span>;
    },
  },
  {
    title: '指标',
    key: 'completion',
    width: 120,
    render(row) {
      if (row.completion === null || row.completion === undefined) {
        return <span style={{ color: APPLE_GRAY }}>—</span>;
      }
      const basic = row.basic ?? props.basic;
      const target = row.target ?? props.target;
      const color = completionColor(row.completion, basic, target);
      return (
        <div>
          <span class="text-lg font-bold" style={{ color }}>{formatMetric(row.completion)}%</span>
          <div class="text-xs" style={{ color: APPLE_GRAY }}>基础{formatMetric(basic)}% · 目标{formatMetric(target)}%</div>
        </div>
      );
    },
  },
  {
    title: '人数占比',
    key: 'ratio',
    width: 100,
    render(row) {
      if (row.qualifiedCount === null || row.totalCount === null) {
        return <span style={{ color: APPLE_GRAY }}>—</span>;
      }
      return (
        <span class="text-base font-semibold" style={{ color: APPLE_INK }}>
          {row.qualifiedCount}/{row.totalCount}
        </span>
      );
    },
  },
  {
    title: '基础汰换',
    key: 'basicElimination',
    width: 100,
    render(row) {
      if (row.basicElimination === null || row.basicElimination === undefined) {
        return <span style={{ color: APPLE_GRAY }}>—</span>;
      }
      return (
        <span class="text-lg font-bold" style={{ color: eliminationColor(row.basicElimination) }}>
          {formatMetric(row.basicElimination)}
        </span>
      );
    },
  },
  {
    title: '目标汰换',
    key: 'targetElimination',
    width: 100,
    render(row) {
      if (row.targetElimination === null || row.targetElimination === undefined) {
        return <span style={{ color: APPLE_GRAY }}>—</span>;
      }
      return (
        <span class="text-lg font-bold" style={{ color: eliminationColor(row.targetElimination) }}>
          {formatMetric(row.targetElimination)}
        </span>
      );
    },
  },
  {
    title: '进度',
    key: 'progress',
    render(row) {
      if (editingCenter.value === row.center) {
        return (
          <div class="progress-edit-wrapper">
            <NInput
              value={editingValue.value}
              onUpdate:value={(v: string) => {
                editingValue.value = v;
              }}
              type="textarea"
              autosize={{ minRows: 2, maxRows: 6 }}
              placeholder="输入进度描述（如：晋升：张三，李四8月  面谈：王五）"
              onBlur={() => handleBlur()}
              onKeydown={(e: KeyboardEvent) => handleKeydown(e)}
            />
            <div class="flex justify-end gap-8px mt-4px">
              <NButton size="tiny" class="secondary-btn" onClick={() => cancelEdit()}>取消</NButton>
              <NButton size="tiny" type="primary" class="primary-btn" onClick={() => finishEdit()}>保存</NButton>
            </div>
          </div>
        );
      }
      return (
        <div
          class="progress-cell min-h-[32px] px-2 py-1.5 rounded cursor-pointer transition-all"
          onClick={() => startEdit(row)}
        >
          {row.progress ? (
            renderProgressTags(row.progress, row.oldProgress)
          ) : (
            <span class="text-sm" style={{ color: APPLE_GRAY }}>点击输入进度...</span>
          )}
        </div>
      );
    },
  },
]);
</script>

<template>
  <NDataTable
    :columns="columns"
    :data="localRows"
    :bordered="false"
    :single-line="false"
    size="medium"
    :row-key="(row: LocalRow) => row.center"
    :loading="loading"
    class="progress-table"
  />
</template>

<style scoped>
.progress-table {
  font-family: -apple-system, 'SF Pro Display', 'SF Pro Text', 'PingFang SC', system-ui, sans-serif;
}

/* 表格表头：Apple 风格 - 灰色小标题 */
.progress-table :deep(.n-data-table-th) {
  background: transparent !important;
  color: #86868b !important;
  font-weight: 600;
  font-size: 12px;
  letter-spacing: 0.02em;
  border-bottom: 1px solid rgba(0, 0, 0, 0.06) !important;
}

.progress-table :deep(.n-data-table-td) {
  border-bottom: 1px solid rgba(0, 0, 0, 0.04) !important;
  transition: background 0.3s var(--ease-smooth, cubic-bezier(0.25, 1, 0.5, 1));
}

.progress-table :deep(.n-data-table-tr:hover .n-data-table-td) {
  background: rgba(0, 0, 0, 0.02) !important;
}

/* ============ 进度单元格 ============ */
.progress-cell {
  line-height: 1.8;
  white-space: normal;
  word-break: break-all;
  border-radius: 8px;
  transition: background 0.3s var(--ease-smooth, cubic-bezier(0.25, 1, 0.5, 1)),
              transform 0.3s var(--ease-spring, cubic-bezier(0.34, 1.56, 0.64, 1));
}

.progress-cell:hover {
  background: rgba(0, 0, 0, 0.04);
  transform: scale(1.01);
}

.progress-center-title {
  font-size: 12px;
  font-weight: 600;
  color: #6e6e73;
  margin-top: 4px;
  margin-bottom: 2px;
}

.progress-center-title:first-child {
  margin-top: 0;
}

.progress-category-row {
  display: flex;
  align-items: flex-start;
  gap: 6px;
  margin: 2px 0;
  flex-wrap: wrap;
}

.progress-category-tag {
  flex-shrink: 0;
  margin-top: 2px;
}

.progress-category-content {
  flex: 1;
  min-width: 0;
  font-size: 13px;
}

/* 未变更条目：Apple 黑色 #1d1d1f（"没有更新的统一把文本调整为默认黑色"） */
.unchanged-item {
  color: #1d1d1f;
}

/* 新增/变更条目：Apple 绿 #34c759 加粗 */
.changed-item {
  color: #34c759;
  font-weight: 600;
}

/* ============ 编辑区按钮：Apple 风格主/次按钮 ============ */
.primary-btn {
  background: var(--apple-blue, #0071e3) !important;
  border: none !important;
  color: #fff !important;
  border-radius: 999px !important;
  font-weight: 600;
  transition: transform 0.3s var(--ease-spring, cubic-bezier(0.34, 1.56, 0.64, 1)),
              filter 0.3s var(--ease-smooth, cubic-bezier(0.25, 1, 0.5, 1));
}

.primary-btn:hover {
  background: var(--apple-blue-hover, #0077ed) !important;
  transform: scale(1.02);
  box-shadow: 0 4px 12px rgba(0, 113, 227, 0.35);
}

.secondary-btn {
  background: #e5e5ea !important;
  color: #1d1d1f !important;
  border: 1px solid rgba(0, 0, 0, 0.04) !important;
  border-radius: 999px !important;
  font-weight: 500;
  transition: transform 0.3s var(--ease-spring, cubic-bezier(0.34, 1.56, 0.64, 1)),
              background 0.3s var(--ease-smooth, cubic-bezier(0.25, 1, 0.5, 1));
}

.secondary-btn:hover {
  background: #d8d8de !important;
  transform: scale(1.02);
}

/* ============ 编辑输入框：Apple 风格 ============ */
.progress-edit-wrapper :deep(.n-input) {
  --n-border-radius: 12px !important;
}

.progress-edit-wrapper :deep(.n-input .n-input__textarea-el) {
  background: #f2f2f7 !important;
  border-radius: 12px;
  transition: background 0.3s var(--ease-smooth, cubic-bezier(0.25, 1, 0.5, 1)),
              box-shadow 0.3s var(--ease-smooth, cubic-bezier(0.25, 1, 0.5, 1));
}

.progress-edit-wrapper :deep(.n-input:focus-within .n-input__textarea-el) {
  background: #fff !important;
  box-shadow: 0 0 0 3px rgba(0, 113, 227, 0.15);
}

/* ============ 暗色模式 ============ */
html.dark .progress-table :deep(.n-data-table-th) {
  color: rgba(255, 255, 255, 0.6) !important;
  border-bottom-color: rgba(255, 255, 255, 0.08) !important;
}

html.dark .progress-table :deep(.n-data-table-td) {
  border-bottom-color: rgba(255, 255, 255, 0.06) !important;
}

html.dark .progress-table :deep(.n-data-table-tr:hover .n-data-table-td) {
  background: rgba(255, 255, 255, 0.04) !important;
}

html.dark .progress-cell:hover {
  background: rgba(255, 255, 255, 0.06);
}

html.dark .unchanged-item {
  color: #fff;
}

html.dark .secondary-btn {
  background: rgba(255, 255, 255, 0.12) !important;
  color: #fff !important;
  border-color: rgba(255, 255, 255, 0.08) !important;
}

html.dark .secondary-btn:hover {
  background: rgba(255, 255, 255, 0.18) !important;
}

html.dark .progress-edit-wrapper :deep(.n-input .n-input__textarea-el) {
  background: rgba(255, 255, 255, 0.08) !important;
}
</style>
