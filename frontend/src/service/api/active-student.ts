import { request } from '../request';

/**
 * 分页查询在职列表
 */
export function fetchGetActiveStudentList(params?: Api.ActiveStudent.SearchParams) {
  return request<Api.ActiveStudent.List>({
    url: '/active-student',
    method: 'get',
    params,
  });
}

/**
 * 获取各中心在职人数统计（折线图用）
 */
export function fetchActiveStudentCount(startDate: string, endDate: string) {
  return request<any[]>({
    url: '/active-student/count',
    method: 'get',
    params: { startDate, endDate },
  });
}

/**
 * 导入 Excel 文件，同时传递文件名用于提取“最新在职记录”日期
 */
export function importActiveStudent(file: File) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = async () => {
      const base64 = (reader.result as string).split(',')[1];
      try {
        const res = await request({
          url: '/active-student/import',
          method: 'post',
          data: {
            file: base64,
            fileName: file.name,   // 传递文件名
          },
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

/**
 * 从 Employee 表同步数据到在职表
 */
export function syncActiveStudent() {
  return request({
    url: '/active-student/sync',
    method: 'post',
  });
}
