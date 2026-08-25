import { request } from '../request';

// ==================== 省区管理 ====================

/** 获取所有省区列表 */
export function fetchGetProvinceList() {
  return request<Api.Province.ProvinceRecord[]>({
    url: '/province/list',
    method: 'get',
  });
}

/** 新增省区 */
export function createProvince(req: Api.Province.ProvinceCreateParams) {
  return request({
    url: '/province/province',
    method: 'post',
    data: req,
  });
}

/** 更新省区 */
export function updateProvince(id: string, req: Api.Province.ProvinceUpdateParams) {
  return request({
    url: `/province/province/${id}`,
    method: 'put',
    data: req,
  });
}

/** 删除省区 */
export function deleteProvince(id: string) {
  return request({
    url: `/province/province/${id}`,
    method: 'delete',
  });
}

// ==================== 省区-中心映射管理 ====================

/** 获取中心列表（可按省区过滤） */
export function fetchGetCenterList(province?: string) {
  return request<Api.Province.CenterRecord[]>({
    url: '/province/centers',
    method: 'get',
    params: province ? { province } : undefined,
  });
}

/** 获取当前用户所属省区的中心列表 */
export function fetchGetMyCenters() {
  return request<Api.Province.CenterRecord[]>({
    url: '/province/my-centers',
    method: 'get',
  });
}

/** 新增中心 */
export function createCenter(req: Api.Province.CenterCreateParams) {
  return request({
    url: '/province/center',
    method: 'post',
    data: req,
  });
}

/** 更新中心 */
export function updateCenter(id: number, req: Api.Province.CenterUpdateParams) {
  return request({
    url: `/province/center/${id}`,
    method: 'put',
    data: req,
  });
}

/** 删除中心 */
export function deleteCenter(id: number) {
  return request({
    url: `/province/center/${id}`,
    method: 'delete',
  });
}
