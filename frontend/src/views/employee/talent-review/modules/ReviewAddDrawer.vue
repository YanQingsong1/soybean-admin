<script setup lang="ts">
import { ref, watch } from 'vue';
import {
  NDrawer,
  NDrawerContent,
  NInput,
  NButton,
  useMessage,
  NSpace,
  NSpin,
  NEmpty,
} from 'naive-ui';
import { request } from '@/service/request';
import { createReview } from '@/service/api/talent-workbench';

const props = defineProps<{ tab: string }>();
const show = defineModel<boolean>('show', { required: true });
const emit = defineEmits<{ (e: 'created'): void }>();
const message = useMessage();

// 搜索状态
const searchKeyword = ref('');
const searchResults = ref<any[]>([]);
const isSearching = ref(false);
const selectedEmployee = ref<any>(null);
const hasSearched = ref(false);

// 防抖定时器
let searchTimer: ReturnType<typeof setTimeout> | null = null;

// 判断是否包含中文
function hasChinese(str: string): boolean {
  return /[\u4e00-\u9fa5]/.test(str);
}

// 执行搜索
async function doSearch() {
  const keyword = searchKeyword.value.trim();
  if (!keyword) {
    searchResults.value = [];
    hasSearched.value = false;
    return;
  }

  isSearching.value = true;
  hasSearched.value = true;
  const isPinyin = !hasChinese(keyword);

  const params: any = { current: 1, size: 10 };
  if (isPinyin) {
    params.pinyin = keyword;
  } else {
    params.name = keyword;
  }

  try {
    const res = await request({
      url: '/employee',
      method: 'get',
      params,
    });
    const records = res.data && (res.data as any).records ? (res.data as any).records : [];
    searchResults.value = records;
  } catch (e) {
    message.error('搜索失败，请稍后重试');
    searchResults.value = [];
  } finally {
    isSearching.value = false;
  }
}

// 输入防抖（300ms）
watch(searchKeyword, () => {
  if (searchTimer) clearTimeout(searchTimer);
  searchTimer = setTimeout(() => {
    doSearch();
  }, 300);
});

// 手动点击搜索（立即执行）
function handleSearchClick() {
  if (searchTimer) clearTimeout(searchTimer);
  doSearch();
}

// 选中某个员工
function selectEmp(emp: any) {
  selectedEmployee.value = emp;
  searchResults.value = [];
  searchKeyword.value = '';
}

// 取消选中
function clearSelected() {
  selectedEmployee.value = null;
}

// 确认新增
async function handleCreate() {
  if (!selectedEmployee.value) {
    message.warning('请先搜索并选择一名员工');
    return;
  }
  try {
    await createReview({
      employeeId: selectedEmployee.value.employeeId,
      name: selectedEmployee.value.name,
      gender: selectedEmployee.value.gender,
      entryDate: selectedEmployee.value.entryDate,
      center: selectedEmployee.value.center,
      position: selectedEmployee.value.position,
      jobLevel: selectedEmployee.value.jobLevel,
      educationTag: selectedEmployee.value.educationTag,
      selectionTag: selectedEmployee.value.selectionTag,
      firstLine: selectedEmployee.value.firstLine,
      tabCategory: props.tab,
    });
    message.success('新增盘点记录成功');
    show.value = false;
    emit('created');
  } catch {
    message.error('新增盘点记录失败');
  }
}

// 关闭时重置所有状态
function handleClose() {
  show.value = false;
  setTimeout(() => {
    searchKeyword.value = '';
    searchResults.value = [];
    selectedEmployee.value = null;
    isSearching.value = false;
    hasSearched.value = false;
  }, 200);
}
</script>

<template>
  <NDrawer v-model:show="show" width="450" placement="right" @update:show="handleClose">
    <NDrawerContent title="新增盘点" closable>
      <div class="drawer-content">
        <!-- 搜索区域 -->
        <div class="search-section">
          <NSpace vertical>
            <NInput
              v-model:value="searchKeyword"
              placeholder="输入姓名或拼音搜索"
              clearable
              @keyup.enter="handleSearchClick"
              @clear="searchResults = []; selectedEmployee = null; hasSearched = false"
            >
              <template #suffix>
                <NButton text size="small" @click="handleSearchClick" :loading="isSearching">
                  搜索
                </NButton>
              </template>
            </NInput>
          </NSpace>
        </div>

        <!-- 搜索结果列表 -->
        <div class="search-results" v-if="hasSearched && !selectedEmployee">
          <NSpin :show="isSearching" size="small">
            <div v-if="searchResults.length > 0">
              <div
                v-for="emp in searchResults"
                :key="emp.employeeId"
                class="result-item"
                @click="selectEmp(emp)"
              >
                <div class="emp-name">{{ emp.name }}</div>
                <div class="emp-info">{{ emp.position }} · {{ emp.center }}</div>
              </div>
            </div>
            <NEmpty v-else description="未找到匹配员工" />
          </NSpin>
        </div>

        <!-- 已选员工信息 -->
        <div v-if="selectedEmployee" class="selected-section">
          <div class="section-title">已选员工</div>
          <div class="selected-card">
            <div class="info-row">
              <span class="label">工号</span>
              <span class="value">{{ selectedEmployee.employeeId }}</span>
            </div>
            <div class="info-row">
              <span class="label">姓名</span>
              <span class="value">{{ selectedEmployee.name }}</span>
            </div>
            <div class="info-row">
              <span class="label">性别</span>
              <span class="value">{{ selectedEmployee.gender }}</span>
            </div>
            <div class="info-row">
              <span class="label">入职日期</span>
              <span class="value">{{ selectedEmployee.entryDate?.slice(0, 10) || '-' }}</span>
            </div>
            <div class="info-row">
              <span class="label">中心</span>
              <span class="value">{{ selectedEmployee.center }}</span>
            </div>
            <div class="info-row">
              <span class="label">岗位</span>
              <span class="value">{{ selectedEmployee.position }}</span>
            </div>
            <div class="info-row">
              <span class="label">职级</span>
              <span class="value">{{ selectedEmployee.jobLevel || '-' }}</span>
            </div>
            <div class="info-row">
              <span class="label">学历标签</span>
              <span class="value">{{ selectedEmployee.educationTag || '-' }}</span>
            </div>
            <div class="info-row">
              <span class="label">选拔标签</span>
              <span class="value">{{ selectedEmployee.selectionTag || '-' }}</span>
            </div>
            <div class="info-row">
              <span class="label">一级条线</span>
              <span class="value">{{ selectedEmployee.firstLine || '-' }}</span>
            </div>
            <div class="info-row">
              <span class="label">岗位分类</span>
              <span class="value">{{ props.tab }}</span>
            </div>
          </div>
          <NSpace justify="end" class="mt-16px">
            <NButton size="small" @click="clearSelected">重新选择</NButton>
            <NButton type="primary" @click="handleCreate">确认新增</NButton>
          </NSpace>
        </div>

        <!-- 底部提示（未搜索且未选中时） -->
        <div v-if="!hasSearched && !selectedEmployee" class="empty-hint">
          <NEmpty description="请搜索要盘点的员工" />
        </div>
      </div>
    </NDrawerContent>
  </NDrawer>
</template>

<style scoped>
.drawer-content {
  padding: 8px 0;
}

.search-section {
  margin-bottom: 16px;
}

.result-item {
  padding: 10px 12px;
  border: 1px solid rgba(0, 0, 0, 0.06);
  border-radius: 12px;
  margin-bottom: 8px;
  cursor: pointer;
  transition: all 0.2s ease;
}

.result-item:hover {
  background-color: rgba(0, 113, 227, 0.06);
  border-color: #0071e3;
}

.emp-name {
  font-size: 14px;
  font-weight: 500;
  color: #1d1d1f;
}

.emp-info {
  font-size: 12px;
  color: #86868b;
  margin-top: 4px;
}

.selected-section {
  margin-top: 16px;
}

.section-title {
  font-size: 15px;
  font-weight: 600;
  margin-bottom: 12px;
  color: #1d1d1f;
}

.selected-card {
  background: rgba(242, 242, 247, 0.6);
  border: 1px solid rgba(0, 0, 0, 0.06);
  border-radius: 16px;
  padding: 12px;
}

.info-row {
  display: flex;
  justify-content: space-between;
  align-items: center;
  padding: 6px 0;
  border-bottom: 1px dashed rgba(0, 0, 0, 0.06);
  font-size: 13px;
}

.info-row:last-child {
  border-bottom: none;
}

.label {
  color: #86868b;
  font-weight: 500;
}

.value {
  color: #1d1d1f;
  font-weight: 500;
}

.mt-16px {
  margin-top: 16px;
}

.empty-hint {
  margin-top: 40px;
}

:global(html.dark) .emp-name,
:global(html.dark) .section-title,
:global(html.dark) .value {
  color: #fff;
}
:global(html.dark) .emp-info,
:global(html.dark) .label {
  color: rgba(255, 255, 255, 0.6);
}
:global(html.dark) .result-item {
  border-color: rgba(255, 255, 255, 0.08);
}
:global(html.dark) .result-item:hover {
  background-color: rgba(0, 113, 227, 0.15);
}
:global(html.dark) .selected-card {
  background: rgba(255, 255, 255, 0.05);
  border-color: rgba(255, 255, 255, 0.08);
}
:global(html.dark) .info-row {
  border-bottom-color: rgba(255, 255, 255, 0.08);
}
</style>
