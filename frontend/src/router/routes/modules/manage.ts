import type { RouteRecordRaw } from 'vue-router';

const routes: RouteRecordRaw[] = [
  {
    name: 'NewStudentEntry',
    path: '/new-student-entry',
    component: () => import('@/views/student/new-student-entry/index.vue'),
    meta: {
      title: '新生录入',
      icon: 'carbon:user-add',
      order: 10,
      hideInMenu: false,
      keepAlive: true,
      constant: false,
    },
  },
  {
    name: 'ProvinceManage',
    path: '/province-manage',
    component: () => import('@/views/manage/province/index.vue'),
    meta: {
      title: '省区配置',
      icon: 'carbon:location',
      order: 11,
      hideInMenu: false,
      keepAlive: true,
      constant: false,
    },
  },];

export default routes;

