import { request } from '../request';

/**
 * 分页查询发展档案列表
 */
export function fetchGetDevelopmentProfileList(params?: Api.DevelopmentProfile.SearchParams) {
  return request<Api.DevelopmentProfile.List>({
    url: '/development-profile',
    method: 'get',
    params,
  });
}

/**
 * 从 Employee 表同步数据到发展档案
 */
export function syncDevelopmentProfile() {
  return request({
    url: '/development-profile/sync',
    method: 'post',
  });
}

export function updateProfileExtraInfo(id: number, extraInfo: Api.DevelopmentProfile.ExtraInfo) {
  return request({
    url: `/development-profile/${id}/extra-info`,
    method: 'put',
    data: { extraInfo },
  });
}

export function updateProfileTrainingDirection(id: number, trainingDirection: string | null) {
  return request({
    url: `/development-profile/${id}/training-direction`,
    method: 'put',
    data: { trainingDirection },
  });
}