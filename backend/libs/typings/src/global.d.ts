export interface IAuthentication {
  uid: string;
  username: string;
  domain: string;
  /** 当前激活的省区（用户切换后更新 JWT/DB，Prisma 扩展将按此做全局隔离） */
  province: string;
  /** 用户拥有访问权限的省区编码列表（多对多分配，至少 1 条） */
  provinces: string[];
}

export interface ApiResponse<T = any> {
  code: number;
  message: string;
  // timestamp: string;
  // requestId: string;
  // path: string;
  error?: {
    code: number;
    message: string;
  };
  data?: T;
}

export type CreationAuditInfoProperties = Readonly<{
  createdAt: Date;
  createdBy: string;
}>;

export type UpdateAuditInfoProperties = Readonly<{
  updatedAt: Date | null;
  updatedBy: string | null;
}>;
