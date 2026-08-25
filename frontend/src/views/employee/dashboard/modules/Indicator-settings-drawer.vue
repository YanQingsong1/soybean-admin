<template>
  <NDrawer v-model:show="show" width="620" placement="right" class="settings-drawer">
    <NDrawerContent title="全局指标设置" closable>
      <!-- 时间段选择区域 -->
      <div class="period-selector">
        <NSpace align="center">
          <NSelect
            :value="periodType"
            :options="[
              { label: '月度', value: 'month' },
              { label: '季度', value: 'quarter' },
            ]"
            size="small"
            style="width: 100px"
            @update:value="switchPeriodType"
          />
          <NSelect
            v-model:value="currentPeriod"
            :options="periodOptions"
            size="small"
            style="width: 160px"
          />
        </NSpace>
      </div>

      <!-- 导入导出区域 -->
      <div class="import-area">
        <NSpace>
          <NButton size="small" @click="downloadTemplate">下载模板</NButton>
          <NButton size="small" @click="handleImport">导入Excel</NButton>
        </NSpace>
        <input
          ref="fileInputRef"
          type="file"
          accept=".xlsx,.xls"
          style="display: none"
          @change="onFileSelected"
        />
      </div>

      <!-- 指标折叠面板 -->
      <NCollapse arrow-placement="right" class="settings-collapse">
        <!-- 省区指标组（center = null） -->
        <NCollapseItem title="📌 省区指标" name="province">
          <div class="setting-group">
            <div class="group-title">主管本科指标</div>
            <div class="setting-pair">
              <NFormItem label="所有 - 目标值" size="small">
                <NInputNumber
                  :value="getValue('province_supervisor_ug_all', currentPeriod, null).target"
                  :min="0"
                  @update:value="(v) => setValue('province_supervisor_ug_all', currentPeriod, null, 'target', v)"
                />
              </NFormItem>
              <NFormItem label="所有 - 基础值" size="small">
                <NInputNumber
                  :value="getValue('province_supervisor_ug_all', currentPeriod, null).basic"
                  :min="0"
                  @update:value="(v) => setValue('province_supervisor_ug_all', currentPeriod, null, 'basic', v)"
                />
              </NFormItem>
            </div>
            <div class="setting-pair">
              <NFormItem label="网管 - 目标值" size="small">
                <NInputNumber
                  :value="getValue('province_supervisor_ug_network', currentPeriod, null).target"
                  :min="0"
                  @update:value="(v) => setValue('province_supervisor_ug_network', currentPeriod, null, 'target', v)"
                />
              </NFormItem>
              <NFormItem label="网管 - 基础值" size="small">
                <NInputNumber
                  :value="getValue('province_supervisor_ug_network', currentPeriod, null).basic"
                  :min="0"
                  @update:value="(v) => setValue('province_supervisor_ug_network', currentPeriod, null, 'basic', v)"
                />
              </NFormItem>
            </div>
            <div class="setting-pair">
              <NFormItem label="营运 - 目标值" size="small">
                <NInputNumber
                  :value="getValue('province_supervisor_ug_operation', currentPeriod, null).target"
                  :min="0"
                  @update:value="(v) => setValue('province_supervisor_ug_operation', currentPeriod, null, 'target', v)"
                />
              </NFormItem>
              <NFormItem label="营运 - 基础值" size="small">
                <NInputNumber
                  :value="getValue('province_supervisor_ug_operation', currentPeriod, null).basic"
                  :min="0"
                  @update:value="(v) => setValue('province_supervisor_ug_operation', currentPeriod, null, 'basic', v)"
                />
              </NFormItem>
            </div>

            <div class="group-title mt-4">四化人才指标</div>
            <div class="setting-pair">
              <NFormItem label="所有 - 目标值" size="small">
                <NInputNumber
                  :value="getValue('province_four_modern_all', currentPeriod, null).target"
                  :min="0"
                  @update:value="(v) => setValue('province_four_modern_all', currentPeriod, null, 'target', v)"
                />
              </NFormItem>
              <NFormItem label="所有 - 基础值" size="small">
                <NInputNumber
                  :value="getValue('province_four_modern_all', currentPeriod, null).basic"
                  :min="0"
                  @update:value="(v) => setValue('province_four_modern_all', currentPeriod, null, 'basic', v)"
                />
              </NFormItem>
            </div>
            <div class="setting-pair">
              <NFormItem label="网管 - 目标值" size="small">
                <NInputNumber
                  :value="getValue('province_four_modern_network', currentPeriod, null).target"
                  :min="0"
                  @update:value="(v) => setValue('province_four_modern_network', currentPeriod, null, 'target', v)"
                />
              </NFormItem>
              <NFormItem label="网管 - 基础值" size="small">
                <NInputNumber
                  :value="getValue('province_four_modern_network', currentPeriod, null).basic"
                  :min="0"
                  @update:value="(v) => setValue('province_four_modern_network', currentPeriod, null, 'basic', v)"
                />
              </NFormItem>
            </div>
            <div class="setting-pair">
              <NFormItem label="营运 - 目标值" size="small">
                <NInputNumber
                  :value="getValue('province_four_modern_operation', currentPeriod, null).target"
                  :min="0"
                  @update:value="(v) => setValue('province_four_modern_operation', currentPeriod, null, 'target', v)"
                />
              </NFormItem>
              <NFormItem label="营运 - 基础值" size="small">
                <NInputNumber
                  :value="getValue('province_four_modern_operation', currentPeriod, null).basic"
                  :min="0"
                  @update:value="(v) => setValue('province_four_modern_operation', currentPeriod, null, 'basic', v)"
                />
              </NFormItem>
            </div>

            <div class="group-title mt-4">组长大专占比</div>
            <div class="setting-pair">
              <NFormItem label="目标值" size="small">
                <NInputNumber
                  :value="getValue('province_team_leader_college', currentPeriod, null).target"
                  :min="0"
                  @update:value="(v) => setValue('province_team_leader_college', currentPeriod, null, 'target', v)"
                />
              </NFormItem>
              <NFormItem label="基础值" size="small">
                <NInputNumber
                  :value="getValue('province_team_leader_college', currentPeriod, null).basic"
                  :min="0"
                  @update:value="(v) => setValue('province_team_leader_college', currentPeriod, null, 'basic', v)"
                />
              </NFormItem>
            </div>

            <div class="group-title mt-4">后备队</div>
            <div class="setting-pair">
              <NFormItem label="目标值" size="small">
                <NInputNumber
                  :value="getValue('province_reserve_team', currentPeriod, null).target"
                  :min="0"
                  @update:value="(v) => setValue('province_reserve_team', currentPeriod, null, 'target', v)"
                />
              </NFormItem>
              <NFormItem label="基础值" size="small">
                <NInputNumber
                  :value="getValue('province_reserve_team', currentPeriod, null).basic"
                  :min="0"
                  @update:value="(v) => setValue('province_reserve_team', currentPeriod, null, 'basic', v)"
                />
              </NFormItem>
            </div>
          </div>
        </NCollapseItem>

        <!-- 中心指标组（支持多中心） -->
        <NCollapseItem title="🏢 中心指标" name="center">
          <div class="setting-group">
            <!-- 中心指标选择器（仅中心指标组使用） -->
          <div class="center-selector">
            <NSelect
              v-model:value="currentCenter"
              :options="centerList"
              size="small"
              style="width: 160px"
              placeholder="选择中心"
            />
          </div>
            <div class="group-title">主管本科占比</div>
            <div class="setting-pair">
              <NFormItem label="目标值" size="small">
                <NInputNumber
                  :value="getValue('center_supervisor_ug', currentPeriod, currentCenter).target"
                  :min="0"
                  @update:value="(v) => setValue('center_supervisor_ug', currentPeriod, currentCenter, 'target', v)"
                />
              </NFormItem>
              <NFormItem label="基础值" size="small">
                <NInputNumber
                  :value="getValue('center_supervisor_ug', currentPeriod, currentCenter).basic"
                  :min="0"
                  @update:value="(v) => setValue('center_supervisor_ug', currentPeriod, currentCenter, 'basic', v)"
                />
              </NFormItem>
            </div>

            <div class="group-title mt-4">组长大专占比</div>
            <div class="setting-pair">
              <NFormItem label="目标值" size="small">
                <NInputNumber
                  :value="getValue('center_team_leader_college', currentPeriod, currentCenter).target"
                  :min="0"
                  @update:value="(v) => setValue('center_team_leader_college', currentPeriod, currentCenter, 'target', v)"
                />
              </NFormItem>
              <NFormItem label="基础值" size="small">
                <NInputNumber
                  :value="getValue('center_team_leader_college', currentPeriod, currentCenter).basic"
                  :min="0"
                  @update:value="(v) => setValue('center_team_leader_college', currentPeriod, currentCenter, 'basic', v)"
                />
              </NFormItem>
            </div>

            <div class="group-title mt-4">四化人次</div>
            <div class="setting-pair">
              <NFormItem label="目标值" size="small">
                <NInputNumber
                  :value="getValue('center_four_modern', currentPeriod, currentCenter).target"
                  :min="0"
                  @update:value="(v) => setValue('center_four_modern', currentPeriod, currentCenter, 'target', v)"
                />
              </NFormItem>
              <NFormItem label="基础值" size="small">
                <NInputNumber
                  :value="getValue('center_four_modern', currentPeriod, currentCenter).basic"
                  :min="0"
                  @update:value="(v) => setValue('center_four_modern', currentPeriod, currentCenter, 'basic', v)"
                />
              </NFormItem>
            </div>

            <div class="group-title mt-4">后备队</div>
            <div class="setting-pair">
              <NFormItem label="目标值" size="small">
                <NInputNumber
                  :value="getValue('center_reserve_team', currentPeriod, currentCenter).target"
                  :min="0"
                  @update:value="(v) => setValue('center_reserve_team', currentPeriod, currentCenter, 'target', v)"
                />
              </NFormItem>
              <NFormItem label="基础值" size="small">
                <NInputNumber
                  :value="getValue('center_reserve_team', currentPeriod, currentCenter).basic"
                  :min="0"
                  @update:value="(v) => setValue('center_reserve_team', currentPeriod, currentCenter, 'basic', v)"
                />
              </NFormItem>
            </div>
          </div>
        </NCollapseItem>
      </NCollapse>

      <template #footer>
        <div class="drawer-footer">
          <NButton @click="show = false">取消</NButton>
          <NButton type="primary" @click="saveAll">保存当前{{ periodType === 'month' ? '月' : '季度' }}</NButton>
        </div>
      </template>
    </NDrawerContent>
  </NDrawer>
</template>

<script setup lang="ts">
import { ref, onMounted, computed } from 'vue';
import {
  NDrawer,
  NDrawerContent,
  NForm,
  NFormItem,
  NInputNumber,
  NButton,
  useMessage,
  NCollapse,
  NCollapseItem,
  NSelect,
  NSpace,
} from 'naive-ui';
import { fetchAllSettings, saveIndicatorSettings } from '@/service/api/dashboard1';
import { request } from '@/service/request';

const show = defineModel<boolean>('show', { required: true });
const message = useMessage();
const fileInputRef = ref<HTMLInputElement>();

// ---------- 中心列表 ----------
const centerList = [
  { label: '郑州', value: '郑州' },
  { label: '漯河', value: '漯河' },
  { label: '新乡', value: '新乡' },
  { label: '商丘', value: '商丘' },
];
const currentCenter = ref('郑州'); // 默认选中郑州

// ---------- 时间段相关 ----------
const year = new Date().getFullYear();
const months = Array.from({ length: 12 }, (_, i) => ({
  label: `${year}年${i + 1}月`,
  value: `${year}-${String(i + 1).padStart(2, '0')}`,
}));
const quarters = ['Q1', 'Q2', 'Q3', 'Q4'].map(q => ({
  label: `${year}年${q}`,
  value: `${year}-${q}`,
}));

const periodType = ref<'month' | 'quarter'>('month');
const periodOptions = computed(() => periodType.value === 'month' ? months : quarters);
const currentPeriod = ref(periodOptions.value[0]?.value || `${year}-01`);

function switchPeriodType(type: 'month' | 'quarter') {
  periodType.value = type;
  currentPeriod.value = periodOptions.value[0]?.value || '';
}

// ---------- 指标 Key 分组 ----------
const provinceKeys = [
  'province_supervisor_ug_all',
  'province_supervisor_ug_network',
  'province_supervisor_ug_operation',
  'province_four_modern_all',
  'province_four_modern_network',
  'province_four_modern_operation',
  'province_team_leader_college',
  'province_reserve_team',
];

const centerKeys = [
  'center_supervisor_ug',
  'center_team_leader_college',
  'center_four_modern',
  'center_reserve_team',
];

// ---------- 缓存结构：settingsCache[key][period][center] = { target, basic } ----------
const settingsCache = ref<Record<string, Record<string, Record<string, { target: number; basic: number }>>>>({});

function getValue(key: string, period: string, center: string | null) {
  const centerKey = center || 'null';
  return settingsCache.value[key]?.[period]?.[centerKey] || { target: 0, basic: 0 };
}

function setValue(key: string, period: string, center: string | null, field: 'target' | 'basic', value: number | null) {
  const centerKey = center || 'null';
  if (!settingsCache.value[key]) settingsCache.value[key] = {};
  if (!settingsCache.value[key][period]) settingsCache.value[key][period] = {};
  if (!settingsCache.value[key][period][centerKey]) {
    settingsCache.value[key][period][centerKey] = { target: 0, basic: 0 };
  }
  settingsCache.value[key][period][centerKey][field] = value ?? 0;
}

// ---------- 加载所有设置 ----------
async function loadSettings() {
  const res = await fetchAllSettings();
  const list = (res.data as any) || [];
  const map: typeof settingsCache.value = {};
  for (const item of list) {
    const { key, period, center, target, basic } = item;
    const centerKey = center || 'null';
    if (!map[key]) map[key] = {};
    if (!map[key][period]) map[key][period] = {};
    map[key][period][centerKey] = { target, basic };
  }
  settingsCache.value = map;
}

// ---------- 保存所有指标（修复版：每个 key 一次性提交所有中心的记录） ----------
async function saveAll() {
  // 构建每个 key 的 settings 数组
  const keySettingsMap: Record<string, { period: string; center?: string | null; target: number; basic: number }[]> = {};

  // 省区指标（center = null）
  for (const key of provinceKeys) {
    const val = getValue(key, currentPeriod.value, null);
    keySettingsMap[key] = [{ period: currentPeriod.value, center: null, target: val.target, basic: val.basic }];
  }

  // 中心指标（遍历所有中心）
  for (const key of centerKeys) {
    const settings = [];
    for (const center of centerList) {
      const val = getValue(key, currentPeriod.value, center.value);
      settings.push({ period: currentPeriod.value, center: center.value, target: val.target, basic: val.basic });
    }
    keySettingsMap[key] = settings;
  }

  // 保存每个 key 的所有设置
  for (const [key, settings] of Object.entries(keySettingsMap)) {
    await saveIndicatorSettings(key, settings);
  }

  message.success(`成功保存所有指标设置（${currentPeriod.value}）`);
  show.value = false;
}

// ---------- 导入 Excel（修复版：兼容不同响应结构） ----------
async function onFileSelected(event: Event) {
  const file = (event.target as HTMLInputElement).files?.[0];
  if (!file) return;

  const formData = new FormData();
  formData.append('file', file);

  try {
    const res = await request({
      url: '/indicator-settings/import',
      method: 'post',
      data: formData,
    });

    // 兼容不同响应结构：优先取 res.data.data，其次取 res.data
    let result = null;
    if (res.data && typeof res.data === 'object') {
      if (res.data.data && (res.data.data.success !== undefined || res.data.data.errors !== undefined)) {
        result = res.data.data;
      } else if (res.data.success !== undefined) {
        result = res.data;
      } else {
        result = res.data;
      }
    }

    if (!result || result.success === undefined) {
      message.error('导入失败：未获取到有效结果');
      return;
    }

    message.success(`成功导入 ${result.success} 条记录`);
    if (result.errors && result.errors.length > 0) {
      message.warning(`部分导入失败: ${result.errors.join('；')}`);
    }
    await loadSettings(); // 刷新数据
  } catch (err: any) {
    message.error('导入失败: ' + (err.message || '未知错误'));
  } finally {
    if (fileInputRef.value) fileInputRef.value.value = '';
  }
}

function handleImport() {
  fileInputRef.value?.click();
}

// 下载模板
function downloadTemplate() {
  request({
    url: '/indicator-settings/template/download',
    method: 'get',
    responseType: 'blob',
  }).then((res) => {
    const blob = res.data;
    if (!blob) {
      message.error('下载失败：未获取到文件内容');
      return;
    }
    const url = window.URL.createObjectURL(new Blob([blob]));
    const link = document.createElement('a');
    link.href = url;
    link.download = 'indicator_template.xlsx';
    link.click();
    window.URL.revokeObjectURL(url);
  }).catch(() => {
    message.error('下载模板失败，请稍后重试');
  });
}

onMounted(loadSettings);
</script>

<style scoped>
.settings-drawer :deep(.n-drawer-content) {
  padding: 0;
}

.settings-collapse {
  margin-top: 8px;
}

.setting-group {
  padding: 8px 4px;
}

.group-title {
  font-weight: 600;
  font-size: 14px;
  color: #1d1d1f;
  margin: 12px 0 8px 0;
  padding-bottom: 4px;
  border-bottom: 1px dashed rgba(0, 0, 0, 0.08);
}

.mt-4 {
  margin-top: 16px;
}

.setting-pair {
  display: flex;
  gap: 16px;
  margin-bottom: 16px;
  flex-wrap: wrap;
}

.setting-pair :deep(.n-form-item) {
  flex: 1;
  min-width: 140px;
  margin-bottom: 0;
}

.drawer-footer {
  display: flex;
  justify-content: flex-end;
  gap: 12px;
  padding: 12px 0;
}

.period-selector {
  padding: 8px 16px;
  background: rgba(242, 242, 247, 0.6);
  border-bottom: 1px solid rgba(0, 0, 0, 0.06);
}

.import-area {
  padding: 12px 16px;
  background: rgba(242, 242, 247, 0.6);
  border-bottom: 1px solid rgba(0, 0, 0, 0.06);
}

.center-selector {
  padding: 12px 16px;
  background: rgba(242, 242, 247, 0.6);
  border-bottom: 1px solid rgba(0, 0, 0, 0.06);
}

:global(html.dark) .group-title {
  color: #fff;
  border-bottom-color: rgba(255, 255, 255, 0.1);
}
:global(html.dark) .period-selector,
:global(html.dark) .import-area,
:global(html.dark) .center-selector {
  background: rgba(255, 255, 255, 0.05);
  border-bottom-color: rgba(255, 255, 255, 0.08);
}
</style>
