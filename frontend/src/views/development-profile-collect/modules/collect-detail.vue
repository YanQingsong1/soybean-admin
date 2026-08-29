<script setup lang="ts">
import { ref, computed } from 'vue';
import {
  NCard,
  NButton,
  NInput,
  NSelect,
  NDatePicker,
  NTag,
  NSpin,
  NEmpty,
  useMessage,
  useDialog,
} from 'naive-ui';
import {
  updateCollectExtraInfo,
  createCollectNode,
  updateCollectNode,
  deleteCollectNode,
  submitCollectProfile,
} from '@/service/api/development-profile-collect';
import {
  nodeTypeIcon,
  trainingDirectionOptions,
  targetCityOptions,
  transferIntentOptions,
} from '@/constants/business/development-profile';

const props = defineProps<{
  profile: Api.DevelopmentProfile.Entry;
  nodes: Api.DevelopmentProfile.Node.Entry[];
}>();

const emit = defineEmits<{
  (e: 'back'): void;
}>();

const message = useMessage();
const dialog = useDialog();

// ===== 扩展信息（语言水平 + 意向信息） =====
const extraInfo = ref<Api.DevelopmentProfile.ExtraInfo>({ ...(props.profile.extraInfo || {}) });

// 提交状态
const submitting = ref(false);
const submitted = computed(() => !!extraInfo.value.submittedAt);
const submittedDisplay = computed(() => {
  const ts = extraInfo.value.submittedAt;
  if (!ts) return '';
  const d = new Date(ts);
  if (isNaN(d.getTime())) return String(ts);
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  const hh = String(d.getHours()).padStart(2, '0');
  const mm = String(d.getMinutes()).padStart(2, '0');
  return `${y}-${m}-${day} ${hh}:${mm}`;
});

function handleSubmit() {
  dialog.warning({
    title: '确认提交',
    content: '事关自己的成长与选拔，请如实提交自己的信息',
    positiveText: '确认提交',
    negativeText: '取消',
    onPositiveClick: async () => {
      submitting.value = true;
      const { error } = await submitCollectProfile(props.profile.id);
      submitting.value = false;
      if (error) {
        message.error(error.response?.data?.message || '提交失败');
        return;
      }
      extraInfo.value.submittedAt = new Date().toISOString();
      message.success('提交成功');
    },
  });
}

// 意向岗位 / 意向城市 / 外调意愿 预设选项
const targetPositionSelectOptions = computed(() =>
  trainingDirectionOptions.map((v) => ({ label: v, value: v }))
);
const targetCitySelectOptions = computed(() =>
  targetCityOptions.map((v) => ({ label: v, value: v }))
);
const transferIntentSelectOptions = computed(() =>
  transferIntentOptions.map((v) => ({ label: v, value: v }))
);

// 解析入职日期（兼容字符串/时间戳/Date）
function parseEntryDate(d: string | number | Date | null | undefined): Date | null {
  if (!d) return null;
  let dt: Date;
  if (d instanceof Date) {
    dt = d;
  } else if (typeof d === 'number') {
    dt = new Date(d);
  } else {
    const pureDate = /^(\d{4})[-/.](\d{1,2})[-/.](\d{1,2})$/.exec(d);
    if (pureDate) {
      const [, y, m, day] = pureDate;
      dt = new Date(Number(y), Number(m) - 1, Number(day));
    } else {
      dt = new Date(d);
    }
  }
  return isNaN(dt.getTime()) ? null : dt;
}

// 成长阶段自动计算：≤30 天 轮岗期，31-60 天 定岗期，>60 天 代管期
const autoGrowthStage = computed(() => {
  const dt = parseEntryDate(props.profile.entryDate);
  if (!dt) return '';
  const now = new Date();
  const diffDays = Math.floor((now.getTime() - dt.getTime()) / (1000 * 60 * 60 * 24));
  if (diffDays <= 30) return '轮岗期';
  if (diffDays <= 60) return '定岗期';
  return '代管期';
});

// 下次选拔时间自动计算：入职满 90 天可参加选拔
const autoNextSelectionDate = computed(() => {
  const dt = parseEntryDate(props.profile.entryDate);
  if (!dt) return '';
  const selectionTs = dt.getTime() + 90 * 24 * 60 * 60 * 1000;
  return formatDate(selectionTs);
});

// 语言水平编辑
const editingEnglish = ref(false);
const englishDraft = ref(extraInfo.value.englishLevel || '');
function startEditEnglish() {
  englishDraft.value = extraInfo.value.englishLevel || '';
  editingEnglish.value = true;
}
async function saveEnglish() {
  const patch: Api.DevelopmentProfile.ExtraInfo = { englishLevel: englishDraft.value };
  const { error } = await updateCollectExtraInfo(props.profile.id, patch);
  if (error) {
    message.error(error.response?.data?.message || '保存失败');
    return;
  }
  extraInfo.value.englishLevel = englishDraft.value;
  editingEnglish.value = false;
  message.success('保存成功');
}

// 意向信息编辑
const editingIntention = ref(false);
const intentionDraft = ref({
  targetPositions: [] as string[],
  targetCities: [] as string[],
  transferIntent: [] as string[],
});
function startEditIntention() {
  intentionDraft.value = {
    targetPositions: [...(extraInfo.value.targetPositions || [])],
    targetCities: [...(extraInfo.value.targetCities || [])],
    transferIntent: [...(extraInfo.value.transferIntent || [])],
  };
  editingIntention.value = true;
}
function cancelEditIntention() {
  editingIntention.value = false;
}
async function saveIntention() {
  const patch: Api.DevelopmentProfile.ExtraInfo = {
    targetPositions: intentionDraft.value.targetPositions,
    targetCities: intentionDraft.value.targetCities,
    transferIntent: intentionDraft.value.transferIntent,
  };
  const { error } = await updateCollectExtraInfo(props.profile.id, patch);
  if (error) {
    message.error(error.response?.data?.message || '保存失败');
    return;
  }
  extraInfo.value.targetPositions = intentionDraft.value.targetPositions;
  extraInfo.value.targetCities = intentionDraft.value.targetCities;
  extraInfo.value.transferIntent = intentionDraft.value.transferIntent;
  editingIntention.value = false;
  message.success('保存成功');
}

// ===== 节点（轮岗/定岗/代管） =====
type CollectNodeType = 'job_rotation' | 'job_fixation' | 'agent';

const nodeGroups: { type: CollectNodeType; label: string; icon: string }[] = [
  { type: 'job_rotation', label: '轮岗情况', icon: nodeTypeIcon.job_rotation },
  { type: 'job_fixation', label: '定岗情况', icon: nodeTypeIcon.job_fixation },
  { type: 'agent', label: '代管情况', icon: nodeTypeIcon.agent },
];

const nodes = ref<Api.DevelopmentProfile.Node.Entry[]>([...props.nodes]);

function groupNodes(type: string) {
  return nodes.value.filter((n) => n.nodeType === type);
}

// 内联编辑状态
const editingNodeId = ref<number | null>(null);
const editDraft = ref<Record<string, any>>({});

// 新增状态（每个分组独立）
const addingType = ref<CollectNodeType | null>(null);
const addDraft = ref<Record<string, any>>({});

function emptyNodeData() {
  return { position: '', mentor: '', startDate: null, endDate: null };
}

function startEdit(node: Api.DevelopmentProfile.Node.Entry) {
  editingNodeId.value = node.id;
  editDraft.value = JSON.parse(JSON.stringify(node.nodeData || emptyNodeData()));
}

function cancelEdit() {
  editingNodeId.value = null;
  editDraft.value = {};
}

async function saveEdit(node: Api.DevelopmentProfile.Node.Entry) {
  const { error, data } = await updateCollectNode(node.id, { nodeData: editDraft.value });
  if (error) {
    message.error(error.response?.data?.message || '保存失败');
    return;
  }
  if (data) {
    const idx = nodes.value.findIndex((n) => n.id === node.id);
    if (idx !== -1) nodes.value[idx] = data as Api.DevelopmentProfile.Node.Entry;
  }
  cancelEdit();
  message.success('保存成功');
}

async function removeNode(node: Api.DevelopmentProfile.Node.Entry) {
  const { error } = await deleteCollectNode(node.id);
  if (error) {
    message.error(error.response?.data?.message || '删除失败');
    return;
  }
  nodes.value = nodes.value.filter((n) => n.id !== node.id);
  message.success('删除成功');
}

function openAdd(type: CollectNodeType) {
  addingType.value = type;
  addDraft.value = emptyNodeData();
}

function cancelAdd() {
  addingType.value = null;
  addDraft.value = {};
}

async function saveAdd(type: CollectNodeType) {
  const titleMap: Record<CollectNodeType, string> = {
    job_rotation: '轮岗',
    job_fixation: '定岗',
    agent: '代管',
  };
  const { error, data } = await createCollectNode({
    profileId: props.profile.id,
    nodeType: type,
    title: titleMap[type],
    nodeData: addDraft.value,
  });
  if (error) {
    message.error(error.response?.data?.message || '新增失败');
    return;
  }
  if (data) {
    nodes.value.push(data as Api.DevelopmentProfile.Node.Entry);
    nodes.value.sort((a, b) => a.sortOrder - b.sortOrder);
  }
  cancelAdd();
  message.success('新增成功');
}

// 日期格式化
function formatDate(val: any): string {
  if (!val) return '-';
  if (typeof val === 'number') {
    const d = new Date(val);
    if (isNaN(d.getTime())) return '-';
    const y = d.getFullYear();
    const m = String(d.getMonth() + 1).padStart(2, '0');
    const day = String(d.getDate()).padStart(2, '0');
    return `${y}-${m}-${day}`;
  }
  return String(val);
}

const entryDisplay = computed(() => formatDate(props.profile.entryDate));
</script>

<template>
  <div class="collect-detail">
    <!-- 顶部标题栏 -->
    <div class="detail-topbar">
      <button class="back-btn" @click="emit('back')">
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"><polyline points="15 18 9 12 15 6"/></svg>
      </button>
      <div class="topbar-title">发展档案信息</div>
      <NTag v-if="submitted" type="success" size="small" round class="topbar-status">已提交</NTag>
      <div class="topbar-avatar">{{ profile.name?.charAt(0) || '?' }}</div>
    </div>

    <div class="detail-scroll">
      <!-- 基本信息卡片 -->
      <NCard :bordered="false" class="block-card basic-card">
        <div class="block-title">
          <span class="block-dot basic-dot"></span>
          基本信息
        </div>
        <div class="info-list">
          <div class="info-item">
            <span class="info-label">姓名</span>
            <span class="info-value">{{ profile.name || '-' }}</span>
          </div>
          <div class="info-item">
            <span class="info-label">工号</span>
            <span class="info-value">{{ profile.employeeId || '-' }}</span>
          </div>
          <div class="info-item">
            <span class="info-label">性别</span>
            <span class="info-value">{{ profile.gender === 'female' ? '女' : '男' }}</span>
          </div>
          <div class="info-item">
            <span class="info-label">年龄</span>
            <span class="info-value">{{ profile.age != null ? `${profile.age}岁` : '-' }}</span>
          </div>
          <div class="info-item">
            <span class="info-label">学历</span>
            <span class="info-value">{{ profile.educationTag || '-' }}</span>
          </div>
          <div class="info-item">
            <span class="info-label">专业</span>
            <span class="info-value">{{ profile.major || '-' }}</span>
          </div>
          <div class="info-item">
            <span class="info-label">所在中心</span>
            <span class="info-value">{{ profile.center || '-' }}</span>
          </div>
          <div class="info-item">
            <span class="info-label">入职日期</span>
            <span class="info-value">{{ entryDisplay }}</span>
          </div>
          <!-- 语言水平：可编辑 -->
          <div class="info-item lang-item">
            <span class="info-label">语言水平</span>
            <div class="lang-control">
              <template v-if="!editingEnglish">
                <span class="info-value">{{ extraInfo.englishLevel || '-' }}</span>
                <button v-if="!submitted" class="link-btn" @click="startEditEnglish">修改</button>
              </template>
              <template v-else>
                <NInput v-model:value="englishDraft" placeholder="如：CET-6" size="small" />
                <div class="mini-actions">
                  <NButton size="tiny" @click="editingEnglish = false">取消</NButton>
                  <NButton size="tiny" type="primary" @click="saveEnglish">保存</NButton>
                </div>
              </template>
            </div>
          </div>
        </div>
      </NCard>

      <!-- 成长信息卡片（只读） -->
      <NCard :bordered="false" class="block-card growth-card">
        <div class="block-title">
          <span class="block-dot growth-dot"></span>
          成长信息
        </div>
        <div class="info-list">
          <div class="info-item">
            <span class="info-label">培养方向</span>
            <span class="info-value">{{ profile.trainingDirection || '-' }}</span>
          </div>
          <div class="info-item">
            <span class="info-label">成长阶段</span>
            <span class="info-value">
              <NTag v-if="autoGrowthStage" size="small">{{ autoGrowthStage }}</NTag>
              <span v-else>-</span>
            </span>
          </div>
          <div class="info-item">
            <span class="info-label">选拔情况</span>
            <span class="info-value">{{ extraInfo.selectionStatus || '-' }}</span>
          </div>
          <div class="info-item">
            <span class="info-label">下次选拔</span>
            <span class="info-value">{{ autoNextSelectionDate || '-' }}</span>
          </div>
        </div>
      </NCard>

      <!-- 意向信息卡片（可编辑） -->
      <NCard :bordered="false" class="block-card intention-card">
        <div class="block-title">
          <span class="block-dot intention-dot"></span>
          意向信息
          <button v-if="!editingIntention && !submitted" class="link-btn title-action" @click="startEditIntention">编辑</button>
        </div>

        <template v-if="!editingIntention">
          <div class="intention-block">
            <div class="intention-label">意向岗位</div>
            <div class="tag-row">
              <NTag v-for="(p, i) in extraInfo.targetPositions" :key="`p${i}`" size="small" round>{{ p }}</NTag>
              <span v-if="!extraInfo.targetPositions?.length" class="empty-text">-</span>
            </div>
          </div>
          <div class="intention-block">
            <div class="intention-label">意向城市</div>
            <div class="tag-row">
              <NTag v-for="(c, i) in extraInfo.targetCities" :key="`c${i}`" size="small">{{ c }}</NTag>
              <span v-if="!extraInfo.targetCities?.length" class="empty-text">-</span>
            </div>
          </div>
          <div class="intention-block">
            <div class="intention-label">外调意愿</div>
            <div class="tag-row">
              <NTag v-for="(t, i) in extraInfo.transferIntent" :key="`t${i}`" size="small" type="warning">{{ t }}</NTag>
              <span v-if="!extraInfo.transferIntent?.length" class="empty-text">-</span>
            </div>
          </div>
        </template>

        <template v-else>
          <div class="intention-edit">
            <div class="edit-field">
              <div class="edit-label">意向岗位</div>
              <NSelect
                v-model:value="intentionDraft.targetPositions"
                :options="targetPositionSelectOptions"
                multiple
                filterable
                tag
                placeholder="选择或输入岗位"
              />
            </div>
            <div class="edit-field">
              <div class="edit-label">意向城市</div>
              <NSelect
                v-model:value="intentionDraft.targetCities"
                :options="targetCitySelectOptions"
                multiple
                filterable
                tag
                placeholder="选择或输入城市"
              />
            </div>
            <div class="edit-field">
              <div class="edit-label">外调意愿</div>
              <NSelect
                v-model:value="intentionDraft.transferIntent"
                :options="transferIntentSelectOptions"
                multiple
                filterable
                placeholder="选择外调意愿"
              />
            </div>
            <div class="form-actions">
              <NButton size="small" @click="cancelEditIntention">取消</NButton>
              <NButton size="small" type="primary" @click="saveIntention">保存</NButton>
            </div>
          </div>
        </template>
      </NCard>

      <!-- 三类节点：轮岗 / 定岗 / 代管 -->
      <NCard
        v-for="group in nodeGroups"
        :key="group.type"
        :bordered="false"
        class="block-card node-card"
      >
        <div class="block-title">
          <span class="block-dot node-dot">{{ group.icon }}</span>
          {{ group.label }}
          <span class="node-count">{{ groupNodes(group.type).length }}</span>
          <button v-if="!submitted" class="link-btn title-action" @click="openAdd(group.type)">+ 新增</button>
        </div>

        <!-- 新增表单 -->
        <div v-if="addingType === group.type" class="node-edit-form">
          <div class="form-row">
            <span class="form-label">岗位</span>
            <NInput v-model:value="addDraft.position" placeholder="请输入岗位" size="small" />
          </div>
          <div class="form-row">
            <span class="form-label">导师</span>
            <NInput v-model:value="addDraft.mentor" placeholder="请输入导师" size="small" />
          </div>
          <div class="form-row">
            <span class="form-label">开始时间</span>
            <NDatePicker
              v-model:value="addDraft.startDate"
              type="date"
              value-format="yyyy-MM-dd"
              placeholder="选择日期"
              size="small"
              style="width: 100%"
            />
          </div>
          <div class="form-row">
            <span class="form-label">结束时间</span>
            <NDatePicker
              v-model:value="addDraft.endDate"
              type="date"
              value-format="yyyy-MM-dd"
              placeholder="选择日期"
              size="small"
              style="width: 100%"
            />
          </div>
          <div class="form-actions">
            <NButton size="small" @click="cancelAdd">取消</NButton>
            <NButton size="small" type="primary" @click="saveAdd(group.type)">确认新增</NButton>
          </div>
        </div>

        <!-- 节点列表 -->
        <div v-if="groupNodes(group.type).length" class="node-list">
          <div
            v-for="node in groupNodes(group.type)"
            :key="node.id"
            class="node-item"
          >
            <template v-if="editingNodeId !== node.id">
              <div class="node-item-row">
                <span class="node-item-label">岗位</span>
                <span class="node-item-value">{{ (node.nodeData as any)?.position || '-' }}</span>
              </div>
              <div class="node-item-row">
                <span class="node-item-label">导师</span>
                <span class="node-item-value">{{ (node.nodeData as any)?.mentor || '-' }}</span>
              </div>
              <div class="node-item-row">
                <span class="node-item-label">起止</span>
                <span class="node-item-value mono">{{ formatDate((node.nodeData as any)?.startDate) }} ~ {{ formatDate((node.nodeData as any)?.endDate) }}</span>
              </div>
              <div class="node-item-actions">
                <button v-if="!submitted" class="link-btn" @click="startEdit(node)">编辑</button>
                <button v-if="!submitted" class="link-btn danger" @click="removeNode(node)">删除</button>
              </div>
            </template>
            <div v-else class="node-edit-form">
              <div class="form-row">
                <span class="form-label">岗位</span>
                <NInput v-model:value="editDraft.position" placeholder="请输入岗位" size="small" />
              </div>
              <div class="form-row">
                <span class="form-label">导师</span>
                <NInput v-model:value="editDraft.mentor" placeholder="请输入导师" size="small" />
              </div>
              <div class="form-row">
                <span class="form-label">开始时间</span>
                <NDatePicker
                  v-model:value="editDraft.startDate"
                  type="date"
                  value-format="yyyy-MM-dd"
                  placeholder="选择日期"
                  size="small"
                  style="width: 100%"
                />
              </div>
              <div class="form-row">
                <span class="form-label">结束时间</span>
                <NDatePicker
                  v-model:value="editDraft.endDate"
                  type="date"
                  value-format="yyyy-MM-dd"
                  placeholder="选择日期"
                  size="small"
                  style="width: 100%"
                />
              </div>
              <div class="form-actions">
                <NButton size="small" @click="cancelEdit">取消</NButton>
                <NButton size="small" type="primary" @click="saveEdit(node)">保存</NButton>
              </div>
            </div>
          </div>
        </div>
        <NEmpty v-else description="暂无记录" style="margin: 12px 0" />
      </NCard>

      <!-- 提交栏 -->
      <div class="submit-bar">
        <template v-if="submitted">
          <NTag type="success" size="medium" round>已提交</NTag>
          <span class="submitted-time">提交时间：{{ submittedDisplay || '-' }}</span>
        </template>
        <NButton
          v-else
          type="primary"
          size="large"
          block
          :loading="submitting"
          @click="handleSubmit"
        >
          提交档案信息
        </NButton>
      </div>
    </div>
  </div>
</template>

<style scoped lang="scss">
.collect-detail {
  display: flex;
  flex-direction: column;
  height: 100%;
  background: #f5f7fa;
}

.detail-topbar {
  display: flex;
  align-items: center;
  gap: 12px;
  padding: 12px 16px;
  background: linear-gradient(135deg, #1e40af 0%, #3b82f6 100%);
  color: #fff;
  flex-shrink: 0;
  box-shadow: 0 2px 8px rgba(30, 64, 175, 0.25);
}

.back-btn {
  width: 32px;
  height: 32px;
  border: none;
  background: rgba(255, 255, 255, 0.2);
  border-radius: 8px;
  color: #fff;
  display: flex;
  align-items: center;
  justify-content: center;
  cursor: pointer;

  svg {
    width: 18px;
    height: 18px;
  }
}

.topbar-title {
  flex: 1;
  font-size: 16px;
  font-weight: 600;
}

.topbar-avatar {
  width: 32px;
  height: 32px;
  border-radius: 50%;
  background: rgba(255, 255, 255, 0.25);
  display: flex;
  align-items: center;
  justify-content: center;
  font-weight: 600;
  font-size: 14px;
}

.topbar-status {
  margin-left: auto;
  margin-right: 12px;
}

.detail-scroll {
  flex: 1;
  overflow-y: auto;
  padding: 12px;
  -webkit-overflow-scrolling: touch;
}

.block-card {
  margin-bottom: 12px;
  border-radius: 12px;
  overflow: hidden;
  box-shadow: 0 1px 3px rgba(0, 0, 0, 0.06);

  :deep(.n-card__content) {
    padding: 14px;
  }
}

.block-title {
  display: flex;
  align-items: center;
  gap: 8px;
  font-size: 15px;
  font-weight: 600;
  color: #1a2332;
  margin-bottom: 12px;
  padding-bottom: 10px;
  border-bottom: 1px solid #f1f5f9;
}

.block-dot {
  width: 6px;
  height: 18px;
  border-radius: 3px;
  flex-shrink: 0;
}

.basic-dot { background: #3b82f6; }
.growth-dot { background: #22c55e; }
.intention-dot { background: #f59e0b; }
.node-dot {
  width: auto;
  height: auto;
  background: transparent;
  font-size: 16px;
}

.node-count {
  font-size: 12px;
  color: #94a3b8;
  font-weight: 400;
  margin-left: -4px;
}

.title-action {
  margin-left: auto;
}

.info-list {
  display: flex;
  flex-direction: column;
  gap: 10px;
}

.info-item {
  display: flex;
  align-items: center;
  gap: 12px;
  font-size: 14px;
}

.info-label {
  color: #94a3b8;
  width: 70px;
  flex-shrink: 0;
  font-size: 13px;
}

.info-value {
  color: #1f2937;
  font-weight: 500;
  flex: 1;
  word-break: break-all;
}

.info-value.mono {
  font-family: 'SF Mono', 'Menlo', monospace;
  font-size: 12px;
  color: #475569;
}

.lang-item {
  align-items: flex-start;
}

.lang-control {
  flex: 1;
  display: flex;
  align-items: center;
  gap: 8px;
  flex-wrap: wrap;

  .info-value {
    flex: none;
  }
}

.mini-actions {
  display: flex;
  gap: 6px;
}

.link-btn {
  border: none;
  background: transparent;
  color: #1e6fff;
  font-size: 13px;
  cursor: pointer;
  padding: 2px 4px;

  &.danger {
    color: #ef4444;
  }

  &:hover {
    text-decoration: underline;
  }
}

.intention-block {
  margin-bottom: 12px;

  &:last-child {
    margin-bottom: 0;
  }
}

.intention-label {
  font-size: 13px;
  color: #94a3b8;
  margin-bottom: 6px;
}

.tag-row {
  display: flex;
  flex-wrap: wrap;
  gap: 6px;
}

.empty-text {
  color: #cbd5e1;
}

.intention-edit {
  display: flex;
  flex-direction: column;
  gap: 12px;
}

.edit-field {
  display: flex;
  flex-direction: column;
  gap: 6px;
}

.edit-label {
  font-size: 13px;
  color: #64748b;
}

.form-actions {
  display: flex;
  justify-content: flex-end;
  gap: 8px;
  margin-top: 4px;
}

/* 节点表单 */
.node-edit-form {
  background: #f8fafc;
  border: 1px solid #e2e8f0;
  border-radius: 8px;
  padding: 12px;
  margin-bottom: 12px;
}

.form-row {
  display: flex;
  flex-direction: column;
  gap: 4px;
  margin-bottom: 10px;

  &:last-of-type {
    margin-bottom: 0;
  }
}

.form-label {
  font-size: 12px;
  color: #64748b;
}

.node-list {
  display: flex;
  flex-direction: column;
  gap: 10px;
}

.node-item {
  background: #f8fafc;
  border: 1px solid #e2e8f0;
  border-radius: 8px;
  padding: 10px 12px;
}

.node-item-row {
  display: flex;
  gap: 8px;
  font-size: 13px;
  margin-bottom: 4px;

  &:last-of-type {
    margin-bottom: 0;
  }
}

.node-item-label {
  color: #94a3b8;
  width: 40px;
  flex-shrink: 0;
}

.node-item-value {
  color: #1f2937;
  font-weight: 500;
  flex: 1;
  word-break: break-all;

  &.mono {
    font-family: 'SF Mono', 'Menlo', monospace;
    font-size: 12px;
    color: #475569;
  }
}

.node-item-actions {
  display: flex;
  gap: 12px;
  justify-content: flex-end;
  margin-top: 8px;
  padding-top: 8px;
  border-top: 1px dashed #e2e8f0;
}

.submit-bar {
  display: flex;
  align-items: center;
  justify-content: center;
  gap: 12px;
  padding: 16px 0 24px;
}

.submitted-time {
  color: #64748b;
  font-size: 13px;
}
</style>
