import { request } from '../request';

// 获取核心指标
export function fetchDashboardSummary(params: any) {
  return request({ url: '/dashboard/summary', method: 'get', params });
}

// 入职趋势
export function fetchEntryTrend(params: { startDate: string; endDate: string; centers: string }) {
  return request({
    url: '/dashboard/entry-trend',
    method: 'get',
    params,   // 直接传递对象，axios 会自动序列化
  });
}

// 入职明细
export function fetchEntryDetails(params: { year: number; quarter?: number; month?: number }) {
  return request({
    url: '/dashboard/entry-details',
    method: 'get',
    params,
  });
}

// 任命分布
export function fetchAppointmentDistribution(center: string) {
  return request({
    url: '/dashboard/appointment-distribution',
    method: 'get',
    params: { center },
  });
}

// 选拔资格列表
// 修改 fetchSelectionEligible，传入选拔日期
export function fetchSelectionEligible(selectionDate: string) {
  return request({
    url: '/dashboard/selection-eligible',
    method: 'get',
    params: { selectionDate },
  });
}

// 删除 updateSelectionDate 和 getSelectionDate 的导出（如果有）


export function fetchTarget(params: { viewType: string; periodKey: string; center: string }) {
  return request({
    url: '/dashboard/target',
    method: 'get',
    params,
  })
}

// 新增按日期范围获取入职明细
export function fetchEntryDetailsByRange(params: { startDate: string; endDate: string; centers?: string }) {
  return request({
    url: '/dashboard/entry-details-by-range',
    method: 'get',
    params,
  });
}

//任命明细
export function fetchAppointmentDetails(params: { year: number; quarter?: number; month?: number }) {
  return request({
    url: '/dashboard/appointment-details',
    method: 'get',
    params,
  });
}

export function saveTarget(data: {
  viewType: string
  periodKey: string
  center: string
  entryTarget: number
  retentionTarget: number
  appointmentTarget: number
}) {
  return request({
    url: '/dashboard/target',
    method: 'post',
    data,
  })
}
