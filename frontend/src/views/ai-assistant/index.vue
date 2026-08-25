<script setup lang="ts">
// ===================== 原有 script 内容保持不变（已省略） =====================
// 以下是完整逻辑，请直接复制或对照替换
import { ref, computed, nextTick, onBeforeUnmount, onMounted } from 'vue';
import { NButton, NInput, NSpace, NCard, NTag, NAlert, NTable, NDrawer, NDrawerContent, NEmpty, NPagination, NSelect } from 'naive-ui';
import { fetchEventSource } from '@microsoft/fetch-event-source';
import { useAuthStore } from '@/store/modules/auth';
import { marked } from 'marked';

marked.setOptions({ gfm: true, breaks: true });

// ========== 类型定义 ==========
interface ToolCall {
  name: string;
  status: 'running' | 'done' | 'error';
  args?: string;
  result?: string;
  error?: string;
}

interface TableData {
  columns: string[];
  rows: any[];
  sql?: string;
  rowCount?: number;
}

interface Message {
  role: 'user' | 'assistant' | 'system' | 'tool' | 'confirm' | 'input_required';
  content: string;
  thinking?: string;
  toolCalls?: ToolCall[];
  confirmationId?: string;
  conversationId?: string;
  operation?: any;
  error?: string;
  isWarning?: boolean;
  tableData?: TableData;
  exportLoading?: boolean;
  question?: string;
  inputType?: string;
}

// ========== 状态 ==========
const messages = ref<Message[]>([]);
const inputText = ref('');
const isLoading = ref(false);
const abortController = ref<AbortController | null>(null);
const chatContainer = ref<HTMLElement>();
const authStore = useAuthStore();
const token = authStore.token;
let conversationId = '';
const isConnected = ref(false);

const selectedModel = ref<string>('cloud');
const modelList = ref<{ label: string; value: string; groupLabel?: string }[]>([]);

const modelSelectOptions = computed(() => {
  const result: { label: string; value: string }[] = [];
  for (const m of modelList.value) {
    const prefix = m.groupLabel ? `${m.groupLabel} · ` : '';
    result.push({ label: `${prefix}${m.label}`, value: m.value });
  }
  return result;
});

function onModelSelect(val: string) {
  selectedModel.value = val;
}

async function loadModels() {
  try {
    const resp = await fetch('/proxy-default/ai-chat/models', {
      headers: { Authorization: token ? `Bearer ${token}` : '' },
    });
    const data = await resp.json();
    const allModels: { label: string; value: string; groupLabel?: string }[] = [];
    for (const p of data.providers || []) {
      for (const m of p.models || []) {
        allModels.push({ label: m.displayName, value: m.name, groupLabel: p.label });
      }
    }
    modelList.value = allModels;

    if (!selectedModel.value || !allModels.find(m => m.value === selectedModel.value)) {
      selectedModel.value = allModels[0]?.value || 'cloud';
    }
  } catch (e) {
    console.error('加载模型列表失败', e);
  }
}

function getModelDisplay(model: string): string {
  if (!model || typeof model !== 'string') return '';
  const found = modelList.value.find(m => m.value === model);
  if (found) {
    if (found.groupLabel) return `${found.groupLabel} · ${found.label}`;
    return found.label;
  }
  if (model === 'cloud') return '云端模型';
  if (model === 'local') return '本地模型';
  if (model === 'siliconflow') return '硅基流动';
  return model;
}

function getProviderLabel(modelType: string): string {
  if (modelType === 'local') return '本地';
  if (modelType === 'siliconflow') return '硅基流动';
  return '云端';
}

// ========== 历史记录 ==========
const historyList = ref<any[]>([]);
const historyTotal = ref(0);
const historyPage = ref(1);
const historyPageSize = ref(50);
const historyLoading = ref(false);
const historyKeyword = ref('');
const activeConversationId = ref('');

// ========== 导出历史 ==========
const showExportHistory = ref(false);
const exportHistoryList = ref<any[]>([]);
const exportHistoryTotal = ref(0);
const exportHistoryPage = ref(1);
const exportHistoryPageSize = ref(10);
const exportHistoryLoading = ref(false);

const streamBuffer = ref('');
let debounceTimer: ReturnType<typeof setTimeout> | null = null;

function flushStreamBuffer() {
  if (!streamBuffer.value) return;
  const lastMsg = ensureAssistantMsg();
  lastMsg.content += streamBuffer.value;
  streamBuffer.value = '';
  scrollToBottom();
}

// ========== 工具函数 ==========
function formatJson(str: string): string {
  try {
    const obj = JSON.parse(str);
    return JSON.stringify(obj, null, 2);
  } catch {
    return str;
  }
}

function getLastAssistantMsg(): Message | null {
  const len = messages.value.length;
  if (len > 0) {
    const last = messages.value[len - 1];
    if (last.role === 'assistant') return last;
  }
  return null;
}

function ensureAssistantMsg(): Message {
  let lastMsg = getLastAssistantMsg();
  if (!lastMsg) {
    const newMsg: Message = { role: 'assistant', content: '', thinking: '', toolCalls: [], tableData: undefined };
    messages.value.push(newMsg);
    lastMsg = newMsg;
  }
  return lastMsg;
}

function handleStreamChunk(data: any, lastMsg: Message) {
  if (data.conversation_id) {
    conversationId = data.conversation_id;
  }

  if (data.type) {
    switch (data.type) {
      case 'thinking_start':
        lastMsg.thinking = '';
        break;
      case 'thinking':
        lastMsg.thinking = (lastMsg.thinking || '') + data.content;
        scrollToBottom();
        break;
      case 'thinking_end':
        break;
      case 'content':
        streamBuffer.value += data.content;
        if (debounceTimer) clearTimeout(debounceTimer);
        debounceTimer = setTimeout(flushStreamBuffer, 50);
        break;
      case 'sql':
        lastMsg.content += `\n📄 **生成的 SQL:**\n\`\`\`sql\n${data.content}\n\`\`\`\n`;
        scrollToBottom();
        break;
      case 'tool_call':
        if (!lastMsg.toolCalls) lastMsg.toolCalls = [];
        const toolName = data.toolName || '工具调用';
        let existingTc = lastMsg.toolCalls.find(tc => tc.name === toolName && tc.status === 'running');
        if (!existingTc) {
          existingTc = { name: toolName, status: 'running', args: '' };
          lastMsg.toolCalls.push(existingTc);
        }
        existingTc.args = data.args;
        scrollToBottom();
        break;
      case 'tool_result':
        if (lastMsg.toolCalls?.length) {
          const runningTc = lastMsg.toolCalls.reverse().find(tc => tc.status === 'running');
          lastMsg.toolCalls.reverse();
          if (runningTc) { runningTc.status = 'done'; runningTc.result = data.content || '执行完成'; }
        }
        scrollToBottom();
        break;
      case 'tool_error':
        if (lastMsg.toolCalls?.length) {
          const runningTc = lastMsg.toolCalls.reverse().find(tc => tc.status === 'running');
          lastMsg.toolCalls.reverse();
          if (runningTc) { runningTc.status = 'error'; runningTc.error = data.error || '执行失败'; }
        }
        scrollToBottom();
        break;
      case 'confirm_required':
        lastMsg.role = 'confirm';
        lastMsg.confirmationId = data.confirmationId;
        lastMsg.operation = data.operation;
        lastMsg.content = data.operation?.question || data.content || '请确认操作';
        isLoading.value = false;
        isConnected.value = false;
        scrollToBottom();
        break;
      case 'user_input_required':
        lastMsg.role = 'input_required';
        lastMsg.question = data.operation?.question || data.content;
        lastMsg.inputType = 'text';
        lastMsg.content = data.content || lastMsg.question;
        isLoading.value = false;
        isConnected.value = false;
        scrollToBottom();
        break;
      case 'error':
        lastMsg.error = data.error;
        lastMsg.content = lastMsg.content || '模型响应异常';
        isLoading.value = false;
        isConnected.value = false;
        scrollToBottom();
        break;
      case 'warning':
        lastMsg.isWarning = true;
        lastMsg.content += `\n${data.content}`;
        scrollToBottom();
        break;
      case 'table_data':
        lastMsg.tableData = { columns: data.columns, rows: data.rows, sql: data.sql, rowCount: data.rowCount };
        scrollToBottom();
        break;
      case 'model_start':
        lastMsg.content += `🔍 ${data.content}\n`;
        scrollToBottom();
        break;
      case 'model_ready':
        lastMsg.content += `✅ ${data.content}\n`;
        scrollToBottom();
        break;
      default:
        if (data.content) {
          streamBuffer.value += data.content;
          if (debounceTimer) clearTimeout(debounceTimer);
          debounceTimer = setTimeout(flushStreamBuffer, 50);
        }
    }
  } else if (data.choices && data.choices.length > 0) {
    const delta = data.choices[0].delta;
    if (delta) {
      if (delta.content) {
        streamBuffer.value += delta.content;
        if (debounceTimer) clearTimeout(debounceTimer);
        debounceTimer = setTimeout(flushStreamBuffer, 50);
      }
      if (delta.tool_calls && delta.tool_calls.length > 0) {
        if (!lastMsg.toolCalls) lastMsg.toolCalls = [];
        for (const tc of delta.tool_calls) {
          if (tc.function?.name) {
            lastMsg.toolCalls.push({ name: tc.function.name, status: 'running' });
          }
        }
        scrollToBottom();
      }
      if (delta.reasoning_content) {
        lastMsg.thinking = (lastMsg.thinking || '') + delta.reasoning_content;
        scrollToBottom();
      }
    }
  } else if (data.content) {
    streamBuffer.value += data.content;
    if (debounceTimer) clearTimeout(debounceTimer);
    debounceTimer = setTimeout(flushStreamBuffer, 50);
  }
}

function scrollToBottom() {
  nextTick(() => {
    if (chatContainer.value) {
      chatContainer.value.scrollTop = chatContainer.value.scrollHeight;
    }
  });
}

function clearConversation() {
  messages.value = [];
  conversationId = '';
  activeConversationId.value = '';
  abortController.value?.abort();
  isLoading.value = false;
}

// ========== 历史记录 ==========
async function loadHistory() {
  historyLoading.value = true;
  try {
    const kw = historyKeyword.value.trim();
    const url = kw
      ? `/proxy-default/ai-chat/conversations?page=${historyPage.value}&pageSize=${historyPageSize.value}&keyword=${encodeURIComponent(kw)}`
      : `/proxy-default/ai-chat/conversations?page=${historyPage.value}&pageSize=${historyPageSize.value}`;
    const resp = await fetch(url, {
      headers: { Authorization: token ? `Bearer ${token}` : '' },
    });
    const data = await resp.json();
    historyList.value = data.list || [];
    historyTotal.value = data.total || 0;
  } catch (e) {
    console.error('加载历史记录失败', e);
  } finally {
    historyLoading.value = false;
  }
}

function onHistoryPageChange(page: number) {
  historyPage.value = page;
  loadHistory();
}

function searchHistory() {
  historyPage.value = 1;
  loadHistory();
}

async function selectConversation(id: string) {
  abortController.value?.abort();
  isLoading.value = false;
  isConnected.value = false;

  try {
    const resp = await fetch(`/proxy-default/ai-chat/conversations/${id}`, {
      headers: { Authorization: token ? `Bearer ${token}` : '' },
    });
    const detail = await resp.json();
    if (!detail) return;

    activeConversationId.value = id;
    conversationId = id;

    messages.value = [];
    const restored = restoreMessages(detail.messages || []);
    messages.value = restored;

    scrollToBottom();
  } catch (e) {
    console.error('加载对话失败', e);
  }
}

function restoreMessages(dbMessages: any[]): Message[] {
  const result: Message[] = [];
  let pendingToolCall: ToolCall | null = null;
  for (const m of dbMessages) {
    if (m.role === 'user') {
      result.push({ role: 'user', content: m.content || '' });
    } else if (m.role === 'assistant') {
      result.push({
        role: 'assistant',
        content: m.content || '',
        thinking: m.thinking || '',
        toolCalls: [],
      });
    } else if (m.role === 'tool_call') {
      const tc: ToolCall = {
        name: m.toolName || '工具调用',
        status: 'done',
        args: m.toolArgs ? JSON.stringify(m.toolArgs, null, 2) : '',
      };
      const lastMsg = result[result.length - 1];
      if (lastMsg && lastMsg.role === 'assistant') {
        if (!lastMsg.toolCalls) lastMsg.toolCalls = [];
        lastMsg.toolCalls.push(tc);
      } else {
        result.push({ role: 'assistant', content: '', toolCalls: [tc] });
      }
      pendingToolCall = tc;
    } else if (m.role === 'tool_result') {
      if (pendingToolCall) {
        pendingToolCall.status = m.toolError ? 'error' : 'done';
        if (m.toolError) {
          pendingToolCall.error = m.toolError;
        } else if (m.toolResult) {
          pendingToolCall.result = JSON.stringify(m.toolResult, null, 2);
        }
        pendingToolCall = null;
      }
    }
  }
  return result;
}

async function deleteHistory(id: string, e?: Event) {
  e?.stopPropagation();
  if (!confirm('确认删除该对话？')) return;
  try {
    await fetch(`/proxy-default/ai-chat/conversations/${id}`, {
      method: 'DELETE',
      headers: { Authorization: token ? `Bearer ${token}` : '' },
    });
    if (activeConversationId.value === id) {
      activeConversationId.value = '';
      conversationId = '';
      messages.value = [];
    }
    await loadHistory();
  } catch (e) {
    console.error('删除失败', e);
  }
}

function formatHistoryTime(t: string) {
  if (!t) return '';
  const d = new Date(t);
  const now = new Date();
  const diff = now.getTime() - d.getTime();
  const days = Math.floor(diff / (1000 * 60 * 60 * 24));
  if (days === 0) {
    return `今天 ${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
  }
  if (days === 1) return '昨天';
  if (days < 7) return `${days}天前`;
  return `${d.getMonth() + 1}月${d.getDate()}日`;
}

// ========== 导出历史 ==========
async function loadExportHistory() {
  exportHistoryLoading.value = true;
  try {
    const resp = await fetch(`/proxy-default/ai-chat/export-history?page=${exportHistoryPage.value}&pageSize=${exportHistoryPageSize.value}`, {
      headers: { Authorization: token ? `Bearer ${token}` : '' },
    });
    const data = await resp.json();
    exportHistoryList.value = data.list || [];
    exportHistoryTotal.value = data.total || 0;
  } catch (e) {
    console.error('加载导出历史失败', e);
  } finally {
    exportHistoryLoading.value = false;
  }
}

function openExportHistory() {
  showExportHistory.value = true;
  exportHistoryPage.value = 1;
  loadExportHistory();
}

function onExportHistoryPageChange(page: number) {
  exportHistoryPage.value = page;
  loadExportHistory();
}

async function deleteExportHistory(id: number) {
  if (!confirm('确认删除该导出记录？')) return;
  try {
    await fetch(`/proxy-default/ai-chat/export-history/${id}/delete`, {
      method: 'POST',
      headers: { Authorization: token ? `Bearer ${token}` : '' },
    });
    await loadExportHistory();
  } catch (e) {
    console.error('删除失败', e);
  }
}

// ========== 发送消息 ==========
async function sendMessage() {
  const text = inputText.value.trim();
  if (!text || isLoading.value || isConnected.value) return;
  inputText.value = '';

  messages.value.push({ role: 'user', content: text });
  const assistantMsg: Message = { role: 'assistant', content: '', thinking: '', toolCalls: [], tableData: undefined };
  messages.value.push(assistantMsg);

  isLoading.value = true;
  isConnected.value = true;
  scrollToBottom();
  abortController.value = new AbortController();

  try {
    await fetchEventSource('/proxy-default/ai-chat/completions', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
      body: JSON.stringify({
        messages: messages.value.filter(m => m.role === 'user' || m.role === 'assistant').slice(0, -1).map(m => ({ role: m.role, content: m.content })),
        model: selectedModel.value,
        conversationId: conversationId || undefined,
      }),
      signal: abortController.value.signal,
      onopen() {
        isConnected.value = true;
      },
      onmessage(ev) {
        if (ev.data === '[DONE]') { isLoading.value = false; isConnected.value = false; return; }
        try {
          const data = JSON.parse(ev.data);
          const lastMsg = ensureAssistantMsg();
          handleStreamChunk(data, lastMsg);
        } catch { /* ignore */ }
      },
      onerror(err) {
        isLoading.value = false;
        isConnected.value = false;
        const lastMsg = getLastAssistantMsg();
        if (lastMsg) { lastMsg.content = '请求失败，请重试。'; lastMsg.error = '网络连接异常，请检查网络后重试'; }
        throw err;
      },
      onclose() {
        isLoading.value = false;
        isConnected.value = false;
        const lastMsg = getLastAssistantMsg();
        if (lastMsg?.toolCalls) {
          lastMsg.toolCalls.forEach(tc => { if (tc.status === 'running') tc.status = 'done'; });
        }
      },
      onreconnect() {
        return false;
      },
    });
  } catch { isLoading.value = false; isConnected.value = false; }
}

// ========== 确认操作（通用） ==========
async function confirmOperation(msg: Message, confirmed: boolean) {
  if (!msg.confirmationId || isLoading.value || isConnected.value) return;
  isLoading.value = true;
  isConnected.value = true;

  const userInput = confirmed ? '确认' : '取消';
  const idx = messages.value.indexOf(msg);
  if (idx !== -1) {
    msg.role = 'tool';
    msg.content = confirmed ? '✅ 已确认' : '❌ 已取消';
    msg.confirmationId = undefined;
  }

  try {
    await fetchEventSource('/proxy-default/ai-chat/user-input', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
      body: JSON.stringify({ conversationId, userInput }),
      signal: abortController.value?.signal,
      onopen() {
        isConnected.value = true;
      },
      onmessage(ev) {
        if (ev.data === '[DONE]') { isLoading.value = false; isConnected.value = false; return; }
        try {
          const data = JSON.parse(ev.data);
          const lastMsg = ensureAssistantMsg();
          handleStreamChunk(data, lastMsg);
        } catch { /* ignore */ }
      },
      onerror(err) { isLoading.value = false; isConnected.value = false; throw err; },
      onclose() { isLoading.value = false; isConnected.value = false; },
      onreconnect() { return false; },
    });
  } catch { isLoading.value = false; isConnected.value = false; }
}

// ========== 用户文本输入处理 ==========
async function handleUserInputSubmit(msg: Message, inputVal: string) {
  if (!inputVal.trim() || isLoading.value || isConnected.value) return;
  isLoading.value = true;
  isConnected.value = true;

  const userInput = inputVal.trim();
  const idx = messages.value.indexOf(msg);
  if (idx !== -1) {
    msg.role = 'tool';
    msg.content = `📝 ${userInput}`;
  }

  try {
    await fetchEventSource('/proxy-default/ai-chat/user-input', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
      body: JSON.stringify({ conversationId, userInput }),
      signal: abortController.value?.signal,
      onopen() {
        isConnected.value = true;
      },
      onmessage(ev) {
        if (ev.data === '[DONE]') { isLoading.value = false; isConnected.value = false; return; }
        try {
          const data = JSON.parse(ev.data);
          const lastMsg = ensureAssistantMsg();
          handleStreamChunk(data, lastMsg);
        } catch { /* ignore */ }
      },
      onerror(err) { isLoading.value = false; isConnected.value = false; throw err; },
      onclose() { isLoading.value = false; isConnected.value = false; },
      onreconnect() { return false; },
    });
  } catch { isLoading.value = false; isConnected.value = false; }
}

// ========== 导出 Excel ==========
async function exportToExcel(msg: Message) {
  if (!msg.tableData || msg.exportLoading) return;
  msg.exportLoading = true;
  try {
    const filename = `数据导出_${Date.now()}.xlsx`;
    const res = await fetch('/proxy-default/data-export/export-excel', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
      body: JSON.stringify({ columns: msg.tableData.columns, rows: msg.tableData.rows, filename, sql: msg.tableData.sql, queryText: messages.value.find(m => m.role === 'user' && msg.tableData?.rows.length > 0)?.content || '', modelType: selectedModel.value.startsWith('local') ? 'local' : selectedModel.value.startsWith('siliconflow') ? 'siliconflow' : 'cloud' }),
    });
    if (!res.ok) throw new Error('导出请求失败');
    const blob = await res.blob();
    const url = window.URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url; a.download = filename; a.click();
    window.URL.revokeObjectURL(url);
  } catch (error) { console.error('导出失败', error); }
  finally { msg.exportLoading = false; }
}

function retryLastMessage() {
  const lastUserMsg = [...messages.value].reverse().find(m => m.role === 'user');
  if (lastUserMsg) {
    inputText.value = lastUserMsg.content;
    messages.value = messages.value.filter(m => m.role !== 'assistant' && m.role !== 'tool');
    sendMessage();
  }
}

function stopGeneration() {
  abortController.value?.abort();
  isLoading.value = false;
  isConnected.value = false;
  const lastMsg = getLastAssistantMsg();
  if (lastMsg) {
    lastMsg.toolCalls?.forEach(tc => { if (tc.status === 'running') tc.status = 'error'; tc.error = '用户中断'; });
  }
}

function handleKeydown(e: KeyboardEvent) {
  if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); sendMessage(); }
}

function handleVisibilityChange() {
  if (document.hidden && isConnected.value) {
    abortController.value?.abort();
    isLoading.value = false;
    isConnected.value = false;
    const lastMsg = getLastAssistantMsg();
    if (lastMsg) {
      lastMsg.toolCalls?.forEach(tc => { if (tc.status === 'running') tc.status = 'error'; tc.error = '连接已断开'; });
    }
  }
}

onMounted(() => {
  document.addEventListener('visibilitychange', handleVisibilityChange);
  loadModels();
  loadHistory();
});

onBeforeUnmount(() => {
  document.removeEventListener('visibilitychange', handleVisibilityChange);
  abortController.value?.abort();
});
</script>

<template>
  <div class="h-screen flex flex-row aurora-bg overflow-hidden">
    <!-- 左侧边栏 -->
    <div class="w-[260px] h-full shrink-0 flex flex-col border-r border-black/5 dark:border-white/10 bg-white/50 dark:bg-white/5 backdrop-blur-xl">
      <!-- 新对话按钮 -->
      <div class="p-3">
        <NButton type="primary" block @click="clearConversation" size="large">
          <template #icon>
            <span class="text-lg leading-none">✨</span>
          </template>
          新对话
        </NButton>
      </div>

      <!-- 搜索框 -->
      <div class="px-3 pb-2">
        <NInput
          v-model:value="historyKeyword"
          placeholder="搜索对话..."
          clearable
          @keyup.enter="searchHistory"
          size="small"
        >
          <template #prefix>
            <span class="text-[#86868b]">🔍</span>
          </template>
        </NInput>
      </div>

      <!-- 对话列表 -->
      <div class="flex-1 overflow-y-auto px-2 pb-2">
        <div v-if="historyLoading" class="text-center py-8 text-gray-400 text-sm">加载中...</div>
        <div v-else-if="historyList.length === 0" class="py-8 text-center">
          <NEmpty description="暂无历史" size="small" />
        </div>
        <div v-else class="space-y-1">
          <div
            v-for="item in historyList"
            :key="item.id"
            class="group rd-10px px-3 py-2 cursor-pointer transition-colors"
            :class="activeConversationId === item.id ? 'bg-[#0071e3]/10 dark:bg-[#0071e3]/20' : 'hover:bg-gray-100 dark:hover:bg-white/5'"
            @click="selectConversation(item.id)"
          >
            <div class="flex justify-between items-start gap-2">
              <span class="text-sm font-medium truncate flex-1">{{ item.title }}</span>
              <NButton
                size="tiny"
                quaternary
                type="error"
                class="opacity-0 group-hover:opacity-100 transition-opacity"
                @click.stop="deleteHistory(item.id, $event)"
              >
                🗑️
              </NButton>
            </div>
            <div class="flex justify-between items-center mt-1 text-xs text-[#86868b]">
              <span>{{ formatHistoryTime(item.updatedAt) }}</span>
              <span class="flex items-center gap-1">
                <NTag
                  size="tiny"
                  round
                  :type="item.modelType === 'local' ? 'warning' : item.modelType === 'siliconflow' ? 'success' : 'info'"
                  class="text-[10px] px-1"
                >
                  {{ getProviderLabel(item.modelType) }}
                </NTag>
                <span>{{ item.messageCount }}</span>
              </span>
            </div>
          </div>
        </div>
      </div>

      <!-- 分页 -->
      <div v-if="historyTotal > historyPageSize" class="p-2 border-t border-black/5 dark:border-white/10">
        <NPagination v-model:page="historyPage" :page-size="historyPageSize" :item-count="historyTotal" size="small" />
      </div>
    </div>

    <!-- 右侧主区域 -->
    <div class="flex-1 min-w-0 h-full flex flex-col">
      <!-- 头部 -->
      <div class="glass-card px-6 py-4 mx-4 mt-4 flex justify-between items-center fade-in-up">
        <h2 class="text-xl font-bold tracking-tight text-[#1d1d1f] dark:text-white">AI 人才数据助手</h2>
        <NSpace align="center">
          <div class="flex items-center gap-2 px-3 py-1 rd-full bg-[#F2F2F7] dark:bg-white/10">
            <span class="text-xs text-[#86868b]">选择模型</span>
            <NSelect
              :value="selectedModel"
              :options="modelSelectOptions"
              :loading="modelList.length === 0"
              size="small"
              style="width: 320px"
              placeholder="加载模型列表..."
              @update:value="onModelSelect"
            />
          </div>
          <NButton size="small" @click="openExportHistory">导出历史</NButton>
          <NButton size="small" text @click="clearConversation">清空对话</NButton>
        </NSpace>
      </div>

      <!-- 聊天区域 -->
      <div ref="chatContainer" class="flex-1 overflow-y-auto px-4 py-6 space-y-4">
        <div v-for="(msg, idx) in messages" :key="idx" class="flex fade-in" :class="msg.role === 'user' ? 'justify-end' : 'justify-start'">
          <!-- 确认卡片 -->
          <NCard v-if="msg.role === 'confirm'" size="small" class="max-w-[80%] glass-card">
            <template #header><span class="text-orange-600">⚠️ 操作确认</span></template>
            <p class="text-sm mb-2">{{ msg.content }}</p>
            <NSpace>
              <NButton size="small" type="primary" @click="confirmOperation(msg, true)">确认</NButton>
              <NButton size="small" @click="confirmOperation(msg, false)">取消</NButton>
            </NSpace>
          </NCard>

          <!-- 用户输入卡片 -->
          <NCard v-else-if="msg.role === 'input_required'" size="small" class="max-w-[80%] glass-card">
            <template #header><span class="text-[#0071e3]">💬 需要您的输入</span></template>
            <p class="text-sm mb-2">{{ msg.question || msg.content }}</p>
            <NSpace>
              <NInput v-model:value="inputText" placeholder="输入您的回复..." style="width: 300px" @keydown.enter="handleUserInputSubmit(msg, inputText)" />
              <NButton type="primary" @click="handleUserInputSubmit(msg, inputText)">发送</NButton>
            </NSpace>
          </NCard>

          <!-- 普通消息 -->
          <div v-else class="max-w-[85%]">
            <div v-if="msg.role === 'assistant'" class="rd-18px rd-bl-4px px-4 py-3 text-sm bg-white/70 dark:bg-[rgba(44,44,46,0.7)] backdrop-blur-20px border border-white/60 dark:border-white/10">
              <div v-if="msg.thinking" class="mb-2">
                <details open>
                  <summary class="text-xs text-[#86868b] cursor-pointer mb-1">💭 思考过程</summary>
                  <div class="text-xs text-[#86868b] italic bg-[#F2F2F7] dark:bg-white/5 rd-8px p-3 ml-2">{{ msg.thinking }}</div>
                </details>
              </div>
              <div v-if="msg.toolCalls?.length" class="mb-2 space-y-2">
                <div v-for="(tc, tcIdx) in msg.toolCalls" :key="tcIdx" class="text-xs p-3 rd-12px bg-[#F2F2F7]/60 dark:bg-white/5 border border-white/60 dark:border-white/10">
                  <NTag :type="tc.status === 'running' ? 'info' : tc.status === 'error' ? 'error' : 'success'" size="tiny" round>
                    {{ tc.status === 'running' ? '🔄' : tc.status === 'error' ? '❌' : '✅' }} {{ tc.name }}
                  </NTag>
                  <div v-if="tc.args" class="mt-1 text-[#86868b]">
                    <span class="font-medium">参数:</span>
                    <pre class="mt-1 text-[#515154] dark:text-gray-300 whitespace-pre-wrap">{{ formatJson(tc.args) }}</pre>
                  </div>
                  <div v-if="tc.result" class="mt-1 text-[#86868b]">
                    <span class="font-medium">结果:</span>
                    <pre class="mt-1 text-[#515154] dark:text-gray-300 whitespace-pre-wrap max-h-32 overflow-y-auto">{{ formatJson(tc.result) }}</pre>
                  </div>
                  <div v-if="tc.error" class="mt-1 text-red-500">
                    <span class="font-medium">错误:</span>
                    <pre class="mt-1 whitespace-pre-wrap">{{ tc.error }}</pre>
                  </div>
                </div>
              </div>
              <div v-if="msg.content" class="markdown-content" v-html="marked.parse(msg.content)"></div>
              <div v-if="msg.tableData && msg.tableData.rows.length > 0" class="mt-2">
                <div class="flex justify-between mb-1 items-center">
                  <span class="text-xs text-[#86868b]">{{ msg.tableData.rowCount }} 条记录</span>
                  <NButton size="tiny" type="primary" :loading="msg.exportLoading" @click="exportToExcel(msg)">导出 Excel</NButton>
                </div>
                <div class="overflow-x-auto max-h-60 rd-12px border border-black/6 dark:border-white/10">
                  <NTable size="small" :bordered="false">
                    <thead><tr><th v-for="col in msg.tableData.columns" :key="col">{{ col }}</th></tr></thead>
                    <tbody>
                      <tr v-for="(row, rIdx) in msg.tableData.rows" :key="rIdx">
                        <td v-for="col in msg.tableData.columns" :key="col">{{ row[col] ?? '' }}</td>
                      </tr>
                    </tbody>
                  </NTable>
                </div>
              </div>
              <div v-if="!msg.content && !msg.thinking && !msg.toolCalls?.length && !msg.tableData && !msg.error" class="text-[#86868b] animate-pulse">思考中...</div>
            </div>
            <div v-else-if="msg.role === 'user'" class="rd-18px rd-br-4px px-4 py-2 text-sm bg-[#0071e3] text-white" v-html="msg.content"></div>
            <div v-else-if="msg.role === 'tool'" class="text-xs text-[#86868b] italic px-4">{{ msg.content }}</div>
            <NAlert v-if="msg.error" type="error" size="small" class="mt-2">
              <template #header>{{ msg.error }}</template>
              <template #footer><NButton size="tiny" text type="error" @click="retryLastMessage">重试</NButton></template>
            </NAlert>
          </div>
        </div>
        <div v-if="messages.length === 0" class="text-center text-[#86868b] mt-20 fade-in-up">
          <p class="text-2xl mb-3 font-bold tracking-tight text-[#1d1d1f] dark:text-white">👋 我是 AI 人才数据助手</p>
          <p class="text-sm mb-1">可进行数据查询、导出、API调用等</p>
          <p class="text-sm">例如："导出新锐生在职表"、"查询在职人数"</p>
        </div>
      </div>

      <!-- 输入区域 -->
      <div class="glass-card mx-4 mb-4 p-4">
        <div class="flex gap-2 items-end">
          <NInput v-model:value="inputText" type="textarea" :autosize="{ minRows: 1, maxRows: 4 }" placeholder="输入问题... (Enter 发送)" @keydown="handleKeydown" :disabled="isLoading" class="flex-1" />
          <NButton v-if="!isLoading" type="primary" @click="sendMessage" :disabled="!inputText.trim()" class="shrink-0">发送</NButton>
          <NButton v-else type="warning" @click="stopGeneration" class="shrink-0">停止</NButton>
        </div>
        <div class="mt-2 text-xs text-[#86868b] flex justify-between">
          <span>当前模型: {{ getModelDisplay(selectedModel) }}</span>
          <span>支持API、SQL、导出</span>
        </div>
      </div>
    </div>

    <!-- 导出历史抽屉 -->
    <NDrawer v-model:show="showExportHistory" :width="520" placement="right">
      <NDrawerContent title="导出历史" closable>
        <div v-if="exportHistoryLoading" class="text-center py-8 text-gray-400">加载中...</div>
        <div v-else-if="exportHistoryList.length === 0" class="py-8">
          <NEmpty description="暂无导出记录" />
        </div>
        <div v-else class="space-y-2">
          <div v-for="item in exportHistoryList" :key="item.id" class="border rounded-lg p-3 hover:bg-gray-50 dark:hover:bg-gray-800">
            <div class="font-medium text-sm mb-1">{{ item.excelFileName }}</div>
            <div class="text-xs text-gray-500 mb-1 line-clamp-2">{{ item.queryText }}</div>
            <div class="flex justify-between items-center text-xs text-gray-400">
              <span>{{ item.columns?.length || 0 }} 个字段</span>
              <span>{{ formatHistoryTime(item.createdAt) }}</span>
            </div>
            <div v-if="item.sqlText" class="mt-2 text-xs text-gray-600 dark:text-gray-300 bg-gray-100 dark:bg-gray-800 p-2 rounded overflow-x-auto">
              {{ item.sqlText }}
            </div>
            <div class="flex gap-2 mt-2">
              <NButton size="tiny" type="error" ghost @click.stop="deleteExportHistory(item.id)">删除</NButton>
            </div>
          </div>
        </div>
        <template #footer>
          <NPagination v-model:page="exportHistoryPage" :page-size="exportHistoryPageSize" :item-count="exportHistoryTotal" @update:page="onExportHistoryPageChange" />
        </template>
      </NDrawerContent>
    </NDrawer>
  </div>
</template>

<style scoped>
.markdown-content :deep(table) {
  width: 100%;
  border-collapse: collapse;
  margin: 1em 0;
  font-size: 0.875rem;
  border-radius: 12px;
  overflow: hidden;
}

.markdown-content :deep(th),
.markdown-content :deep(td) {
  border: 1px solid rgba(0, 0, 0, 0.06);
  padding: 0.5em 0.75em;
  text-align: left;
}

.markdown-content :deep(th) {
  background-color: rgba(245, 245, 247, 0.7);
  font-weight: 600;
}

.markdown-content :deep(tr:nth-child(even)) {
  background-color: rgba(245, 245, 247, 0.4);
}

.markdown-content :deep(tr:hover) {
  background-color: rgba(0, 113, 227, 0.04);
}

.dark .markdown-content :deep(th) {
  background-color: rgba(44, 44, 46, 0.6);
}

.dark .markdown-content :deep(tr:nth-child(even)) {
  background-color: rgba(44, 44, 46, 0.3);
}

.dark .markdown-content :deep(tr:hover) {
  background-color: rgba(0, 113, 227, 0.08);
}

.dark .markdown-content :deep(th),
.dark .markdown-content :deep(td) {
  border-color: rgba(255, 255, 255, 0.1);
}

.markdown-content :deep(pre) {
  background: rgba(245, 245, 247, 0.8);
  border-radius: 12px;
  padding: 12px;
  overflow-x: auto;
  font-size: 0.8125rem;
}

.dark .markdown-content :deep(pre) {
  background: rgba(44, 44, 46, 0.6);
}

.markdown-content :deep(code) {
  font-family: ui-monospace, 'SF Mono', SFMono-Regular, Menlo, Monaco, Consolas, monospace;
}

.markdown-content :deep(a) {
  color: #0071e3;
  text-decoration: none;
}

.markdown-content :deep(a:hover) {
  text-decoration: underline;
}
</style>
