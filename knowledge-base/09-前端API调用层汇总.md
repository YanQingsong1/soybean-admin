# 09 - 前端 API 调用层汇总

## 概述
前端 API 调用层位于 `frontend/src/service/api/`，按业务模块拆分文件。底层 HTTP 客户端使用 `service/request/index.ts`（Axios 封装），支持：
- 请求拦截器：自动注入 `Authorization: Bearer {accessToken}`
- 响应拦截器：统一解析 `{code, msg, data}` 结构，code≠0 抛业务异常
- 错误处理：401 自动跳转登录，网络错误统一 Toast
- 超时默认 30s，`sync-to-wps` 等慢接口单独设置 `timeout: 120000`

API 调用类型定义：`frontend/src/typings/api/*.d.ts`，命名空间 `Api.Province` / `Api.Dashboard` 等。

---

## 一、认证模块 (auth.ts)

```typescript
// 密码登录
export function fetchLogin(data: { username: string; password: string })
  => request.post('/auth/login', data)

// 刷新Token
export function fetchRefreshToken(data: { refreshToken: string })

// 获取用户信息（含省区分配）
export function fetchUserInfo()
  => Promise<{ userId, userName, domain, roles, activeProvince, province, provinces: string[] }>

// 切换激活省区
export function switchProvince(province: string)
  => Promise<{ accessToken, refreshToken, activeProvince, provinces }>
```

---

## 二、省区配置 (province.ts + typings/api/province.d.ts)

```typescript
// ============== 省区管理 ==============
fetchGetProvinceList()                               // GET /province/list
createProvince(params: Api.Province.ProvinceCreateParams)  // POST /province/province
updateProvince(id: string, params)                   // PUT  /province/province/:id
deleteProvince(id: string)                           // DELETE /province/province/:id

// ============== 中心管理 ==============
fetchGetCenterList(province?: string)                // GET /province/centers?province=
fetchGetMyCenters()                                   // GET /province/my-centers  【最常用】

createCenter(params: Api.Province.CenterCreateParams)    // POST /province/center
updateCenter(id: number, params)                     // PUT /province/center/:id
deleteCenter(id: number)                             // DELETE /province/center/:id
```

**类型定义**（Api.Province）：
```typescript
interface ProvinceRecord {
  id: string; code: string; name: string;
  description?: string; status: string; sortOrder: number;
}
interface CenterRecord {
  id: number; province: string; center: string;
  centerCode?: string; sortOrder: number; status: string;
}
interface ProvinceCreateParams {
  id: string; code: string; name: string; description?: string; sortOrder?: number;
}
interface CenterCreateParams {
  province: string; center: string; centerCode?: string; sortOrder?: number;
}
```

**使用场景**：
- 人才任命、淘汰、盘点等页面的中心下拉框 → **`fetchGetMyCenters()`**（替代硬编码 ['郑州','漯河','新乡','商丘']）
- 省区管理页面 Tab → `fetchGetProvinceList()`
- 多中心筛选复选框 → `fetchGetMyCenters()` 渲染选项

---

## 三、仪表盘 (dashboard.ts)

```typescript
// 核心指标（入职数/留存率/任命率+目标）
fetchDashboardSummary(params: {
  viewType: 'year'|'quarter'|'month'; year: number;
  month?: number; quarter?: number; center?: string;
})

// 入职趋势（按日期范围 + 多中心）
fetchEntryTrend(params: { startDate; endDate; centers })

// 入职 & 任命明细
fetchEntryDetails(params: { year; quarter?; month? })
fetchEntryDetailsByRange(params: { startDate; endDate; centers? })
fetchAppointmentDetails(params: { year; quarter?; month? })

// 任命分布
fetchAppointmentDistribution(center: string)

// 选拔资格
fetchSelectionEligible(selectionDate: string)   // 必须传日期

// 目标设置
fetchTarget(params: { viewType; periodKey; center })
saveTarget(data: {
  viewType; periodKey; center;
  entryTarget: number; retentionTarget: number; appointmentTarget: number;
})
```

---

## 四、人才工作台 (talent-workbench.ts)

```typescript
// ============== 育 ==============
fetchTrainingList(params)
syncTraining(tab: '非操作主管' | '操作主管' | '新锐生')
updateTrainingItem(id: number, data)

// ============== 任 ==============
fetchAppointmentList(params)
createAppointment(data)
syncAppointment()
updateAppointment(id, data)
deleteAppointment(id)
searchEmployee(name: string)           // 调用 GET /employee 搜索

// ============== 汰 - 淘汰中 ==============
fetchEliminationList(params)
createElimination(data)
updateElimination(id, data)            // 更新淘汰进度 & 预计时间
deleteElimination(id)

// ============== 汰 - 淘汰池 ==============
fetchEliminationPoolList(params)
syncEliminationPool(tab: '主管'|'组长'|'四化人才')
markEliminated(id)                     // 标记已淘汰
cancelEliminated(id)                   // 取消淘汰
updateEliminationPoolItem(id, data)

// ============== 人员盘点 ==============
fetchReviewList(params)
fetchReviewStatusOptions(tabCategory)   // 动态状态下拉选项
createReview(data)
syncReview(tab)
updateReview(id, data)
deleteReview(id)
syncReviewToWps()                        // timeout: 120000
syncReviewFromWps()                      // timeout: 120000
```

**params 通用结构**（人才工作台所有 list）：
```typescript
{
  // Tab 分类（具体字段依接口）
  tab?: string;                          // 育模块
  tabCategory?: '主管'|'组长'|'四化人才'; // 汰/盘点模块

  // 筛选
  center?: string;                       // 中心
  name?: string;                         // 姓名模糊
  status?: string;                       // 培养状态/其他status
  reviewStatus?: string;                 // 盘点：评估状态
  page: number; pageSize: number;        // 分页
}
```

---

## 五、进度看板 (progress-board.ts)

```typescript
// 7类看板数据 GET
fetchSupervisorUG(period?)
fetchOperationSupervisorUG(period?)
fetchTeamLeaderCollege(period?)
fetchFourModernizations(period?)
fetchOperationFourModernizations(period?)
fetchNetworkFourModernizations(period?)
fetchCenterFourModernizations(period?)
// period 默认当前季度，格式 '2025-Q3'

// 保存进度
saveProgress(data: { module; period; center; progress })
saveProgressBatch(data: { module; period; summaryText })   // AI总结拆分

// 自动生成（基于 TalentReview）
generateAutoProgress(module, period?)
```

---

## 六、员工&新锐生模块

### employee.ts
```typescript
// 分页
fetchEmployeePage(params: Api.Employee.PageParams)
// CRUD
createEmployee(data)
updateEmployee(id, data)
deleteEmployee(id)
batchDeleteEmployee(ids: number[])
// 导入
importEmployeeExcel(formData: FormData)          // field: 'file'
importSelectionTagExcel(formData, startDate?)    // field: 'file', query: ?startDate=
```

### new-student-entry.ts
```typescript
fetchNewStudentEntryPage(params)
createNewStudentEntry(data)
updateNewStudentEntry(id, data)
deleteNewStudentEntry(id)
importNewStudentEntryExcel({ file: base64 })
```

### active-student.ts
```typescript
fetchActiveStudentPage(params)
syncFromEmployee()                 // POST /active-student/sync
fetchActiveCount(startDate, endDate)  // 趋势
```

### resigned-student.ts
```typescript
fetchResignedStudentPage(params)
/* 增删改接口同上模式 */
```

### promotion.ts
```typescript
fetchPromotionPage(params)
importPromotionExcel({ file: base64 })
```

---

## 七、系统管理 (system-manage.ts)

### 用户管理
```typescript
// 分页
fetchUserPage(params: { current; size; username?; nickName?; status?; province? })
// 增删改
createUser(data: {
  username; password; nickName; domain?;
  provinces?: string[];          // 省区分配（推荐）
  province?: string;             // 兼容旧字段
  email?; phoneNumber?; avatar?;
})
updateUser(data: { id; ...同上 })
deleteUser(id: string)
// 分配角色
assignRoles({ userId; roleIds: string[] })
```

### 角色管理
```typescript
fetchRolePage(params)
fetchAllRoles()                   // 无分页，下拉用
createRole(data)
updateRole(data)
deleteRole(id)
```

### 路由/菜单 (route.ts)
```typescript
fetchConstantRoutes()              // @Public 常量路由（登录前）
fetchRoutes()                      // 扁平列表
fetchRouteTree()                   // 树形（侧边栏）
createRoute(data)                  // 19字段大全
updateRoute(data)
deleteRoute(id: number)
fetchAuthRoutesByRole(roleId)      // 返回 menuId[]
```

---

## 八、日志审计 (log.ts)
```typescript
fetchLoginLogPage(params)
fetchOperationLogPage(params: {
  current; size; moduleName?; durationMin?; durationMax?; dateRange?
})
```

---

## 九、AI 助手相关

### （AI 组件通常直接用 request.post 调 SSE，未统一封装，示例）
```typescript
// 流式对话（EventSource 或 fetch ReadableStream）
const res = await fetch('/api/ai-chat/completions', {
  method: 'POST',
  headers: {
    'Content-Type': 'application/json',
    'Authorization': `Bearer ${token}`
  },
  body: JSON.stringify({ messages, model, conversationId })
});
const reader = res.body.getReader();
// ...分块处理 SSE data: {...}\n\n
```

### local-model.ts
```typescript
startLocalModel()           // POST /local-model/start
stopLocalModel()            // POST /local-model/stop
getLocalModelStatus()       // GET /local-model/status
getLocalModelList()         // GET /local-model/list
loadLocalModel(modelName)   // POST /local-model/load?model=
```

### knowledge.ts
```typescript
fetchKnowledgeChunks(page, pageSize, search?)
createKnowledgeChunk(content: string)
deleteKnowledgeChunk(id: number)
```

---

## 十、其他独立模块

| 文件 | 接口说明 |
|------|---------|
| `dashboard1.ts` | 进度看板百分比类指标 API 封装（对应 dashboard1.controller.ts） |
| `access-key.ts` | AK/SK 管理（分页/新增/删除）；类型定义在 typings/api/access-key/*.d.ts |
| `log.ts` | 登录日志 + 操作日志 |
| `export.ts` | 各业务模块传统导出 Excel 按钮实现（对应 /export/employee 等） |

---

## 前端省区上下文传递说明

### 存储位置
- Pinia Store `useUserStore`：`activeProvince`（激活省区编码）+ `provinces: string[]`（分配列表）
- localStorage：持久化 accessToken（内含 activeProvince）

### 更新流程
```
用户点切换省区 → switchProvince('hubei')
  → 更新 store.activeProvince = 'hubei'
  → 写入 localStorage（新 token）
  → 刷新需要省区数据的页面组件（重新调用 fetchXXX API）
    → 所有 API 请求自动携带新 Authorization header
    → 后端通过 JWT.province 注入到每个 service 的 province 参数
```

### 前端中心下拉动态化
**模板修改示例**（人才任命页面）：
```typescript
// Before（硬编码 ❌）
const centerOptions = ['郑州', '漯河', '新乡', '商丘'];

// After（动态 ✅）
import { fetchGetMyCenters } from '@/service/api/province';

const centerOptions = ref<Api.Province.CenterRecord[]>([]);
onMounted(async () => {
  const res = await fetchGetMyCenters();
  centerOptions.value = res.data;
  // 或提取中心名称：res.data.map(item => item.center)
});
```

---

## 前端 HTTP 请求客户端三选一

| 封装 | 路径 | 适用场景 |
|------|------|---------|
| Axios | `frontend/src/service/request/index.ts` | **当前主要使用**：完整拦截器、Token 注入、错误统一处理 |
| Alova | `frontend/packages/alova/src/` | 场景化请求（缓存 + 重试 + SSE 流式），AI Chat 可扩展 |
| Ofetch | `frontend/packages/ofetch/src/` | 轻量 fetch 封装，脚本或工具函数内部用 |

三客户端共享同一 Base URL（`frontend/.env`：`VITE_SERVICE_BASE_URL=/api`），通过 Vite devServer proxy 到后端 `3000` 端口。
