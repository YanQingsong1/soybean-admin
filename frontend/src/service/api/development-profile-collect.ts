import { request } from '../request';

/**
 * 员工自助：姓名+工号 校验身份
 */
export function fetchVerifyProfile(name: string, employeeId: string) {
  return request<Api.DevelopmentProfile.VerifyResult>({
    url: '/development-profile-collect/verify',
    method: 'get',
    params: { name, employeeId },
  });
}

/**
 * 员工自助：获取档案详情（基本信息+扩展信息+三类节点）
 */
export function fetchCollectDetail(profileId: number) {
  return request<Api.DevelopmentProfile.CollectDetail>({
    url: `/development-profile-collect/${profileId}`,
    method: 'get',
  });
}

/**
 * 员工自助：更新扩展信息（语言水平/意向信息）
 */
export function updateCollectExtraInfo(profileId: number, extraInfo: Api.DevelopmentProfile.ExtraInfo) {
  return request({
    url: `/development-profile-collect/${profileId}/extra-info`,
    method: 'put',
    data: { extraInfo },
  });
}

/**
 * 员工自助：新增节点（轮岗/定岗/代管）
 */
export function createCollectNode(params: {
  profileId: number;
  nodeType: 'job_rotation' | 'job_fixation' | 'agent';
  title?: string;
  sortOrder?: number;
  nodeData?: Record<string, any>;
}) {
  return request<Api.DevelopmentProfile.Node.Entry>({
    url: '/development-profile-collect/nodes',
    method: 'post',
    data: params,
  });
}

/**
 * 员工自助：更新节点
 */
export function updateCollectNode(id: number, params: { title?: string; nodeData?: Record<string, any> }) {
  return request<Api.DevelopmentProfile.Node.Entry>({
    url: `/development-profile-collect/nodes/${id}`,
    method: 'put',
    data: params,
  });
}

/**
 * 员工自助：删除节点
 */
export function deleteCollectNode(id: number) {
  return request({
    url: `/development-profile-collect/nodes/${id}`,
    method: 'delete',
  });
}

/**
 * 员工自助：提交档案信息（锁定后续编辑）
 */
export function submitCollectProfile(profileId: number) {
  return request({
    url: `/development-profile-collect/${profileId}/submit`,
    method: 'put',
  });
}
