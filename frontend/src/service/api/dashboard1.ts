import { request } from '../request';

// 获取省区指标
export function fetchProvinceIndicators(period: string) {
  return request<Api.Dashboard1.ProvinceIndicators>({
    url: '/dashboard1/province',
    method: 'get',
    params: { period },
  });
}

// 获取中心指标
export function fetchCenterIndicators(period: string) {
  return request<Api.Dashboard1.CenterIndicatorsItem[]>({
    url: '/dashboard1/center',
    method: 'get',
    params: { period },
  });
}

// 获取所有指标设置
export function fetchAllSettings() {
  return request<Api.Dashboard1.IndicatorSettingItem[]>({
    url: '/indicator-settings',
    method: 'get',
  });
}

// 批量保存某个 key 的设置
export function saveIndicatorSettings(key: string, settings: { period: string; center?: string; target: number; basic: number }[]) {
  return request({
    url: `/indicator-settings/${key}`,
    method: 'put',
    data: { settings },
  });
}

// 导入指标设置（文件上传）
export function importIndicatorSettings(file: File) {
  const formData = new FormData();
  formData.append('file', file);
  return request({
    url: '/indicator-settings/import',
    method: 'post',
    data: formData,
    headers: { 'Content-Type': 'multipart/form-data' },
  });
}


