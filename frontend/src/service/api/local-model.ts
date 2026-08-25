import { request } from '@/utils/request';

// 启动本地模型（异步，可能需等待）
export function startLocalModel() {
  return request<void>({
    method: 'POST',
    url: '/proxy-default/ai-chat/local-model/start',
  });
}

// 获取本地模型状态
export function getLocalModelStatus() {
  return request<{ running: boolean; message?: string }>({
    method: 'GET',
    url: '/proxy-default/ai-chat/local-model/status',
  });
}
