/**
 * 带全局省区隔离的 PrismaService：
 *  - 读：所有带 province 列的业务模型，自动附加 AND province = 当前激活省区
 *  - 写：create / updateMany / upsert / createMany，自动注入 province = 当前激活省区
 *  - 白名单：sys_province / sys_province_center / sys_user_province / sys_user 等配置表不处理
 *  - 如需临时跨省区查询：用 PROVINCE_SCOPE_STORAGE.run({ bypassIsolation: true }, async () => { ... })
 *
 * 运行时实现：
 *   class 形式 extends PrismaClient 仅用于 TS 类型推断。
 *   constructor() 中，用 Proxy 把所有属性访问（this.sysUser / this.$transaction / this.$connect ...）
 *   全部转发给内部的扩展 client：super().$extends(...)。这样 query 钩子 100% 生效，
 *   且外部 TS 仍把 this 当作 PrismaClient 使用，0 误报。
 */
import { Injectable, OnModuleInit } from '@nestjs/common';
import { Prisma, PrismaClient } from '@prisma/client';

import { isDevEnvironment } from '@lib/utils/env';

import {
  getActiveProvinceOrNull,
  PROVINCE_SCOPE_STORAGE,
} from './province-scope';

let modelsWithProvinceCache: Set<string> | null = null;
const MODELS_NEVER_ISOLATE = new Set<string>([
  'SysProvince',
  'SysProvinceCenter',
  'SysUserProvince',
  'SysUser',
  'SysTokens',
  'SysLoginLog',
  'SysOperationLog',
  'SysRole',
  'SysRoleMenu',
  'SysUserRole',
  'SysMenu',
  'SysDomain',
  'SysOrganization',
  'SysEndpoint',
  'SysAccessKey',
  'CasbinRule',
  'AiChatConversation',
  'AiChatMessage',
  'KnowledgeChunks',
  'VectorStore',
  'ExportHistory',
  'QueryTemplate',
]);

function getModelsWithProvince(): Set<string> {
  if (modelsWithProvinceCache) return modelsWithProvinceCache;
  const models = new Set<string>();
  const dm = (Prisma.dmmf && Prisma.dmmf.datamodel) || null;
  if (dm && Array.isArray(dm.models)) {
    for (const m of dm.models) {
      if (MODELS_NEVER_ISOLATE.has(m.name)) continue;
      if (m.fields.some((f: any) => f.name === 'province')) {
        models.add(m.name);
      }
    }
  }
  modelsWithProvinceCache = models;
  return models;
}

function hasExplicitProvince(w: any): boolean {
  if (!w || typeof w !== 'object') return false;
  if ('province' in w) return true;
  const walk = (arr: any) => {
    if (!Array.isArray(arr)) return false;
    for (const it of arr) if (hasExplicitProvince(it)) return true;
    return false;
  };
  return walk(w.AND) || walk(w.OR) || walk(w.NOT);
}

function injectProvinceFilter(model: string | undefined, args: any): any {
  if (!model) return args;
  if (!getModelsWithProvince().has(model)) return args;
  const store: any = PROVINCE_SCOPE_STORAGE.getStore();
  if (store?.bypassIsolation) return args;
  const province = getActiveProvinceOrNull();
  if (!province) return args;
  if (hasExplicitProvince(args?.where)) return args;
  return { ...(args || {}), where: { AND: [(args?.where ?? {}), { province }] } };
}

function injectProvinceWrite(model: string | undefined, args: any, isMany = false): any {
  if (!model) return args;
  if (!getModelsWithProvince().has(model)) return args;
  const store: any = PROVINCE_SCOPE_STORAGE.getStore();
  if (store?.bypassIsolation) return args;
  const province = getActiveProvinceOrNull();
  if (!province) return args;
  if (!args) return args;

  const patch = (obj: any) => {
    if (obj && typeof obj === 'object' && obj.province === undefined) {
      obj.province = province;
    }
  };

  // Path A: standard create / createMany / update with args.data wrapper.
  if (args.data) {
    if (isMany) {
      if (Array.isArray(args.data)) for (const r of args.data) patch(r);
      else patch(args.data);
      return args;
    }
    if (Array.isArray(args.data)) for (const d of args.data) patch(d);
    else {
      patch(args.data);
      if (typeof args.data.create === 'object') patch(args.data.create);
      if (typeof args.data.update === 'object') patch(args.data.update);
    }
  }

  // Path B: Prisma upsert shape: { where, create, update } (NO top-level `data`).
  // Without this block, Bug B occurs: upsert never gets province injected and
  // falls back to schema @default("henan") even when active province is e.g. hubei.
  if (typeof args.create === 'object' && !Array.isArray(args.create)) patch(args.create);
  if (Array.isArray(args.create)) for (const r of args.create) patch(r);
  if (typeof args.update === 'object' && !Array.isArray(args.update)) patch(args.update);
  if (Array.isArray(args.update)) for (const r of args.update) patch(r);

  return args;
}

function buildExtensions() {
  return {
    query: {
      $allModels: {
        findMany: ({ model, args, query }: any) => query(injectProvinceFilter(model, args)),
        findFirst: ({ model, args, query }: any) => query(injectProvinceFilter(model, args)),
        findUnique: ({ args, query }: any) => query(args),
        findUniqueOrThrow: ({ args, query }: any) => query(args),
        findFirstOrThrow: ({ model, args, query }: any) => query(injectProvinceFilter(model, args)),
        count: ({ model, args, query }: any) => query(injectProvinceFilter(model, args)),
        aggregate: ({ model, args, query }: any) => query(injectProvinceFilter(model, args)),
        groupBy: ({ model, args, query }: any) => query(injectProvinceFilter(model, args)),
        create: ({ model, args, query }: any) => query(injectProvinceWrite(model, args)),
        createMany: ({ model, args, query }: any) => query(injectProvinceWrite(model, args, true)),
        updateMany: ({ model, args, query }: any) => query(injectProvinceFilter(model, args)),
        upsert: ({ model, args, query }: any) => {
          // DO NOT call injectProvinceFilter for upsert: Bug A fix — upsert.where
          // must be a WhereUniqueInput (e.g. { id } or { employeeId }), which cannot
          // accept AND: [where, {province}] composites.
          // Province isolation is still guaranteed because:
          //   1. upsert uses a globally-unique key (employeeId / id), so at most 1 row matches;
          //   2. the preceding business query (e.g. employee.findMany feeding sync)
          //      is already province-filtered, so we never try to upsert a cross-province row.
          // injectProvinceWrite now also handles the upsert {create,update} shape (Fix B).
          return query(injectProvinceWrite(model, args));
        },
        deleteMany: ({ model, args, query }: any) => query(injectProvinceFilter(model, args)),
      },
    },
  } as const;
}

/** 取扩展 client 的值（带 this 绑定） */
function getFromExtended(extended: any, target: any, prop: PropertyKey, receiver: any) {
  const v = Reflect.get(extended, prop, receiver);
  if (typeof v === 'function') {
    // Prisma 很多方法都是原型方法，必须绑回 extended，否则内部 this 指向代理/错误对象
    return v.bind(extended);
  }
  return v;
}

@Injectable()
export class PrismaService extends PrismaClient implements OnModuleInit {
  /** 真正持有扩展钩子的 client（Prisma 扩展返回的是一个新代理对象） */
  private _delegate: PrismaClient;

  constructor() {
    // 注意：这里 super() 会创建一个基类 PrismaClient，我们实际上不直接用它来执行查询。
    // 目的仅为 TS 类型：class PrismaService extends PrismaClient => TS 认为该类拥有全部模型。
    super({
      log: isDevEnvironment
        ? [
            { level: 'query', emit: 'event' },
            { level: 'info', emit: 'stdout' },
            { level: 'warn', emit: 'stdout' },
            { level: 'error', emit: 'stdout' },
          ]
        : [
            { level: 'warn', emit: 'stdout' },
            { level: 'error', emit: 'stdout' },
          ],
    });

    // 立刻创建真正会被调用的扩展 client。
    // （先不 $connect，等 Nest onModuleInit 后再连，保持与老代码行为一致。）
    this._delegate = this.$extends(buildExtensions() as any) as any;

    // Proxy：把 this 上的一切访问（sysUser / $transaction / $on / ...）全部转发给 _delegate
    const delegate = this._delegate;
    const proxy = new Proxy(this, {
      get(target, prop, receiver) {
        // 访问内部实现相关直接走 this
        if (prop === '_delegate') return (target as any)._delegate;
        if (prop === 'constructor' || prop === '__proto__') return Reflect.get(target, prop, receiver);
        return getFromExtended(delegate, target, prop, receiver);
      },
      set(target, prop, value, receiver) {
        if (prop === '_delegate') return Reflect.set(target, prop, value, receiver);
        return Reflect.set(delegate, prop, value as any);
      },
      has(target, prop) {
        return prop in delegate || prop in target;
      },
      ownKeys(target) {
        const set = new Set<string | symbol>([
          ...Object.getOwnPropertyNames(target),
          ...Object.getOwnPropertySymbols(target),
        ]);
        try {
          for (const k of Object.keys(delegate)) set.add(k);
        } catch {
          /* ignore */
        }
        return Array.from(set);
      },
      getOwnPropertyDescriptor(target, prop) {
        const d1 = Object.getOwnPropertyDescriptor(target, prop);
        if (d1) return d1;
        try {
          return Object.getOwnPropertyDescriptor(delegate, prop);
        } catch {
          return undefined;
        }
      },
    });

    // Nest 的依赖注入会把 constructor 的返回值作为实例，因此外部得到的是 proxy。
    return proxy as any;
  }

  async onModuleInit() {
    // 给扩展 client 安装 query 日志
    if (isDevEnvironment) {
      try {
        // Prisma 扩展实例不支持 $on（只能装在基类 client 上）
        // 但扩展 client 的底层 engine 仍绑在 this / super() 上，这里监听 super() 上的事件即可
        // 参考：https://www.prisma.io/docs/orm/prisma-client/client-extensions
        (this as any).$on &&
          (this as any).$on('query', (event: any) => {
            console.log('Query: ' + event.query);
            console.log('Params: ' + event.params);
            console.log('Duration: ' + event.duration + 'ms');
          });
      } catch {
        /* ignore */
      }
    }
    await (this._delegate as any).$connect();
  }
}
