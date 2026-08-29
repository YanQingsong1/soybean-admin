<script setup lang="tsx">
import { ref } from 'vue';
import {
  NButton,
  NCard,
  NDataTable,
  NDescriptions,
  NDescriptionsItem,
  NDrawer,
  NDrawerContent,
  NForm,
  NFormItem,
  NInput,
  NInputNumber,
  NModal,
  NPagination,
  NSpace,
  NTag,
  useMessage
} from 'naive-ui';
import type { DataTableColumns } from 'naive-ui';
import { createExamRecord, fetchExamRecords, getExamResult } from '@/service/api/assessment';

const message = useMessage();

const loading = ref(false);
const data = ref<Api.Assessment.ExamRecord[]>([]);
const total = ref(0);
const current = ref(1);
const size = ref(10);

const searchParams = ref<Api.Assessment.ExamRecordSearchParams>({
  current: 1,
  size: 10,
  testPaperId: undefined,
  studentUserId: undefined,
  profileNodeId: undefined
});

async function getData() {
  loading.value = true;
  try {
    const res = await fetchExamRecords({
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
  searchParams.value = { current: 1, size: 10, testPaperId: undefined, studentUserId: undefined, profileNodeId: undefined };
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

const columns: DataTableColumns<Api.Assessment.ExamRecord> = [
  { title: 'ID', key: 'id', width: 80, align: 'center' },
  { title: '试卷名', key: 'testPaperName', width: 180, render: row => row.testPaper?.name ?? '-' },
  { title: '学员', key: 'studentName', width: 120, align: 'center', render: row => `${row.studentName || ''}(${row.studentUserId || ''})` },
  { title: '得分', key: 'score', width: 80, align: 'center' },
  { title: '总分', key: 'totalScore', width: 80, align: 'center', render: row => row.testPaper?.totalScore ?? '-' },
  { title: '及格分', key: 'passScore', width: 90, align: 'center', render: row => row.testPaper?.passScore ?? '-' },
  {
    title: '是否通过', key: 'passed', width: 100, align: 'center',
    render: row => {
      if (row.status !== 'submitted') return <NTag type="default">未交卷</NTag>;
      const passed = row.testPaper ? row.score >= row.testPaper.passScore : false;
      return <NTag type={passed ? 'success' : 'error'}>{passed ? '通过' : '未通过'}</NTag>;
    }
  },
  { title: '状态', key: 'status', width: 100, align: 'center' },
  { title: '交卷时间', key: 'submittedAt', width: 170, align: 'center', render: row => row.submittedAt || '-' },
  {
    title: '操作', key: 'operate', width: 120, align: 'center',
    render: row => (
      <NButton type="primary" ghost size="small" onClick={() => openDetail(row.id)}>查看明细</NButton>
    )
  }
];

// 下发考试弹窗
const createVisible = ref(false);
const createForm = ref<{ testPaperId: number | null; studentUserId: string; studentName: string; profileNodeId: number | null }>({
  testPaperId: null,
  studentUserId: '',
  studentName: '',
  profileNodeId: null
});
const generatedToken = ref<string>('');
const generatedLink = ref<string>('');

function openCreate() {
  createForm.value = { testPaperId: null, studentUserId: '', studentName: '', profileNodeId: null };
  generatedToken.value = '';
  generatedLink.value = '';
  createVisible.value = true;
}

async function handleCreate() {
  if (!createForm.value.testPaperId) {
    message.error('请填写试卷ID');
    return;
  }
  if (!createForm.value.studentUserId.trim()) {
    message.error('请填写学员用户ID');
    return;
  }
  if (!createForm.value.studentName.trim()) {
    message.error('请填写学员姓名');
    return;
  }
  const res = await createExamRecord({
    testPaperId: createForm.value.testPaperId,
    studentUserId: createForm.value.studentUserId,
    studentName: createForm.value.studentName,
    profileNodeId: createForm.value.profileNodeId ?? undefined
  });
  if (res.error) return;
  const created = (res.data as any) as Api.Assessment.ExamRecordCreated;
  generatedToken.value = created?.token || '';
  generatedLink.value = `${location.origin}/exam/room?token=${generatedToken.value}`;
  message.success('考试已下发，请复制考试链接');
  getData();
}

async function copyLink() {
  if (!generatedLink.value) return;
  try {
    await navigator.clipboard.writeText(generatedLink.value);
    message.success('已复制到剪贴板');
  } catch {
    message.error('复制失败，请手动复制');
  }
}

// 查看明细抽屉
const detailVisible = ref(false);
const detailLoading = ref(false);
const detailData = ref<Api.Assessment.ExamResult | null>(null);

async function openDetail(id: number) {
  detailVisible.value = true;
  detailLoading.value = true;
  detailData.value = null;
  try {
    const res = await getExamResult(id);
    detailData.value = (res.data as any) as Api.Assessment.ExamResult;
  } finally {
    detailLoading.value = false;
  }
}

function answerText(ans: any): string {
  if (ans === null || ans === undefined) return '-';
  if (typeof ans === 'string') return ans;
  try {
    return JSON.stringify(ans);
  } catch {
    return String(ans);
  }
}
</script>

<template>
  <div class="p-16px fade-in-up">
    <NCard :bordered="false" size="small" class="card-wrapper">
      <NSpace>
        <NInputNumber v-model:value="searchParams.testPaperId" placeholder="试卷ID" clearable size="small" style="width: 140px" />
        <NInput v-model:value="searchParams.studentUserId" placeholder="学员用户ID" clearable size="small" style="width: 200px" />
        <NInputNumber v-model:value="searchParams.profileNodeId" placeholder="档案节点ID" clearable size="small" style="width: 160px" />
        <NButton type="primary" size="small" @click="handleSearch">查询</NButton>
        <NButton size="small" @click="handleReset">重置</NButton>
        <NButton type="primary" size="small" @click="openCreate">下发考试</NButton>
      </NSpace>
    </NCard>

    <NCard :bordered="false" size="small" class="card-wrapper mt-16px">
      <NDataTable :columns="columns" :data="data" :loading="loading" size="small" :row-key="row => row.id" remote />
      <div class="flex justify-end mt-16px">
        <NPagination v-model:page="current" v-model:page-size="size" :item-count="total" :page-sizes="[10, 20, 30, 50]" show-size-picker @update:page="handlePageChange" @update:page-size="handlePageSizeChange" />
      </div>
    </NCard>

    <NModal v-model:show="createVisible" title="下发考试" preset="card" style="width: 560px">
      <NForm label-placement="left" :label-width="100">
        <NFormItem label="试卷ID">
          <NInputNumber v-model:value="createForm.testPaperId" :min="1" placeholder="请输入试卷ID" />
        </NFormItem>
        <NFormItem label="学员用户ID">
          <NInput v-model:value="createForm.studentUserId" placeholder="请输入学员用户ID" />
        </NFormItem>
        <NFormItem label="学员姓名">
          <NInput v-model:value="createForm.studentName" placeholder="请输入学员姓名" />
        </NFormItem>
        <NFormItem label="档案节点ID">
          <NInputNumber v-model:value="createForm.profileNodeId" placeholder="可选" />
        </NFormItem>
      </NForm>
      <div v-if="generatedLink" class="mt-8px">
        <div class="mb-4px">考试链接已生成：</div>
        <NInput :value="generatedLink" readonly type="textarea" :autosize="{ minRows: 2 }" />
        <div class="mt-8px">
          <NButton type="primary" size="small" @click="copyLink">复制链接</NButton>
        </div>
      </div>
      <template #footer>
        <NSpace justify="end">
          <NButton @click="createVisible = false">关闭</NButton>
          <NButton type="primary" @click="handleCreate">下发</NButton>
        </NSpace>
      </template>
    </NModal>

    <NDrawer v-model:show="detailVisible" :width="640" placement="right">
      <NDrawerContent title="考试明细" closable>
        <div v-if="detailLoading" class="text-center py-24px">加载中...</div>
        <div v-else-if="detailData">
          <NDescriptions :column="2" bordered label-placement="left" size="small" class="mb-16px">
            <NDescriptionsItem label="试卷">{{ detailData.paperName }}</NDescriptionsItem>
            <NDescriptionsItem label="学员">{{ detailData.studentName }}</NDescriptionsItem>
            <NDescriptionsItem label="得分">{{ detailData.score }} / {{ detailData.totalScore }}</NDescriptionsItem>
            <NDescriptionsItem label="及格分">{{ detailData.passScore }}</NDescriptionsItem>
            <NDescriptionsItem label="是否通过">
              <NTag :type="detailData.passed ? 'success' : 'error'">{{ detailData.passed ? '通过' : '未通过' }}</NTag>
            </NDescriptionsItem>
            <NDescriptionsItem label="状态">{{ detailData.status }}</NDescriptionsItem>
            <NDescriptionsItem label="开始时间">{{ detailData.startedAt }}</NDescriptionsItem>
            <NDescriptionsItem label="交卷时间">{{ detailData.submittedAt || '-' }}</NDescriptionsItem>
          </NDescriptions>

          <div class="text-base font-bold mb-8px">答题明细</div>
          <div v-for="(item, idx) in detailData.answers" :key="item.questionId" class="border border-gray-200 rounded p-12px mb-8px">
            <div class="mb-4px">第{{ idx + 1 }}题：{{ item.content }}</div>
            <div class="mb-4px">学员作答：{{ answerText(item.userAnswer) }}</div>
            <div class="mb-4px">标准答案：{{ answerText(item.standardAnswer) }}</div>
            <div class="flex items-center gap-12px">
              <span>是否正确：</span>
              <NTag :type="item.isCorrect ? 'success' : 'error'">{{ item.isCorrect ? '正确' : '错误' }}</NTag>
              <span>得分：{{ item.score }} / {{ item.fullScore }}</span>
            </div>
          </div>
        </div>
        <div v-else class="text-center py-24px text-gray-400">暂无数据</div>
      </NDrawerContent>
    </NDrawer>
  </div>
</template>
