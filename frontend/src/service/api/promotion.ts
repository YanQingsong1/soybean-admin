import { request } from '../request';

export function fetchGetPromotionList(params?: Api.Promotion.SearchParams) {
  return request<Api.Promotion.List>({
    url: '/promotion',
    method: 'get',
    params,
  });
}

export function importPromotion(file: File) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = async () => {
      const base64 = (reader.result as string).split(',')[1];
      try {
        const res = await request({
          url: '/promotion/import',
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
