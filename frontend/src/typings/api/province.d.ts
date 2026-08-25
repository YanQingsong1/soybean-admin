declare namespace Api {
  namespace Province {
    /** 省区记录 */
    interface ProvinceRecord {
      /** 主键 id */
      id: string;
      /** 省区编码，如 henan/shandong */
      code: string;
      /** 省区名称，如 河南省区 */
      name: string;
      /** 描述 */
      description: string | null;
      /** 排序 */
      sortOrder: number;
      /** 状态：ENABLED / DISABLED */
      status: Api.Common.EnableStatus | null;
      /** 创建人 */
      createdBy: string | null;
      /** 创建时间 */
      createdAt: string;
      /** 更新时间 */
      updatedAt: string;
    }

    /** 省区-中心映射记录 */
    interface CenterRecord {
      /** 自增主键 */
      id: number;
      /** 省区编码 */
      province: string;
      /** 中心名称 */
      center: string;
      /** 中心编码 */
      centerCode: string | null;
      /** 排序 */
      sortOrder: number;
      /** 状态：ENABLED / DISABLED */
      status: Api.Common.EnableStatus | null;
      /** 创建时间 */
      createdAt: string;
      /** 更新时间 */
      updatedAt: string;
    }

    /** 新增省区请求体 */
    interface ProvinceCreateParams {
      id: string;
      code: string;
      name: string;
      description?: string;
      sortOrder?: number;
    }

    /** 更新省区请求体 */
    interface ProvinceUpdateParams {
      name?: string;
      description?: string;
      sortOrder?: number;
      status?: Api.Common.EnableStatus;
    }

    /** 新增中心请求体 */
    interface CenterCreateParams {
      province: string;
      center: string;
      centerCode?: string;
      sortOrder?: number;
    }

    /** 更新中心请求体 */
    interface CenterUpdateParams {
      center?: string;
      centerCode?: string;
      sortOrder?: number;
      status?: Api.Common.EnableStatus;
    }
  }
}
