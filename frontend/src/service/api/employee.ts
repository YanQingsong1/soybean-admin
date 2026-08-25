import { request } from '../request';

export function fetchGetEmployeeList(params?: Api.Employee.SearchParams) {
  return request<Api.Employee.List>({
    url: '/employee',
    method: 'get',
    params,
  });
}

export function createEmployee(data: Api.Employee.CreateParams) {
  return request({ url: '/employee', method: 'post', data });
}

export function updateEmployee(id: number, data: Api.Employee.UpdateParams) {
  return request({ url: `/employee/${id}`, method: 'put', data });
}

export function deleteEmployee(id: number) {
  return request({ url: `/employee/${id}`, method: 'delete' });
}

/**
 * 批量删除在职信息
 */
export function batchDeleteEmployees(ids: number[]) {
  return request({ url: '/employee/batch/delete', method: 'delete', data: { ids } });
}

export function importEmployee(file: File) {
  const formData = new FormData();
  formData.append('file', file);
  return request({
    url: '/employee/import',
    method: 'post',
    data: formData,
    //headers: { 'Content-Type': 'multipart/form-data' },
  });
}

export function importSelectionTag(file: File, startDate?: string) {
  const formData = new FormData();
  formData.append('file', file);
  return request({
    url: '/employee/import-selection-tag',
    method: 'post',
    data: formData,
    params: startDate ? { startDate } : undefined,
  });
}
