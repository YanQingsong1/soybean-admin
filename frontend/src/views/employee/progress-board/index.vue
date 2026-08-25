<script setup lang="tsx">
import { ref, onMounted, watch } from 'vue';
import { NSelect, useMessage, NSpin, NButton } from 'naive-ui';
import {
  fetchSupervisorUGProgress,
  fetchOperationSupervisorUGProgress,
  fetchTeamLeaderCollegeProgress,
  fetchFourModernizationsProgress,
  fetchOperationFourModernizationsProgress,
  fetchNetworkFourModernizationsProgress,
  fetchCenterFourModernizationsProgress,
  saveProgress,
  generateAutoProgress,
} from '@/service/api/progress-board';
import ProgressOverview from './modules/ProgressOverview.vue';
import CenterProgressTable from './modules/CenterProgressTable.vue';

const message = useMessage();

/** 全局自动生成（全部模块）的 loading */
const globalAutoLoading = ref(false);

// ---------- 周期选择 ----------
const currentPeriod = ref(getCurrentQuarter());
const periodOptions = getPeriodOptions();

function getCurrentQuarter(): string {
  const now = new Date();
  const y = now.getFullYear();
  const q = Math.floor(now.getMonth() / 3) + 1;
  return `${y}-Q${q}`;
}

function getPeriodOptions(): { label: string; value: string }[] {
  const now = new Date();
  const y = now.getFullYear();
  const options: { label: string; value: string }[] = [];
  for (let q = 1; q <= 4; q++) {
    options.push({ label: `${y}年 Q${q}`, value: `${y}-Q${q}` });
  }
  return options;
}

// ---------- 模块配置 ----------
interface BoardModule {
  key: string;
  label: string;
  fetcher: (period: string) => Promise<any>;
  data: any;
  loading: boolean;
  /** 自动生成进度的 loading */
  autoLoading: boolean;
}

const modules = ref<BoardModule[]>([
  {
    key: 'supervisor_ug',
    label: '所有主管本科',
    fetcher: fetchSupervisorUGProgress,
    data: null,
    loading: false,
    autoLoading: false,
  },
  {
    key: 'operation_supervisor_ug',
    label: '营运主管本科',
    fetcher: fetchOperationSupervisorUGProgress,
    data: null,
    loading: false,
    autoLoading: false,
  },
  {
    key: 'team_leader_college',
    label: '组长大专',
    fetcher: fetchTeamLeaderCollegeProgress,
    data: null,
    loading: false,
    autoLoading: false,
  },
  {
    key: 'four_modernizations',
    label: '所有四化人才',
    fetcher: fetchFourModernizationsProgress,
    data: null,
    loading: false,
    autoLoading: false,
  },
  {
    key: 'operation_four_modernizations',
    label: '营运四化人才',
    fetcher: fetchOperationFourModernizationsProgress,
    data: null,
    loading: false,
    autoLoading: false,
  },
  {
    key: 'network_four_modernizations',
    label: '网管四化人才',
    fetcher: fetchNetworkFourModernizationsProgress,
    data: null,
    loading: false,
    autoLoading: false,
  },
  {
    key: 'center_four_modernizations',
    label: '中心四化人才',
    fetcher: fetchCenterFourModernizationsProgress,
    data: null,
    loading: false,
    autoLoading: false,
  },
]);

async function loadAll() {
  await Promise.all(modules.value.map((m) => loadModule(m)));
}

watch(currentPeriod, () => {
  loadAll();
});

// ---------- 进度保存 ----------
// 省区行在表格中显示为 "省区"，保存时映射回 null
async function handleSaveProgress(moduleKey: string, center: string | null, progress: string) {
  try {
    const { error } = await saveProgress({
      module: moduleKey,
      period: currentPeriod.value,
      center: center === '省区' ? null : center,
      progress,
    });
    if (error) {
      message.error(error?.message || '保存失败');
      return;
    }
    message.success('保存成功');
  } catch (e: any) {
    message.error(e?.message || '保存失败');
  }
}

/**
 * 在刷新模块数据前，为每条行记录暂存"旧 progress" 到 oldProgressSnapshot
 * 等新数据加载完后，再把快照值注入到对应行作为 oldProgress，实现绿色高亮
 */
const oldProgressSnapshot = new Map<string, Map<string, string>>(); // moduleKey -> center -> oldProgress

function snapshotProgress(m: BoardModule) {
  const map = new Map<string, string>();
  getTableData(m).forEach((row: any) => {
    const centerKey = row.center === '省区' ? '__PROVINCE__' : row.center;
    if (row.progress) map.set(centerKey, row.progress);
  });
  oldProgressSnapshot.set(m.key, map);
}

function applySnapshot(m: BoardModule) {
  const snap = oldProgressSnapshot.get(m.key);
  if (!snap) return;
  const tableRows = getTableData(m);
  tableRows.forEach((row: any) => {
    const centerKey = row.center === '省区' ? '__PROVINCE__' : row.center;
    const old = snap.get(centerKey);
    if (old !== undefined) row.oldProgress = old;
  });
  // 用过就清掉，保持"只对比一次"的语义
  oldProgressSnapshot.delete(m.key);
}

async function loadModule(m: BoardModule) {
  // 1) 先对当前已有数据做快照（若存在）
  if (m.data) snapshotProgress(m);

  m.loading = true;
  try {
    const { data, error } = await m.fetcher(currentPeriod.value);
    if (error) {
      message.error(`${m.label}加载失败：${error?.message || ''}`);
      return;
    }
    m.data = data;
    // 2) 新数据到位后，把快照注入成 oldProgress
    applySnapshot(m);
  } catch (e: any) {
    message.error(`${m.label}加载失败：${e?.message || ''}`);
  } finally {
    m.loading = false;
  }
}

/**
 * 自动生成进度：调用后端 /progress-board/auto-progress 接口
 * 拿到每个中心（含省区）的自动文本后，注入到表格数据中并保持"绿色高亮对比"效果
 * 同时自动保存到后端（用户随后可手动微调）
 */
async function autoGenerateModule(m: BoardModule) {
  if (m.autoLoading) return;
  // 先快照当前 progress，用于绿色高亮对比
  snapshotProgress(m);

  m.autoLoading = true;
  try {
    const { data, error } = await generateAutoProgress(m.key, currentPeriod.value);
    if (error) {
      message.error(`${m.label}自动生成失败：${error?.message || ''}`);
      return;
    }
    const items = data?.items || [];
    if (!items.length) {
      message.info(`${m.label}暂无匹配的评估记录`);
    }

    // 把自动生成内容合并到 m.data 中
    // 构建 Map: centerKey -> progress
    const autoMap = new Map<string | null, string>();
    for (const it of items) {
      autoMap.set(it.center, it.progress ?? '');
    }

    // 覆盖对应行的 progress（按 center 匹配）
    const patchRow = (row: any) => {
      const key = row.center === '省区' ? null : row.center;
      if (autoMap.has(key)) {
        row.progress = autoMap.get(key) || '';
      }
      return row;
    };

    if (m.data) {
      // centers 数组逐行覆盖
      if (Array.isArray(m.data.centers)) {
        m.data.centers = m.data.centers.map(patchRow);
      }
      // provinceRow（若存在）
      if (m.data.provinceRow) {
        m.data.provinceRow = patchRow({ ...m.data.provinceRow, center: '省区' });
        // 还原 center（provinceRow 实际不带 center: '省区'，但 getTableData 会追加）
        const { center, ...rest } = m.data.provinceRow as any;
        void center;
        m.data.provinceRow = rest;
      }
      // overview.progress 也同步省区自动结果（通常 overview 不展示在表格，此为兜底）
      if (m.data.overview) {
        const provinceAuto = autoMap.get(null);
        if (provinceAuto !== undefined) m.data.overview.progress = provinceAuto;
      }
    }

    // 注入快照用于绿色高亮
    applySnapshot(m);

    // 自动保存所有非空行
    let savedCount = 0;
    for (const it of items) {
      if (!it.progress) continue;
      try {
        await saveProgress({
          module: m.key,
          period: currentPeriod.value,
          center: it.center,
          progress: it.progress,
        });
        savedCount += 1;
      } catch (saveErr: any) {
        // 不中断整体
        console.warn(`${m.label} ${it.centerLabel} 自动保存失败`, saveErr);
      }
    }

    message.success(
      savedCount > 0
        ? `自动生成完成，已保存 ${savedCount} 条进度`
        : '自动生成完成（暂无匹配条目可写入）',
    );
  } catch (e: any) {
    message.error(`${m.label}自动生成失败：${e?.message || ''}`);
  } finally {
    m.autoLoading = false;
  }
}

/**
 * 全局自动生成：一键为所有模块生成进度总结（基于规则，不含AI）
 * 按模块顺序逐个生成，避免并发压力过大
 */
async function autoGenerateAll() {
  if (globalAutoLoading.value) return;
  globalAutoLoading.value = true;
  const results: { label: string; success: boolean; savedCount: number; msg?: string }[] = [];

  try {
    for (const m of modules.value) {
      // 先快照当前 progress，用于绿色高亮对比
      snapshotProgress(m);
      m.autoLoading = true;

      try {
        const { data, error } = await generateAutoProgress(m.key, currentPeriod.value);
        if (error) {
          results.push({ label: m.label, success: false, savedCount: 0, msg: error?.message || '' });
          message.error(`${m.label}自动生成失败：${error?.message || ''}`);
          continue;
        }
        const items = data?.items || [];

        // 把自动生成内容合并到 m.data 中
        const autoMap = new Map<string | null, string>();
        for (const it of items) {
          autoMap.set(it.center, it.progress ?? '');
        }

        const patchRow = (row: any) => {
          const key = row.center === '省区' ? null : row.center;
          if (autoMap.has(key)) {
            row.progress = autoMap.get(key) || '';
          }
          return row;
        };

        if (m.data) {
          if (Array.isArray(m.data.centers)) {
            m.data.centers = m.data.centers.map(patchRow);
          }
          if (m.data.provinceRow) {
            m.data.provinceRow = patchRow({ ...m.data.provinceRow, center: '省区' });
            const { center, ...rest } = m.data.provinceRow as any;
            void center;
            m.data.provinceRow = rest;
          }
          if (m.data.overview) {
            const provinceAuto = autoMap.get(null);
            if (provinceAuto !== undefined) m.data.overview.progress = provinceAuto;
          }
        }

        // 注入快照用于绿色高亮
        applySnapshot(m);

        // 自动保存所有非空行
        let savedCount = 0;
        for (const it of items) {
          if (!it.progress) continue;
          try {
            await saveProgress({
              module: m.key,
              period: currentPeriod.value,
              center: it.center,
              progress: it.progress,
            });
            savedCount += 1;
          } catch (saveErr: any) {
            console.warn(`${m.label} ${it.centerLabel} 自动保存失败`, saveErr);
          }
        }

        results.push({ label: m.label, success: true, savedCount });
      } catch (e: any) {
        results.push({ label: m.label, success: false, savedCount: 0, msg: e?.message || '' });
        message.error(`${m.label}自动生成失败：${e?.message || ''}`);
      } finally {
        m.autoLoading = false;
      }
    }

    // 汇总提示
    const successList = results.filter((r) => r.success);
    const failList = results.filter((r) => !r.success);
    const totalSaved = successList.reduce((sum, r) => sum + r.savedCount, 0);

    if (failList.length === 0) {
      message.success(
        `全部模块自动生成完成，共保存 ${totalSaved} 条进度（${successList.length}/${results.length} 模块）`,
      );
    } else {
      message.warning(
        `部分模块失败：成功 ${successList.length}，失败 ${failList.length}，共保存 ${totalSaved} 条进度`,
      );
    }
  } finally {
    globalAutoLoading.value = false;
  }
}

// ---------- 表格数据：组长大专、中心四化人才不加省区行，其余模块首行加省区 ----------
// 省区行：优先使用后端返回的 provinceRow（仅统计"省区本级"人员，不含郑州/漯河/新乡/商丘）
//        若后端未返回，则降级使用 overview（汇总数据）
function getTableData(m: BoardModule) {
  if (!m.data) return [];
  const centers = m.data.centers || [];
  // 组长大专 / 中心四化人才 不加省区行
  if (m.key === 'team_leader_college' || m.key === 'center_four_modernizations') {
    return centers;
  }
  // 优先使用后端返回的 provinceRow（省区本级独立统计）
  if (m.data.provinceRow) {
    return [{ ...m.data.provinceRow, center: '省区' }, ...centers];
  }
  // 降级：使用 overview（汇总数据）
  const ov = m.data.overview;
  if (!ov) return centers;
  const provinceRow = {
    center: '省区',
    completion: ov.completion,
    qualifiedCount: ov.qualifiedCount,
    totalCount: ov.totalCount,
    basicElimination: ov.basicElimination ?? null,
    targetElimination: ov.targetElimination ?? null,
    progress: ov.progress,
  };
  return [provinceRow, ...centers];
}

// ---------- 初始化 ----------
onMounted(() => {
  loadAll();
});
</script>

<template>
  <div class="progress-board-page fade-in-up">
    <!-- 顶部标题栏（全局控制） -->
    <div class="page-header flex items-center justify-between mb-24px">
      <div>
        <h1 class="text-28px font-bold tracking-tight text-[#1d1d1f] dark:text-white">进度看板</h1>
        <p class="text-sm text-[#86868b] mt-4px">人才进度看板</p>
      </div>
      <div class="flex items-center gap-12px">
        <NButton
          type="primary"
          size="small"
          round
          :loading="globalAutoLoading"
          class="primary-btn"
          @click="autoGenerateAll"
        >
          <template #icon>
            <span>⚡</span>
          </template>
          {{ globalAutoLoading ? '生成中...' : '自动生成全部' }}
        </NButton>
        <NSelect
          v-model:value="currentPeriod"
          :options="periodOptions"
          size="small"
          class="period-select"
          style="width: 140px"
        />
      </div>
    </div>

    <!-- 各模块堆叠 -->
    <div class="modules-container space-y-24px">
      <div
        v-for="(m, idx) in modules"
        :key="m.key"
        class="board-wrapper glass-card fade-in-up"
        :style="{ '--delay': `${0.05 + idx * 0.05}s` }"
      >
        <!-- 模块标题 -->
        <div class="board-header px-24px py-16px flex items-center justify-between">
          <h2 class="text-lg font-semibold text-[#1d1d1f] dark:text-white flex items-center gap-8px">
            <span class="module-accent"></span>
            {{ m.label }}
          </h2>
          <div class="flex items-center gap-8px">
            <NButton
              size="small"
              :loading="m.autoLoading"
              :disabled="m.loading"
              class="secondary-btn"
              @click="autoGenerateModule(m)"
            >
              <template #icon>
                <span>⚡</span>
              </template>
              自动生成
            </NButton>
          </div>
        </div>

        <NSpin :show="m.loading">
          <div class="board-container flex gap-24px p-24px">
            <!-- 左侧：指标总览 -->
            <div class="left-panel w-[400px] flex-shrink-0">
              <ProgressOverview :title="m.label" :overview="m.data?.overview || null" />
            </div>

            <!-- 右侧：各中心数据 -->
            <div class="right-panel flex-1">
              <CenterProgressTable
                :data="getTableData(m)"
                :basic="m.data?.overview?.basic || 0"
                :target="m.data?.overview?.target || 0"
                :loading="m.loading"
                @save-progress="(center, progress) => handleSaveProgress(m.key, center, progress)"
              />
            </div>
          </div>
        </NSpin>
      </div>
    </div>
  </div>
</template>

<style scoped>
.progress-board-page {
  width: 100%;
  max-width: 1600px;
  margin: 0 auto;
  padding: 4px 16px 24px;
  font-family: -apple-system, 'SF Pro Display', 'SF Pro Text', 'PingFang SC', system-ui, sans-serif;
}

/* ============ 毛玻璃卡片（Glassmorphism + Squircle） ============ */
.glass-card {
  background: rgba(255, 255, 255, 0.8);
  backdrop-filter: blur(20px) saturate(180%);
  -webkit-backdrop-filter: blur(20px) saturate(180%);
  border-radius: 24px;
  border: 1px solid rgba(255, 255, 255, 0.6);
  box-shadow: 0 4px 24px rgba(0, 0, 0, 0.04), 0 1px 2px rgba(0, 0, 0, 0.03);
  overflow: hidden;
  transition: transform 0.5s var(--ease-smooth, cubic-bezier(0.25, 1, 0.5, 1)),
              box-shadow 0.5s var(--ease-smooth, cubic-bezier(0.25, 1, 0.5, 1));
}

.glass-card:hover {
  box-shadow: 0 12px 40px rgba(0, 0, 0, 0.08), 0 2px 8px rgba(0, 0, 0, 0.04);
  transform: translateY(-2px);
}

/* ============ 模块标题区 ============ */
.board-header {
  border-bottom: 1px solid rgba(0, 0, 0, 0.06);
}

.module-accent {
  width: 4px;
  height: 20px;
  background: var(--apple-blue, #0071e3);
  border-radius: 2px;
  display: inline-block;
  box-shadow: 0 0 8px rgba(0, 113, 227, 0.4);
}

/* ============ 主按钮：品牌蓝实心胶囊 ============ */
.primary-btn {
  background: var(--apple-blue, #0071e3) !important;
  border: none !important;
  color: #fff !important;
  font-weight: 600;
  transition: transform 0.3s var(--ease-spring, cubic-bezier(0.34, 1.56, 0.64, 1)),
              filter 0.3s var(--ease-smooth, cubic-bezier(0.25, 1, 0.5, 1)),
              box-shadow 0.3s var(--ease-smooth, cubic-bezier(0.25, 1, 0.5, 1));
}

.primary-btn:hover {
  background: var(--apple-blue-hover, #0077ed) !important;
  transform: scale(1.02);
  box-shadow: 0 4px 16px rgba(0, 113, 227, 0.35);
}

.primary-btn:active {
  transform: scale(0.98);
}

/* ============ 次级按钮：浅灰实心填充（禁止透明背景） ============ */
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

.secondary-btn:disabled {
  opacity: 0.5;
  cursor: not-allowed;
  transform: none !important;
}

/* ============ 周期选择器：浅灰背景无边框 ============ */
.period-select :deep(.n-base-selection) {
  --n-border-radius: 999px !important;
}

.period-select :deep(.n-base-selection .n-base-selection-label) {
  background: #f2f2f7 !important;
  border: none !important;
  box-shadow: none !important;
}

.period-select :deep(.n-base-selection:hover .n-base-selection-label),
.period-select :deep(.n-base-selection:focus-within .n-base-selection-label) {
  background: #fff !important;
  box-shadow: 0 0 0 3px rgba(0, 113, 227, 0.15) !important;
}

/* ============ NSpin 适配 ============ */
.board-container {
  position: relative;
  z-index: 1;
}

/* ============ 暗色模式适配 ============ */
html.dark .glass-card {
  background: rgba(44, 44, 46, 0.7);
  border-color: rgba(255, 255, 255, 0.1);
  box-shadow: 0 4px 24px rgba(0, 0, 0, 0.3);
}

html.dark .board-header {
  border-bottom-color: rgba(255, 255, 255, 0.08);
}

html.dark .secondary-btn {
  background: rgba(255, 255, 255, 0.12) !important;
  color: #fff !important;
  border-color: rgba(255, 255, 255, 0.08) !important;
}

html.dark .secondary-btn:hover {
  background: rgba(255, 255, 255, 0.18) !important;
}

html.dark .period-select :deep(.n-base-selection .n-base-selection-label) {
  background: rgba(255, 255, 255, 0.08) !important;
}

/* ============ 响应式：小屏堆叠 ============ */
@media (max-width: 768px) {
  .progress-board-page {
    padding: 8px 12px 24px;
  }
  .board-container {
    flex-direction: column;
    gap: 16px;
  }
  .left-panel {
    width: 100% !important;
  }
}
</style>
