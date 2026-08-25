<script setup lang="tsx">
import { ref, onMounted, onBeforeUnmount, computed } from 'vue';
import { onBeforeRouteLeave, useRouter } from 'vue-router';
import { NCard, NButton, useMessage } from 'naive-ui';
import { Icon } from '@iconify/vue';
import {
  fetchProvinceIndicators,
  fetchCenterIndicators,
} from '@/service/api/dashboard1';
import IndicatorSettingsDrawer from './modules/Indicator-settings-drawer.vue';
import ProvinceSection from './modules/ProvinceSection.vue';
import ProvinceCard from './modules/ProvinceCard.vue';
import CenterTable from './modules/CenterTable.vue';

const message = useMessage();
const router = useRouter();
const provinceData = ref<Api.Dashboard1.ProvinceIndicators | null>(null);
const centerRawData = ref<Api.Dashboard1.CenterIndicatorsItem[]>([]);
const showSettings = ref(false);
const periodType = ref<'month' | 'quarter'>('month');
const currentPeriod = ref(getCurrentMonthPeriod());
let isUnmounted = false;

function getCurrentMonthPeriod(): string {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  return `${y}-${m}`;
}

function getCurrentQuarterPeriod(): string {
  const now = new Date();
  const y = now.getFullYear();
  const q = Math.ceil((now.getMonth() + 1) / 3);
  return `${y}-Q${q}`;
}

function switchPeriod(type: 'month' | 'quarter') {
  periodType.value = type;
  currentPeriod.value = type === 'month' ? getCurrentMonthPeriod() : getCurrentQuarterPeriod();
  loadData();
}

async function loadData() {
  try {
    const [provRes, centerRes] = await Promise.all([
      fetchProvinceIndicators(currentPeriod.value),
      fetchCenterIndicators(currentPeriod.value),
    ]);
    if (isUnmounted) return;
    provinceData.value = (provRes.data as any) || {};
    centerRawData.value = (centerRes.data as any) || [];
  } catch {
    if (!isUnmounted) message.error('加载看板数据失败');
  }
}

onMounted(() => {
  isUnmounted = false;
  loadData();
});

onBeforeRouteLeave(() => {
  showSettings.value = false;
  isUnmounted = true;
});

onBeforeUnmount(() => {
  isUnmounted = true;
});

// 中心数据拍平
const centerManagerData = computed(() =>
  centerRawData.value.map((d) => ({ center: d.center, ...d.supervisorUndergraduate })),
);
const centerTeamLeaderData = computed(() =>
  centerRawData.value.map((d) => ({ center: d.center, ...d.teamLeaderCollege })),
);
const centerFourModernData = computed(() =>
  centerRawData.value.map((d) => ({ center: d.center, ...d.fourModernizations })),
);
const centerReserveData = computed(() =>
  centerRawData.value.map((d) => ({ center: d.center, ...d.reserveTeam })),
);

const percentRender = (value: number) => (value != null ? value.toFixed(2) + '%' : '-');
const numberRender = (value: number) => (value != null ? value : '-');

// ---------- 新增：跳转到员工明细页的辅助函数 ----------
function getIndicatorQueryParams(
  center: string,
  indicatorType: string,
  columnKey: string,
): Record<string, string> {
  const base: Record<string, string> = { center };
  switch (indicatorType) {
    case 'supervisor_ug':
      base.position = '操作主管,中心工艺工程主管,中心运能调度主管,中心质量监督控制主管,中心工艺工程经理,中心运能调度经理,中心质量监督控制经理';
      if (columnKey === 'ugCount') {
        base.educationExclude = '民办,大专,高中,中专,初中,null';
      } else if (columnKey === 'nonUgCount') {
        base.educationInclude = '民办,大专,高中,中专,初中,null';
      }
      break;
    case 'team_leader_college':
      base.position = '操作组长';
      if (columnKey === 'collegeCount') {
        base.educationExclude = '民办大专,高中,初中,中专,null';
      } else if (columnKey === 'ugCount') {
        base.educationExclude = '大专,高中,初中,民办,中专,null';
      } else if (columnKey === 'otherCount') {
        base.educationInclude = '民办大专,高中,中专,初中,null';
      }
      break;
    case 'four_modern':
      base.jobLevel = 'P,T,PG,TG';
      if (columnKey === 'ugCount') {
        base.educationExclude = '民办,大专,高中,中专,初中,null';
      } else if (columnKey === 'nonUgCount') {
        base.educationInclude = '民办,大专,高中,中专,初中,null';
      }
      break;
    case 'reserve_team':
      if (columnKey === 'managers') {
        base.selectionTag = '经理';
      } else if (columnKey === 'supervisors') {
        base.selectionTag = '主管';
      } else if (columnKey === 'groupLeaderPT') {
        base.selectionTag = '组长';
      }
      break;
  }
  return base;
}

/** 生成可点击的人数列定义，点击后跳转到员工明细 */
function createNumberColumn(title: string, key: string, indicatorType: string) {
  return {
    title,
    key,
    render(row: any) {
      const value = row[key];
      if (value == null) return '-';
      const query = getIndicatorQueryParams(row.center, indicatorType, key);
      return (
        <NButton
          text
          type="primary"
          onClick={() => router.push({ path: '/employee/employee', query })}
          style="padding: 0; min-width: auto; font-variant-numeric: tabular-nums;"
        >
          {value}
        </NButton>
      );
    },
  };
}

// 表格列定义（使用 createNumberColumn 替代原有的人数列）
const managerColumns = [
  { title: '完成值', key: 'completion', render: (row: any) => percentRender(row.completion) },
  { title: '目标值', key: 'target', render: (row: any) => percentRender(row.target) },
  { title: '基础值', key: 'basic', render: (row: any) => percentRender(row.basic) },
  createNumberColumn('本科人数', 'ugCount', 'supervisor_ug'),
  createNumberColumn('非本科人数', 'nonUgCount', 'supervisor_ug'),
  createNumberColumn('全部人数', 'total', 'supervisor_ug'),
];

const teamLeaderColumns = [
  { title: '完成值', key: 'completion', render: (row: any) => percentRender(row.completion) },
  { title: '目标值', key: 'target', render: (row: any) => percentRender(row.target) },
  { title: '基础值', key: 'basic', render: (row: any) => percentRender(row.basic) },
  createNumberColumn('大专以上', 'collegeCount', 'team_leader_college'),
  createNumberColumn('本科人数', 'ugCount', 'team_leader_college'),
  createNumberColumn('其他', 'otherCount', 'team_leader_college'),
  createNumberColumn('全部人数', 'total', 'team_leader_college'),
];

const fourModernColumns = [
  { title: '完成值', key: 'completion', render: (row: any) => percentRender(row.completion) },
  { title: '目标值', key: 'target', render: (row: any) => percentRender(row.target) },
  { title: '基础值', key: 'basic', render: (row: any) => percentRender(row.basic) },
  createNumberColumn('本科人数', 'ugCount', 'four_modern'),
  createNumberColumn('非本科人数', 'nonUgCount', 'four_modern'),
  createNumberColumn('全部人数', 'total', 'four_modern'),
];

const reserveColumns = [
  { title: '完成值', key: 'completion', render: (row: any) => numberRender(row.completion) },
  { title: '目标值', key: 'target', render: (row: any) => numberRender(row.target) },
  { title: '基础值', key: 'basic', render: (row: any) => numberRender(row.basic) },
  createNumberColumn('经理级', 'managers', 'reserve_team'),
  createNumberColumn('主管级', 'supervisors', 'reserve_team'),
  createNumberColumn('组长/PT', 'groupLeaderPT', 'reserve_team'),
];
</script>

<template>
  <div class="min-h-screen fade-in-up">
    <div class="max-w-[1600px] mx-auto px-16px py-24px">
      <!-- 顶部：标题 + 时间段切换 + 设置按钮 -->
      <div class="flex justify-between items-center mb-24px">
        <h1 class="text-28px font-bold tracking-tight text-[#1d1d1f] dark:text-white">人才数据看板</h1>
        <div class="flex items-center gap-12px">
          <NButton
            :type="periodType === 'month' ? 'primary' : 'default'"
            round
            size="small"
            @click="switchPeriod('month')"
          >本月</NButton>
          <NButton
            :type="periodType === 'quarter' ? 'primary' : 'default'"
            round
            size="small"
            @click="switchPeriod('quarter')"
          >本季度</NButton>
          <NButton round @click="showSettings = true">
            <template #icon>
              <Icon icon="ant-design:setting-outlined" :width="18" />
            </template>
            指标设置
          </NButton>
        </div>
      </div>

      <!-- 省区指标 -->
      <div class="mb-32px">
        <h2 class="text-20px font-semibold mb-16px flex items-center gap-8px text-[#1d1d1f] dark:text-white">
          <span class="w-4px h-20px bg-[#0071e3] rounded-full inline-block"></span>
          一、省区指标
        </h2>

        <ProvinceSection
          v-if="provinceData?.supervisorUndergraduate"
          title="1. 主管本科指标"
          :items="provinceData.supervisorUndergraduate"
          :tooltips="{
            all: '省区所有主管级（M1-3，含区长）',
            network: '省区网管条线主管级（含区长）',
            operation: '省区、中心营运条线主管级',
          }"
        />

        <ProvinceSection
          v-if="provinceData?.fourModernizations"
          title="2. 四化人才指标"
          :items="provinceData.fourModernizations"
          :tooltips="{
            all: '省区所有P岗（含区域、中心P岗）',
            network: '省区网管条线P岗',
            operation: '省区、中心营运条线P/T岗',
          }"
        />

        <!-- 组长大专 & 后备队 并排，占 2/3 -->
        <div class="mb-24px w-full md:w-2/3">
          <div class="grid grid-cols-1 md:grid-cols-2 gap-24px">
            <div>
              <h3 class="text-lg font-medium mb-12px text-[#1d1d1f] dark:text-white">3. 组长大专占比</h3>
              <ProvinceCard
                v-if="provinceData?.teamLeaderCollege"
                title="组长大专占比"
                tooltip="大专以上学历占比"
                :data="provinceData.teamLeaderCollege"
              />
            </div>
            <div>
              <h3 class="text-lg font-medium mb-12px text-[#1d1d1f] dark:text-white">4. 后备队</h3>
              <ProvinceCard
                v-if="provinceData?.reserveTeam"
                title="后备队"
                tooltip="经理级选拔通过1人得3分，主管级选拔通过1人得1分"
                :data="provinceData.reserveTeam"
                :is-reserve-team="true"
              />
            </div>
          </div>
        </div>
      </div>

      <!-- 中心指标 -->
      <div>
        <h2 class="text-20px font-semibold mb-16px flex items-center gap-8px text-[#1d1d1f] dark:text-white">
          <span class="w-4px h-20px bg-[#0071e3] rounded-full inline-block"></span>
          二、中心指标
        </h2>

        <NCard :bordered="false" class="card-wrapper mb-16px">
          <h3 class="text-lg font-medium mb-12px text-[#1d1d1f] dark:text-white">1. 主管本科占比</h3>
          <CenterTable :columns="managerColumns" :data="centerManagerData" />
        </NCard>

        <NCard :bordered="false" class="card-wrapper mb-16px">
          <h3 class="text-lg font-medium mb-12px text-[#1d1d1f] dark:text-white">2. 组长大专占比</h3>
          <CenterTable :columns="teamLeaderColumns" :data="centerTeamLeaderData" />
        </NCard>

        <NCard :bordered="false" class="card-wrapper mb-16px">
          <h3 class="text-lg font-medium mb-12px text-[#1d1d1f] dark:text-white">3. 四化人才</h3>
          <CenterTable :columns="fourModernColumns" :data="centerFourModernData" />
        </NCard>

        <NCard :bordered="false" class="card-wrapper mb-16px">
          <h3 class="text-lg font-medium mb-12px text-[#1d1d1f] dark:text-white">4. 后备队</h3>
          <CenterTable :columns="reserveColumns" :data="centerReserveData" />
        </NCard>
      </div>
    </div>

    <IndicatorSettingsDrawer v-model:show="showSettings" @saved="loadData" />
  </div>
</template>
