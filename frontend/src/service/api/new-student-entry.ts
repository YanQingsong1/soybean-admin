import { request } from '../request';

/**
 * 分页获取新锐生入职列表
 */
export function fetchGetNewStudentEntryList(
  params?: Api.NewStudentEntry.SearchParams,
) {
  return request<Api.NewStudentEntry.List>({
    url: '/new-student-entry',
    method: 'get',
    params,
  });
}

/**
 * 新增新锐生入职信息
 */
export function createNewStudentEntry(
  data: Api.NewStudentEntry.CreateParams,
) {
  return request({
    url: '/new-student-entry',
    method: 'post',
    data,
  });
}

/**
 * 更新新锐生入职信息
 */
export function updateNewStudentEntry(
  id: number,
  data: Api.NewStudentEntry.UpdateParams,
) {
  return request({
    url: `/new-student-entry/${id}`,
    method: 'put',
    data,
  });
}

/**
 * 删除新锐生入职信息
 */
export function deleteNewStudentEntry(id: number) {
  return request({
    url: `/new-student-entry/${id}`,
    method: 'delete',
  });
}

/**
 * 通过 Base64 导入 Excel
 */
export function importNewStudentEntry(file: File) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = async () => {
      const base64 = (reader.result as string).split(',')[1]; // 去掉 data:... 前缀
      try {
        const res = await request({
          url: '/new-student-entry/import',
          method: 'post',
          data: { file: base64 },
        });
        resolve(res);
      } catch (err) {
        reject(err);
      }
    };
    reader.onerror = reject;
    reader.readAsDataURL(file);
  });
}
