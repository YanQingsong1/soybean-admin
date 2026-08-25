<template>
  <NDrawer :show="visible" :width="720" placement="right" @update:show="handleClose">
    <NDrawerContent title="目标设置" :closable="true">
      <div class="flex items-center justify-between mb-6">
        <h3 class="text-lg font-medium">中心：{{ region }}</h3>
        <NSpace>
          <NButton size="small" @click="changeYear(-1)">◀ 上一年</NButton>
          <span class="px-3 font-bold">{{ currentYear }}</span>
          <NButton size="small" @click="changeYear(1)">下一年 ▶</NButton>
        </NSpace>
      </div>

      <div class="overflow-x-auto">
        <table class="target-table w-full text-sm">
          <thead>
            <tr>
              <th class="text-left py-2">周期</th>
              <th class="text-left">入职目标</th>
              <th class="text-left">留存目标(%)</th>
              <th class="text-left">任命目标(%)</th>
            </tr>
          </thead>
          <tbody>
            <!-- 年度行 -->
            <tr class="bg-[#F2F2F7] dark:bg-white/5">
              <td class="font-medium">{{ currentYear }} 年</td>
              <td>{{ computedEntryYear }}</td>
              <td><NInputNumber v-model:value="retentionYear" :disabled="!isEditing" size="small" :min="0" :step="0.1" class="w-28" /></td>
              <td><NInputNumber v-model:value="appointYear" :disabled="!isEditing" size="small" :min="0" :step="0.1" class="w-28" /></td>
            </tr>

            <!-- 季度及月份 -->
            <template v-for="(quarter, qIdx) in quarters" :key="qIdx">
              <tr class="border-t">
                <td class="font-medium">{{ quarter.name }}</td>
                <td>{{ computedEntryQuarter[qIdx] }}</td>
                <td><NInputNumber v-model:value="retentionQuarter[qIdx]" :disabled="!isEditing" size="small" :min="0" :step="0.1" class="w-28" /></td>
                <td><NInputNumber v-model:value="appointQuarter[qIdx]" :disabled="!isEditing" size="small" :min="0" :step="0.1" class="w-28" /></td>
              </tr>
              <tr v-for="month in quarter.months" :key="month" class="border-b">
                <td class="pl-6">{{ month }}月</td>
                <td><NInputNumber v-model:value="entryMonth[`${currentYear}-${month}`]" :disabled="!isEditing" size="small" :min="0" class="w-28" /></td>
                <td><NInputNumber v-model:value="retentionMonth[`${currentYear}-${month}`]" :disabled="!isEditing" size="small" :min="0" :step="0.1" class="w-28" /></td>
                <td><NInputNumber v-model:value="appointMonth[`${currentYear}-${month}`]" :disabled="!isEditing" size="small" :min="0" :step="0.1" class="w-28" /></td>
              </tr>
            </template>
          </tbody>
        </table>
      </div>

      <template #footer>
        <div class="flex justify-end gap-3">
          <NButton @click="handleEdit" :disabled="isEditing">编辑</NButton>
          <NButton type="primary" @click="handleSave" :disabled="!isEditing">保存</NButton>
        </div>
      </template>
    </NDrawerContent>
  </NDrawer>
</template>

<script setup lang="ts">
import { ref, computed, watch } from 'vue';
import { NDrawer, NDrawerContent, NButton, NInputNumber, NSpace } from 'naive-ui';
import { fetchTarget, saveTarget } from '@/service/api/dashboard';

const props = defineProps<{ visible: boolean; region: string }>();
const emit = defineEmits<{ (e: 'update:visible', val: boolean): void; (e: 'saved'): void }>();

const isEditing = ref(false);
const currentYear = ref(new Date().getFullYear());

const quarters = [
  { name: '第一季度', months: [1, 2, 3] },
  { name: '第二季度', months: [4, 5, 6] },
  { name: '第三季度', months: [7, 8, 9] },
  { name: '第四季度', months: [10, 11, 12] },
];

const entryMonth = ref<Record<string, number>>({});
const retentionMonth = ref<Record<string, number>>({});
const appointMonth = ref<Record<string, number>>({});
const retentionQuarter = ref<number[]>([0, 0, 0, 0]);
const appointQuarter = ref<number[]>([0, 0, 0, 0]);
const retentionYear = ref(0);
const appointYear = ref(0);

const computedEntryQuarter = computed(() => {
  return quarters.map(q => q.months.reduce((sum, m) => sum + (entryMonth.value[`${currentYear.value}-${m}`] || 0), 0));
});
const computedEntryYear = computed(() => {
  let total = 0;
  for (let m = 1; m <= 12; m++) total += entryMonth.value[`${currentYear.value}-${m}`] || 0;
  return total;
});

function changeYear(delta: number) { currentYear.value += delta; }

async function loadData() {
  const year = currentYear.value;
  const center = props.region;
  const monthReqs = Array.from({ length: 12 }, (_, i) => fetchTarget({ viewType: 'month', periodKey: `${year}-${String(i+1).padStart(2,'0')}`, center }));
  const quarterReqs = [1,2,3,4].map(q => fetchTarget({ viewType: 'quarter', periodKey: `${year}-Q${q}`, center }));
  const yearReq = fetchTarget({ viewType: 'year', periodKey: `${year}`, center });

  const [monthResults, quarterResults, yearResult] = await Promise.all([Promise.all(monthReqs), Promise.all(quarterReqs), yearReq]);

  monthResults.forEach((res: any, idx) => {
    const key = `${year}-${idx+1}`;
    const t = res?.data;
    entryMonth.value[key] = t?.entryTarget || 0;
    retentionMonth.value[key] = t?.retentionTarget || 0;
    appointMonth.value[key] = t?.appointmentTarget || 0;
  });
  quarterResults.forEach((res: any, idx) => {
    const t = res?.data;
    retentionQuarter.value[idx] = t?.retentionTarget || 0;
    appointQuarter.value[idx] = t?.appointmentTarget || 0;
  });
  const yr = (yearResult as any)?.data;
  retentionYear.value = yr?.retentionTarget || 0;
  appointYear.value = yr?.appointmentTarget || 0;
}

async function handleSave() {
  const year = currentYear.value;
  const center = props.region;
  const saveReqs: Promise<any>[] = [];

  for (let m = 1; m <= 12; m++) {
    const key = `${year}-${m}`;
    saveReqs.push(saveTarget({
      viewType: 'month', periodKey: `${year}-${String(m).padStart(2,'0')}`, center,
      entryTarget: entryMonth.value[key] || 0,
      retentionTarget: retentionMonth.value[key] || 0,
      appointmentTarget: appointMonth.value[key] || 0,
    }));
  }
  for (let q = 1; q <= 4; q++) {
    saveReqs.push(saveTarget({
      viewType: 'quarter', periodKey: `${year}-Q${q}`, center,
      entryTarget: computedEntryQuarter.value[q-1],
      retentionTarget: retentionQuarter.value[q-1] || 0,
      appointmentTarget: appointQuarter.value[q-1] || 0,
    }));
  }
  saveReqs.push(saveTarget({
    viewType: 'year', periodKey: `${year}`, center,
    entryTarget: computedEntryYear.value,
    retentionTarget: retentionYear.value,
    appointmentTarget: appointYear.value,
  }));

  await Promise.all(saveReqs);
  isEditing.value = false;
  emit('saved');
}

function handleEdit() { isEditing.value = true; }
function handleClose(show: boolean) { if (!show) emit('update:visible', false); }

watch(currentYear, loadData);
watch(() => props.visible, (val) => { if (val) { isEditing.value = false; loadData(); } });
</script>

<style scoped>
.target-table th, .target-table td {
  padding: 10px 8px;
  border-bottom: 1px solid rgba(0, 0, 0, 0.06);
}
.target-table th {
  background: rgba(245, 245, 247, 0.6);
  font-weight: 600;
  color: #1d1d1f;
}
:global(html.dark) .target-table th,
:global(html.dark) .target-table td {
  border-color: rgba(255, 255, 255, 0.1);
}
:global(html.dark) .target-table th {
  background: rgba(44, 44, 46, 0.4);
  color: #fff;
}
</style>
