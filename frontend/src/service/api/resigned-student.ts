import { request } from '../request';

/**
 * 分页查询离职列表
 */
export function fetchGetResignedStudentList(params?: Api.ResignedStudent.SearchParams) {
  return request<Api.ResignedStudent.List>({
    url: '/resigned-student',
    method: 'get',
    params,
  });
}

/**
 * 导入 Excel (Base64)
 */
export function importResignedStudent(file: File) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = async () => {
      const base64 = (reader.result as string).split(',')[1];
      try {
        const res = await request({
          url: '/resigned-student/import',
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
