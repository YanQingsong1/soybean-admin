import { request } from '../request';

// 获取"所有主管本科"进度看板数据
export function fetchSupervisorUGProgress(period: string) {
  return request<Api.ProgressBoard.SupervisorUGData>({
    url: '/progress-board/supervisor-ug',
    method: 'get',
    params: { period },
  });
}

// 获取"营运主管本科"进度看板数据
export function fetchOperationSupervisorUGProgress(period: string) {
  return request<Api.ProgressBoard.OperationSupervisorUGData>({
    url: '/progress-board/operation-supervisor-ug',
    method: 'get',
    params: { period },
  });
}

// 获取"组长大专"进度看板数据
export function fetchTeamLeaderCollegeProgress(period: string) {
  return request<Api.ProgressBoard.TeamLeaderCollegeData>({
    url: '/progress-board/team-leader-college',
    method: 'get',
    params: { period },
  });
}

// 获取"所有四化人才"进度看板数据
export function fetchFourModernizationsProgress(period: string) {
  return request<Api.ProgressBoard.FourModernizationsData>({
    url: '/progress-board/four-modernizations',
    method: 'get',
    params: { period },
  });
}

// 获取"营运四化人才"进度看板数据
export function fetchOperationFourModernizationsProgress(period: string) {
  return request<Api.ProgressBoard.OperationFourModernizationsData>({
    url: '/progress-board/operation-four-modernizations',
    method: 'get',
    params: { period },
  });
}

// 获取"网管四化人才"进度看板数据（仅省区汇总）
export function fetchNetworkFourModernizationsProgress(period: string) {
  return request<Api.ProgressBoard.NetworkFourModernizationsData>({
    url: '/progress-board/network-four-modernizations',
    method: 'get',
    params: { period },
  });
}

// 获取"中心四化人才"进度看板数据
export function fetchCenterFourModernizationsProgress(period: string) {
  return request<Api.ProgressBoard.CenterFourModernizationsData>({
    url: '/progress-board/center-four-modernizations',
    method: 'get',
    params: { period },
  });
}

// 保存进度数据（单条）
export function saveProgress(data: {
  module: string;
  period: string;
  center: string | null;
  progress: string;
}) {
  return request({
    url: '/progress-board/progress',
    method: 'post',
    data,
  });
}

// 按中心批量保存进度（后端自动按【中心】标签拆分并写入对应行）
export function saveProgressBatch(data: {
  module: string;
  period: string;
  summaryText: string;
}) {
  return request({
    url: '/progress-board/progress/batch',
    method: 'post',
    data,
  });
}

// 自动生成进度（基于 talent_review 的评估字段+预计时间+备注）
// 返回每个中心（含省区）的自动生成文本
export interface AutoProgressItem {
  center: string | null; // null 表示省区
  centerLabel: string;
  progress: string;
}
export function generateAutoProgress(module: string, period: string) {
  return request<{ items: AutoProgressItem[] }>({
    url: '/progress-board/auto-progress',
    method: 'get',
    params: { module, period },
    timeout: 120000, // AI 调用可能耗时较长，设置 120s 超时
  });
}
