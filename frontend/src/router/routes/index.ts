import type { CustomRoute, ElegantConstRoute, ElegantRoute } from '@elegant-router/types';
import { generatedRoutes } from '../elegant/routes';
import { layouts, views } from '../elegant/imports';
import { transformElegantRoutesToVueRoutes } from '../elegant/transform';

/**
 * custom routes
 *
 * @link https://github.com/soybeanjs/elegant-router?tab=readme-ov-file#custom-route
 */
const customRoutes: CustomRoute[] = [];

/**
 * 将公开页路由的 component 从 layout.base 替换为 layout.blank
 * 避免 development-profile-collect / exam_room 等公开页显示侧边栏菜单
 */
function fixPublicPageLayout(route: ElegantRoute): ElegantRoute {
  const PUBLIC_PAGES: (string | RegExp)[] = ['development-profile-collect', 'exam_distribute', 'exam_room'];
  const comp = String(route.component ?? '');
  const needFix = PUBLIC_PAGES.some(p => (p instanceof RegExp ? p.test(route.name) : route.name === p));
  if (needFix && comp.startsWith('layout.base$')) {
    return { ...route, component: comp.replace('layout.base$', 'layout.blank$') };
  }
  return route;
}

/** create routes when the auth route mode is static */
export function createStaticRoutes() {
  const constantRoutes: ElegantRoute[] = [];

  const authRoutes: ElegantRoute[] = [];

  [...customRoutes, ...generatedRoutes].forEach(item => {
    if (item.meta?.constant) {
      constantRoutes.push(fixPublicPageLayout(item));
    } else if (item.children?.length) {
      // 非constant父路由下可能存在constant子路由(如exam_distribute/exam_room)
      // 需要将constant子路由提升为顶级公开路由, 否则它们会随父路由进入authRoutes导致需要登录
      const constChildren: ElegantRoute[] = [];
      const authChildren: ElegantRoute[] = [];

      item.children.forEach(child => {
        if (child.meta?.constant) {
          constChildren.push(child);
        } else {
          authChildren.push(child);
        }
      });

      // 将constant子路由提升为顶级路由
      // 注意: 不能添加 layout.blank& 前缀, 因为transformElegantRouteToVueRoute函数
      // 只对名称不含'_'的single-level route使用$分隔符解析layout&view,
      // 含'_'的路由会被当作second-level route, 直接用isLayout/isView判断component,
      // 'layout.blank&view.xxx'会被当作layout处理但找不到对应的layout key, 导致报错.
      // 因此保持原始component(如view.exam_distribute)即可, AppProvider已全局提供NaiveUI providers
      constChildren.forEach(child => {
        constantRoutes.push(fixPublicPageLayout(child));
      });

      // 父路由仅保留非constant子路由
      if (authChildren.length > 0) {
        authRoutes.push({ ...item, children: authChildren });
      }
    } else {
      authRoutes.push(item);
    }
  });

  return {
    constantRoutes,
    authRoutes
  };
}

/**
 * Get auth vue routes
 *
 * @param routes Elegant routes
 */
export function getAuthVueRoutes(routes: ElegantConstRoute[]) {
  return transformElegantRoutesToVueRoutes(routes, layouts, views);
}
