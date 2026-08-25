<script setup lang="tsx">
import { computed, onMounted, ref, watch } from 'vue';
import { NButton, NEmpty, NPopconfirm, NSpin, NTag } from 'naive-ui';
import { enableStatusRecord } from '@/constants/business';
import {
  createCenter,
  createProvince,
  deleteCenter,
  deleteProvince,
  fetchGetCenterList,
  fetchGetProvinceList,
  updateCenter,
  updateProvince,
} from '@/service/api';
import { $t } from '@/locales';
import ProvinceOperateDrawer from './modules/province-operate-drawer.vue';
import CenterOperateDrawer from './modules/center-operate-drawer.vue';

defineOptions({ name: 'ProvinceManage' });

// ==================== 省区列表 ====================
const provinceList = ref<Api.Province.ProvinceRecord[]>([]);
const provinceLoading = ref(false);
const selectedProvinceId = ref<string | null>(null);
const selectedProvince = computed(() =>
  provinceList.value.find(p => p.id === selectedProvinceId.value) || null,
);

async function loadProvinceList() {
  provinceLoading.value = true;
  try {
    const { data, error } = await fetchGetProvinceList();
    if (error) return;
    provinceList.value = data || [];
    // 默认选中第一个
    if (provinceList.value.length > 0 && !selectedProvinceId.value) {
      selectedProvinceId.value = provinceList.value[0].id;
    }
  } finally {
    provinceLoading.value = false;
  }
}

function handleSelectProvince(id: string) {
  selectedProvinceId.value = id;
}

// ==================== 省区 CRUD ====================
const provinceDrawerVisible = ref(false);
const provinceOperateType = ref<NaiveUI.TableOperateType>('add');
const provinceEditingData = ref<Api.Province.ProvinceRecord | null>(null);

function handleAddProvince() {
  provinceOperateType.value = 'add';
  provinceEditingData.value = null;
  provinceDrawerVisible.value = true;
}

function handleEditProvince(row: Api.Province.ProvinceRecord) {
  provinceOperateType.value = 'edit';
  provinceEditingData.value = row;
  provinceDrawerVisible.value = true;
}

async function handleDeleteProvince(row: Api.Province.ProvinceRecord) {
  const { error } = await deleteProvince(row.id);
  if (error) return;
  window.$message?.success($t('common.deleteSuccess'));
  // 若删除的是当前选中省区，重置选中
  if (selectedProvinceId.value === row.id) {
    selectedProvinceId.value = null;
  }
  await loadProvinceList();
}

async function handleProvinceSubmitted() {
  await loadProvinceList();
}

// ==================== 中心列表 ====================
const centerList = ref<Api.Province.CenterRecord[]>([]);
const centerLoading = ref(false);

async function loadCenterList() {
  if (!selectedProvince.value) {
    centerList.value = [];
    return;
  }
  centerLoading.value = true;
  try {
    const { data, error } = await fetchGetCenterList(selectedProvince.value.code);
    if (error) return;
    centerList.value = data || [];
  } finally {
    centerLoading.value = false;
  }
}

watch(() => selectedProvinceId.value, () => {
  loadCenterList();
});

// ==================== 中心 CRUD ====================
const centerDrawerVisible = ref(false);
const centerOperateType = ref<NaiveUI.TableOperateType>('add');
const centerEditingData = ref<Api.Province.CenterRecord | null>(null);

function handleAddCenter() {
  if (!selectedProvince.value) {
    window.$message?.warning('请先选择省区');
    return;
  }
  centerOperateType.value = 'add';
  centerEditingData.value = null;
  centerDrawerVisible.value = true;
}

function handleEditCenter(row: Api.Province.CenterRecord) {
  centerOperateType.value = 'edit';
  centerEditingData.value = row;
  centerDrawerVisible.value = true;
}

async function handleDeleteCenter(row: Api.Province.CenterRecord) {
  const { error } = await deleteCenter(row.id);
  if (error) return;
  window.$message?.success($t('common.deleteSuccess'));
  await loadCenterList();
}

async function handleCenterSubmitted() {
  await loadCenterList();
}

// ==================== 中心表格列定义 ====================
const centerColumns = computed(() => [
  {
    key: 'index',
    title: $t('common.index'),
    align: 'center' as const,
    width: 64,
    render: (_row: Api.Province.CenterRecord, index: number) => index + 1,
  },
  {
    key: 'center',
    title: '中心名称',
    align: 'center' as const,
    minWidth: 120,
  },
  {
    key: 'centerCode',
    title: '中心编码',
    align: 'center' as const,
    minWidth: 120,
    render: (row: Api.Province.CenterRecord) => row.centerCode || '-',
  },
  {
    key: 'sortOrder',
    title: '排序',
    align: 'center' as const,
    width: 80,
  },
  {
    key: 'status',
    title: '状态',
    align: 'center' as const,
    width: 100,
    render: (row: Api.Province.CenterRecord) => {
      if (!row.status) return '-';
      const tagMap: Record<Api.Common.EnableStatus, NaiveUI.ThemeColor> = {
        ENABLED: 'success',
        DISABLED: 'warning',
      };
      const label = $t(enableStatusRecord[row.status]);
      return <NTag type={tagMap[row.status]}>{label}</NTag>;
    },
  },
  {
    key: 'operate',
    title: $t('common.operate'),
    align: 'center' as const,
    width: 160,
    render: (row: Api.Province.CenterRecord) => (
      <div class="flex-center gap-8px">
        <NButton type="primary" ghost size="small" onClick={() => handleEditCenter(row)}>
          {$t('common.edit')}
        </NButton>
        <NPopconfirm onPositiveClick={() => handleDeleteCenter(row)}>
          {{
            default: () => $t('common.confirmDelete'),
            trigger: () => (
              <NButton type="error" ghost size="small">
                {$t('common.delete')}
              </NButton>
            ),
          }}
        </NPopconfirm>
      </div>
    ),
  },
]);

onMounted(() => {
  loadProvinceList();
});
</script>

<template>
  <div class="min-h-500px flex-col-stretch gap-16px overflow-hidden lt-sm:overflow-auto">
    <NGrid cols="12" responsive="screen" x-gap="16" y-gap="16" class="sm:flex-1-hidden">
      <!-- 左侧：省区列表 -->
      <NGi span="12" m="4" class="flex-col-stretch">
        <NCard title="省区列表" :bordered="false" size="small" class="card-wrapper h-full">
          <template #header-extra>
            <NButton type="primary" size="small" @click="handleAddProvince">
              <template #icon>
                <icon-ic-round-plus />
              </template>
              新增省区
            </NButton>
          </template>
          <NSpin :show="provinceLoading">
            <div class="flex-col-stretch gap-8px max-h-600px overflow-auto">
              <div
                v-for="item in provinceList"
                :key="item.id"
                class="province-item"
                :class="{ 'province-item-active': selectedProvinceId === item.id }"
                @click="handleSelectProvince(item.id)"
              >
                <div class="flex-1-hidden">
                  <div class="flex items-center gap-8px">
                    <span class="font-medium">{{ item.name }}</span>
                    <NTag size="small" :type="item.status === 'DISABLED' ? 'warning' : 'success'">
                      {{ item.status === 'DISABLED' ? '禁用' : '启用' }}
                    </NTag>
                  </div>
                  <div class="text-12px opacity-60 mt-2px">
                    编码：{{ item.code }}
                  </div>
                </div>
                <div class="flex items-center gap-4px" @click.stop>
                  <NButton text type="primary" size="small" @click="handleEditProvince(item)">
                    编辑
                  </NButton>
                  <NPopconfirm @positive-click="handleDeleteProvince(item)">
                    <template #trigger>
                      <NButton text type="error" size="small">删除</NButton>
                    </template>
                    确认删除该省区及其下所有中心配置吗？
                  </NPopconfirm>
                </div>
              </div>
              <NEmpty v-if="!provinceLoading && provinceList.length === 0" description="暂无省区数据" class="py-24px" />
            </div>
          </NSpin>
        </NCard>
      </NGi>

      <!-- 右侧：中心列表 -->
      <NGi span="12" m="8" class="flex-col-stretch">
        <NCard
          :title="selectedProvince ? `中心配置 - ${selectedProvince.name}` : '中心配置'"
          :bordered="false"
          size="small"
          class="card-wrapper h-full"
        >
          <template #header-extra>
            <NSpace :size="8">
              <NButton size="small" :disabled="!selectedProvince" @click="loadCenterList">
                <template #icon>
                  <icon-mdi-refresh />
                </template>
                刷新
              </NButton>
              <NButton type="primary" size="small" :disabled="!selectedProvince" @click="handleAddCenter">
                <template #icon>
                  <icon-ic-round-plus />
                </template>
                新增中心
              </NButton>
            </NSpace>
          </template>
          <NDataTable
            :columns="centerColumns"
            :data="centerList"
            size="small"
            :flex-height="false"
            :scroll-x="700"
            :loading="centerLoading"
            :row-key="(row: Api.Province.CenterRecord) => row.id"
            class="h-full"
          />
          <NEmpty
            v-if="!centerLoading && !selectedProvince"
            description="请先在左侧选择省区"
            class="py-24px"
          />
        </NCard>
      </NGi>
    </NGrid>

    <ProvinceOperateDrawer
      v-model:visible="provinceDrawerVisible"
      :operate-type="provinceOperateType"
      :row-data="provinceEditingData"
      @submitted="handleProvinceSubmitted"
    />
    <CenterOperateDrawer
      v-model:visible="centerDrawerVisible"
      :operate-type="centerOperateType"
      :row-data="centerEditingData"
      :province="selectedProvince"
      @submitted="handleCenterSubmitted"
    />
  </div>
</template>

<style scoped>
.province-item {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  padding: 10px 12px;
  border: 1px solid var(--n-border-color, #e0e0e6);
  border-radius: 6px;
  cursor: pointer;
  transition: all 0.2s;
}
.province-item:hover {
  border-color: var(--n-color-primary, #2080f0);
  background-color: var(--n-color-hover, rgba(32, 128, 240, 0.06));
}
.province-item-active {
  border-color: var(--n-color-primary, #2080f0);
  background-color: var(--n-color-target, rgba(32, 128, 240, 0.1));
}
</style>
