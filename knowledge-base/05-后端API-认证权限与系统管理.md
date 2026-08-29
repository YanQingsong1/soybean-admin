# 05 - 后端 API - 认证权限与系统管理模块

## 统一响应格式
所有 API 响应使用 `ApiRes` 包装：
```json
{
  "code": 0,           // 0=成功, 非0=错误码
  "msg": "success",    // 错误消息
  "data": {}           // 业务数据
}
```
特殊说明：KnowledgeController 使用 `@BypassTransform()` 跳过包装，但仍手动返回 ApiRes.success()。

---

## 一、认证模块 (/auth)

### 1. 密码登录
**接口**：`POST /auth/login`  [@Public，无需鉴权]

**请求体**（PasswordLoginDto）：
```typescript
{
  "identifier": "admin",   // 用户名
  "password": "123456"     // 密码（明文传输，后端加密比对）
}
```

**响应**：
```typescript
{
  "accessToken": "eyJhbGciOiJIUzI1NiIs...",
  "refreshToken": "xxx",
  "user": {
    "userId": "uid_xxx",
    "username": "admin",
    "nickName": "管理员",
    "domain": "default",
    "roles": ["R_ADMIN"],
    "activeProvince": "henan",
    "provinces": ["henan", "hubei"]
  }
}
```

**处理逻辑**：
1. PasswordIdentifierDTO 封装登录参数
2. AuthenticationService.execPasswordLogin() 校验密码 + 生成 Token Pair
3. 记录登录日志（SysLoginLog），IP地域通过 ip2region 解析

---

### 2. 刷新 Token
**接口**：`POST /auth/refreshToken`  [@Public]

**请求体**：`{ "refreshToken": "xxx" }`

**响应**：返回新的 accessToken + refreshToken（旧 refreshToken 作废）

---

### 3. 获取当前用户信息
**接口**：`GET /auth/getUserInfo`

**请求头**：Authorization: Bearer {accessToken}

**响应**（直查DB保证实时性）：
```typescript
{
  "userId": "uid_xxx",
  "userName": "admin",
  "domain": "default",
  "roles": ["R_ADMIN"],           // Redis缓存的角色编码
  "buttons": [],                   // 按钮权限（预留）
  "activeProvince": "henan",       // 当前激活省区
  "province": "henan",             // 同 activeProvince（冗余兼容）
  "provinces": ["henan", "hubei"]  // 用户拥有的所有省区权限
}
```

**省区优先级逻辑**（AuthenticationController L114-131）：
```
1. 以 sys_user_province 表为准（管理员改分配后立即生效，无需退出重登）
   → Array.from(new Set(rows.map(r => r.province)))
2. 若为空，降级到 JWT 内的 user.provinces
3. 再降级到 sys_user.province
4. 最后兜底 ['henan']

激活省区：
  rawActive = JWT.province || sys_user.province || provinces[0]
  activeProvince = provinces.includes(rawActive) ? rawActive : provinces[0]
```

---

### 4. 切换激活省区
**接口**：`POST /auth/switch-province/:province`

**路径参数**：`province` - 目标省区编码（如 'hubei'）

**请求头**：需要登录态（JWT 中要有该省区权限）

**处理**：AuthenticationService.switchProvince(userId, province)
- 校验用户是否拥有该省区权限（查 sys_user_province）
- 更新 `sys_user.province = province`
- 签发新的 accessToken（内含新 province）+ refreshToken

**响应**：
```typescript
{
  "accessToken": "new_jwt",
  "refreshToken": "new_refresh",
  "activeProvince": "hubei",
  "provinces": ["henan", "hubei"]
}
```

**设计意图**：省区切换使用 JWT 内省 → 前端无需额外存储；同时更新 DB 保持刷新 Token 后一致性。

---

## 二、用户管理 (/user)

### 1. 分页查询用户
**接口**：`GET /user`

**查询参数**（PageUsersDto）：
```
current: number = 1         // 页码
size: number = 10           // 每页条数
username?: string           // 用户名（模糊）
nickName?: string           // 昵称（模糊）
status?: Status             // 状态 ENABLED/DISABLED/BANNED
province?: string           // 省区编码（精确匹配激活省区）
```

**响应**：`ApiRes<PaginationResult<UserProperties>>`
```typescript
{
  "records": [
    {
      "id": "uid_xxx",
      "username": "admin",
      "nickName": "管理员",
      "avatar": null,
      "email": null,
      "phoneNumber": null,
      "domain": "default",
      "province": "henan",       // 激活省区
      "provinces": ["henan"],    // 分配的省区列表
      "status": "ENABLED",
      "roles": [                 // 已分配角色
        {"id": "rid_xxx", "code": "R_ADMIN", "name": "管理员"}
      ],
      "createdAt": "2025-06-01T00:00:00Z",
      "createdBy": "system"
    }
  ],
  "total": 100,
  "current": 1,
  "size": 10
}
```

---

### 2. 新增用户
**接口**：`POST /user`

**请求体**（UserCreateDto）：
```typescript
{
  "username": "zhangsan",        // 【必填，唯一】
  "password": "PlainPassword1!", // 【必填】后端加密存储
  "nickName": "张三",            // 【必填】
  "domain": "default",
  "avatar": "https://...",       // 可选
  "email": "zhang@example.com",  // 可选（无唯一约束，可为空串）
  "phoneNumber": "13800138000",  // 可选（无唯一约束，可为空串）
  "provinces": ["henan", "hubei"], // 省区权限列表，激活省区 = [0]
  "province": "henan"            // 兼容：provinces 空时单省区兜底
}
```

**激活省区确定规则**（Controller L76-83）：
```
provinces = dto.provinces 去重非空
  → 否则降级 [dto.province]
  → 否则兜底 ['henan']
激活省区 = provinces[0]
```

**错误处理**（P2002 唯一冲突）：
1. 检查 prisma error.meta.target → 已知字段名 → 友好消息「用户名已存在」
2. 反查 DB：SELECT username FROM sys_user WHERE username = dto.username → 命中 → 具体提示
3. 兜底通用消息「数据唯一约束冲突，请检查后重试」
4. 记录结构化 warn 日志：{ prismaMeta, prismaMessage, userSnapshot:{username,email,phoneNumber,provinces} }

---

### 3. 更新用户
**接口**：`PUT /user`

**请求体**（UserUpdateDto）：
```typescript
{
  "id": "uid_xxx",            // 【必填】
  "username": "zhangsan",
  "nickName": "张三新",
  "province": "henan",        // 兼容：仅在 provinces=[], 且希望显式激活 henan 时用
  "provinces": ["henan"],     // 【推荐】省区分配，激活 = [0]；空数组=不改动分配
  "avatar": null,
  "email": "",
  "phoneNumber": "",
  "status": "ENABLED"
}
```

**省区更新规则**（L118-124）：
```
provinces = dto.provinces 去重
  provinces.length > 0 → 激活 = provinces[0]（全量覆盖分配）
  provinces.length === 0 → 激活 = dto.province || 'henan'（保留原分配，仅改激活）
```

---

### 4. 删除用户
**接口**：`DELETE /user/:id`

**说明**：物理删除，级联清理 SysUserRole、SysUserProvince（但注意 SysTokens 需独立清理）

---

### 5. 分配用户角色
**接口**：`POST /user/assign-roles`

**请求体**（UserAssignRoleDto）：
```typescript
{
  "userId": "uid_xxx",
  "roleIds": ["rid_1", "rid_2"]  // 全量覆盖（先删后插）
}
```

---

## 三、角色管理 (/role)

| 操作 | 方法 | 路径 | 说明 |
|------|------|------|------|
| 分页查询 | GET | /role?current=&size=&code=&name=&status= | PageRolesDto |
| 获取全部 | GET | /role/all | 无分页，用于下拉选择 |
| 新增角色 | POST | /role | RoleCreateDto：{code(唯一), name, pid='0', status, description} |
| 更新角色 | PUT | /role | RoleUpdateDto：{id, ...同上} |
| 删除角色 | DELETE | /role/:id | 级联清理 SysRoleMenu、SysUserRole 关联 |

---

## 四、菜单路由管理 (/route)

| 操作 | 方法 | 路径 | 说明 |
|------|------|------|------|
| 常量路由 | GET | /route/getConstantRoutes | [@Public] 无需权限的前端路由（登录、404等） |
| 路由列表 | GET | /route | 扁平结构（Casbin权限过滤） |
| 路由树 | GET | /route/tree | 父子嵌套结构（前端侧边栏渲染） |
| 新增路由 | POST | /route | RouteCreateDto（19个字段：menuName/Type/icon/routeName/Path/component/pathParam/status/activeMenu/hideInMenu/pid/order/i18nKey/keepAlive/constant/href/multiTab） |
| 更新路由 | PUT | /route | RouteUpdateDto：同创建 + id |
| 删除路由 | DELETE | /route/:id | 注意 pid 关联 |
| 角色授权路由 | GET | /route/auth-route/:roleId | 返回该角色的 menuId[]（按 req.user.domain 过滤域） |

---

## 五、授权与权限 (/authorization)

**核心能力**（AuthorizationService）：
- Casbin RBAC 权限校验
- 为角色分配权限接口 `/authorization/assign-permission`
- 为用户分配角色（走 UserAssignRoleCommand）
- 为角色分配菜单路由 `/authorization/assign-route`

**权限数据链**：
```
前端登录 → getUserInfo(roles) + getConstantRoutes
       → route/tree + role/menu 交集 → 动态渲染侧边栏
       → 每个 API 请求 → JwtAuthGuard → CasbinAuthzGuard → 放行/403
```

---

## 六、省区配置管理 (/province)

### 省区管理接口
| 操作 | 方法 | 路径 | 说明 |
|------|------|------|------|
| 省区列表 | GET | /province/list | 返回所有省区（含禁用）：{id, code, name, description, status, sortOrder} |
| 新增省区 | POST | /province/province | Body：{id, code(唯一), name, description?, sortOrder?} |
| 更新省区 | PUT | /province/province/:id | Body：{name?, description?, sortOrder?, status?} |
| 删除省区 | DELETE | /province/province/:id | 级联清理中心映射，但注意业务表 province 字段无外键 |

### 中心管理接口
| 操作 | 方法 | 路径 | 说明 |
|------|------|------|------|
| 中心列表 | GET | /province/centers?province=henan | 按省区过滤（不传返回全部中心） |
| 我的中心 | GET | /province/my-centers | 返回当前激活省区的所有启用中心，动态替代硬编码列表 |
| 新增中心 | POST | /province/center | Body：{province, center, centerCode?, sortOrder?}；联合唯一 [province, center] |
| 更新中心 | PUT | /province/center/:id | Body：{center?, centerCode?, sortOrder?, status?} |
| 删除中心 | DELETE | /province/center/:id | 物理删除 |

---

## 七、域管理 (/domain)

| 操作 | 方法 | 路径 | 对应 DTO |
|------|------|------|----------|
| 分页 | GET | /domain | PageDomainsDto：current/size/code/name/status |
| 新增 | POST | /domain | {code(唯一), name, description?, pid?, status?} |
| 更新 | PUT | /domain/:id | 同上 |
| 删除 | DELETE | /domain/:id | - |

---

## 八、日志审计

### 1. 登录日志 (/log-audit/login-log)
- `GET /login-log` 分页查询（支持按时间、username、IP 过滤）
- 记录时机：每次 password login 成功、refreshToken 成功

### 2. 操作日志 (/log-audit/operation-log)
- `GET /operation-log` 分页查询（支持 moduleName、duration、时间过滤）
- 自动记录：`@Log()` 装饰器 + `LogInterceptor` 拦截所有 Controller 响应
- 记录内容：请求 params/body（JSON）、响应 body、耗时 ms、URL、方法、IP

---

## 九、API 密钥管理 (/access-key)

| 操作 | 方法 | 路径 | 说明 |
|------|------|------|------|
| 分页 | GET | /access-key | PageAccessKeyDto |
| 新增 | POST | /access-key | {domain, AccessKeyID(唯一), AccessKeySecret(唯一), status, description?} |
| 更新 | PUT | /access-key/:id | {status?, description?}（AK/SK不可修改） |
| 删除 | DELETE | /access-key/:id | - |
| 校验 | Guard | api-key.guard.ts | 请求头 X-API-Key / X-Access-Key-ID + X-Access-Key-Secret 签名校验 |

---

## 十、接口端点管理 (/endpoint)

- `GET /endpoint?current=&size=&path=&method=&controller=` 分页查询已注册端点
- 自动收集：bootstrap 启动时扫描所有 Controller 路由元数据入库到 SysEndpoint
- 用途：Casbin 细粒度权限控制（resource + action 维度）

---

## 激活省区注入工具

所有需按省区过滤的 Controller 均引入：
```typescript
import { resolveActiveProvince } from './resolve-active-province.util';

// 使用：
private getProvince(req: any): string {
  return resolveActiveProvince(req);
}
```

`resolveActiveProvince(req)` 解析优先级：
1. `req.user.province`（JWT 内的激活省区，推荐）
2. `req.query.province`（显式查询参数，兼容旧代码）
3. `'henan'`（兜底）

**注意**：该 util 仅用于 Controller 层拿到省区编码传给 Service；真正的全局拦截在 `province-scope.interceptor.ts`（可扩展为自动注入 Prisma where 条件）。
