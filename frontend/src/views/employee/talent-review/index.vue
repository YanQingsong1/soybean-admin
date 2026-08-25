<script setup lang="tsx">
import { ref, onMounted, watch } from 'vue';
import {
  NButton,
  NSelect,
  NDataTable,
  NInput,
  NPopconfirm,
  NPopover,
  useMessage,
  NSpace,
  NDatePicker,
  NTabs,
  NTabPane,
} from 'naive-ui';
import type { DataTableColumns } from 'naive-ui';
import {
  fetchReviewList,
  fetchReviewStatusOptions,
  updateReview,
  deleteReview,
  syncReview,
  syncReviewToWps,
  syncReviewFromWps,
} from '@/service/api/talent-workbench';
import { fetchGetMyCenters } from '@/service/api/province';
import ReviewAddDrawer from './modules/ReviewAddDrawer.vue';

const message = useMessage();

// ---------- 类型定义 ----------
interface ReviewRecord {
  id: number;
  employeeId: string;
  name: string;
  gender: string;
  entryDate: string;
  center: string;
  position: string;
  jobLevel: string | null;
  educationTag: string | null;
  selectionTag: string | null;
  firstLine: string | null;
  performance: string | null;
  reviewStatus: string | null;
  expectedDate: string | null;
  remarks: string | null;
  tabCategory: string;
}

// ---------- 岗位 tab ----------
const tab = ref<'主管' | '组长' | '四化人才'>('主管');
const tabOptions = [
  { label: '主管', name: '主管' },
  { label: '组长', name: '组长' },
  { label: '四化人才', name: '四化人才' },
];

// ---------- 筛选条件 ----------
const center = ref('全部');
const reviewStatus = ref<string[]>([]);
const searchKeyword = ref('');
const centerOptions = ref<string[]>(['全部', '省区']);

// ---------- 动态加载中心列表 ----------
async function loadCenterOptions() {
  try {
    const res = await fetchGetMyCenters();
    const centers = (res.data as Api.Province.CenterRecord[]) ?? [];
    const centerNames = centers.map((c) => c.center);
    centerOptions.value = ['全部', '省区', ...centerNames];
  } catch (e) {
    // 加载失败时保留默认选项
    console.warn('加载中心列表失败，使用默认选项', e);
  }
}

// 筛选下拉选项：动态加载当前 tab 下实际存在的评估状态
const reviewStatusFilterOptions = ref<{ label: string; value: string }[]>([]);

// 行内编辑下拉选项：固定全量可选值（不受当前数据限制）
const reviewStatusEditOptions = [
  { label: '推荐选拔', value: '推荐选拔' },
  { label: '通过选拔', value: '通过选拔' },
  { label: '在职提升', value: '在职提升' },
  { label: '考察中', value: '考察中' },
  { label: '汰换中', value: '汰换中' },
  { label: '主动离职', value: '主动离职' },
].filter((o) => o.value !== 'null');

// ---------- 表格数据 ----------
const data = ref<ReviewRecord[]>([]);
const loading = ref(false);
const pagination = ref({ page: 1, pageSize: 20, itemCount: 0 });

// ---------- 新增抽屉控制 ----------
const showDrawer = ref(false);

// ---------- 备注&进度快捷输入选项 ----------
const remarkQuickOptions = [
  '职级晋升',
  '赛马面谈',
  '绩效评C面谈',
  '降职',
  '协商离职',
  '主动离职',
  '面谈后表现良好',
];

// 追加快捷文本到输入框，然后 blur 触发 onBlur 统一保存（避免重复更新）
function appendQuickRemark(row: ReviewRecord, text: string, inputEl: HTMLInputElement) {
  const current = inputEl.value ?? '';
  const newVal = current ? `${current} ${text}` : text;
  inputEl.value = newVal;
  // 触发 blur，由 onBlur 统一保存，避免重复更新
  inputEl.blur();
}

// ---------- 工具函数 ----------
function getRowKey(row: ReviewRecord) {
  return row.id;
}

// 统计绩效中 C 的出现次数
function countCGrades(performance: string | null | undefined): number {
  if (!performance) return 0;
  const matches = performance.match(/\bC\b/g);
  return matches ? matches.length : 0;
}

// 根据 C 频率返回绩效单元格样式类
function getPerfCellClass(row: ReviewRecord): string {
  const cCount = countCGrades(row.performance);
  if (cCount === 0) return '';
  if (cCount === 1) return 'perf-c-1';
  if (cCount === 2) return 'perf-c-2';
  if (cCount === 3) return 'perf-c-3';
  return 'perf-c-4plus';
}

function onPageChange(page: number) {
  pagination.value.page = page;
  loadData();
}

// ---------- 数据加载 ----------
// 加载当前 tab 下实际存在的评估状态，动态生成筛选下拉选项
async function loadReviewStatusOptions() {
  try {
    const res = await fetchReviewStatusOptions(tab.value);
    const d = res.data as any;
    const opts: { label: string; value: string }[] = (d?.statuses || []).map(
      (s: string) => ({ label: s, value: s }),
    );
    if (d?.hasNull) {
      opts.push({ label: '未评估', value: 'null' });
    }
    reviewStatusFilterOptions.value = opts;
  } catch {
    // 静默失败，不影响主流程
  }
}

async function loadData() {
  loading.value = true;
  try {
    const res = await fetchReviewList({
      tabCategory: tab.value,
      center: center.value === '全部' ? undefined : center.value,
      // 后端接收逗号分隔字符串，'null' 表示未评估
      reviewStatus: reviewStatus.value.length
        ? reviewStatus.value.join(',')
        : undefined,
      keyword: searchKeyword.value.trim() || undefined,
      page: pagination.value.page,
      pageSize: pagination.value.pageSize,
    });
    const records = (res.data as any)?.records ?? [];
    const total = (res.data as any)?.total ?? 0;
    data.value = records;
    pagination.value.itemCount = total;
  } catch {
    message.error('加载盘点列表失败');
  } finally {
    loading.value = false;
  }
}

// ---------- 字段更新 ----------
async function updateField(id: number, field: string, value: any) {
  try {
    await updateReview(id, { [field]: value });
    const item = data.value.find((r) => r.id === id);
    if (item) (item as any)[field] = value;
    message.success('更新成功');
  } catch {
    message.error('更新失败');
  }
}

// ---------- 删除 ----------
async function handleDelete(id: number) {
  try {
    await deleteReview(id);
    message.success('删除成功');
    if (data.value.length === 1 && pagination.value.page > 1) {
      pagination.value.page -= 1;
    }
    await loadData();
  } catch {
    message.error('删除失败');
  }
}

// ---------- 新增成功后刷新 ----------
function onCreated() {
  pagination.value.page = 1;
  loadData();
}

// ---------- 同步盘点 ----------
const syncing = ref(false);
async function handleSync() {
  syncing.value = true;
  try {
    const res = await syncReview(tab.value);
    const synced = (res.data as any)?.synced ?? 0;
    const removed = (res.data as any)?.removed ?? 0;
    message.success(`同步完成，匹配 ${synced} 条，删除 ${removed} 条`);
    pagination.value.page = 1;
    await loadData();
  } catch {
    message.error('同步失败');
  } finally {
    syncing.value = false;
  }
}

// ---------- WPS 双向同步 ----------
const syncingToWps = ref(false);
const syncingFromWps = ref(false);

async function handleSyncToWps() {
  syncingToWps.value = true;
  try {
    const res = await syncReviewToWps();
    const summary = (res.data as any)?.summary ?? [];
    const parts: string[] = [];
    summary.forEach((s: any) => {
      parts.push(`${s.tab ?? s.sheet}:更新${s.updated ?? 0}，新增${s.added ?? 0}，删除${s.removed ?? 0}`);
    });
    const msg = parts.length ? parts.join('；') : '同步完成';
    message.success(msg);
  } catch (e: any) {
    message.error(e?.message ?? '同步到 WPS 失败');
  } finally {
    syncingToWps.value = false;
  }
}

async function handleSyncFromWps() {
  syncingFromWps.value = true;
  try {
    const res = await syncReviewFromWps();
    const updated = (res.data as any)?.updated ?? 0;
    message.success(`从 WPS 同步完成，共更新 ${updated} 条`);
    pagination.value.page = 1;
    await loadData();
  } catch (e: any) {
    message.error(e?.message ?? '从 WPS 同步失败');
  } finally {
    syncingFromWps.value = false;
  }
}

// ---------- 表格列定义 ----------
const columns: DataTableColumns<ReviewRecord> = [
  { title: '工号', key: 'employeeId', width: 100 },
  { title: '姓名', key: 'name', width: 80 },
  { title: '性别', key: 'gender', width: 60 },
  {
    title: '入职日期',
    key: 'entryDate',
    width: 110,
    render: (row) => (row.entryDate ? row.entryDate.slice(0, 10) : '-'),
  },
  { title: '所在中心', key: 'center', width: 130 },
  { title: '岗位名称', key: 'position', width: 130 },
  {
    title: '职级',
    key: 'jobLevel',
    width: 90,
    render: (row) => row.jobLevel || '-',
  },
  {
    title: '学历标签',
    key: 'educationTag',
    width: 100,
    render: (row) => row.educationTag || '-',
  },
  {
    title: '选拔标签',
    key: 'selectionTag',
    width: 100,
    render: (row) => row.selectionTag || '-',
  },
  {
    title: '一级条线',
    key: 'firstLine',
    width: 100,
    render: (row) => row.firstLine || '-',
  },
  {
    title: '绩效',
    key: 'performance',
    width: 140,
    render(row) {
      const cCount = countCGrades(row.performance);
      const cellClass = getPerfCellClass(row);
      return (
        <div
          class={cellClass}
          style="padding: 4px 8px; border-radius: 4px; transition: background-color 0.2s"
        >
          <NInput
            key={`perf-${row.id}-${row.performance ?? ''}`}
            size="small"
            defaultValue={row.performance}
            placeholder="输入绩效"
            clearable
            onBlur={(e: FocusEvent) => {
              const val = (e.target as HTMLInputElement).value;
              if (val !== (row.performance ?? '')) {
                updateField(row.id, 'performance', val || null);
              }
            }}
            onKeydown={(e: KeyboardEvent) => {
              if (e.key === 'Enter') (e.target as HTMLInputElement).blur();
            }}
          />
          {cCount > 0 && (
            <span class="perf-badge">C×{cCount}</span>
          )}
        </div>
      );
    },
  },
  {
    title: '评估',
    key: 'reviewStatus',
    width: 130,
    render(row) {
      const current = row.reviewStatus
        ? { label: row.reviewStatus, value: row.reviewStatus }
        : null;
      return (
        <NSelect
          size="small"
          value={current ? current.value : null}
          options={reviewStatusEditOptions}
          placeholder="选择评估"
          clearable
          style="width: 110px"
          onUpdate:value={(v: string | null) =>
            updateField(row.id, 'reviewStatus', v || null)
          }
        />
      );
    },
  },
  {
    title: '预计时间',
    key: 'expectedDate',
    width: 160,
    render(row) {
      const timestamp = row.expectedDate ? new Date(row.expectedDate).getTime() : null;
      return (
        <NDatePicker
          type="date"
          size="small"
          value={timestamp}
          clearable
          onUpdate:value={(v: number | null) =>
            updateField(row.id, 'expectedDate', v ? new Date(v).toISOString() : null)
          }
        />
      );
    },
  },
  {
    title: '备注&进度',
    key: 'remarks',
    width: 200,
    render(row) {
      let inputEl: HTMLInputElement | null = null;
      return (
        <NPopover trigger="click" placement="bottom" style="min-width: 140px">
          {{
            trigger: () => (
              <NInput
                key={`remarks-${row.id}-${row.remarks ?? ''}`}
                size="small"
                defaultValue={row.remarks}
                placeholder="点击选择快捷项"
                clearable
                onFocus={(e: FocusEvent) => {
                  inputEl = e.target as HTMLInputElement;
                }}
                onBlur={(e: FocusEvent) => {
                  const val = (e.target as HTMLInputElement).value;
                  if (val !== (row.remarks ?? '')) {
                    updateField(row.id, 'remarks', val || null);
                  }
                }}
                onKeydown={(e: KeyboardEvent) => {
                  if (e.key === 'Enter') (e.target as HTMLInputElement).blur();
                }}
              />
            ),
            default: () => (
              <div style="display: flex; flex-direction: column; gap: 2px; padding: 2px 0; min-width: 120px">
                {remarkQuickOptions.map((opt) => (
                  <NButton
                    size="tiny"
                    quaternary
                    block
                    textColor="#333"
                    onMousedown={(e: MouseEvent) => e.preventDefault()}
                    onClick={() => {
                      if (inputEl) {
                        appendQuickRemark(row, opt, inputEl);
                      }
                    }}
                  >
                    {opt}
                  </NButton>
                ))}
              </div>
            ),
          }}
        </NPopover>
      );
    },
  },
  {
    title: '操作',
    key: 'actions',
    width: 80,
    render(row) {
      return (
        <NPopconfirm onPositiveClick={() => handleDelete(row.id)}>
          {{
            trigger: () => <NButton size="small" type="error">删除</NButton>,
            default: () => '确认删除该盘点记录吗？',
          }}
        </NPopconfirm>
      );
    },
  },
];

// ---------- 生命周期与监听 ----------
watch([center, reviewStatus], () => {
  pagination.value.page = 1;
  loadData();
});

// 搜索防抖
let searchTimer: ReturnType<typeof setTimeout> | null = null;
watch(searchKeyword, () => {
  if (searchTimer) clearTimeout(searchTimer);
  searchTimer = setTimeout(() => {
    pagination.value.page = 1;
    loadData();
  }, 350);
});

// tab 切换时重新加载
function handleTabChange(name: string) {
  tab.value = name as '主管' | '组长' | '四化人才';
  // 切换 tab 时重置中心/评估筛选，避免出现空数据
  center.value = '全部';
  reviewStatus.value = [];
  pagination.value.page = 1;
  loadReviewStatusOptions();
  loadData();
}

onMounted(async () => {
  await loadCenterOptions();
  loadReviewStatusOptions();
  loadData();
});
</script>

<template>
  <div class="fade-in-up p-16px">
    <!-- 岗位 tab -->
    <NTabs
      type="line"
      animated
      :value="tab"
      @update:value="handleTabChange"
      class="mb-16px"
    >
      <NTabPane
        v-for="t in tabOptions"
        :key="t.name"
        :name="t.name"
        :tab="t.label"
      />
    </NTabs>

    <!-- 筛选栏 -->
    <NSpace class="mb-16px" align="center">
      <NInput
        v-model:value="searchKeyword"
        size="small"
        placeholder="输入姓名/拼音搜索"
        clearable
        style="width: 180px"
      />
      <NSelect
        v-model:value="center"
        :options="centerOptions.map((v) => ({ label: v, value: v }))"
        size="small"
        style="width: 100px"
        placeholder="中心"
      />
      <NSelect
        v-model:value="reviewStatus"
        :options="reviewStatusFilterOptions"
        size="small"
        multiple
        style="width: 240px"
        placeholder="评估（可多选）"
        maxTagCount="responsive"
      />
      <NButton size="small" type="primary" @click="showDrawer = true">新增盘点</NButton>
      <NButton size="small" type="info" :loading="syncing" @click="handleSync">同步</NButton>
      <NButton size="small" type="warning" :loading="syncingToWps" @click="handleSyncToWps">同步到WPS</NButton>
      <NButton size="small" type="success" :loading="syncingFromWps" @click="handleSyncFromWps">从WPS同步</NButton>
    </NSpace>

    <!-- 数据表格 -->
    <div class="card-wrapper p-16px">
      <NDataTable
        :columns="columns"
        :data="data"
        :loading="loading"
        :row-key="getRowKey"
        :pagination="{
          page: pagination.page,
          pageSize: pagination.pageSize,
          itemCount: pagination.itemCount,
          pageSizes: [20, 50, 100],
        }"
        remote
        @update:page="onPageChange"
        size="small"
        :scroll-x="1600"
      />
    </div>

    <!-- 新增抽屉 -->
    <ReviewAddDrawer v-model:show="showDrawer" :tab="tab" @created="onCreated" />
  </div>
</template>

<style scoped>
:deep(.perf-c-1) {
  background-color: rgba(254, 202, 202, 0.45);
  border-radius: 4px;
}
:deep(.perf-c-2) {
  background-color: rgba(248, 113, 113, 0.45);
  border-radius: 4px;
}
:deep(.perf-c-3) {
  background-color: rgba(239, 68, 68, 0.5);
  border-radius: 4px;
}
:deep(.perf-c-4plus) {
  background-color: rgba(220, 38, 38, 0.55);
  border-radius: 4px;
}

.perf-badge {
  display: inline-block;
  margin-left: 6px;
  padding: 0 6px;
  font-size: 11px;
  font-weight: 600;
  color: #fff;
  background: #dc2626;
  border-radius: 10px;
  line-height: 16px;
}
</style>
