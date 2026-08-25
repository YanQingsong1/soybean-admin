import { request } from '../request'; // 请确保路径正确，不要用 ../request

// 所有函数返回类型设为 Promise<any>，避免复杂的扁平响应类型
export function getKnowledgeList(params: {
  page: number;
  pageSize: number;
  search?: string;
}): Promise<any> {
  return request({
    method: 'GET',
    url: '/knowledge-chunks',
    params,
  });
}

export function addKnowledge(data: { content: string }): Promise<any> {
  return request({
    method: 'POST',
    url: '/knowledge-chunks',
    data,
  });
}

export function deleteKnowledge(id: number): Promise<any> {
  return request({
    method: 'DELETE',
    url: `/knowledge-chunks/${id}`,
  });
}
