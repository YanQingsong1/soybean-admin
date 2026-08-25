import { request } from '@/service/request';

// ==================== 育 ====================
export function fetchTrainingList(params: any) {
  return request({ url: '/talent-workbench/training/list', method: 'get', params });
}

export function syncTraining(tab: string) {
  return request({ url: `/talent-workbench/training/sync/${tab}`, method: 'post' });
}

export function updateTrainingItem(id: number, data: any) {
  return request({ url: `/talent-workbench/training/${id}`, method: 'put', data });
}

// ==================== 任 ====================
export function fetchAppointmentList(params: any) {
  return request({ url: '/talent-workbench/appointment/list', method: 'get', params });
}

export function createAppointment(data: any) {
  return request({ url: '/talent-workbench/appointment', method: 'post', data });
}

export function syncAppointment() {
  return request({ url: '/talent-workbench/appointment/sync', method: 'post' });
}

export function updateAppointment(id: number, data: any) {
  return request({ url: `/talent-workbench/appointment/${id}`, method: 'put', data });
}

export function deleteAppointment(id: number) {
  return request({ url: `/talent-workbench/appointment/${id}`, method: 'delete' });
}

export function searchEmployee(name: string) {
  return request({ url: '/employee', method: 'get', params: { name, current: 1, size: 10 } });
}

// ==================== 汰 - 淘汰中 ====================
export function fetchEliminationList(params: any) {
  return request({ url: '/talent-workbench/elimination/list', method: 'get', params });
}

export function createElimination(data: any) {
  return request({ url: '/talent-workbench/elimination', method: 'post', data });
}

export function deleteElimination(id: number) {
  return request({ url: `/talent-workbench/elimination/${id}`, method: 'delete' });
}

// ==================== 汰 - 淘汰池 ====================
export function fetchEliminationPoolList(params: any) {
  return request({ url: '/talent-workbench/elimination-pool/list', method: 'get', params });
}

export function syncEliminationPool(tab: string) {
  return request({ url: `/talent-workbench/elimination-pool/sync/${tab}`, method: 'post' });
}

export function markEliminated(id: number) {
  return request({ url: `/talent-workbench/elimination-pool/${id}/mark`, method: 'put' });
}

export function updateEliminationPoolItem(id: number, data: any) {
  return request({ url: `/talent-workbench/elimination-pool/${id}`, method: 'put', data });
}

// 更新淘汰中记录（用于淘汰进度、预计时间）
export function updateElimination(id: number, data: any) {
  return request({ url: `/talent-workbench/elimination/${id}`, method: 'put', data });
}

// 取消淘汰（将淘汰池记录设回“否”）
export function cancelEliminated(id: number) {
  return request({ url: `/talent-workbench/elimination-pool/${id}/cancel`, method: 'put' });
}

// ==================== 人员盘点 ====================
export function fetchReviewList(params: any) {
  return request({ url: '/talent-workbench/review/list', method: 'get', params });
}

// 获取当前 tab 下实际存在的评估状态选项（用于筛选下拉动态选项）
export function fetchReviewStatusOptions(tabCategory: string) {
  return request<{ statuses: string[]; hasNull: boolean }>({
    url: '/talent-workbench/review/status-options',
    method: 'get',
    params: { tabCategory },
  });
}

export function createReview(data: any) {
  return request({ url: '/talent-workbench/review', method: 'post', data });
}

export function syncReview(tab: string) {
  return request({ url: `/talent-workbench/review/sync/${tab}`, method: 'post' });
}

export function updateReview(id: number, data: any) {
  return request({ url: `/talent-workbench/review/${id}`, method: 'put', data });
}

export function deleteReview(id: number) {
  return request({ url: `/talent-workbench/review/${id}`, method: 'delete' });
}

// 人员盘点 WPS 双向同步（AirScript 脚本执行较慢，超时设为 2 分钟）
export function syncReviewToWps() {
  return request({ url: '/talent-workbench/review/sync-to-wps', method: 'post', timeout: 120000 });
}

export function syncReviewFromWps() {
  return request({ url: '/talent-workbench/review/sync-from-wps', method: 'post', timeout: 120000 });
}
