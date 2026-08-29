# 07 - 后端 API - 人才工作台与进度看板模块

## 一、人才工作台总览 (/talent-workbench)

人才工作台围绕人才全生命周期四环节：**育（培养）、任（任命）、汰（淘汰）、盘点**。所有列表接口自动注入当前激活省区（通过 `resolveActiveProvince(req)` → 传给 service 的 `province` 参数）。

---

## 二、育 - 人才培养 (/talent-workbench/training/...)

### Tab 分类（3类）
| tab值 | 含义 | 同步方法 |
|-------|------|----------|
| 非操作主管 | 非操作序列的主管后备培养 | syncTrainingNonOpSupervisor() |
| 操作主管 | 操作序列的主管后备培养 | syncTrainingOpSupervisor() |
| 新锐生 | 校招新锐生专项培养 | syncTrainingNewTalent() |

### 接口列表

| 操作 | 方法 | 路径 | 参数/Body | 说明 |
|------|------|------|----------|------|
| 列表查询 | GET | /talent-workbench/training/list | Query:{tab, center?, status?, page, pageSize} | 按tab分类分页查询，支持中心、培养状态筛选 |
| 同步数据 | POST | /talent-workbench/training/sync/:tab | 路径：tab∈{非操作主管,操作主管,新锐生} | 从 Employee 表按岗位/条线/学历筛选条件同步生成候选培养名单 |
| 更新单条 | PUT | /talent-workbench/training/:id | Body:{trainingStatus?, trainingDirection?, remarks?, ...} | 修改培养状态、方向、备注等 |

**同步数据说明**：每个 tab 有独立的 Employee 筛选条件（岗位前缀、条线匹配、学历标签组合等），生成后写入 TalentTraining 表，`latestRecordDate` 设为同步日。

---

## 三、任 - 人才任命 (/talent-workbench/appointment/...)

| 操作 | 方法 | 路径 | 参数/Body | 说明 |
|------|------|------|----------|------|
| 列表查询 | GET | /talent-workbench/appointment/list | Query:{center?, name?, page, pageSize, position?} | TalentAppointment 全量字段返回，中心 & 姓名模糊筛选 |
| 新增任命 | POST | /talent-workbench/appointment | Body:{employeeId, name, gender, entryDate, center, position, educationTag?, firstLine?, selectionTag?, appointmentTime?, appointedPosition?} | 单条新增（任命场景手动录入） |
| 同步Employee | POST | /talent-workbench/appointment/sync | 无参数 | 从 Employee 按"拟任条件"筛选同步（职级达标 & 在岗 & 符合条线），去重已存在记录 |
| 更新任命 | PUT | /talent-workbench/appointment/:id | Body:{appointmentTime?, appointedPosition?, 其他字段?} | 修改任命时间和拟任岗位 |
| 删除任命 | DELETE | /talent-workbench/appointment/:id | 路径: id | 物理删除（任命取消场景） |

**员工搜索辅助**（前端选人联动）：`GET /employee?name=xxx&current=1&size=10` → 返回匹配员工供选择。

---

## 四、汰 - 淘汰管理

### 4.1 淘汰中记录 (/talent-workbench/elimination/...)
记录正在进行淘汰流程的人员（含淘汰进度、预计完成时间）。

| 操作 | 方法 | 路径 | 说明 |
|------|------|------|------|
| 列表 | GET | /talent-workbench/elimination/list | Query: {tabCategory: '主管'|'组长'|'四化人才', center?, name?, eliminationProgress?, page, pageSize} |
| 新增 | POST | /talent-workbench/elimination | Body 同 TalentElimination 字段 |
| 更新 | PUT | /talent-workbench/elimination/:id | 重点修改：eliminationProgress（进度文本）、expectedDate（预计淘汰日） |
| 删除 | DELETE | /talent-workbench/elimination/:id | 终止淘汰流程（非真正淘汰） |

---

### 4.2 淘汰池 (/talent-workbench/elimination-pool/...)
候选淘汰人员名单（从 Employee 按条件生成），含「是否已淘汰」状态标记。

| 操作 | 方法 | 路径 | 说明 |
|------|------|------|------|
| 同步生成 | POST | /talent-workbench/elimination-pool/sync/:tab | tab: '主管'|'组长'|'四化人才'。按 tab 独立筛选条件从 Employee 生成候选池；已存在记录保留 isEliminated 状态 |
| 列表 | GET | /talent-workbench/elimination-pool/list | Query:{tabCategory, isEliminated?, center?, name?, page, pageSize} |
| 标记已淘汰 | PUT | /talent-workbench/elimination-pool/:id/mark | 设置 isEliminated=true（完成淘汰手续） |
| 取消淘汰 | PUT | /talent-workbench/elimination-pool/:id/cancel | 回退 isEliminated=false（误标记场景） |
| 更新字段 | PUT | /talent-workbench/elimination-pool/:id | Body 部分字段更新（如临时调整备注、标记考察中） |

---

## 五、人员盘点 (/talent-workbench/review/...)

核心业务表：TalentReview，tabCategory 三分类：`主管`、`组长`、`四化人才`。

### 5.1 核心 CRUD

| 操作 | 方法 | 路径 | 说明 |
|------|------|------|------|
| 列表查询 | GET | /talent-workbench/review/list | **Query 参数**：<br>tabCategory='主管'\|'组长'\|'四化人才'<br>center?（中心）<br>reviewStatus?（评估筛选）<br>name?（姓名）<br>jobLevel?（职级）<br>performance?（绩效）<br>firstLine?（一级条线）<br>page, pageSize |
| 状态选项 | GET | /talent-workbench/review/status-options?tabCategory=xxx | **动态返回**该 tab 下实际用到的评估状态值数组 + 是否存在 NULL 记录（前端筛选下拉动态渲染） |
| 新增盘点 | POST | /talent-workbench/review | Body 同 TalentReview 全字段：reviewStatus 枚举、expectedDate 预计时间、remarks 备注进度 |
| 同步Employee | POST | /talent-workbench/review/sync/:tab | tab 分类筛选条件从 Employee 生成盘点候选；保留已存在记录的 reviewStatus/remarks（不覆盖人工编辑） |
| 更新盘点 | PUT | /talent-workbench/review/:id | 修改评估状态、预计时间、备注（核心操作） |
| 删除盘点 | DELETE | /talent-workbench/review/:id | 移出盘点名单 |

### 5.2 WPS 在线文档双向同步
> 使用 AirScript 脚本驱动 WPS 轻维表，同步较慢（超时设 120 秒）

| 操作 | 方法 | 路径 | 说明 |
|------|------|------|------|
| DB → WPS | POST | /talent-workbench/review/sync-to-wps | 读取 TalentReview 当前所有数据 → 覆盖写入 WPS 文档；WpsTokenService 负责获取/刷新 Access Token |
| WPS → DB | POST | /talent-workbench/review/sync-from-wps | 拉取 WPS 文档最新数据 → 按 employeeId 匹配 upsert 到 TalentReview；保留 DB 中 WPS 没有的字段 |

**WpsSyncService 设计**：
- WpsTokenService：客户端模式获取 WPS OpenAPI Token（缓存到 Redis，过期前自动刷新）
- syncToWps：分页读取 TalentReview → 批量追加到 WPS 表格（先清空同省区旧数据）
- syncFromWps：分页读取 WPS 行数据 → 清洗格式 → 按 `employeeId` UPSERT（reviewStatus/remarks 以 WPS 为准，其他字段保留 DB 原值）

---

## 六、进度看板 (/progress-board)

> Swagger 标签：进度看板

### 6.1 7 类看板数据查询
全部接口签名一致，支持可选 period 参数（默认当前季度 `YYYY-Q{n}`）。

| 看板 | 方法 | 路径 | module值 | 维度 |
|------|------|------|----------|------|
| 所有主管本科 | GET | /progress-board/supervisor-ug | supervisor_ug | 中心+省区 双维度 |
| 营运主管本科 | GET | /progress-board/operation-supervisor-ug | operation_supervisor_ug | 中心+省区 |
| 组长大专 | GET | /progress-board/team-leader-college | team_leader_college | 中心+省区 |
| 所有四化人才 | GET | /progress-board/four-modernizations | four_modernizations | 中心+省区 |
| 营运四化人才 | GET | /progress-board/operation-four-modernizations | operation_four_modernizations | 中心+省区 |
| 网管四化人才 | GET | /progress-board/network-four-modernizations | network_four_modernizations | 仅省区汇总（center=null） |
| 中心四化人才 | GET | /progress-board/center-four-modernizations | center_four_modernizations | 逐中心展开 |

**查询默认 period 算法**（Controller.getDefaultPeriod）：
```javascript
const now = new Date();
return `${now.getFullYear()}-Q${Math.floor(now.getMonth() / 3) + 1}`;
// 例：2025-06 → 2025-Q2
```

**响应数据格式**（ProgressBoardService 内部结构）：
```typescript
{
  period: "2025-Q3",
  provinceName: "河南省区",              // 通过 ProvinceCenterService.getProvinceName() 动态解析
  centers: ["郑州", "漯河", "新乡", "商丘"],
  columns: ["指标1","指标2","...","目标","实际","进度"],  // 各看板不同
  rows: [
    {
      center: "郑州",                      // 或 null（省区汇总行）
      values: [v1, v2, ..., target, actual],
      progress: "【郑州】已完成面试3人，剩余2人待考察..."   // AI 或手动录入的进度文本
    },
    ...
  ],
  debug: {                                 // 调试信息（生产可关闭）
    eligibleCount: 12,
    coverageRate: 85.5
  }
}
```

### 6.2 调试接口
| 操作 | 方法 | 路径 | 用途 |
|------|------|------|------|
| 单中心调试 | GET | /progress-board/debug-center?center=新乡 | 打印该中心在 Employee 中的筛选命中数、比例计算过程 |
| 去重中心列表 | GET | /progress-board/debug-centers | 返回 `SELECT DISTINCT center FROM employee WHERE province=? ORDER BY center`，排查"中心名不匹配"问题（如"郑州中心" vs "郑州"） |

### 6.3 保存进度文本

#### 单条保存
**接口**：`POST /progress-board/progress`
```typescript
Body: {
  module: "supervisor_ug",     // 看板模块key
  period: "2025-Q3",
  center: "郑州" | null,       // null = 省区汇总行
  progress: "【郑州】本月已完成..."
}
```
**处理**：按 `{module, period, center, province}` 唯一键 UPSERT 到 ProgressBoard 表。

#### 批量保存（AI 总结自动拆分）
**接口**：`POST /progress-board/progress/batch`
```typescript
Body: {
  module: "supervisor_ug",
  period: "2025-Q3",
  summaryText: `
【郑州】本月已完成面试3人，剩余2人待考察...
【漯河】本月完成晋升1人，待面谈2人...
【省区汇总】整体完成率 78%，Q3 目标冲刺中...
`
}
```
**处理算法**（ProgressBoardService.saveProgressBatch）：
```
1. 按 【中心名】标记拆分文本 → Map<center, progressText>
   未被任何中心匹配的尾部文本 → center=null (省区汇总)
   正则匹配：/(【(.+?)】)/ 捕获中心名
2. 对每个 {module, period, center, province=req.province} 批量 UPSERT
3. 返回 { updated: n, centers: ['郑州','漯河',null] }
```

### 6.4 自动生成进度（基于 TalentReview）
**接口**：`GET /progress-board/auto-progress?module=&period=`

**算法**（generateModuleProgress）：
```
1. 根据 module 反查对应 tabCategory（例：supervisor_ug → '主管'）
2. 查询 TalentReview[tabCategory, period时间范围内] 所有记录
3. 按 center 分组，统计：
   - 各 reviewStatus 人数（推荐选拔n/通过选拔n/考察中n/汰换中n/晋升n/面谈n）
   - 最早/最晚 expectedDate
4. 汇总生成自然语言进度文本（模板化）
5. 格式化为 ProgressBoard 列表结构（不自动入库，前端可预览后手动批量保存）
```

---

## 七、Dashboard1 独立仪表盘 (/dashboard1)

另有独立 Controller `dashboard1.controller.ts` + `dashboard1.service.ts`，用于：
- 进度看板相关的"百分比类指标"（主管本科率、组长大专率、四化人才覆盖率）
- 每个 module 独立计算公式（分子/分母来自 Employee 表按条件 count）
- 与 /dashboard（入职/留存/任命核心三指标）职责隔离

调用关系：ProgressBoardService → 内部注入 Dashboard1Service 计算比例类指标值填充到 rows.values。

---

## 八、人才数据流

```
Employee（导入/新增）
  │
  ├─ [育]  POST training/sync/:tab          → TalentTraining
  ├─ [任]  POST appointment/sync            → TalentAppointment
  ├─ [汰池] POST elimination-pool/sync/:tab → TalentEliminationPool
  ├─ [盘点] POST review/sync/:tab           → TalentReview
  │                                            │
  │                                            ├─ 手动编辑 reviewStatus/remarks
  │                                            ├─ WPS 双向同步 ↔ AirScript
  │                                            └─ GET auto-progress → 自动生成进度文本
  │                                                                     │
  ProgressBoard <── POST progress/batch (AI总结拆分)  <────────────────┘
       │
       └── 7类看板 GET 接口 → 前端渲染（中心+省区两行级 + 进度列）
```
