/**
 * Namespace Api
 *
 * All backend api type
 */
declare namespace Api {
  namespace Common {
    /** common params of paginating */
    interface PaginatingCommonParams {
      /** current page number */
      current: number;
      /** page size */
      size: number;
      /** total count */
      total: number;
    }

    /** common params of paginating query list data */
    interface PaginatingQueryRecord<T = any> extends PaginatingCommonParams {
      records: T[];
    }

    /** common search params of table */
    type CommonSearchParams = Pick<Common.PaginatingCommonParams, 'current' | 'size'>;

    /**
     * enable status
     *
     * - "ENABLED": enabled
     * - "DISABLED": disabled
     */
    type EnableStatus = 'ENABLED' | 'DISABLED';

    /** common record */
    type CommonRecord<T = any> = {
      /** record id */
      id: any;
      /** record creator */
      createBy: string;
      /** record create time */
      createTime: string;
      /** record updater */
      updateBy: string;
      /** record update time */
      updateTime: string;
      /** record status */
      status: EnableStatus | null;
    } & T;
  }

  /**
   * namespace Auth
   *
   * backend api module: "auth"
   */
  namespace Auth {
    interface LoginToken {
      token: string;
      refreshToken: string;
    }

    interface UserInfo {
      userId: string;
      userName: string;
      /** 用户所属业务域（如 built-in / hubei） */
      domain: string;
      roles: string[];
      buttons: string[];
      /** 当前激活的省区编码（用户切换后的生效省区） */
      activeProvince: string;
      /** 用户分配的省区权限编码列表（如 ['henan','shandong']） */
      provinces: string[];
      /** 兼容旧前端：激活省区编码的备份字段 */
      province?: string;
    }

    /** POST /auth/switch-province/:province 返回结果 */
    interface SwitchProvinceResult extends LoginToken {
      /** 新的激活省区编码 */
      activeProvince: string;
      /** 用户全部省区权限 */
      provinces: string[];
    }
  }

  /**
   * namespace Route
   *
   * backend api module: "route"
   */
  namespace Route {
    type ElegantConstRoute = import('@elegant-router/types').ElegantConstRoute;

    interface MenuRoute extends ElegantConstRoute {
      id: string;
    }

    interface UserRoute {
      routes: MenuRoute[];
      home: import('@elegant-router/types').LastLevelRouteKey;
    }
  }

  /**
   * namespace SystemManage
   *
   * backend api module: "systemManage"
   */
  namespace SystemManage {
    type CommonSearchParams = Pick<Common.PaginatingCommonParams, 'current' | 'size'>;

    /** role */
    type Role = Common.CommonRecord<{
      /** role name */
      name: string;
      /** role code */
      code: string;
      /** role description */
      description: string;
    }>;

    /** role menu */
    type RoleMenu = {
      roleId: string;
      routeIds: number[];
    };

    /** role menu */
    type RolePermission = {
      roleId: string;
      permissions: string[];
    };

    /** role search params */
    type RoleSearchParams = CommonType.RecordNullable<
      Pick<Api.SystemManage.Role, 'name' | 'code' | 'status'> & CommonSearchParams
    >;

    /** role list */
    type RoleList = Common.PaginatingQueryRecord<Role>;

    /** all role */
    type AllRole = Pick<Role, 'id' | 'name' | 'code'>;

    /**
     * user gender
     *
     * - "1": "male"
     * - "2": "female"
     */
    type UserGender = '1' | '2';

    /** user */
    type User = Common.CommonRecord<{
      /** user name */
      username: string;
      /** password */
      password: string;
      /** domain */
      domain: string;
      /** 当前激活省区（=sys_user.province 列，切换省区时更新） */
      province: string;
      /** 用户拥有的省区权限列表（=sys_user_province 多对多表） */
      provinces: string[];
      /** avatar */
      avatar: string;
      /** user nick name */
      nickName: string;
      /** user phone */
      phoneNumber: string;
      /** user email */
      email: string;
      /** 用户角色列表 */
      roles?: { id: string; name: string; code: string }[];
    }>;

    /** user search params */
    type UserSearchParams = CommonType.RecordNullable<
      Pick<Api.SystemManage.User, 'username' | 'nickName' | 'phoneNumber' | 'email' | 'status' | 'province'> & CommonSearchParams
    >;

    /** user list */
    type UserList = Common.PaginatingQueryRecord<User>;

    /**
     * menu type
     *
     * - "DIRECTORY": directory
     * - "MENU": menu
     */
    type MenuType = 'directory' | 'menu';

    type MenuButton = {
      /**
       * button code
       *
       * it can be used to control the button permission
       */
      code: string;
      /** button description */
      desc: string;
    };

    /**
     * icon type
     *
     * - "1": iconify icon
     * - "2": local icon
     */
    type IconType = 1 | 2;

    type MenuPropsOfRoute = Pick<
      import('vue-router').RouteMeta,
      | 'i18nKey'
      | 'keepAlive'
      | 'constant'
      | 'order'
      | 'href'
      | 'hideInMenu'
      | 'activeMenu'
      | 'multiTab'
      | 'fixedIndexInTab'
      | 'query'
    >;

    type Menu = Common.CommonRecord<{
      /** parent menu id */
      pid: number;
      /** menu type */
      menuType: MenuType;
      /** menu name */
      menuName: string;
      /** route name */
      routeName: string;
      /** route path */
      routePath: string;
      /** component */
      component?: string;
      /** iconify icon name or local icon name */
      icon: string;
      /** icon type */
      iconType: IconType;
      /** buttons */
      buttons?: MenuButton[] | null;
      /** children menu */
      children?: Menu[] | null;
    }> &
      MenuPropsOfRoute;

    /** menu list */
    type MenuList = Common.PaginatingQueryRecord<Menu>;

    type MenuTree = {
      id: number;
      label: string;
      pid: number;
      children?: MenuTree[];
    };

    type ApiEndpoint = Common.CommonRecord<{
      path: string;
      method: string;
      action: string;
      resource: string;
      controller: string;
      summary: string | null;
      children?: ApiEndpoint[] | null;
    }>;

    type ApiEndpointTree = {
      id: string;
      label: string;
      children?: ApiEndpointTree[];
    };
  }
}
