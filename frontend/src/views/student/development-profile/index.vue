<script setup lang="tsx">
import { ref, computed } from 'vue';
import { NButton, NCard, NDataTable, NTag } from 'naive-ui';
import type { DataTableColumns } from 'naive-ui';
import { genderRecord } from '@/constants/business/development-profile';
import { fetchGetDevelopmentProfileList, syncDevelopmentProfile } from '@/service/api/development-profile';
import { $t } from '@/locales';
// 注释筛选代码：停用筛选组件
// import DevelopmentProfileSearch from './modules/development-profile-search.vue';
import DevelopmentProfileDrawer from './modules/development-profile-drawer.vue';

const loading = ref(false);
const data = ref<Api.DevelopmentProfile.Entry[]>([]);
const total = ref(0);

// 注释筛选代码：原 searchParams 已停用
// const searchParams = ref<Api.DevelopmentProfile.SearchParams>({ current: 1, size: 10 });

// 删除分页功能：不再需要 current/size 状态
// const current = ref(1);
// const size = ref(10);

async function getData() {
  loading.value = true;
  try {
    // 删除分页：一次性加载全部数据
    const res = await fetchGetDevelopmentProfileList({
      current: 1,
      size: 9999,
    });
    data.value = res.data != null ? res.data.records : [];
    total.value = res.data != null ? res.data.total : 0;
  } finally {
    loading.value = false;
  }
}

// 注释筛选代码：原 handleSearch/handleReset 已停用
// function handleSearch() { current.value = 1; getData(); }
// function handleReset() {
//   searchParams.value = { current: 1, size: 10 };
//   current.value = 1;
//   getData();
// }

// 删除分页功能：原 handlePageChange/handlePageSizeChange 已删除
// function handlePageChange(page: number) { current.value = page; getData(); }
// function handlePageSizeChange(pageSize: number) { size.value = pageSize; current.value = 1; getData(); }

// 新增：中心切换按钮（全部、郑州、漯河、商丘、新乡）
const centerOptions = ['全部', '郑州', '漯河', '商丘', '新乡'] as const;
const activeCenter = ref<typeof centerOptions[number]>('全部');
const filteredData = computed(() => {
  if (activeCenter.value === '全部') return data.value;
  return data.value.filter(item => (item.center ?? '').includes(activeCenter.value));
});

getData();

const columns: DataTableColumns<Api.DevelopmentProfile.Entry> = [
  { type: 'selection' },
  { title: $t('common.index'), key: 'index', width: 60, render: (_, rowIndex) => rowIndex + 1 },
  { title: '工号', key: 'employeeId', width: 100 },
  {
    title: '姓名', key: 'name', width: 90,
    render: (row) => (
      <span class={`name-link ${selectedProfile?.id === row.id ? 'active' : ''}`}>{row.name}</span>
    ),
  },
  {
    title: '性别', key: 'gender', width: 60,
    render: (row) => genderRecord[row.gender] != null ? genderRecord[row.gender] : row.gender,
  },
  { title: '入职日期', key: 'entryDate', width: 100, render: (row) => row.entryDate?.slice(0, 10) || '-' },
  { title: '所在中心', key: 'center', width: 120 },
  {
    title: '选拔标签', key: 'selectionTag', width: 90,
    render: (row) => (row.selectionTag ? <NTag type="info" size="small">{row.selectionTag}</NTag> : '-'),
  },
  {
    title: '培养方向',
    key: 'trainingDirection',
    width: 110,
    render: (row) => (row.trainingDirection ? <NTag type="success" size="small">{row.trainingDirection}</NTag> : '-'),
  },
  {
    title: '最新记录',
    key: 'latestRecordDate',
    width: 100,
    render: (row) => row.latestRecordDate ? row.latestRecordDate.slice(0, 10) : '-',
  },
];

const checkedRowKeys = ref<string[]>([]);
const syncing = ref(false);

const selectedProfile = ref<Api.DevelopmentProfile.Entry | null>(null);
const showDetail = computed(() => selectedProfile.value !== null);

function openDrawer(row: Api.DevelopmentProfile.Entry) {
  selectedProfile.value = row;
}

function closeDrawer() {
  selectedProfile.value = null;
}

async function handleSync() {
  syncing.value = true;
  try {
    const res = await syncDevelopmentProfile();
    const result = (res as any).data;
    window.$message?.success(
      `同步完成，新增/更新 ${result.synced} 条，删除 ${result.removed} 条`
    );
    getData();
  } catch {
    window.$message?.error('同步失败');
  } finally {
    syncing.value = false;
  }
}

async function copyCollectLink() {
  const link = `${window.location.origin}/development-profile-collect`;
  let ok = false;
  try {
    if (navigator.clipboard && window.isSecureContext) {
      await navigator.clipboard.writeText(link);
      ok = true;
    }
  } catch {
    ok = false;
  }
  if (!ok) {
    try {
      const ta = document.createElement('textarea');
      ta.value = link;
      ta.style.position = 'fixed';
      ta.style.opacity = '0';
      ta.style.left = '-9999px';
      document.body.appendChild(ta);
      ta.focus();
      ta.select();
      ok = document.execCommand('copy');
      document.body.removeChild(ta);
    } catch {
      ok = false;
    }
  }
  if (ok) {
    window.$message?.success('信息收集链接已复制，可分享给员工在手机上填写');
  } else {
    window.$message?.warning(`复制失败，请手动复制：${link}`);
  }
}

</script>

<template>
  <div class="development-profile-page" :class="{ 'with-detail': showDetail }">
    <!-- 左侧列表 -->
    <div class="list-panel">
      <!-- 注释筛选代码：DevelopmentProfileSearch 组件已停用 -->
      <!-- <DevelopmentProfileSearch v-model:model="searchParams" @search="handleSearch" @reset="handleReset" /> -->

      <!-- 新增：中心切换按钮 -->
      <NCard :bordered="false" size="small" class="card-wrapper mt-16px">
        <div class="center-switch">
          <NButton
            v-for="center in centerOptions"
            :key="center"
            :type="activeCenter === center ? 'primary' : 'default'"
            size="small"
            @click="activeCenter = center"
          >
            {{ center }}
          </NButton>
        </div>
      </NCard>

      <NCard :bordered="false" class="card-wrapper mt-16px">
        <template #header>
          <div class="flex items-center justify-between gap-8px">
            <span>新锐生列表 ({{ filteredData.length }})</span>
            <div class="flex items-center gap-8px">
              <NButton v-if="!showDetail" size="small" @click="copyCollectLink">信息收集链接</NButton>
              <NButton v-if="!showDetail" size="small" :loading="syncing" @click="handleSync">同步数据</NButton>
            </div>
          </div>
        </template>
        <NDataTable
          v-model:checked-row-keys="checkedRowKeys"
          :columns="columns"
          :data="filteredData"
          :loading="loading"
          :row-key="(row) => row.id"
          :max-height="showDetail ? 'calc(100vh - 280px)' : undefined"
          :row-props="(row) => ({
            onClick: () => openDrawer(row),
            style: { cursor: 'pointer' },
          })"
        />
        <!-- 删除分页功能：已移除 NPagination 组件，全部信息直接显示 -->
      </NCard>
    </div>

    <!-- 右侧详情 -->
    <div v-if="showDetail" class="detail-panel">
      <DevelopmentProfileDrawer
        :show="showDetail"
        :profile="selectedProfile"
        @update:show="(v: boolean) => { if (!v) closeDrawer() }"
        @refresh="getData"
      />
    </div>
  </div>
</template>

<style scoped lang="scss">
.development-profile-page {
  display: block;
  height: 100%;
}

.development-profile-page.with-detail {
  display: flex;
  gap: 12px;
  height: calc(100vh - 120px);
  overflow: hidden;
}

.list-panel {
  width: 100%;
  transition: width 0.2s ease;
  overflow-y: auto;
}

.with-detail .list-panel {
  width: 33.333%;
  flex-shrink: 0;
  height: 100%;
}

.detail-panel {
  width: 66.667%;
  flex-shrink: 0;
  height: 100%;
  overflow: hidden;
}

.name-link {
  color: #3b82f6;
  cursor: pointer;
  text-decoration: none;
  font-weight: 500;

  &:hover {
    text-decoration: underline;
  }

  &.active {
    color: #1d4ed8;
    font-weight: 600;
  }
}

.card-wrapper {
  :deep(.n-data-table-th) {
    background: #f9fafb;
  }
}

.center-switch {
  display: flex;
  align-items: center;
  gap: 8px;
  flex-wrap: wrap;
}
</style>
