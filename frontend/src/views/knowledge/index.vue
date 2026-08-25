<script setup lang="ts">
import { computed, h, onMounted, ref } from 'vue';
import {
  NButton,
  NDataTable,
  NInput,
  NModal,
  NSpace,
  useMessage,
  type DataTableColumns,
} from 'naive-ui';

import { addKnowledge, deleteKnowledge, getKnowledgeList } from '@/service/api/knowledge';

interface KnowledgeItem {
  id: number;
  content: string;
  createdAt: string;
  updatedAt?: string;
}

const message = useMessage();

const loading = ref(false);
const tableData = ref<KnowledgeItem[]>([]);
const total = ref(0);
const page = ref(1);
const pageSize = ref(10);
const searchText = ref('');
const showAddModal = ref(false);
const newContent = ref('');

function formatDateTime(value: string) {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return value;
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())} ${pad(date.getHours())}:${pad(date.getMinutes())}:${pad(date.getSeconds())}`;
}

async function handleDelete(id: number) {
  try {
    await deleteKnowledge(id);
    message.success('删除成功');
    loadData();
  } catch (e: any) {
    message.error('删除失败: ' + (e.message || '未知错误'));
  }
}

const columns: DataTableColumns<KnowledgeItem> = [
  { title: 'ID', key: 'id', width: 60 },
  { title: '知识内容', key: 'content', ellipsis: { tooltip: true } },
  {
    title: '创建时间',
    key: 'createdAt',
    width: 180,
    render: (row) => formatDateTime(row.createdAt)
  },
  {
    title: '操作',
    key: 'actions',
    width: 80,
    render: (row) =>
      h(
        NButton,
        {
          size: 'small',
          type: 'error',
          text: true,
          onClick: () => handleDelete(row.id)
        },
        { default: () => '删除' }
      )
  }
];

async function loadData() {
  loading.value = true;
  try {
    const res: any = await getKnowledgeList({
      page: page.value,
      pageSize: pageSize.value,
      search: searchText.value || undefined,
    });
    console.log('[knowledge] raw response:', res);

    // 兼容多种可能的响应结构
    let list: KnowledgeItem[] = [];
    let totalCount = 0;

    if (Array.isArray(res)) {
      list = res;
    } else if (res && Array.isArray(res.list)) {
      list = res.list;
      totalCount = res.total ?? 0;
    } else if (res?.data && Array.isArray(res.data.list)) {
      list = res.data.list;
      totalCount = res.data.total ?? 0;
    } else if (res?.data && Array.isArray(res.data)) {
      list = res.data;
    }

    console.log('[knowledge] parsed list:', list, 'total:', totalCount);

    tableData.value = list;
    total.value = totalCount;
  } catch (e: any) {
    console.error('[knowledge] loadData error:', e);
    message.error('加载失败: ' + (e.message || '未知错误'));
  } finally {
    loading.value = false;
  }
}

function handleSearch() {
  page.value = 1;
  loadData();
}

function handlePageChange(newPage: number) {
  page.value = newPage;
  loadData();
}

async function handleAdd() {
  const text = newContent.value.trim();
  if (!text) {
    message.warning('请输入知识内容');
    return;
  }
  try {
    await addKnowledge({ content: text });
    message.success('添加成功，向量化处理中');
    newContent.value = '';
    showAddModal.value = false;
    loadData();
  } catch (e: any) {
    message.error('添加失败: ' + (e.message || '未知错误'));
  }
}

const totalPages = computed(() => Math.max(1, Math.ceil(total.value / pageSize.value)));

onMounted(() => {
  loadData();
});
</script>

<template>
  <div class="h-full flex flex-col p-16px fade-in-up">
    <div class="flex justify-between items-center mb-16px">
      <h2 class="text-24px font-bold tracking-tight text-[#1d1d1f] dark:text-white">知识库管理</h2>
      <NButton type="primary" round @click="showAddModal = true">添加知识</NButton>
    </div>

    <NSpace class="mb-16px" align="center">
      <NInput
        v-model:value="searchText"
        placeholder="搜索知识内容..."
        clearable
        style="width: 300px"
        @keydown.enter="handleSearch"
      />
      <NButton @click="handleSearch">搜索</NButton>
    </NSpace>

    <div class="card-wrapper p-16px flex-1">
      <NDataTable
        :columns="columns"
        :data="tableData"
        :loading="loading"
        :row-key="(row: KnowledgeItem) => row.id"
        :bordered="false"
        :single-line="false"
        :pagination="false"
        :scroll-x="900"
      />
    </div>

    <div class="flex justify-end mt-16px">
      <NSpace>
        <NButton :disabled="page <= 1" @click="handlePageChange(page - 1)">上一页</NButton>
        <span class="text-sm self-center text-[#86868b]">
          第 {{ page }} / {{ totalPages }} 页 (共 {{ total }} 条)
        </span>
        <NButton
          :disabled="page >= totalPages"
          @click="handlePageChange(page + 1)"
        >
          下一页
        </NButton>
      </NSpace>
    </div>

    <NModal v-model:show="showAddModal" title="添加知识片段" preset="card" :style="{ width: '600px' }">
      <div>
        <p class="text-sm text-[#86868b] mb-2">
          输入知识内容，系统将自动向量化并存入知识库。
        </p>
        <NInput
          v-model:value="newContent"
          type="textarea"
          :autosize="{ minRows: 4, maxRows: 10 }"
          placeholder="输入知识文本..."
        />
      </div>
      <template #footer>
        <NSpace justify="end">
          <NButton @click="showAddModal = false">取消</NButton>
          <NButton type="primary" @click="handleAdd">确认添加</NButton>
        </NSpace>
      </template>
    </NModal>
  </div>
</template>
