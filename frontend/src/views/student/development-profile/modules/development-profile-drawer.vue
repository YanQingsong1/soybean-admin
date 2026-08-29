<script setup lang="tsx">
import { computed, ref, watch, onMounted, onUnmounted, nextTick } from 'vue';
import {
  NButton,
  NTag,
  NCard,
  NSelect,
  NForm,
  NFormItem,
  NInput,
  NEmpty,
  NModal,
} from 'naive-ui';
import {
  fetchNodesByProfile,
  createNode,
  updateNode,
  deleteNode,
} from '@/service/api/development-profile-node';
import {
  nodeTypeRecord,
  nodeTypeColor,
  nodeTypeIcon,
  trainingDirectionOptions,
  targetCityOptions,
  transferIntentOptions,
} from '@/constants/business/development-profile';
import NodeEditForm from './node-edit-form.vue';
import {
  updateProfileExtraInfo,
  updateProfileTrainingDirection,
} from '@/service/api/development-profile';

const props = defineProps<{
  show: boolean;
  profile: Api.DevelopmentProfile.Entry | null;
}>();

const emit = defineEmits<{
  (e: 'update:show', val: boolean): void;
  (e: 'refresh'): void;
}>();

function formatDate(dateStr: string | number | Date | null | undefined): string {
  if (!dateStr) return '-';
  try {
    let d: Date;
    if (dateStr instanceof Date) {
      d = dateStr;
    } else if (typeof dateStr === 'number') {
      d = new Date(dateStr);
    } else {
      // 处理字符串：优先按本地时区解析，避免 ISO 格式导致的跨时区日期偏移
      // 1) 如果是 yyyy-MM-dd 纯日期，直接拆分构造，不走 UTC 解析
      const pureDateMatch = /^(\d{4})[-/.](\d{1,2})[-/.](\d{1,2})$/.exec(dateStr);
      if (pureDateMatch) {
        const [, y, m, day] = pureDateMatch;
        d = new Date(Number(y), Number(m) - 1, Number(day));
      } else {
        // 2) 其他格式：先尝试标准解析；如果末尾带 Z 且看起来是日期 00:00，改为本地时区
        let s = dateStr;
        const isoMidnight = /^(\d{4}-\d{2}-\d{2})T00:00:00(\.\d+)?Z$/.exec(s);
        if (isoMidnight) {
          s = isoMidnight[1];
          const [y, m, day] = s.split('-');
          d = new Date(Number(y), Number(m) - 1, Number(day));
        } else {
          d = new Date(s);
        }
      }
    }
    if (isNaN(d.getTime())) return '-';
    const y = d.getFullYear();
    const m = String(d.getMonth() + 1).padStart(2, '0');
    const day = String(d.getDate()).padStart(2, '0');
    return `${y}.${m}.${day}`;
  } catch {
    return '-';
  }
}

// ===== 扩展信息 =====
const extraInfo = ref<Api.DevelopmentProfile.ExtraInfo>({});
const editingInfo = ref(false);

// 培养方向草稿（独立于 extraInfo，单独调用接口保存）
const trainingDirectionDraft = ref<string | null>(null);
const trainingDirectionSelectOptions = computed(() =>
  trainingDirectionOptions.map((v) => ({ label: v, value: v }))
);
const targetPositionSelectOptions = computed(() =>
  trainingDirectionOptions.map((v) => ({ label: v, value: v }))
);
const targetCitySelectOptions = computed(() =>
  targetCityOptions.map((v) => ({ label: v, value: v }))
);
const transferIntentSelectOptions = computed(() =>
  transferIntentOptions.map((v) => ({ label: v, value: v }))
);

// 基本信息派生数据
const entryDisplayDate = computed(() => {
  const d = props.profile?.entryDate;
  if (!d) return '';
  try {
    // 统一使用 formatDate 的时区安全逻辑
    const formatted = formatDate(d);
    return formatted === '-' ? '' : formatted;
  } catch {
    return '';
  }
});

// 解析入职日期为 Date 对象（兼容字符串/时间戳/Date）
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

// 入职月数（用于基本信息卡片展示）
const entryMonths = computed(() => {
  const dt = parseEntryDate(props.profile?.entryDate);
  if (!dt) return 0;
  const now = new Date();
  const months = (now.getFullYear() - dt.getFullYear()) * 12 + (now.getMonth() - dt.getMonth());
  return Math.max(0, months);
});

// 成长阶段自动计算：≤30 天 轮岗期，31-60 天 定岗期，>60 天 代管期
const autoGrowthStage = computed(() => {
  const dt = parseEntryDate(props.profile?.entryDate);
  if (!dt) return '';
  const now = new Date();
  const diffDays = Math.floor((now.getTime() - dt.getTime()) / (1000 * 60 * 60 * 24));
  if (diffDays <= 30) return '轮岗期';
  if (diffDays <= 60) return '定岗期';
  return '代管期';
});

// 下次选拔时间自动计算：入职满 90 天可参加选拔
const autoNextSelectionDate = computed(() => {
  const dt = parseEntryDate(props.profile?.entryDate);
  if (!dt) return '';
  const selectionDate = new Date(dt.getTime() + 90 * 24 * 60 * 60 * 1000);
  return formatDate(selectionDate);
});

const profileStatus = computed(() => autoGrowthStage.value || '');

function openEditInfo() {
  extraInfo.value = { ...(props.profile?.extraInfo || {}) };
  trainingDirectionDraft.value = props.profile?.trainingDirection ?? null;
  editingInfo.value = true;
}

function cancelEditInfo() {
  editingInfo.value = false;
  trainingDirectionDraft.value = null;
}

async function saveExtraInfo() {
  if (!props.profile) return;
  try {
    // 保存扩展信息（选拔情况等）
    await updateProfileExtraInfo(props.profile.id, extraInfo.value);
    // 若培养方向有变更，单独调用接口保存
    if (trainingDirectionDraft.value !== (props.profile.trainingDirection ?? null)) {
      await updateProfileTrainingDirection(props.profile.id, trainingDirectionDraft.value);
    }
    window.$message?.success('保存成功');
    editingInfo.value = false;
    trainingDirectionDraft.value = null;
    emit('refresh');
  } catch {
    window.$message?.error('保存失败');
  }
}

// ===== 节点列表 =====
const loadingNodes = ref(false);
const nodes = ref<Api.DevelopmentProfile.Node.Entry[]>([]);

async function loadNodes() {
  if (!props.profile) return;
  loadingNodes.value = true;
  try {
    const res = await fetchNodesByProfile(props.profile.id);
    nodes.value = res.data || [];
  } finally {
    loadingNodes.value = false;
  }
}

watch(
  () => props.profile?.id,
  (id) => {
    if (id) {
      extraInfo.value = (props.profile?.extraInfo as any) || {};
      trainingDirectionDraft.value = props.profile?.trainingDirection ?? null;
      loadNodes();
    } else {
      nodes.value = [];
      extraInfo.value = {};
      trainingDirectionDraft.value = null;
    }
  },
  { immediate: true }
);

// ===== 新增/编辑节点 =====
const addFormOpen = ref(false);
const addFormInsertAfter = ref<number>(-1); // -1 表示追加到末尾
const editingNodeId = ref<number | null>(null);
const editNodeData = ref<Record<string, any>>({});
const editingNodeSnapshot = ref<Api.DevelopmentProfile.Node.Entry | null>(null);
const newNodeType = ref<Api.DevelopmentProfile.Node.NodeType>('job_rotation');
const newNodeData = ref<Record<string, any>>({});

const nodeTypeOptions = computed(() =>
  Object.entries(nodeTypeRecord).map(([value, label]) => ({
    label: `${nodeTypeIcon[value] || ''} ${label}`,
    value,
  }))
);

function openAddForm(insertAfter = -1) {
  addFormInsertAfter.value = insertAfter;
  newNodeType.value = 'job_rotation';
  newNodeData.value = getDefaultNodeData('job_rotation');
  addFormOpen.value = true;
}

function closeAddForm() {
  addFormOpen.value = false;
  newNodeData.value = {};
}

watch(newNodeType, (type) => {
  if (!addFormOpen.value) return;
  newNodeData.value = getDefaultNodeData(type);
});

function getDefaultNodeData(type: string): Record<string, any> {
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

function toggleEdit(node: Api.DevelopmentProfile.Node.Entry) {
  if (editingNodeId.value === node.id) {
    cancelInlineEdit();
  } else {
    editingNodeSnapshot.value = { ...node };
    editingNodeId.value = node.id;
    editNodeData.value = JSON.parse(JSON.stringify(node.nodeData || {}));
  }
}

function cancelInlineEdit() {
  editingNodeId.value = null;
  editNodeData.value = {};
  editingNodeSnapshot.value = null;
}

async function saveInlineEdit(node: Api.DevelopmentProfile.Node.Entry) {
  try {
    const res = await updateNode(node.id, {
      title: node.title,
      sortOrder: node.sortOrder,
      nodeData: editNodeData.value,
    });
    if (res.data) {
      const idx = nodes.value.findIndex((n) => n.id === node.id);
      if (idx !== -1) {
        nodes.value[idx] = res.data as Api.DevelopmentProfile.Node.Entry;
      }
      window.$message?.success('保存成功');
    }
    cancelInlineEdit();
    nextTick(() => drawTimelineCurve());
  } catch {
    window.$message?.error('保存失败');
  }
}

async function handleAddNode() {
  if (!props.profile) return;
  const defaults: Record<string, string> = {
    job_rotation: '轮岗',
    job_fixation: '定岗',
    agent: '代管',
    rotation_exam: '轮岗考试',
    fixation_exam: '定岗考试',
    mentor_review: '导师评价',
    selection: '选拔',
    appointment: '任命',
  };
  const title = defaults[newNodeType.value] || '新节点';

  try {
    let newSortOrder: number;
    if (addFormInsertAfter.value >= 0 && addFormInsertAfter.value < nodes.value.length) {
      // 插入到指定位置之后
      const prevNode = nodes.value[addFormInsertAfter.value];
      const nextNode = nodes.value[addFormInsertAfter.value + 1];
      if (nextNode) {
        newSortOrder = Math.floor((prevNode.sortOrder + nextNode.sortOrder) / 2);
      } else {
        newSortOrder = prevNode.sortOrder + 1;
      }
      // 重新给后续节点排序
      for (let i = addFormInsertAfter.value + 1; i < nodes.value.length; i++) {
        if (nodes.value[i].sortOrder <= newSortOrder) {
          nodes.value[i].sortOrder = newSortOrder + (i - addFormInsertAfter.value);
        }
      }
    } else {
      newSortOrder = nodes.value.reduce((max, n) => Math.max(max, n.sortOrder), -1) + 1;
    }

    const res = await createNode({
      profileId: props.profile.id,
      nodeType: newNodeType.value,
      title,
      sortOrder: newSortOrder,
      nodeData: newNodeData.value,
    });
    if (res.data) {
      const newNode = res.data as Api.DevelopmentProfile.Node.Entry;
      if (addFormInsertAfter.value >= 0) {
        nodes.value.splice(addFormInsertAfter.value + 1, 0, newNode);
      } else {
        nodes.value.push(newNode);
      }
      nodes.value.sort((a, b) => a.sortOrder - b.sortOrder);
      window.$message?.success('新增成功');
    }
    closeAddForm();
    nextTick(() => drawTimelineCurve());
  } catch {
    window.$message?.error('新增失败');
  }
}

async function handleDeleteNode(id: number) {
  try {
    await deleteNode(id);
    nodes.value = nodes.value.filter((n) => n.id !== id);
    if (editingNodeId.value === id) {
      cancelInlineEdit();
    }
    window.$message?.success('删除成功');
    nextTick(() => drawTimelineCurve());
  } catch {
    window.$message?.error('删除失败');
  }
}

// ===== 时间线绘制 =====
const timelineWrapRef = ref<HTMLElement | null>(null);
const timelineSvgRef = ref<SVGSVGElement | null>(null);
const timelinePathRef = ref<SVGPathElement | null>(null);

function getNodeDotClass(node: Api.DevelopmentProfile.Node.Entry): string {
  if (node.nodeType === 'selection' && (node.nodeData as any)?.result === 'failed') {
    return 'failed';
  }
  return 'completed';
}

function getTagClass(nodeType: string): string {
  const map: Record<string, string> = {
    job_rotation: '',
    job_fixation: '',
    agent: 'acting',
    rotation_exam: 'exam',
    fixation_exam: 'exam',
    mentor_review: '',
    selection: 'selection',
    appointment: '',
  };
  return map[nodeType] || '';
}

function getScoreClass(score: number | null): string {
  if (score == null) return '';
  if (score < 60) return 'fail';
  if (score < 80) return 'warn';
  return 'pass';
}

// 卡片之间 + 按钮位置（在 drawTimelineCurve 中计算）
const plusBtnPositions = ref<Map<number, { left: number; top: number }>>(new Map());

function getBetweenPlusStyle(index: number): Record<string, string> {
  const pos = plusBtnPositions.value.get(index);
  if (!pos) {
    return { left: '50%', top: '50%', opacity: '0' };
  }
  return {
    left: `${pos.left}px`,
    top: `${pos.top}px`,
    transform: 'translate(-50%, -50%)',
  };
}

function updatePlusBtnPositions(nodesData: NodePoint[], rows: NodePoint[][]) {
  const positions = new Map<number, { left: number; top: number }>();

  for (let k = 0; k < nodesData.length - 1; k++) {
    const a = nodesData[k];
    const b = nodesData[k + 1];

    // 判断是否在同一行
    const sameRow = Math.abs(a.right.y - b.left.y) < 40;

    if (sameRow) {
      // 同行：在 a.right 和 b.left 的中间
      const cx = (a.right.x + b.left.x) / 2;
      const cy = (a.right.y + b.left.y) / 2;
      positions.set(k, { left: cx, top: cy });
    } else {
      // 换行：在 a.right 中点和 b.left 中点的连线中间
      const cx = (a.right.x + b.left.x) / 2;
      const cy = (a.right.y + b.left.y) / 2;
      positions.set(k, { left: cx, top: cy });
    }
  }

  plusBtnPositions.value = positions;
}

function getScoreWidth(score: number | null): string {
  if (score == null) return '0%';
  return `${Math.min(100, Math.max(0, score))}%`;
}

// 伪随机数生成器（LCG，固定种子保证每次渲染一致）
let _seed = 17;
function srand() {
  _seed = (_seed * 9301 + 49297) % 233280;
  return _seed / 233280;
}
function srandRange(min: number, max: number) {
  return min + srand() * (max - min);
}

// 水平直线波动（多段 cubic bezier）
function wobblyLine(x0: number, x1: number, y: number, amp: number, segLen: number) {
  const len = Math.abs(x1 - x0);
  const dir = x1 >= x0 ? 1 : -1;
  const segs = Math.max(2, Math.floor(len / segLen));
  const step = len / segs;
  let seg = '';

  for (let s = 0; s < segs; s++) {
    const sx = x0 + dir * step * s;
    const ex = x0 + dir * step * (s + 1);
    const mx = (sx + ex) / 2;

    const cp1y = s === 0 ? y : y + srandRange(-amp, amp);
    const cp2y = y + srandRange(-amp, amp);
    const ey = y + srandRange(-amp * 0.6, amp * 0.6);

    seg += ` C ${mx.toFixed(2)} ${cp1y.toFixed(2)}, ${mx.toFixed(2)} ${cp2y.toFixed(2)}, ${ex.toFixed(2)} ${ey.toFixed(2)}`;
  }
  return seg;
}

// 圆弧径向波动（多段 quadratic bezier）
function wobblyArc(cx: number, cy: number, r: number, startAngle: number, endAngle: number, radialAmp: number, segments: number) {
  let seg = '';
  const angleStep = (endAngle - startAngle) / segments;

  for (let s = 0; s < segments; s++) {
    const a0 = startAngle + angleStep * s;
    const a1 = startAngle + angleStep * (s + 1);
    const am = (a0 + a1) / 2;

    const r0 = s === 0 ? r : r + srandRange(-radialAmp, radialAmp);
    const rm = r + srandRange(-radialAmp, radialAmp);
    const r1 = r + srandRange(-radialAmp, radialAmp);

    const xm = cx + Math.cos(am) * rm;
    const ym = cy + Math.sin(am) * rm;
    const x1 = cx + Math.cos(a1) * r1;
    const y1 = cy + Math.sin(a1) * r1;

    seg += ` Q ${xm.toFixed(2)} ${ym.toFixed(2)}, ${x1.toFixed(2)} ${y1.toFixed(2)}`;
  }
  return seg;
}

type NodePoint = { left: { x: number; y: number }; right: { x: number; y: number } };

function drawTimelineCurve() {
  const wrap = timelineWrapRef.value;
  const svg = timelineSvgRef.value;
  const path = timelinePathRef.value;
  if (!wrap || !svg || !path) return;

  const wrapRect = wrap.getBoundingClientRect();
  const svgWidth = wrapRect.width;
  const svgHeight = wrapRect.height;

  // SVG viewBox 左右各扩展 40px，给半圆留缓冲空间
  const viewPad = 40;
  const viewW = svgWidth + viewPad * 2;

  svg.setAttribute('width', String(viewW));
  svg.setAttribute('height', String(svgHeight));
  svg.setAttribute('viewBox', `${-viewPad} 0 ${viewW} ${svgHeight}`);

  // 收集每个卡片的左右边缘中点坐标
  const nodeEls = wrap.querySelectorAll('.timeline-node');
  const nodesData: NodePoint[] = [];

  nodeEls.forEach((el) => {
    const card = el.querySelector('.node-card');
    if (!card) return;
    const cardRect = card.getBoundingClientRect();
    const leftX = cardRect.left - wrapRect.left;
    const rightX = cardRect.right - wrapRect.left;
    const centerY = cardRect.top - wrapRect.top + cardRect.height / 2;
    nodesData.push({
      left: { x: leftX, y: centerY },
      right: { x: rightX, y: centerY },
    });
  });

  if (nodesData.length === 0) {
    path.setAttribute('d', '');
    return;
  }

  // 按 x 坐标回退判断换行（flex-wrap 的本质特征）
  const rows: NodePoint[][] = [[]];
  rows[0].push(nodesData[0]);
  for (let k = 1; k < nodesData.length; k++) {
    const prev = nodesData[k - 1];
    const curr = nodesData[k];
    if (curr.left.x < prev.left.x - 10) {
      rows.push([curr]);
    } else {
      rows[rows.length - 1].push(curr);
    }
  }

  // 重置伪随机种子
  _seed = 17;

  // 边界（基于扩展后的 viewBox 坐标系：x=-viewPad 到 x=svgWidth+viewPad）
  const svgLeft = -viewPad + 4;
  const svgRight = svgWidth + viewPad - 4;
  let d = '';

  for (let ri = 0; ri < rows.length; ri++) {
    const rowArr = rows[ri];

    if (ri === 0) {
      // 第一行：M 起点 → L 横穿
      d += `M ${rowArr[0].left.x.toFixed(2)} ${rowArr[0].left.y.toFixed(2)}`;
      d += ` L ${rowArr[0].right.x.toFixed(2)} ${rowArr[0].right.y.toFixed(2)}`;
    } else {
      // 换行：三段式回绕（右半圆 + 水平直线 + 左半圆）
      const prevRow = rows[ri - 1];
      const prevLast = prevRow[prevRow.length - 1];
      const firstNode = rowArr[0];

      const startX = prevLast.right.x;
      const startY = prevLast.right.y;
      const endX = firstNode.left.x;
      const endY = firstNode.left.y;
      const dy = endY - startY;

      if (dy > 4) {
        // ===== 半径分配（严格满足 2r1 + 2r2 = dy）=====
        // 约束: r1 ≤ r1Max, r2 ≤ r2Max, r1 + r2 = dy/2
        const rBase = dy / 4;

        // 右半圆可用空间（startX 向右凸出，最右点 = startX + r1 ≤ svgRight）
        const r1Max = Math.max(4, svgRight - startX - 4);
        // 左半圆可用空间（endX 向左凸出，最左点 = endX - r2 ≥ svgLeft）
        const r2Max = Math.max(4, endX - svgLeft - 4);

        let r1 = Math.min(rBase, r1Max);
        let r2 = dy / 2 - r1;

        // 如果 r2 超出上限，压缩 r2 并反推 r1
        if (r2 > r2Max) {
          r2 = r2Max;
          r1 = dy / 2 - r2;
        }

        // 如果 r1 因此被压到下限以下，最后一搏：r2 也压缩
        if (r1 < 12) {
          r1 = 12;
          r2 = dy / 2 - r1;
        }
        if (r2 < 12) {
          r2 = 12;
          r1 = dy / 2 - r2;
        }

        // 最终几何校验（2r1+2r2 必须精确等于 dy，否则三段断层）
        const actualDy = 2 * r1 + 2 * r2;
        if (Math.abs(actualDy - dy) > 0.1) {
          // 微调 r2 让 dy 精确匹配
          r2 = (dy - 2 * r1) / 2;
        }

        const lineY = startY + 2 * r1;
        // r2 校验: endY - 2*r2 应该正好等于 lineY
        // 如果 r2Max 限制导致 r2 被迫缩小，lineY 也得跟着调整
        // 但我们上面已经强制 dy = 2r1 + 2r2，所以 endY - 2r2 = startY + dy - 2r2 = startY + 2r1 = lineY ✓

        // 右半圆（顺时针，向右凸出）：angle -π/2 → π/2
        d += wobblyArc(startX, startY + r1, r1, -Math.PI / 2, Math.PI / 2, 2.5, 8);

        // 水平直线（带波动）
        const lineLen = Math.abs(endX - startX);
        d += wobblyLine(startX, endX, lineY, 2.5, Math.min(40, Math.max(10, lineLen / 4)));

        // 左半圆（逆时针，向左凸出）：angle 3π/2 → π/2
        d += wobblyArc(endX, endY - r2, r2, Math.PI * 1.5, Math.PI * 0.5, 2.5, 8);
      } else {
        // dy 太小，直接 S 形贝塞尔曲线
        const midX = (startX + endX) / 2;
        const cp1x = startX + (midX - startX) * 0.5;
        const cp2x = endX - (endX - midX) * 0.5;
        d += ` C ${cp1x.toFixed(2)} ${startY.toFixed(2)}, ${cp2x.toFixed(2)} ${endY.toFixed(2)}, ${endX.toFixed(2)} ${endY.toFixed(2)}`;
      }

      // L 横穿本行第一张卡片
      d += ` L ${firstNode.right.x.toFixed(2)} ${firstNode.right.y.toFixed(2)}`;
    }

    // 同行内：从第2张卡片起，依次连接
    for (let pi = 1; pi < rowArr.length; pi++) {
      const prev = rowArr[pi - 1];
      const curr = rowArr[pi];

      const startPt = prev.right;
      const endPt = curr.left;
      const midX = (startPt.x + endPt.x) / 2;

      const waveAmp = 10;
      const direction = pi % 2 === 1 ? 1 : -1;

      const cp1x = startPt.x + (midX - startPt.x) * 0.5;
      const cp1y = startPt.y + direction * waveAmp * 0.5 + srandRange(-1.5, 1.5);
      const cp2x = endPt.x - (endPt.x - midX) * 0.5;
      const cp2y = endPt.y + direction * waveAmp * 0.5 + srandRange(-1.5, 1.5);
      const endYJitter = endPt.y + srandRange(-0.8, 0.8);

      d += ` C ${cp1x.toFixed(2)} ${cp1y.toFixed(2)}, ${cp2x.toFixed(2)} ${cp2y.toFixed(2)}, ${endPt.x.toFixed(2)} ${endYJitter.toFixed(2)}`;

      // L 横穿当前卡片
      d += ` L ${curr.right.x.toFixed(2)} ${curr.right.y.toFixed(2)}`;
    }
  }

  path.setAttribute('d', d);

  // 更新 + 按钮位置
  updatePlusBtnPositions(nodesData, rows);
}

function debounce<T extends (...args: any[]) => void>(fn: T, delay: number) {
  let timer: ReturnType<typeof setTimeout> | null = null;
  return (...args: Parameters<T>) => {
    clearTimeout(timer!);
    timer = setTimeout(() => fn(...args), delay);
  };
}

const debouncedDraw = debounce(drawTimelineCurve, 100);

watch(nodes, () => {
  nextTick(() => {
    drawTimelineCurve();
  });
}, { deep: true });

onMounted(() => {
  nextTick(() => {
    drawTimelineCurve();
  });
  window.addEventListener('resize', debouncedDraw as EventListener);
});

onUnmounted(() => {
  window.removeEventListener('resize', debouncedDraw as EventListener);
});
</script>

<template>
  <div class="detail-container">
    <!-- 顶部栏 -->
    <div class="detail-header">
      <div class="header-left">
        <div class="avatar">
          {{ profile?.name?.charAt(0) || '?' }}
        </div>
        <div class="header-info">
          <div class="header-title">
            {{ profile?.name || '-' }}
            <NTag v-if="profile?.selectionTag" type="info" size="small">{{ profile.selectionTag }}</NTag>
          </div>
          <div class="header-sub">
            <span>{{ profile?.employeeId }}</span>
            <span class="divider">·</span>
            <span>{{ profile?.center }}</span>
            <span v-if="profile?.trainingDirection" class="divider">·</span>
            <NTag v-if="profile?.trainingDirection" type="success" size="small">{{ profile.trainingDirection }}</NTag>
          </div>
        </div>
      </div>
      <div class="header-right">
        <NButton size="small" @click="emit('update:show', false)">关闭</NButton>
      </div>
    </div>

    <div class="detail-body">
      <!-- 三个信息卡片 - 一行展示 -->
      <div class="info-cards-row">
        <!-- 基本信息 -->
        <NCard :bordered="false" size="small" class="info-card basic-info-card">
          <template #header>
            <div class="card-header">
              <span class="card-icon">
                <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
                  <path d="M20 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2"></path>
                  <circle cx="12" cy="7" r="4"></circle>
                </svg>
              </span>
              <span class="card-title-text">基本信息</span>
            </div>
          </template>
          <div class="basic-profile">
            <div class="profile-avatar" :class="profile?.gender === 'female' ? 'female' : 'male'">
              {{ profile?.name?.charAt(0) || '?' }}
            </div>
            <div class="profile-info">
              <div class="profile-name-row">
                <span class="profile-name">{{ profile?.name || '-' }}</span>
                <span v-if="profileStatus" class="profile-status">{{ profileStatus }}</span>
              </div>
              <div class="profile-meta-grid">
                <span class="profile-meta-item">
                  <span class="meta-icon">
                    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="8" r="4"/><path d="M2 21c0-3.3 4.5-5 10-5s10 1.7 10 5"/></svg>
                  </span>
                  <strong>{{ profile?.age != null ? `${profile.age}岁` : '-' }}</strong>
                </span>
                <span class="profile-meta-item">
                  <span class="meta-icon">
                    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 2L2 7l10 5 10-5-10-5z"/><path d="M2 17l10 5 10-5"/><path d="M2 12l10 5 10-5"/></svg>
                  </span>
                  <strong>{{ profile?.educationTag || '-' }}</strong>
                </span>
                <span class="profile-meta-item">
                  <span class="meta-icon">
                    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M4 19.5A2.5 2.5 0 0 1 6.5 17H20"/><path d="M6.5 2H20v20H6.5A2.5 2.5 0 0 1 4 19.5v-15A2.5 2.5 0 0 1 6.5 2z"/></svg>
                  </span>
                  <strong>{{ profile?.major || '-' }}</strong>
                </span>
                <span class="profile-meta-item">
                  <span class="meta-icon">
                    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 2l3.09 6.26L22 9.27l-5 4.87 1.18 6.88L12 17.77l-6.18 3.25L7 14.14 2 9.27l6.91-1.01L12 2z"/></svg>
                  </span>
                  <strong>{{ extraInfo.englishLevel || '-' }}</strong>
                </span>
                <span class="profile-meta-item">
                  <span class="meta-icon">
                    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M21 10c0 7-9 13-9 13s-9-6-9-13a9 9 0 0 1 18 0z"/><circle cx="12" cy="10" r="3"/></svg>
                  </span>
                  <strong>{{ profile?.center || '-' }}</strong>
                </span>
              </div>
              <div v-if="entryDisplayDate" class="profile-join">
                <span class="join-dot"></span>
                入职 {{ entryDisplayDate }}
                <span class="join-dot"></span>
                {{ entryMonths }} 个月
              </div>
            </div>
          </div>
        </NCard>

        <!-- 成长信息 -->
        <NCard :bordered="false" size="small" class="info-card">
          <template #header>
            <div class="card-header">
              <span class="card-icon">
                <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M3 3v18h18"/><path d="M7 14l4-4 4 4 6-6"/></svg>
              </span>
              <span class="card-title-text">成长信息</span>
              <NButton v-if="!editingInfo" size="tiny" text type="primary" @click="openEditInfo">编辑</NButton>
            </div>
          </template>
          <div v-if="!editingInfo" class="info-grid-compact">
            <div class="info-row">
              <span class="info-label">培养方向</span>
              <span class="info-value">{{ profile?.trainingDirection || '-' }}</span>
            </div>
            <div class="info-row">
              <span class="info-label">成长阶段</span>
              <span class="info-value">
                <NTag v-if="autoGrowthStage" size="small">{{ autoGrowthStage }}</NTag>
                <span v-else>-</span>
              </span>
            </div>
            <div class="info-row">
              <span class="info-label">选拔情况</span>
              <span class="info-value">{{ extraInfo.selectionStatus || '-' }}</span>
            </div>
            <div class="info-row">
              <span class="info-label">下次选拔</span>
              <span class="info-value">{{ autoNextSelectionDate || '-' }}</span>
            </div>
          </div>
          <NForm v-else :model="{}" label-placement="left" label-width="70px" size="small">
            <NFormItem label="培养方向">
              <NSelect
                v-model:value="trainingDirectionDraft"
                :options="trainingDirectionSelectOptions"
                placeholder="请选择培养方向"
                filterable
                tag
                clearable
              />
            </NFormItem>
            <NFormItem label="选拔情况">
              <NInput v-model:value="extraInfo.selectionStatus" placeholder="如：未参加/已通过" />
            </NFormItem>
            <div class="form-actions">
              <NButton size="small" @click="cancelEditInfo">取消</NButton>
              <NButton size="small" type="primary" @click="saveExtraInfo">保存</NButton>
            </div>
          </NForm>
        </NCard>

        <!-- 意向信息 -->
        <NCard :bordered="false" size="small" class="info-card">
          <template #header>
            <div class="card-header">
              <span class="card-icon">
                <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M9 18h6"/><path d="M10 22h4"/><path d="M12 2a7 7 0 0 0-4 12.7c.5.4.8.9.9 1.5l.2 1.8h5.8l.2-1.8c.1-.6.4-1.1.9-1.5A7 7 0 0 0 12 2z"/></svg>
              </span>
              <span class="card-title-text">意向信息</span>
              <NButton v-if="!editingInfo" size="tiny" text type="primary" @click="openEditInfo">编辑</NButton>
            </div>
          </template>
          <div v-if="!editingInfo" class="info-grid-compact">
            <div class="info-row full-row">
              <span class="info-label">意向岗位</span>
              <div class="tag-list">
                <template v-if="extraInfo.targetPositions?.length">
                  <NTag v-for="(pos, i) in extraInfo.targetPositions" :key="i" round size="small">
                    {{ i + 1 }}. {{ pos }}
                  </NTag>
                </template>
                <span v-else class="info-value">-</span>
              </div>
            </div>
            <div class="info-row full-row">
              <span class="info-label">意向城市</span>
              <div class="tag-list">
                <template v-if="extraInfo.targetCities?.length">
                  <NTag v-for="(city, i) in extraInfo.targetCities" :key="i" size="small">{{ city }}</NTag>
                </template>
                <span v-else class="info-value">-</span>
              </div>
            </div>
            <div class="info-row full-row">
              <span class="info-label">外调意愿</span>
              <div class="tag-list">
                <template v-if="extraInfo.transferIntent?.length">
                  <NTag v-for="(intent, i) in extraInfo.transferIntent" :key="i" size="small" type="warning">{{ intent }}</NTag>
                </template>
                <span v-else class="info-value">-</span>
              </div>
            </div>
          </div>
          <NForm v-else :model="{}" label-placement="left" label-width="70px" size="small">
            <NFormItem label="意向岗位">
              <NSelect
                v-model:value="extraInfo.targetPositions"
                :options="targetPositionSelectOptions"
                multiple
                filterable
                tag
                placeholder="选择或输入岗位"
              />
            </NFormItem>
            <NFormItem label="意向城市">
              <NSelect
                v-model:value="extraInfo.targetCities"
                :options="targetCitySelectOptions"
                multiple
                filterable
                tag
                placeholder="选择或输入城市"
              />
            </NFormItem>
            <NFormItem label="外调意愿">
              <NSelect
                v-model:value="extraInfo.transferIntent"
                :options="transferIntentSelectOptions"
                multiple
                filterable
                placeholder="选择外调意愿"
              />
            </NFormItem>
            <div class="form-actions">
              <NButton size="small" @click="cancelEditInfo">取消</NButton>
              <NButton size="small" type="primary" @click="saveExtraInfo">保存</NButton>
            </div>
          </NForm>
        </NCard>
      </div>

      <!-- 发展流程时间线 - S形布局 -->
      <div class="timeline-section">
        <div class="timeline-header">
          <div class="timeline-title-row">
            <h3 class="section-title">发展流程</h3>
            <span class="timeline-subtitle">共 {{ nodes.length }} 个节点</span>
          </div>
        </div>

        <!-- 空状态 -->
        <div v-if="nodes.length === 0" class="empty-state">
          <div class="empty-add-btn" @click="openAddForm()">
            <span class="empty-add-plus">+</span>
            <span>点击添加第一个节点</span>
          </div>
        </div>

        <!-- S形曲线时间线 -->
        <div v-if="nodes.length > 0" class="timeline-wrap" ref="timelineWrapRef">
          <svg class="timeline-svg" ref="timelineSvgRef" preserveAspectRatio="none">
            <defs>
              <linearGradient id="curveGradient" x1="0%" y1="0%" x2="100%" y2="100%">
                <stop offset="0%" stop-color="#1e6fff" />
                <stop offset="50%" stop-color="#7c5cff" />
                <stop offset="100%" stop-color="#ff4d4f" />
              </linearGradient>
              <filter id="curveGlow" x="-10%" y="-10%" width="120%" height="120%">
                <feGaussianBlur stdDeviation="2" result="blur" />
                <feMerge>
                  <feMergeNode in="blur" />
                  <feMergeNode in="SourceGraphic" />
                </feMerge>
              </filter>
            </defs>
            <path ref="timelinePathRef" d="" fill="none" stroke="url(#curveGradient)" stroke-width="4" stroke-linecap="round" filter="url(#curveGlow)" />
          </svg>

          <div class="timeline-nodes">
            <!-- 每个节点卡片 -->
            <template v-for="(node, index) in nodes" :key="node.id">
              <div
                class="timeline-node"
                :class="index % 2 === 0 ? 'node-top' : 'node-bottom'"
                :data-idx="index"
              >
                <div class="node-card" :class="{ 'is-editing': editingNodeId === node.id }">
                  <div class="node-card-header">
                    <span class="node-serial" :class="getNodeDotClass(node)">{{ index + 1 }}</span>
                    <span class="node-card-top-tag" :class="getTagClass(node.nodeType)">
                      {{ nodeTypeIcon[node.nodeType] }} {{ nodeTypeRecord[node.nodeType] || node.nodeType }}
                    </span>
                    <div class="node-actions">
                      <button class="icon-btn edit" title="编辑" @click="toggleEdit(node)">
                        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 20h9"/><path d="M16.5 3.5a2.121 2.121 0 0 1 3 3L7 19l-4 1 1-4L16.5 3.5z"/></svg>
                      </button>
                      <button class="icon-btn delete" title="删除" @click="handleDeleteNode(node.id)">
                        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><polyline points="3 6 5 6 21 6"/><path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6m3 0V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2"/></svg>
                      </button>
                    </div>
                  </div>

                  <!-- 只读详情 -->
                  <div v-if="editingNodeId !== node.id" class="node-detail">
                    <!-- 轮岗/定岗/代管 -->
                    <div v-if="['job_rotation', 'job_fixation', 'agent'].includes(node.nodeType)">
                      <div class="detail-row">
                        <span class="detail-label">岗位</span>
                        <span class="detail-value">{{ (node.nodeData as any)?.position || '-' }}</span>
                      </div>
                      <div class="detail-row">
                        <span class="detail-label">导师</span>
                        <span class="detail-value">{{ (node.nodeData as any)?.mentor || '-' }}</span>
                      </div>
                      <div class="detail-row">
                        <span class="detail-label">开始</span>
                        <span class="detail-value mono">{{ formatDate((node.nodeData as any)?.startDate) }}</span>
                      </div>
                      <div class="detail-row">
                        <span class="detail-label">结束</span>
                        <span class="detail-value mono">{{ formatDate((node.nodeData as any)?.endDate) }}</span>
                      </div>
                    </div>
                    <!-- 轮岗考试/定岗考试 -->
                    <div v-else-if="['rotation_exam', 'fixation_exam'].includes(node.nodeType)">
                      <template v-if="(node.nodeData as any)?.scores?.length">
                        <div v-for="(s, i) in (node.nodeData as any).scores" :key="i" class="score-block">
                          <div class="score-row">
                            <span class="score-label">{{ s.name }}</span>
                            <span class="score-value" :class="getScoreClass(s.score)">{{ s.score != null ? `${s.score} 分` : '-' }}</span>
                          </div>
                          <div class="score-bar">
                            <div class="score-bar-fill" :class="getScoreClass(s.score)" :style="{ width: getScoreWidth(s.score) }"></div>
                          </div>
                        </div>
                      </template>
                      <div v-else class="detail-empty">暂无成绩</div>
                    </div>
                    <!-- 导师评价 -->
                    <div v-else-if="node.nodeType === 'mentor_review'">
                      <div class="detail-row">
                        <span class="detail-label">导师</span>
                        <span class="detail-value">{{ (node.nodeData as any)?.mentor || '-' }}</span>
                      </div>
                      <div class="detail-row">
                        <span class="detail-label">评语</span>
                        <span class="detail-value comment">{{ (node.nodeData as any)?.comment || '-' }}</span>
                      </div>
                    </div>
                    <!-- 选拔 -->
                    <div v-else-if="node.nodeType === 'selection'">
                      <div class="detail-row">
                        <span class="detail-label">选拔结果</span>
                        <NTag :type="(node.nodeData as any)?.result === 'passed' ? 'success' : 'error'" size="small">
                          {{ (node.nodeData as any)?.result === 'passed' ? '通过' : '未通过' }}
                        </NTag>
                      </div>
                      <div class="detail-row">
                        <span class="detail-label">时间</span>
                        <span class="detail-value">{{ formatDate((node.nodeData as any)?.date) }}</span>
                      </div>
                      <template v-if="(node.nodeData as any)?.result === 'failed' && (node.nodeData as any)?.weakness?.length">
                        <div class="detail-row">
                          <span class="detail-label">短板项</span>
                        </div>
                        <div class="shortcoming-list">
                          <span v-for="(w, i) in (node.nodeData as any).weakness" :key="i" class="shortcoming-chip">{{ w }}</span>
                        </div>
                      </template>
                    </div>
                    <!-- 任命 -->
                    <div v-else-if="node.nodeType === 'appointment'">
                      <div class="detail-row">
                        <span class="detail-label">岗位</span>
                        <span class="detail-value">{{ (node.nodeData as any)?.position || '-' }}</span>
                      </div>
                      <div class="detail-row">
                        <span class="detail-label">任命时间</span>
                        <span class="detail-value">{{ formatDate((node.nodeData as any)?.appointmentDate) }}</span>
                      </div>
                    </div>
                  </div>

                  <!-- 内联编辑表单 -->
                  <div v-else class="inline-edit-form">
                    <NodeEditForm
                      :node-type="node.nodeType"
                      :node-data="editNodeData"
                      @update:node-data="(d: Record<string, any>) => (editNodeData = d)"
                    />
                    <div class="inline-edit-actions">
                      <NButton size="small" @click="cancelInlineEdit">取消</NButton>
                      <NButton size="small" type="primary" @click="saveInlineEdit(node)">保存</NButton>
                    </div>
                  </div>
                </div>
              </div>
            </template>

            <!-- 末尾 + 按钮 -->
            <div class="timeline-node" :class="nodes.length % 2 === 0 ? 'node-top' : 'node-bottom'">
              <div class="node-card add-card" @click="openAddForm(nodes.length - 1)">
                <div class="add-card-plus">+</div>
                <div class="add-card-text">添加节点</div>
              </div>
            </div>
          </div>

          <!-- 卡片间 + 按钮层 -->
          <div class="plus-layer">
            <div
              v-for="(_, index) in nodes.slice(0, -1)"
              :key="'plus-' + index"
              class="between-plus"
              :style="getBetweenPlusStyle(index)"
              :title="'在「' + (nodes[index + 1]?.title || '') + '」之前添加'"
              @click="openAddForm(index)"
            >
              <span>+</span>
            </div>
          </div>
        </div>
      </div>
    </div>
  </div>

  <!-- 新增节点弹窗 -->
  <NModal v-model:show="addFormOpen" preset="card" title="新增节点" style="width: 520px">
    <NForm label-placement="left" label-width="80px" size="small">
      <NFormItem label="节点类型">
        <NSelect v-model:value="newNodeType" :options="nodeTypeOptions" />
      </NFormItem>
    </NForm>
    <NForm :model="newNodeData" label-placement="left" label-width="80px" size="small" style="margin-top: 8px">
      <NodeEditForm
        :node-type="newNodeType"
        :node-data="newNodeData"
        @update:node-data="(d: Record<string, any>) => (newNodeData = d)"
      />
    </NForm>
    <div style="display: flex; justify-content: flex-end; gap: 8px; margin-top: 16px">
      <NButton size="small" @click="closeAddForm">取消</NButton>
      <NButton size="small" type="primary" @click="handleAddNode">确认</NButton>
    </div>
  </NModal>
</template>

<style scoped lang="scss">
.detail-container {
  height: 100%;
  display: flex;
  flex-direction: column;
  background: #f8fafc;
  border-radius: 12px;
  box-shadow: 0 1px 3px rgba(0, 0, 0, 0.08);
  overflow: hidden;
}

.detail-header {
  display: flex;
  justify-content: space-between;
  align-items: center;
  padding: 14px 20px;
  background: linear-gradient(135deg, #1e40af 0%, #3b82f6 100%);
  flex-shrink: 0;
  color: white;
}

.header-left {
  display: flex;
  align-items: center;
  gap: 12px;
}

.avatar {
  width: 44px;
  height: 44px;
  border-radius: 50%;
  background: rgba(255, 255, 255, 0.2);
  color: white;
  display: flex;
  align-items: center;
  justify-content: center;
  font-size: 18px;
  font-weight: 600;
  border: 2px solid rgba(255, 255, 255, 0.3);
}

.header-info {
  display: flex;
  flex-direction: column;
  gap: 2px;
}

.header-title {
  display: flex;
  align-items: center;
  gap: 8px;
  font-size: 16px;
  font-weight: 600;
  color: white;
}

.header-sub {
  display: flex;
  align-items: center;
  gap: 6px;
  font-size: 13px;
  color: rgba(255, 255, 255, 0.85);
}

.divider {
  color: rgba(255, 255, 255, 0.5);
}

.header-right {
  :deep(.n-button) {
    color: white !important;
    background: rgba(255, 255, 255, 0.15) !important;
    border: 1px solid rgba(255, 255, 255, 0.3) !important;
  }
}

.detail-body {
  flex: 1;
  overflow-y: auto;
  padding: 16px;
}

/* ========== 三个信息卡片一行展示 ========== */
.info-cards-row {
  display: grid;
  grid-template-columns: repeat(3, 1fr);
  gap: 12px;
  margin-bottom: 20px;
}

.info-card {
  background: white;
  border-radius: 10px;
  :deep(.n-card) {
    background: transparent;
  }
  :deep(.n-card__content) { padding: 14px; }
  :deep(.n-card-header) { padding: 10px 14px; border-bottom: 1px solid #f1f5f9; }
}

.card-header {
  display: flex;
  align-items: center;
  gap: 10px;
  font-weight: 600;
  font-size: 14px;
  color: #1f2937;
}

.card-icon {
  width: 28px;
  height: 28px;
  border-radius: 7px;
  background: #e8f0ff;
  color: #1e6fff;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  flex-shrink: 0;

  svg {
    width: 16px;
    height: 16px;
  }
}

.card-title-text {
  font-weight: 700;
  color: #1a2332;
}

.info-grid-compact {
  display: flex;
  flex-direction: column;
  gap: 6px;
}

.info-row {
  display: flex;
  justify-content: space-between;
  align-items: center;
  gap: 8px;
  font-size: 13px;
  padding: 2px 0;
}

.info-row.full-row {
  flex-direction: column;
  align-items: flex-start;
  gap: 6px;
}

.info-label {
  color: #9ca3af;
  flex-shrink: 0;
  white-space: nowrap;
  font-size: 12px;
}

.info-value {
  color: #1f2937;
  text-align: right;
  font-weight: 500;
}

.tag-list {
  display: flex;
  flex-wrap: wrap;
  gap: 4px;
}

/* ========== 基本信息卡片（头像式） ========== */
.basic-info-card {
  :deep(.n-card__content) { padding: 16px 18px 18px; }
}

.basic-profile {
  display: flex;
  gap: 14px;
  align-items: flex-start;
}

.profile-avatar {
  width: 56px;
  height: 56px;
  border-radius: 50%;
  background: linear-gradient(135deg, #1e6fff, #4f8cff);
  color: #fff;
  font-weight: 700;
  font-size: 22px;
  display: flex;
  align-items: center;
  justify-content: center;
  flex-shrink: 0;
  position: relative;
  box-shadow: 0 4px 12px rgba(30, 111, 255, 0.3);
  letter-spacing: 1px;
}

.profile-avatar.male::after,
.profile-avatar.female::after {
  position: absolute;
  bottom: -3px;
  right: -6px;
  width: 18px;
  height: 18px;
  border-radius: 50%;
  background: #fff;
  border: 2px solid;
  display: flex;
  align-items: center;
  justify-content: center;
  font-size: 11px;
  font-weight: 700;
  line-height: 1;
}

.profile-avatar.male::after {
  content: '♂';
  color: #1e6fff;
  border-color: #1e6fff;
}

.profile-avatar.female::after {
  content: '♀';
  color: #ec4899;
  border-color: #ec4899;
}

.profile-info {
  flex: 1;
  min-width: 0;
  display: flex;
  flex-direction: column;
  gap: 6px;
  padding-top: 2px;
}

.profile-name-row {
  display: flex;
  align-items: center;
  gap: 8px;
  flex-wrap: wrap;
}

.profile-name {
  font-size: 18px;
  font-weight: 700;
  color: #1a2332;
  line-height: 1.2;
}

.profile-status {
  display: inline-flex;
  align-items: center;
  gap: 4px;
  padding: 2px 8px;
  background: #fff1e6;
  color: #e66f1f;
  border-radius: 5px;
  font-size: 11px;
  font-weight: 600;
  white-space: nowrap;
}

.profile-status::before {
  content: '';
  width: 5px;
  height: 5px;
  border-radius: 50%;
  background: #ff8a3d;
}

.profile-meta-grid {
  display: grid;
  grid-template-columns: repeat(2, 1fr);
  gap: 3px 12px;
  font-size: 12px;
  color: #64748b;
}

.profile-meta-item {
  display: flex;
  align-items: center;
  gap: 4px;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;

  .meta-icon {
    width: 12px;
    height: 12px;
    color: #94a3b8;
    flex-shrink: 0;
    display: inline-flex;
    align-items: center;
    justify-content: center;

    svg {
      width: 12px;
      height: 12px;
    }
  }

  strong {
    color: #334155;
    font-weight: 500;
    overflow: hidden;
    text-overflow: ellipsis;
  }
}

.profile-join {
  font-size: 11px;
  color: #94a3b8;
  display: flex;
  align-items: center;
  gap: 5px;
  padding-top: 4px;
  border-top: 1px dashed #e2e8f0;

  .join-dot {
    width: 3px;
    height: 3px;
    border-radius: 50%;
    background: #cbd5e1;
    flex-shrink: 0;
  }
}

/* ========== 时间线区域 ========== */
.timeline-section {
  background: white;
  border-radius: 10px;
  padding: 16px;
  overflow: visible;
}

.timeline-header {
  display: flex;
  justify-content: space-between;
  align-items: center;
  margin-bottom: 20px;
  padding-bottom: 12px;
  border-bottom: 1px solid #f1f5f9;
}

.timeline-title-row {
  display: flex;
  align-items: center;
  gap: 10px;
}

.section-title {
  font-size: 16px;
  font-weight: 600;
  color: #1f2937;
}

.timeline-subtitle {
  font-size: 12px;
  color: #9ca3af;
}

.timeline-actions {
  display: flex;
  align-items: center;
  gap: 16px;
}

.timeline-header {
  display: flex;
  justify-content: space-between;
  align-items: center;
  padding: 0;
}

.timeline-title-row {
  display: flex;
  align-items: center;
  gap: 12px;
}

/* ========== S形曲线时间线样式 ========== */
.timeline-wrap {
  position: relative;
  padding: 30px 40px 40px;
  min-height: 200px;
  overflow: visible;
}

.timeline-svg {
  position: absolute;
  top: 0;
  left: -40px;
  pointer-events: none;
  z-index: 0;
  overflow: visible;
}

.timeline-nodes {
  position: relative;
  z-index: 1;
  display: flex;
  flex-wrap: wrap;
  justify-content: space-between;
  align-items: flex-start;
  row-gap: 60px;
  padding: 0 4px;
}

.timeline-node {
  position: relative;
  flex: 0 0 auto;
  width: 31%;
  max-width: 340px;
  min-width: 240px;
}

.timeline-node.node-top {
  /* 卡片自然在行顶部 */
}

.timeline-node.node-bottom {
  margin-top: 0.5%;
}

.node-card {
  position: relative;
  z-index: 2;
  background: #fff;
  border: 1px solid #e5e7eb;
  border-radius: 12px;
  padding: 12px 14px;
  box-shadow: 0 2px 8px rgba(0, 0, 0, 0.06);
  transition: box-shadow 0.2s, transform 0.2s;

  &:hover {
    box-shadow: 0 6px 20px rgba(0, 0, 0, 0.12);
    transform: translateY(-2px);
  }
}

.node-card-header {
  display: flex;
  align-items: center;
  gap: 8px;
  margin-bottom: 10px;
  padding-bottom: 8px;
  border-bottom: 1px dashed #e5e7eb;
}

.node-serial {
  width: 24px;
  height: 24px;
  border-radius: 50%;
  display: flex;
  align-items: center;
  justify-content: center;
  color: #fff;
  font-weight: 700;
  font-size: 12px;
  flex-shrink: 0;
  box-shadow: 0 2px 6px rgba(0, 0, 0, 0.15);

  &.completed {
    background: linear-gradient(135deg, #1e6fff, #3b82f6);
  }

  &.failed {
    background: linear-gradient(135deg, #ef4444, #f87171);
  }
}

.node-card-top-tag {
  display: inline-block;
  padding: 2px 10px;
  border-radius: 12px;
  font-size: 12px;
  font-weight: 500;

  &.exam {
    background: #fef3c7;
    color: #d97706;
  }

  &.acting {
    background: #d1fae5;
    color: #059669;
  }

  &.selection {
    background: #dbeafe;
    color: #2563eb;
  }

  &:not(.exam):not(.acting):not(.selection) {
    background: #e0e7ff;
    color: #4f46e5;
  }
}

.node-actions {
  display: flex;
  gap: 2px;
  margin-left: auto;
  flex-shrink: 0;
}

.icon-btn {
  width: 24px;
  height: 24px;
  border: none;
  background: transparent;
  border-radius: 6px;
  cursor: pointer;
  display: flex;
  align-items: center;
  justify-content: center;
  color: #94a3b8;
  transition: all 0.15s;
  padding: 0;

  svg {
    width: 14px;
    height: 14px;
  }

  &:hover {
    background: #f1f5f9;
  }

  &.edit:hover {
    color: #1e6fff;
    background: #e8f0ff;
  }

  &.delete:hover {
    color: #ef4444;
    background: #fee2e2;
  }
}

/* 卡片间 + 按钮 */
.plus-layer {
  position: absolute;
  inset: 0;
  z-index: 4;
  pointer-events: none;
}

.between-plus {
  position: absolute;
  width: 28px;
  height: 28px;
  border-radius: 50%;
  background: #fff;
  border: 2px dashed #94a3b8;
  display: flex;
  align-items: center;
  justify-content: center;
  cursor: pointer;
  transition: all 0.2s;
  box-shadow: 0 2px 6px rgba(0, 0, 0, 0.1);
  pointer-events: auto;

  span {
    font-size: 18px;
    font-weight: 700;
    color: #94a3b8;
    line-height: 1;
  }

  &:hover {
    border-color: #1e6fff;
    background: #e8f0ff;
    transform: translate(-50%, -50%) scale(1.15) !important;

    span {
      color: #1e6fff;
    }
  }
}

/* 末尾添加卡片 */
.add-card {
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  gap: 6px;
  padding: 20px 16px;
  border: 2px dashed #cbd5e1;
  background: transparent;
  cursor: pointer;
  transition: all 0.2s;

  &:hover {
    border-color: #1e6fff;
    background: #f8faff;
    transform: translateY(-2px);

    .add-card-plus {
      background: #1e6fff;
      color: #fff;
      border-color: #1e6fff;
    }

    .add-card-text {
      color: #1e6fff;
    }
  }
}

.add-card-plus {
  width: 36px;
  height: 36px;
  border-radius: 50%;
  background: #fff;
  border: 2px dashed #cbd5e1;
  display: flex;
  align-items: center;
  justify-content: center;
  font-size: 22px;
  font-weight: 700;
  color: #94a3b8;
  line-height: 1;
  transition: all 0.2s;
}

.add-card-text {
  font-size: 12px;
  color: #94a3b8;
  transition: color 0.2s;
}

/* 内联编辑表单 */
.inline-edit-form {
  padding: 8px 0 0;
  border-top: 1px dashed #e5e7eb;

  :deep(.n-form) {
    margin-top: 8px;
  }
}

.inline-edit-actions {
  display: flex;
  justify-content: flex-end;
  gap: 8px;
  margin-top: 12px;
}

/* 编辑态卡片 */
.node-card.is-editing {
  border-color: #1e6fff;
  box-shadow: 0 0 0 2px rgba(30, 111, 255, 0.1), 0 6px 20px rgba(0, 0, 0, 0.12);
}

.node-detail {
  font-size: 13px;
}

.detail-row {
  display: flex;
  align-items: flex-start;
  gap: 8px;
  margin-bottom: 4px;
}

.detail-row:last-child {
  margin-bottom: 0;
}

.detail-label {
  color: #9ca3af;
  flex-shrink: 0;
  min-width: 48px;
}

.detail-value {
  color: #374151;
  font-weight: 500;

  &.mono {
    font-family: 'SF Mono', 'Menlo', monospace;
    font-size: 12px;
  }

  &.comment {
    white-space: pre-wrap;
  }
}

/* ========== 成绩条 ========== */
.score-block {
  margin-bottom: 8px;
}

.score-block:last-child {
  margin-bottom: 0;
}

.score-row {
  display: flex;
  justify-content: space-between;
  align-items: center;
  margin-bottom: 4px;
}

.score-label {
  color: #6b7280;
}

.score-value {
  font-weight: 600;
  font-size: 13px;

  &.pass { color: #059669; }
  &.warn { color: #d97706; }
  &.fail { color: #dc2626; }
}

.score-bar {
  height: 6px;
  background: #f3f4f6;
  border-radius: 3px;
  overflow: hidden;
}

.score-bar-fill {
  height: 100%;
  border-radius: 3px;
  transition: width 0.3s ease;

  &.pass { background: linear-gradient(90deg, #10b981, #34d399); }
  &.warn { background: linear-gradient(90deg, #f59e0b, #fbbf24); }
  &.fail { background: linear-gradient(90deg, #ef4444, #f87171); }
}

/* ========== 短板标签 ========== */
.shortcoming-list {
  display: flex;
  flex-wrap: wrap;
  gap: 6px;
  margin-top: 6px;
}

.shortcoming-chip {
  display: inline-block;
  padding: 4px 10px;
  background: #fee2e2;
  color: #dc2626;
  border-radius: 16px;
  font-size: 12px;
  font-weight: 500;
}

/* ========== 表单区域 ========== */
.add-node-form {
  border: 1px solid #e5e7eb;
  border-radius: 12px;
  padding: 16px;
  margin-bottom: 16px;
  background: #f8fafc;
}

.add-node-form.editing-form {
  background: #fffbeb;
  border-color: #fde68a;
}

.form-header {
  display: flex;
  align-items: center;
  gap: 8px;
  margin-bottom: 12px;
  padding-bottom: 8px;
  border-bottom: 1px dashed #e5e7eb;
}

.form-header .form-title {
  font-weight: 600;
  font-size: 14px;
  color: #374151;
}

.form-actions {
  display: flex;
  justify-content: flex-end;
  gap: 8px;
  margin-top: 12px;
  padding-top: 12px;
  border-top: 1px dashed #e5e7eb;
}

.empty-state {
  padding: 40px 0;
  display: flex;
  justify-content: center;
}

.empty-add-btn {
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  gap: 10px;
  padding: 32px 48px;
  border: 2px dashed #cbd5e1;
  border-radius: 14px;
  cursor: pointer;
  color: #94a3b8;
  font-size: 14px;
  transition: all 0.2s;

  &:hover {
    border-color: #1e6fff;
    color: #1e6fff;
    background: #f8faff;

    .empty-add-plus {
      background: #1e6fff;
      color: #fff;
      border-color: #1e6fff;
    }
  }
}

.empty-add-plus {
  width: 44px;
  height: 44px;
  border-radius: 50%;
  background: #fff;
  border: 2px dashed #cbd5e1;
  display: flex;
  align-items: center;
  justify-content: center;
  font-size: 26px;
  font-weight: 700;
  color: #94a3b8;
  line-height: 1;
  transition: all 0.2s;
}

/* 响应式 */
@media (max-width: 1200px) {
  .info-cards-row {
    grid-template-columns: 1fr;
  }
}

@media (max-width: 768px) {
  .timeline-node {
    width: 100%;
    max-width: 100%;
  }

  .timeline-node.node-bottom {
    margin-top: 0;
  }
}
</style>
