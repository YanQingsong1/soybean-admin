<script setup lang="ts">
import { computed, ref, watch } from 'vue';
import {
  NForm,
  NFormItem,
  NInput,
  NSelect,
  NDatePicker,
  NButton,
  NDynamicInput,
  NInputGroup,
  NTag,
} from 'naive-ui';

const props = defineProps<{
  nodeType: Api.DevelopmentProfile.Node.NodeType;
  nodeData: Record<string, any> | null;
}>();

const emit = defineEmits<{
  (e: 'update:nodeData', data: Record<string, any>): void;
}>();

const localData = ref<Record<string, any>>({});

function getDefaultData(type: string): Record<string, any> {
  switch (type) {
    case 'job_rotation':
    case 'job_fixation':
    case 'agent':
      return { position: '', mentor: '', startDate: null, endDate: null };
    case 'rotation_exam':
    case 'fixation_exam':
      return { scores: [{ name: '第一次', score: null }] };
    case 'mentor_review':
      return { mentor: '', comment: '' };
    case 'selection':
      return { result: 'passed', date: null, weakness: [] };
    case 'appointment':
      return { position: '', appointmentDate: null };
    default:
      return {};
  }
}

watch(
  () => props.nodeType,
  (type, oldType) => {
    // 只在类型变化时重置（避免初始化时覆盖已有数据）
    if (oldType !== undefined && type !== oldType) {
      localData.value = getDefaultData(type);
      emit('update:nodeData', localData.value);
    }
  }
);

watch(
  () => props.nodeData,
  (val) => {
    if (val && Object.keys(val).length > 0) {
      localData.value = JSON.parse(JSON.stringify(val));
    } else if (!val || Object.keys(val).length === 0) {
      localData.value = getDefaultData(props.nodeType);
    }
  },
  { deep: true, immediate: true }
);

function updateField(field: string, value: any) {
  localData.value[field] = value;
  emit('update:nodeData', localData.value);
}

function updateScores(scores: any[]) {
  localData.value.scores = scores;
  emit('update:nodeData', localData.value);
}

function updateWeakness(val: string[]) {
  localData.value.weakness = val;
  emit('update:nodeData', localData.value);
}

// ===== 轮岗/定岗/代管表单 =====
const rotationData = computed(() => localData.value as any);

// ===== 考试表单 =====
const examScores = computed({
  get: () => (localData.value.scores || []) as { name: string; score: number | null }[],
  set: (val) => updateScores(val),
});

function addScoreItem() {
  const scores = [...(localData.value.scores || [])];
  scores.push({ name: `第${scores.length + 1}次`, score: null });
  localData.value.scores = scores;
  emit('update:nodeData', localData.value);
}

function removeScoreItem(index: number) {
  const scores = [...(localData.value.scores || [])];
  scores.splice(index, 1);
  localData.value.scores = scores;
  emit('update:nodeData', localData.value);
}

// ===== 选拔表单 =====
const selectionResult = computed({
  get: () => (localData.value.result || 'passed') as string,
  set: (val: string) => updateField('result', val),
});

const showWeakness = computed(() => selectionResult.value === 'failed');

const weaknessTags = computed({
  get: () => (localData.value.weakness || []) as string[],
  set: (val) => updateWeakness(val),
});

// ===== 渲染对应表单 =====
const type = computed(() => props.nodeType);
</script>

<template>
  <NForm :model="localData" label-placement="left" label-width="80px" size="small">
    <!-- 轮岗/定岗/代管 -->
    <template v-if="['job_rotation', 'job_fixation', 'agent'].includes(type)">
      <NFormItem label="岗位">
        <NInput v-model:value="rotationData.position" placeholder="请输入岗位" @update:value="(v: any) => updateField('position', v)" />
      </NFormItem>
      <NFormItem label="导师">
        <NInput v-model:value="rotationData.mentor" placeholder="请输入导师" @update:value="(v: any) => updateField('mentor', v)" />
      </NFormItem>
      <NFormItem label="开始时间">
        <NDatePicker
          type="date"
          :value="rotationData.startDate"
          @update:value="(v: any) => updateField('startDate', v)"
          value-format="yyyy-MM-dd"
          placeholder="选择日期"
        />
      </NFormItem>
      <NFormItem label="结束时间">
        <NDatePicker
          type="date"
          :value="rotationData.endDate"
          @update:value="(v: any) => updateField('endDate', v)"
          value-format="yyyy-MM-dd"
          placeholder="选择日期"
        />
      </NFormItem>
    </template>

    <!-- 轮岗考试/定岗考试 -->
    <template v-else-if="['rotation_exam', 'fixation_exam'].includes(type)">
      <NFormItem label="成绩列表">
        <div class="score-list">
          <div v-for="(score, index) in examScores" :key="index" class="score-item">
            <NInputGroup>
              <NInput
                v-model:value="score.name"
                placeholder="考试名称"
                style="width: 120px"
                @update:value="(v: string) => { score.name = v; updateScores([...examScores]) }"
              />
              <NInput
                v-model:value="score.score"
                placeholder="分数"
                style="width: 100px"
                @update:value="(v: number | null) => { score.score = v; updateScores([...examScores]) }"
              />
              <NButton text type="error" @click="removeScoreItem(index)">删除</NButton>
            </NInputGroup>
          </div>
          <NButton type="primary" ghost size="small" @click="addScoreItem">新增一次考试</NButton>
        </div>
      </NFormItem>
    </template>

    <!-- 导师评价 -->
    <template v-else-if="type === 'mentor_review'">
      <NFormItem label="导师">
        <NInput :value="(localData as any).mentor" placeholder="请输入导师" @update:value="(v: any) => updateField('mentor', v)" />
      </NFormItem>
      <NFormItem label="评语">
        <NInput
          type="textarea"
          :value="(localData as any).comment"
          placeholder="请输入评语"
          :autosize="{ minRows: 3, maxRows: 6 }"
          @update:value="(v: any) => updateField('comment', v)"
        />
      </NFormItem>
    </template>

    <!-- 选拔 -->
    <template v-else-if="type === 'selection'">
      <NFormItem label="选拔结果">
        <NSelect
          v-model:value="selectionResult"
          :options="[
            { label: '通过', value: 'passed' },
            { label: '未通过', value: 'failed' },
          ]"
          placeholder="请选择"
        />
      </NFormItem>
      <NFormItem label="选拔时间">
        <NDatePicker
          type="date"
          :value="(localData as any).date"
          @update:value="(v: any) => updateField('date', v)"
          value-format="yyyy-MM-dd"
          placeholder="选择日期"
        />
      </NFormItem>
      <NFormItem v-if="showWeakness" label="短板项目">
        <NDynamicInput
          v-model:value="weaknessTags"
          :placeholder="'输入短板项后按回车添加'"
          tag-type="error"
        />
      </NFormItem>
    </template>

    <!-- 任命 -->
    <template v-else-if="type === 'appointment'">
      <NFormItem label="岗位">
        <NInput :value="(localData as any).position" placeholder="请输入岗位" @update:value="(v: any) => updateField('position', v)" />
      </NFormItem>
      <NFormItem label="任命时间">
        <NDatePicker
          type="date"
          :value="(localData as any).appointmentDate"
          @update:value="(v: any) => updateField('appointmentDate', v)"
          value-format="yyyy-MM-dd"
          placeholder="选择日期"
        />
      </NFormItem>
    </template>
  </NForm>
</template>

<style scoped lang="scss">
.score-list {
  display: flex;
  flex-direction: column;
  gap: 8px;
  width: 100%;
}
.score-item {
  display: flex;
  align-items: center;
  gap: 8px;
}
</style>