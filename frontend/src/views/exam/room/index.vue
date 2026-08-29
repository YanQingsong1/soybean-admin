<script setup lang="tsx">
import { ref, computed, onMounted, onUnmounted } from 'vue';
import { useRoute } from 'vue-router';
import {
  NCard,
  NButton,
  NSpace,
  NTag,
  NRadio,
  NRadioGroup,
  NCheckbox,
  NCheckboxGroup,
  NInput,
  NSelect,
  NSpin,
  NResult,
  useMessage,
} from 'naive-ui';
import { startExamByToken, submitExam } from '@/service/api/assessment';

defineOptions({ name: 'ExamRoom' });

const route = useRoute();
const message = useMessage();

const loading = ref(true);
const submitting = ref(false);
const exam = ref<Api.Assessment.ExamStartResult | null>(null);
const errorMsg = ref('');
// 学员作答: questionId -> answer
const answers = ref<Record<number, any>>({});
// 倒计时
const remainSeconds = ref(0);
let timer: ReturnType<typeof setInterval> | null = null;

const token = computed(() => String(route.query.token || ''));

const timeText = computed(() => {
  const s = remainSeconds.value;
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  const sec = s % 60;
  return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}:${String(sec).padStart(2, '0')}`;
});

const answeredCount = computed(() => {
  if (!exam.value?.questions) return 0;
  return exam.value.questions.filter((q) => {
    const a = answers.value[q.questionId];
    if (a === undefined || a === null) return false;
    if (Array.isArray(a)) return a.length > 0;
    return String(a).trim() !== '';
  }).length;
});

async function loadExam() {
  if (!token.value) {
    errorMsg.value = '缺少考试 token';
    loading.value = false;
    return;
  }
  const res = await startExamByToken(token.value);
  loading.value = false;
  const data = res.data as any;
  if (!data || data.ok === false) {
    errorMsg.value = data?.message || '考试链接无效';
    exam.value = null;
    return;
  }
  exam.value = data;
  // 初始化作答
  for (const q of data.questions || []) {
    if (q.type === 'multi') answers.value[q.questionId] = [];
    else if (q.type === 'fill') answers.value[q.questionId] = q.options?.map(() => '') || [];
    else answers.value[q.questionId] = null;
  }
  // 倒计时
  remainSeconds.value = (data.duration || 60) * 60;
  startTimer();
}

function startTimer() {
  timer = setInterval(() => {
    remainSeconds.value -= 1;
    if (remainSeconds.value <= 0) {
      stopTimer();
      message.warning('考试时间已到，自动交卷');
      handleSubmit(true);
    }
  }, 1000);
}

function stopTimer() {
  if (timer) {
    clearInterval(timer);
    timer = null;
  }
}

// 交卷结果
const submitResult = ref<Api.Assessment.ExamSubmitResult | null>(null);

async function handleSubmit(auto = false) {
  if (!exam.value?.questions) return;
  if (!auto) {
    const ok = window.confirm(`已答 ${answeredCount.value}/${exam.value.questions.length} 题，确认交卷？`);
    if (!ok) return;
  }
  submitting.value = true;
  stopTimer();
  const payload = exam.value.questions.map((q) => ({
    questionId: q.questionId,
    answer: answers.value[q.questionId] ?? null,
  }));
  const res = await submitExam({ token: token.value, answers: payload });
  submitting.value = false;
  const data = res.data as any;
  if (data && data.ok) {
    submitResult.value = data;
  } else {
    message.error(data?.message || '交卷失败');
  }
}

onMounted(loadExam);
onUnmounted(stopTimer);
</script>

<template>
  <div class="exam-room">
    <NSpin :show="loading">
      <template v-if="loading" />
      <!-- 错误 -->
      <NResult
        v-else-if="errorMsg && !exam"
        status="error"
        :title="errorMsg"
        description="请联系管理员获取有效的考试链接"
      />
      <!-- 交卷结果 -->
      <NResult
        v-else-if="submitResult"
        :status="submitResult.passed ? 'success' : 'warning'"
        :title="submitResult.passed ? '恭喜通过' : '未通过'"
        :description="`得分 ${submitResult.score} / ${submitResult.totalScore}　及格分 ${submitResult.passScore}`"
      />
      <!-- 答题 -->
      <template v-else-if="exam">
        <NCard class="exam-header">
          <NSpace justify="space-between" align="center">
            <div>
              <h2 style="margin: 0">{{ exam.paperName }}</h2>
              <NSpace size="small" style="margin-top: 6px">
                <NTag>学员：{{ exam.studentName }}</NTag>
                <NTag>总分：{{ exam.totalScore }}</NTag>
                <NTag type="info">已答 {{ answeredCount }}/{{ exam.questions?.length }}</NTag>
              </NSpace>
            </div>
            <NSpace align="center">
              <NTag :type="remainSeconds < 300 ? 'error' : 'success'" size="large" round>
                ⏱ {{ timeText }}
              </NTag>
              <NButton type="error" :loading="submitting" @click="handleSubmit(false)">交卷</NButton>
            </NSpace>
          </NSpace>
        </NCard>

        <NCard
          v-for="q in exam.questions"
          :key="q.questionId"
          class="question-card"
        >
          <div class="question-title">
            <NTag size="small" :type="q.type === 'mcq' ? 'info' : q.type === 'multi' ? 'warning' : 'success'">
              {{ { mcq: '单选', multi: '多选', truefalse: '判断', fill: '填空', matching: '匹配' }[q.type] }}
            </NTag>
            <span class="score-tag">（{{ q.score }}分）</span>
            <span style="margin-left: 8px">{{ q.content }}</span>
          </div>

          <!-- 单选 -->
          <NRadioGroup v-if="q.type === 'mcq'" v-model:value="answers[q.questionId]">
            <NSpace vertical>
              <NRadio v-for="opt in (q.options || [])" :key="opt.id" :value="opt.id">
                {{ opt.id }}. {{ opt.text }}
              </NRadio>
            </NSpace>
          </NRadioGroup>

          <!-- 多选 -->
          <NCheckboxGroup v-else-if="q.type === 'multi'" v-model:value="answers[q.questionId]">
            <NSpace vertical>
              <NCheckbox v-for="opt in (q.options || [])" :key="opt.id" :value="opt.id">
                {{ opt.id }}. {{ opt.text }}
              </NCheckbox>
            </NSpace>
          </NCheckboxGroup>

          <!-- 判断 -->
          <NRadioGroup v-else-if="q.type === 'truefalse'" v-model:value="answers[q.questionId]">
            <NSpace>
              <NRadio value="true">正确</NRadio>
              <NRadio value="false">错误</NRadio>
            </NSpace>
          </NRadioGroup>

          <!-- 填空 -->
          <div v-else-if="q.type === 'fill'">
            <NSpace vertical>
              <div v-for="(blank, idx) in (Array.isArray(answers[q.questionId]) ? answers[q.questionId] : [])" :key="idx">
                <span style="margin-right: 8px">第{{ idx + 1 }}空：</span>
                <NInput v-model:value="answers[q.questionId][idx]" placeholder="请输入答案" style="width: 300px" />
              </div>
              <NInput v-if="!Array.isArray(answers[q.questionId]) || answers[q.questionId].length === 0"
                v-model:value="answers[q.questionId]" placeholder="请输入答案" style="width: 300px" />
            </NSpace>
          </div>

          <!-- 匹配 -->
          <div v-else-if="q.type === 'matching'">
            <NSpace vertical>
              <div v-for="item in (q.options || [])" :key="item.left" style="display: flex; align-items: center; gap: 8px">
                <NTag>{{ item.left }}</NTag>
                <span>←</span>
                <NSelect
                  v-model:value="answers[q.questionId]"
                  :options="(q.options || []).map((o: any) => ({ label: o.right, value: o.left + '-' + o.right }))"
                  multiple
                  placeholder="为左侧项选择对应右侧项"
                  style="width: 320px"
                />
              </div>
            </NSpace>
          </div>
        </NCard>

        <div style="text-align: center; margin: 20px 0">
          <NButton type="error" size="large" :loading="submitting" @click="handleSubmit(false)">交卷</NButton>
        </div>
      </template>
    </NSpin>
  </div>
</template>

<style scoped>
.exam-room {
  max-width: 900px;
  margin: 0 auto;
  padding: 16px;
}
.exam-header {
  margin-bottom: 16px;
}
.question-card {
  margin-bottom: 12px;
}
.question-title {
  font-size: 15px;
  margin-bottom: 12px;
}
.score-tag {
  color: #999;
  font-size: 13px;
}
</style>
