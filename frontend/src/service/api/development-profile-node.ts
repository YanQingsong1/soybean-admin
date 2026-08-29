import { request } from '../request';

export function fetchNodesByProfile(profileId: number) {
  return request<Api.DevelopmentProfile.Node.Entry[]>({
    url: `/development-profile-node/by-profile/${profileId}`,
    method: 'get',
  });
}

export function createNode(params: Api.DevelopmentProfile.Node.CreateParams) {
  return request<Api.DevelopmentProfile.Node.Entry>({
    url: '/development-profile-node',
    method: 'post',
    data: params,
  });
}

export function updateNode(id: number, params: Api.DevelopmentProfile.Node.UpdateParams) {
  return request<Api.DevelopmentProfile.Node.Entry>({
    url: `/development-profile-node/${id}`,
    method: 'put',
    data: params,
  });
}

export function deleteNode(id: number) {
  return request({
    url: `/development-profile-node/${id}`,
    method: 'delete',
  });
}