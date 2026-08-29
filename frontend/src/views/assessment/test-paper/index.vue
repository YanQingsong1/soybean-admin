<script setup lang="tsx">
import { ref } from 'vue';
import {
  NButton,
  NCard,
  NDataTable,
  NForm,
  NFormItem,
  NInput,
  NInputNumber,
  NModal,
  NPagination,
  NPopconfirm,
  NSelect,
  NSpace,
  NTag,
  useMessage
} from 'naive-ui';
import type { DataTableColumns } from 'naive-ui';
import {
  createTestPaper,
  deleteTestPaper,
  distributeExam,
  fetchQuestionList,
  fetchTestPaperList,
  getTestPaperDetail,
  updateTestPaper
} from '@/service/api/assessment';

const message = useMessage();

const loading = ref(false);
const data = ref<Api.Assessment.TestPaper[]>([]);
const total = ref(0);
const current = ref(1);
const size = ref(10);

const searchParams = ref<Api.Assessment.PaperSearchParams>({
  current: 1,
  size: 10,
  name: undefined,
  status: undefined
});

async function getData() {
  loading.value = true;
  try {
    const res = await fetchTestPaperList({
      ...searchParams.value,
      current: current.value,
      size: size.value
    });
    data.value = (res.data as any)?.records ?? [];
    total.value = (res.data as any)?.total ?? 0;
  } finally {
    loading.value = false;
  }
}

function handleSearch() {
  current.value = 1;
  getData();
}
function handleReset() {
  searchParams.value = { current: 1, size: 10, name: undefined, status: undefined };
  current.value = 1;
  getData();
}
function handlePageChange(page: number) {
  current.value = page;
  getData();
}
function handlePageSizeChange(pageSize: number) {
  size.value = pageSize;
  current.value = 1;
  getData();
}
getData();

const statusOptions = [
  { label: '全部', value: '' },
  { label: '草稿', value: 'draft' },
  { label: '已发布', value: 'published' }
];
const statusTagType: Record<string, 'success' | 'warning' | 'default'> = {
  draft: 'warning',
  published: 'success'
};
const statusLabel: Record<string, string> = {
  draft: '草稿',
  published: '已发布'
};

const columns: DataTableColumns<Api.Assessment.TestPaper> = [
  { title: 'ID', key: 'id', width: 80, align: 'center' },
  { title: '试卷名', key: 'name', minWidth: 180 },
  { title: '总分', key: 'totalScore', width: 80, align: 'center' },
  { title: '时长(分钟)', key: 'duration', width: 100, align: 'center' },
  { title: '及格分', key: 'passScore', width: 90, align: 'center' },
  {
    title: '状态', key: 'status', width: 100, align: 'center',
    render: row => <NTag type={statusTagType[row.status] || 'default'}>{statusLabel[row.status] || row.status}</NTag>
  },
  {
    title: '题目数', key: 'questionCount', width: 90, align: 'center',
    render: row => row._count?.questions ?? 0
  },
  {
    title: '操作', key: 'operate', width: 320, align: 'center',
    render: row => (
      <div class="flex-center gap-8px">
        <NButton type="primary" ghost size="small" onClick={() => openEdit(row)}>编辑</NButton>
        <NButton type="info" ghost size="small" onClick={() => openCompose(row)}>组卷</NButton>
        <NButton type="warning" ghost size="small" disabled={row.status !== 'published'} onClick={() => openDistribute(row)}>下发</NButton>
        <NPopconfirm onPositiveClick={() => handleDelete(row.id)}>
          {{
            default: () => '确认删除该试卷？',
            trigger: () => <NButton type="error" ghost size="small">删除</NButton>
          }}
        </NPopconfirm>
      </div>
    )
  }
];

// 新增/编辑弹窗
const editVisible = ref(false);
const isEdit = ref(false);
const editingId = ref<number | null>(null);
const editForm = ref<{ name: string; description: string; duration: number; passScore: number; status: string }>({
  name: '',
  description: '',
  duration: 60,
  passScore: 60,
  status: 'draft'
});

function openAdd() {
  isEdit.value = false;
  editingId.value = null;
  editForm.value = { name: '', description: '', duration: 60, passScore: 60, status: 'draft' };
  editVisible.value = true;
}
function openEdit(row: Api.Assessment.TestPaper) {
  isEdit.value = true;
  editingId.value = row.id;
  editForm.value = {
    name: row.name,
    description: row.description || '',
    duration: row.duration,
    passScore: row.passScore,
    status: row.status
  };
  editVisible.value = true;
}

async function handleEditSubmit() {
  if (!editForm.value.name.trim()) {
    message.error('请填写试卷名');
    return;
  }
  if (isEdit.value && editingId.value !== null) {
    // 编辑基本信息: 不传 questions, 后端保留原有题目关联
    const res = await updateTestPaper(editingId.value, {
      name: editForm.value.name,
      description: editForm.value.description,
      duration: editForm.value.duration,
      passScore: editForm.value.passScore,
      status: editForm.value.status
    });
    if (res.error) return;
    message.success('更新成功');
  } else {
    // 新增试卷: 只建草稿, 题目后续通过"组卷"按钮添加
    const res = await createTestPaper({
      name: editForm.value.name,
      description: editForm.value.description,
      duration: editForm.value.duration,
      passScore: editForm.value.passScore
    });
    if (res.error) return;
    message.success('新增成功');
  }
  editVisible.value = false;
  getData();
}

async function handleDelete(id: number) {
  const res = await deleteTestPaper(id);
  if (res.error) return;
  message.success('删除成功');
  getData();
}

// 组卷弹窗
const composeVisible = ref(false);
const composePaperId = ref<number | null>(null);
const composePaper = ref<Api.Assessment.PaperDetail | null>(null);
const composeQuestions = ref<Api.Assessment.PaperQuestionItem[]>([]);
const composeLoading = ref(false);

const questionSearchType = ref<string | null>(null);
const questionSearchKeyword = ref<string>('');
const questionOptions = ref<{ label: string; value: number }[]>([]);
const selectedQuestionIds = ref<number[]>([]);

async function openCompose(row: Api.Assessment.TestPaper) {
  composePaperId.value = row.id;
  composeVisible.value = true;
  composeLoading.value = true;
  try {
    const res = await getTestPaperDetail(row.id);
    const detail = (res.data as any) as Api.Assessment.PaperDetail;
    composePaper.value = detail;
    composeQuestions.value = (detail.questions || []).map(q => ({ questionId: q.questionId, score: q.score }));
  } finally {
    composeLoading.value = false;
  }
}

async function searchQuestions() {
  const res = await fetchQuestionList({
    current: 1,
    size: 50,
    type: questionSearchType.value || undefined,
    keyword: questionSearchKeyword.value || undefined
  });
  const records: Api.Assessment.Question[] = (res.data as any)?.records ?? [];
  questionOptions.value = records.map(q => ({
    label: `[${q.id}] ${q.type} - ${q.content.slice(0, 30)}`,
    value: q.id
  }));
}

async function addSelectedQuestions() {
  if (!selectedQuestionIds.value.length) {
    message.warning('请先选择题目');
    return;
  }
  const exist = new Set(composeQuestions.value.map(q => q.questionId));
  for (const qid of selectedQuestionIds.value) {
    if (!exist.has(qid)) {
      composeQuestions.value.push({ questionId: qid, score: 1 });
    }
  }
  selectedQuestionIds.value = [];
  message.success('已加入');
}

function removeComposeQuestion(questionId: number) {
  composeQuestions.value = composeQuestions.value.filter(q => q.questionId !== questionId);
}

async function saveCompose() {
  if (composePaperId.value === null || !composePaper.value) return;
  const res = await updateTestPaper(composePaperId.value, {
    name: composePaper.value.name,
    description: composePaper.value.description || '',
    duration: composePaper.value.duration,
    passScore: composePaper.value.passScore,
    questions: composeQuestions.value.map(q => ({ questionId: q.questionId, score: q.score })),
    status: composePaper.value.status
  });
  if (res.error) return;
  message.success('组卷保存成功');
  composeVisible.value = false;
  getData();
}

const typeLabel: Record<string, string> = {
  mcq: '单选',
  multi: '多选',
  truefalse: '判断',
  fill: '填空',
  matching: '匹配'
};

// 下发弹窗(开放链接, 多人可用)
const distributeVisible = ref(false);
const distributeLoading = ref(false);
const distributePaperId = ref<number | null>(null);
const distributePaperName = ref('');
const distributeForm = ref<{ nodeType: 'rotation_exam' | 'fixation_exam' }>({ nodeType: 'rotation_exam' });
const distributeLink = ref('');
const distributeNodeTypeOptions = [
  { label: '轮岗考试', value: 'rotation_exam' },
  { label: '定岗考试', value: 'fixation_exam' }
];

function openDistribute(row: Api.Assessment.TestPaper) {
  distributePaperId.value = row.id;
  distributePaperName.value = row.name;
  distributeForm.value = { nodeType: 'rotation_exam' };
  distributeLink.value = '';
  distributeVisible.value = true;
}

async function handleDistribute() {
  if (distributePaperId.value === null) return;
  distributeLoading.value = true;
  const res = await distributeExam({
    testPaperId: distributePaperId.value,
    nodeType: distributeForm.value.nodeType
  });
  distributeLoading.value = false;
  if (res.error) return;
  const data = (res.data as any) as Api.Assessment.DistributeExamResult;
  if (data?.ok === false) {
    message.error(data.message || '下发失败');
    return;
  }
  if (data?.token) {
    distributeLink.value = `${location.origin}/exam/distribute?token=${data.token}`;
    message.success('考试已下发，请复制考试链接分发给考生');
  }
}

async function copyDistributeLink() {
  if (!distributeLink.value) return;
  try {
    await navigator.clipboard.writeText(distributeLink.value);
    message.success('已复制到剪贴板');
  } catch {
    message.error('复制失败，请手动复制');
  }
}

</script>

<template>
  <div class="p-16px fade-in-up">
    <NCard :bordered="false" size="small" class="card-wrapper">
      <NSpace>
        <NInput v-model:value="searchParams.name" placeholder="试卷名" clearable size="small" style="width: 200px" />
        <NSelect v-model:value="searchParams.status" :options="statusOptions" placeholder="状态" clearable size="small" style="width: 140px" />
        <NButton type="primary" size="small" @click="handleSearch">查询</NButton>
        <NButton size="small" @click="handleReset">重置</NButton>
        <NButton type="primary" size="small" @click="openAdd">新增试卷</NButton>
      </NSpace>
    </NCard>

    <NCard :bordered="false" size="small" class="card-wrapper mt-16px">
      <NDataTable :columns="columns" :data="data" :loading="loading" size="small" :row-key="row => row.id" remote />
      <div class="flex justify-end mt-16px">
        <NPagination v-model:page="current" v-model:page-size="size" :item-count="total" :page-sizes="[10, 20, 30, 50]" show-size-picker @update:page="handlePageChange" @update:page-size="handlePageSizeChange" />
      </div>
    </NCard>

    <NModal v-model:show="editVisible" :title="isEdit ? '编辑试卷' : '新增试卷'" preset="card" style="width: 600px">
      <NForm label-placement="left" :label-width="80">
        <NFormItem label="名称">
          <NInput v-model:value="editForm.name" placeholder="请输入试卷名" />
        </NFormItem>
        <NFormItem label="说明">
          <NInput v-model:value="editForm.description" type="textarea" :autosize="{ minRows: 2 }" placeholder="请输入说明" />
        </NFormItem>
        <NFormItem label="时长(分)">
          <NInputNumber v-model:value="editForm.duration" :min="1" />
        </NFormItem>
        <NFormItem label="及格分">
          <NInputNumber v-model:value="editForm.passScore" :min="0" />
        </NFormItem>
        <NFormItem label="状态">
          <NSelect v-model:value="editForm.status" :options="statusOptions.filter(o => o.value)" />
        </NFormItem>
      </NForm>
      <template #footer>
        <NSpace justify="end">
          <NButton @click="editVisible = false">取消</NButton>
          <NButton type="primary" @click="handleEditSubmit">保存</NButton>
        </NSpace>
      </template>
    </NModal>

    <NModal v-model:show="composeVisible" title="组卷" preset="card" style="width: 900px">
      <div :class="composeLoading ? 'flex-center py-24px' : ''">
        <template v-if="!composeLoading && composePaper">
          <NCard title="试卷题目" size="small" class="mb-16px">
            <div v-if="!composeQuestions.length" class="text-gray-400">暂无题目，请从下方添加</div>
            <div v-for="item in composeQuestions" :key="item.questionId" class="flex items-center justify-between py-4px">
              <span>题目ID: {{ item.questionId }}</span>
              <NSpace>
                <span>分值:</span>
                <NInputNumber v-model:value="item.score" :min="0" size="small" style="width: 100px" />
                <NButton type="error" ghost size="small" @click="removeComposeQuestion(item.questionId)">删除</NButton>
              </NSpace>
            </div>
          </NCard>
          <NCard title="添加题目" size="small">
            <NSpace align="center">
              <NSelect
                v-model:value="questionSearchType"
                :options="[
                  { label: '全部', value: '' },
                  { label: '单选', value: 'mcq' },
                  { label: '多选', value: 'multi' },
                  { label: '判断', value: 'truefalse' },
                  { label: '填空', value: 'fill' },
                  { label: '匹配', value: 'matching' }
                ]"
                placeholder="题型"
                size="small"
                style="width: 140px"
              />
              <NInput v-model:value="questionSearchKeyword" placeholder="题干关键词" size="small" style="width: 200px" />
              <NButton size="small" @click="searchQuestions">搜索题库</NButton>
            </NSpace>
            <NSelect
              v-model:value="selectedQuestionIds"
              multiple
              filterable
              :options="questionOptions"
              placeholder="选择题目（可多选）"
              size="small"
              class="mt-8px"
            />
            <div class="mt-8px">
              <NButton type="primary" size="small" @click="addSelectedQuestions">加入试卷</NButton>
            </div>
          </NCard>
        </template>
      </div>
      <template #footer>
        <NSpace justify="end">
          <NButton @click="composeVisible = false">取消</NButton>
          <NButton type="primary" @click="saveCompose">保存组卷</NButton>
        </NSpace>
      </template>
    </NModal>

    <NModal v-model:show="distributeVisible" title="下发考试" preset="card" style="width: 560px">
      <NForm label-placement="left" :label-width="100">
        <NFormItem label="试卷">
          <span>{{ distributePaperName }}</span>
        </NFormItem>
        <NFormItem label="节点类型">
          <NSelect v-model:value="distributeForm.nodeType" :options="distributeNodeTypeOptions" />
        </NFormItem>
      </NForm>
      <div v-if="distributeLink" class="mt-8px">
        <div class="mb-4px">考试链接已生成（多人可用，考生填写姓名工号后答题）：</div>
        <NInput :value="distributeLink" readonly type="textarea" :autosize="{ minRows: 2 }" />
        <div class="mt-8px">
          <NButton type="primary" size="small" @click="copyDistributeLink">复制链接</NButton>
        </div>
      </div>
      <template #footer>
        <NSpace justify="end">
          <NButton @click="distributeVisible = false">关闭</NButton>
          <NButton type="primary" :loading="distributeLoading" :disabled="!!distributeLink" @click="handleDistribute">下发</NButton>
        </NSpace>
      </template>
    </NModal>
  </div>
</template>
