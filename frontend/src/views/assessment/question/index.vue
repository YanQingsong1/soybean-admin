<script setup lang="tsx">
import { ref, computed } from 'vue';
import {
  NButton,
  NCard,
  NCheckbox,
  NDataTable,
  NForm,
  NFormItem,
  NInput,
  NInputNumber,
  NModal,
  NPagination,
  NPopconfirm,
  NRadio,
  NRadioGroup,
  NSelect,
  NSpace,
  NTag,
  useMessage
} from 'naive-ui';
import type { DataTableColumns } from 'naive-ui';
import {
  createQuestion,
  deleteQuestion,
  fetchQuestionList,
  updateQuestion
} from '@/service/api/assessment';

const message = useMessage();

const loading = ref(false);
const data = ref<Api.Assessment.Question[]>([]);
const total = ref(0);
const current = ref(1);
const size = ref(10);

const searchParams = ref<Api.Assessment.QuestionSearchParams>({
  current: 1,
  size: 10,
  type: undefined,
  category: undefined,
  difficulty: undefined,
  keyword: undefined
});

async function getData() {
  loading.value = true;
  try {
    const res = await fetchQuestionList({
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
  searchParams.value = { current: 1, size: 10, type: undefined, category: undefined, difficulty: undefined, keyword: undefined };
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

const typeOptions = [
  { label: '全部', value: '' },
  { label: '单选', value: 'mcq' },
  { label: '多选', value: 'multi' },
  { label: '判断', value: 'truefalse' },
  { label: '填空', value: 'fill' },
  { label: '匹配', value: 'matching' }
];
const difficultyOptions = [
  { label: '全部', value: '' },
  { label: '简单', value: 'easy' },
  { label: '中等', value: 'medium' },
  { label: '困难', value: 'hard' }
];

const typeTagType: Record<string, 'success' | 'warning' | 'info' | 'error' | 'default'> = {
  mcq: 'success',
  multi: 'info',
  truefalse: 'warning',
  fill: 'default',
  matching: 'error'
};
const typeLabel: Record<string, string> = {
  mcq: '单选',
  multi: '多选',
  truefalse: '判断',
  fill: '填空',
  matching: '匹配'
};
const difficultyLabel: Record<string, string> = {
  easy: '简单',
  medium: '中等',
  hard: '困难'
};

const columns: DataTableColumns<Api.Assessment.Question> = [
  { title: 'ID', key: 'id', width: 80, align: 'center' },
  {
    title: '题型', key: 'type', width: 90, align: 'center',
    render: row => <NTag type={typeTagType[row.type] || 'default'}>{typeLabel[row.type] || row.type}</NTag>
  },
  {
    title: '题干', key: 'content', minWidth: 240,
    render: row => {
      const text = row.content || '';
      return <span title={text}>{text.length > 40 ? `${text.slice(0, 40)}...` : text}</span>;
    }
  },
  { title: '分类', key: 'category', width: 120, align: 'center' },
  {
    title: '难度', key: 'difficulty', width: 90, align: 'center',
    render: row => difficultyLabel[row.difficulty || ''] || row.difficulty || '-'
  },
  { title: '默认分值', key: 'score', width: 90, align: 'center' },
  {
    title: '操作', key: 'operate', width: 160, align: 'center',
    render: row => (
      <div class="flex-center gap-8px">
        <NButton type="primary" ghost size="small" onClick={() => openEdit(row)}>编辑</NButton>
        <NPopconfirm onPositiveClick={() => handleDelete(row.id)}>
          {{
            default: () => '确认删除该题目？',
            trigger: () => <NButton type="error" ghost size="small">删除</NButton>
          }}
        </NPopconfirm>
      </div>
    )
  }
];

const modalVisible = ref(false);
const isEdit = ref(false);
const editingId = ref<number | null>(null);

const form = ref<Api.Assessment.QuestionCreateParams>({
  type: 'mcq',
  content: '',
  category: '',
  difficulty: 'easy',
  score: 1,
  analysis: ''
});

/** 选项可视化数据: 单选/多选题 */
interface ChoiceOption { id: string; text: string; correct: boolean; }
const choiceOptions = ref<ChoiceOption[]>([
  { id: 'A', text: '', correct: false },
  { id: 'B', text: '', correct: false }
]);

/** 判断题答案 */
const tfAnswer = ref<string>('true');

/** 填空题答案列表 */
const fillAnswers = ref<string[]>(['']);

/** 匹配题左右项 + 对应关系 */
interface MatchingPair { left: string; right: string; correct: boolean; }
const matchingPairs = ref<MatchingPair[]>([
  { left: '', right: '', correct: true }
]);

/** 生成 ABCDE... 编号 */
function nextLetter(existingIds: string[]): string {
  const used = new Set(existingIds);
  const start = 'A'.charCodeAt(0);
  for (let i = 0; i < 26; i++) {
    const c = String.fromCharCode(start + i);
    if (!used.has(c)) return c;
  }
  return `O${existingIds.length}`;
}

function addChoiceOption() {
  const id = nextLetter(choiceOptions.value.map((o) => o.id));
  choiceOptions.value.push({ id, text: '', correct: false });
}
function removeChoiceOption(idx: number) {
  if (choiceOptions.value.length <= 2) {
    message.warning('至少保留两个选项');
    return;
  }
  choiceOptions.value.splice(idx, 1);
}

/** 单选题勾选正确答案时互斥: 其他选项取消勾选 */
function onChoiceCorrectChange(idx: number, val: boolean) {
  if (form.value.type !== 'mcq') return;
  if (!val) {
    // 单选不允许取消唯一正确项(防用户操作导致没正确答案)
    const stillHas = choiceOptions.value.some((o, j) => j !== idx && o.correct);
    if (!stillHas) {
      choiceOptions.value[idx].correct = true;
      return;
    }
  } else {
    choiceOptions.value.forEach((o, j) => { if (j !== idx) o.correct = false; });
  }
}

function addFillBlank() {
  fillAnswers.value.push('');
}
function removeFillBlank(idx: number) {
  if (fillAnswers.value.length <= 1) {
    message.warning('至少保留一个空');
    return;
  }
  fillAnswers.value.splice(idx, 1);
}

function addMatchingPair() {
  const idx = matchingPairs.value.length + 1;
  matchingPairs.value.push({ left: String.fromCharCode(64 + idx), right: String(idx), correct: true });
}
function removeMatchingPair(idx: number) {
  if (matchingPairs.value.length <= 1) {
    message.warning('至少保留一对');
    return;
  }
  matchingPairs.value.splice(idx, 1);
}

function openAdd() {
  isEdit.value = false;
  editingId.value = null;
  form.value = { type: 'mcq', content: '', category: '', difficulty: 'easy', score: 1, analysis: '' };
  resetByType('mcq');
  modalVisible.value = true;
}

/** 切换题型或打开编辑时按题型重置可视化数据 */
function resetByType(type: string, question?: Api.Assessment.Question) {
  const options = question?.options ?? null;
  const answer = question?.answer ?? null;
  if (type === 'mcq' || type === 'multi') {
    if (Array.isArray(options) && options.length) {
      const correctArr = Array.isArray(answer) ? answer : [];
      choiceOptions.value = options.map((o: any) => ({
        id: String(o.id),
        text: String(o.text ?? ''),
        correct: correctArr.includes(String(o.id))
      }));
    } else {
      choiceOptions.value = [
        { id: 'A', text: '', correct: false },
        { id: 'B', text: '', correct: false }
      ];
    }
  } else if (type === 'truefalse') {
    tfAnswer.value = answer === true || String(answer) === 'true' ? 'true' : 'false';
  } else if (type === 'fill') {
    fillAnswers.value = Array.isArray(answer) && answer.length
      ? answer.map((a: any) => String(a ?? ''))
      : [''];
  } else if (type === 'matching') {
    if (Array.isArray(options) && options.length) {
      const corrArr = Array.isArray(answer) ? answer.map((x: any) => String(x)) : [];
      matchingPairs.value = options.map((o: any) => ({
        left: String(o.left ?? ''),
        right: String(o.right ?? ''),
        correct: corrArr.includes(`${o.left}-${o.right}`)
      }));
    } else {
      matchingPairs.value = [
        { left: 'A', right: '1', correct: true }
      ];
    }
  }
}

function openEdit(row: Api.Assessment.Question) {
  isEdit.value = true;
  editingId.value = row.id;
  form.value = {
    type: row.type,
    content: row.content,
    category: row.category || '',
    difficulty: row.difficulty || 'easy',
    score: row.score,
    analysis: row.analysis || ''
  };
  resetByType(row.type, row);
  modalVisible.value = true;
}

/** 根据题型, 从可视化状态生成 options 与 answer */
function buildOptionsAndAnswer(): { options: any; answer: any } {
  const t = form.value.type;
  if (t === 'mcq' || t === 'multi') {
    const options = choiceOptions.value.map((o) => ({ id: o.id, text: o.text }));
    const correct = choiceOptions.value.filter((o) => o.correct).map((o) => o.id);
    return { options, answer: correct };
  }
  if (t === 'truefalse') {
    return { options: null, answer: tfAnswer.value };
  }
  if (t === 'fill') {
    return { options: null, answer: [...fillAnswers.value] };
  }
  if (t === 'matching') {
    const options = matchingPairs.value.map((p) => ({ left: p.left, right: p.right }));
    const correct = matchingPairs.value.filter((p) => p.correct).map((p) => `${p.left}-${p.right}`);
    return { options, answer: correct };
  }
  return { options: null, answer: null };
}

async function handleSubmit() {
  if (!form.value.content.trim()) {
    message.error('请填写题干');
    return;
  }
  const t = form.value.type;
  // 基本校验
  if (t === 'mcq' || t === 'multi') {
    for (const o of choiceOptions.value) {
      if (!o.text.trim()) {
        message.error('请填写所有选项内容');
        return;
      }
    }
    const correct = choiceOptions.value.filter((o) => o.correct).length;
    if (t === 'mcq' && correct !== 1) {
      message.error('单选题必须且只能选一个正确答案');
      return;
    }
    if (t === 'multi' && correct < 1) {
      message.error('多选题至少选择一个正确答案');
      return;
    }
  } else if (t === 'fill') {
    for (const a of fillAnswers.value) {
      if (!a.trim()) {
        message.error('请填写每一个空的标准答案');
        return;
      }
    }
  } else if (t === 'matching') {
    for (const p of matchingPairs.value) {
      if (!p.left.trim() || !p.right.trim()) {
        message.error('请填写所有匹配项的左右值');
        return;
      }
    }
    const correct = matchingPairs.value.filter((p) => p.correct).length;
    if (correct === 0) {
      message.error('匹配题请至少勾选一条"匹配"为正确对应关系');
      return;
    }
  }
  const { options, answer } = buildOptionsAndAnswer();
  let answerOk = true;
  if (answer === null || answer === undefined) answerOk = false;
  else if (Array.isArray(answer) && answer.length === 0) answerOk = false;
  // 字符串型答案(判断题)空字符串也视为无效
  else if (typeof answer === 'string' && !answer.trim()) answerOk = false;
  if (!answerOk) {
    const hint: Record<string, string> = {
      mcq: '单选题请勾选一个正确选项',
      multi: '多选题请至少勾选一个正确选项',
      truefalse: '判断题请选择正确/错误',
      fill: '填空题请至少填写一个空的标准答案',
      matching: '匹配题请至少勾选一条正确的匹配关系'
    };
    message.error(hint[t] || '请设置正确答案');
    // eslint-disable-next-line no-console
    console.debug('[question submit] answer invalid', { type: t, answer });
    return;
  }
  const payload: Api.Assessment.QuestionCreateParams = {
    type: form.value.type,
    content: form.value.content,
    options: options ?? undefined,
    answer,
    difficulty: form.value.difficulty,
    category: form.value.category,
    score: form.value.score,
    analysis: form.value.analysis
  };
  if (isEdit.value && editingId.value !== null) {
    const res = await updateQuestion(editingId.value, payload);
    if (res.error) return;
    message.success('更新成功');
  } else {
    const res = await createQuestion(payload);
    if (res.error) return;
    message.success('新增成功');
  }
  modalVisible.value = false;
  getData();
}

async function handleDelete(id: number) {
  const res = await deleteQuestion(id);
  if (res.error) return;
  message.success('删除成功');
  getData();
}
</script>

<template>
  <div class="p-16px fade-in-up">
    <NCard :bordered="false" size="small" class="card-wrapper">
      <NSpace>
        <NSelect v-model:value="searchParams.type" :options="typeOptions" placeholder="题型" clearable size="small" style="width: 140px" />
        <NInput v-model:value="searchParams.category" placeholder="分类" clearable size="small" style="width: 160px" />
        <NSelect v-model:value="searchParams.difficulty" :options="difficultyOptions" placeholder="难度" clearable size="small" style="width: 140px" />
        <NInput v-model:value="searchParams.keyword" placeholder="题干关键词" clearable size="small" style="width: 200px" />
        <NButton type="primary" size="small" @click="handleSearch">查询</NButton>
        <NButton size="small" @click="handleReset">重置</NButton>
      </NSpace>
    </NCard>

    <NCard :bordered="false" size="small" class="card-wrapper mt-16px">
      <template #header>
        <div class="flex items-center gap-8px">
          <NButton type="primary" size="small" @click="openAdd">新增题目</NButton>
        </div>
      </template>
      <NDataTable :columns="columns" :data="data" :loading="loading" size="small" :row-key="row => row.id" remote />
      <div class="flex justify-end mt-16px">
        <NPagination v-model:page="current" v-model:page-size="size" :item-count="total" :page-sizes="[10, 20, 30, 50]" show-size-picker @update:page="handlePageChange" @update:page-size="handlePageSizeChange" />
      </div>
    </NCard>

    <NModal v-model:show="modalVisible" :title="isEdit ? '编辑题目' : '新增题目'" preset="card" style="width: 820px">
      <NForm label-placement="left" :label-width="80">
        <NFormItem label="题型">
          <NSelect
            v-model:value="form.type"
            :options="typeOptions.filter(o => o.value)"
            @update:value="v => resetByType(v)"
          />
        </NFormItem>
        <NFormItem label="题干">
          <NInput v-model:value="form.content" type="textarea" :autosize="{ minRows: 3 }" placeholder="请输入题干" />
        </NFormItem>
        <NFormItem label="分类">
          <NInput v-model:value="form.category" placeholder="请输入分类" />
        </NFormItem>
        <NFormItem label="难度">
          <NSelect v-model:value="form.difficulty" :options="difficultyOptions.filter(o => o.value)" />
        </NFormItem>
        <NFormItem label="分值">
          <NInputNumber v-model:value="form.score" :min="0" />
        </NFormItem>

        <!-- 单选/多选: 选项 + 勾选正确答案 -->
        <template v-if="form.type === 'mcq' || form.type === 'multi'">
          <NFormItem label="选项" style="align-items: flex-start">
            <NSpace vertical style="width: 100%">
              <div
                v-for="(opt, idx) in choiceOptions"
                :key="idx"
                class="flex items-center gap-8px"
                style="width: 100%"
              >
                <NCheckbox
                  v-model:checked="opt.correct"
                  style="width: 140px"
                  @update:checked="val => onChoiceCorrectChange(idx, val)"
                >正确({{ opt.id }})</NCheckbox>
                <span style="min-width: 36px">{{ opt.id }}.</span>
                <NInput v-model:value="opt.text" placeholder="请输入选项内容" style="flex: 1" />
                <NButton size="small" text type="error" @click="removeChoiceOption(idx)">删除</NButton>
              </div>
              <NButton type="primary" ghost size="small" @click="addChoiceOption">+ 添加选项</NButton>
              <div style="font-size: 12px; color: #999">
                {{ form.type === 'mcq' ? '单选: 勾选一个正确答案(自动互斥, 仅保留一个勾选)。' : '多选: 可勾选多个(需全部答对才得分)。' }}
              </div>
            </NSpace>
          </NFormItem>
        </template>

        <!-- 判断题: 选择正确/错误 -->
        <template v-else-if="form.type === 'truefalse'">
          <NFormItem label="正确答案">
            <NRadioGroup v-model:value="tfAnswer">
              <NSpace>
                <NRadio value="true">正确</NRadio>
                <NRadio value="false">错误</NRadio>
              </NSpace>
            </NRadioGroup>
          </NFormItem>
        </template>

        <!-- 填空题: 按空填写答案 -->
        <template v-else-if="form.type === 'fill'">
          <NFormItem label="填空答案" style="align-items: flex-start">
            <NSpace vertical style="width: 100%">
              <div
                v-for="(_, idx) in fillAnswers"
                :key="idx"
                class="flex items-center gap-8px"
                style="width: 100%"
              >
                <span style="min-width: 60px">第{{ idx + 1 }}空:</span>
                <NInput v-model:value="fillAnswers[idx]" placeholder="请输入该空的标准答案" style="flex: 1" />
                <NButton size="small" text type="error" @click="removeFillBlank(idx)">删除</NButton>
              </div>
              <NButton type="primary" ghost size="small" @click="addFillBlank">+ 增加空</NButton>
            </NSpace>
          </NFormItem>
        </template>

        <!-- 匹配题: 左栏/右栏 + 勾选为正确匹配 -->
        <template v-else-if="form.type === 'matching'">
          <NFormItem label="匹配项" style="align-items: flex-start">
            <NSpace vertical style="width: 100%">
              <div class="flex items-center gap-8px" style="width: 100%; color: #999; font-size: 12px">
                <div style="width: 24px"></div>
                <div style="flex: 1">左项</div>
                <div style="flex: 1">右项</div>
                <div style="width: 48px">操作</div>
              </div>
              <div
                v-for="(pair, idx) in matchingPairs"
                :key="idx"
                class="flex items-center gap-8px"
                style="width: 100%"
              >
                <NCheckbox v-model:checked="pair.correct" label="匹配" />
                <NInput v-model:value="pair.left" placeholder="左项, 如 A" style="flex: 1" />
                <span>↔</span>
                <NInput v-model:value="pair.right" placeholder="右项, 如 1" style="flex: 1" />
                <NButton size="small" text type="error" @click="removeMatchingPair(idx)">删除</NButton>
              </div>
              <NButton type="primary" ghost size="small" @click="addMatchingPair">+ 添加匹配项</NButton>
              <div style="font-size: 12px; color: #999">
                提示: 左项和右项一一对应, 勾选左侧"匹配"即表示 (左项-右项) 为一条正确匹配。
              </div>
            </NSpace>
          </NFormItem>
        </template>

        <NFormItem label="解析">
          <NInput v-model:value="form.analysis" type="textarea" :autosize="{ minRows: 2 }" placeholder="选填, 用于结果页显示解析" />
        </NFormItem>
      </NForm>
      <template #footer>
        <NSpace justify="end">
          <NButton @click="modalVisible = false">取消</NButton>
          <NButton type="primary" @click="handleSubmit">保存</NButton>
        </NSpace>
      </template>
    </NModal>
  </div>
</template>
