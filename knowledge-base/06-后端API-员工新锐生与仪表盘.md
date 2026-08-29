# 06 - 后端 API - 员工新锐生与仪表盘模块

## 一、员工管理 (/employee)

> Swagger 标签：在职表

### 1. 分页查询在职员工
**接口**：`GET /employee`

**查询参数**（PageEmployeesDto）：
```typescript
{
  current: number = 1,
  size: number = 10,
  name?: string,                   // 姓名模糊
  center?: string,                 // 中心（七级单位）精确
  position?: string,               // 岗位名称模糊
  jobLevel?: string,               // 职级精确
  entryDateStart?: string,         // 入职日期起 YYYY-MM-DD
  entryDateEnd?: string,           // 入职日期止
  educationExclude?: string,       // 排除学历标签（逗号分隔多值）
  educationInclude?: string,       // 仅包含学历标签（逗号分隔多值）
  selectionTag?: string,           // 选拔标签精确
  pinyin?: string                  // 姓名拼音首字母搜索
}
```

**响应字段**（EmployeeProperties）：
```
id, employeeId, name, gender, entryDate, center, province, selectionTag,
jobLevel, position, educationTag, firstLine, elimination, createdAt, updatedAt
```

---

### 2. CRUD 基本操作
| 操作 | 方法 | 路径 | 说明 |
|------|------|------|------|
| 新增 | POST | /employee | CreateEmployeeDto：employeeId(唯一)、name、gender、entryDate、center、selectionTag?、jobLevel、position、educationTag?、firstLine?、elimination? |
| 更新 | PUT | /employee/:id | Partial<CreateEmployeeDto>，部分字段更新 |
| 单删 | DELETE | /employee/:id | 按自增ID删除 |
| 批删 | DELETE | /employee/batch/delete | Body: { ids: number[] } → 返回 { deleted: number } |

---

### 3. 导入员工明细 Excel
**接口**：`POST /employee/import`  [multipart/form-data，字段名 file]

**校验逻辑**：
1. 扩展名必须 .xlsx 或 .xls
2. 解析第1个 sheet，逐行清洗表头（去零宽字符、去空格）
3. 必填表头校验：`['工号','姓名','性别','入职日期','七级单位','职级','岗位名称','学历标签','一级条线']`，缺失返回 400 + 缺失字段名

**Excel 列映射**：
```
工号        → employeeId  (trim + String)
姓名        → name
性别        → gender
入职日期    → entryDate  (兼容 Excel 序列号数字 & 字符串；输出 'YYYY-MM-DD')
七级单位    → center
职级        → jobLevel
岗位名称    → position
学历标签    → educationTag (空 → null)
一级条线    → firstLine   (空 → null)
选拔标签    → selectionTag = null (单独接口导入)
育汰        → elimination  = null (暂无对应列)
```

**响应**：`{ success: 成功行数, errors: [行错误消息...] }`（ON CONFLICT employeeId DO UPDATE，含 province=EXCLUDED.province）

⚠️ **关键注意**：INSERT SQL 必须显式写入 `province` 列（从当前激活省区获取），ON CONFLICT 子句同步更新，避免默认 henan 写入错省区。

---

### 4. 导入选拔标签 Excel
**接口**：`POST /employee/import-selection-tag?startDate=YYYY-MM-DD`

**必填表头**：`['人员工号','能力级别','通过任职资格认证']`
**可选表头**：`任职资格获得时间`

**业务逻辑**：
```
IF "通过任职资格认证" === "通过" (或同义肯定值)
THEN selectionTag = "能力级别"（如 L3M）
ELSE selectionTag = null（清空旧标签）
```
- 可选 `startDate` 查询参数：仅同步在该日期之后「获得任职资格」的记录（避免回滚历史）
- 响应：`{ success: n, skipped: n, errors: [...] }`

---

## 二、新锐生入职管理 (/new-student-entry)

> Swagger 标签：新锐生入职表

| 操作 | 方法 | 路径 | 参数 |
|------|------|------|------|
| 分页 | GET | /new-student-entry | PageNewStudentEntriesDto：current/size/employeeId?/name?/center?/selectionTag?/entryDateStart?/entryDateEnd? |
| 新增 | POST | /new-student-entry | CreateNewStudentEntryDto：employeeId, name, gender, entryDate, status='active', center, selectionTag?, position? |
| 更新 | PUT | /new-student-entry/:id | 同新增 |
| 删除 | DELETE | /new-student-entry/:id | - |
| 导入Excel | POST | /new-student-entry/import | Body: { file: base64字符串 } |

**Excel 导入必填表头**：`['工号','姓名','性别','入职日期','在离职状态','七级单位']`
**状态映射**：在职→active、离职→inactive、试用期→probation、停薪留职→suspended
**可选列**：`岗位名称` → position

---

## 三、新锐生在职管理 (/active-student)

> Swagger 标签：新锐生在职表

### 1. 分页查询
**接口**：`GET /active-student`
**参数**（PageActiveStudentsDto）：current/size/name?/center?/selectionTag?/entryDateStart?/entryDateEnd?

### 2. 从 Employee 同步新锐生
**接口**：`POST /active-student/sync`

**同步算法**：
```
1. SELECT Employee WHERE position LIKE '%新锐生%' OR position LIKE '%实习生%'
2. FOR EACH emp:
   IF ActiveStudent[emp.employeeId] 存在 → UPDATE
   ELSE → CREATE, latestRecordDate = today(00:00)
3. DELETE ActiveStudent WHERE employeeId NOT IN (步骤1结果集)
4. 调用 importHandler.recalculateAll() 重算 ActiveStudentCount 统计表
```

**响应**：`{ synced: n, removed: m }`

### 3. 在职人数趋势统计
**接口**：`GET /active-student/count?startDate=&endDate=`

**返回**（宽表格式，中心名动态来自原硬编码河南4中心+全部）：
```json
[
  {"date":"2025-06-01","郑州":45,"漯河":30,"商丘":25,"新乡":35,"全部":135},
  {"date":"2025-06-02","郑州":46,"漯河":30,"商丘":25,"新乡":35,"全部":136}
]
```

---

## 四、新锐生离职管理 (/resigned-student)

| 操作 | 方法 | 路径 | 参数 |
|------|------|------|------|
| 分页 | GET | /resigned-student | PageResignedStudentsDto：current/size/name?/center?/leaveDateStart?/leaveDateEnd?/selectionTag? |
| ... 其他 CRUD 同上 | | | |

**核心字段**：employeeId(唯一), name, gender, entryDate, leaveDate, center, province, leaveReason, selectionTag, position

---

## 五、新锐生晋升管理 (/promotion)

> Swagger 标签：新锐生晋升表

### 1. 分页查询
**接口**：`GET /promotion`
**参数**（PagePromotionsDto）：
```
current, size,
transferDateStart?, transferDateEnd?,   // 异动生效日期范围
preLevel?, prePosition?,                 // 异动前职级/岗位
postLevel?, postPosition?                // 异动后职级/岗位
```

### 2. 导入 Excel
**接口**：`POST /promotion/import`

**必填表头**（12列）：
```
工号、姓名、性别、异动生效日期、异动类型、
异动前七级单位、异动前职级、异动前岗位、
异动后七级单位、异动后岗位、异动后职级、
在离职状态
```

---

## 六、仪表盘核心指标 (/dashboard)

### 1. 核心指标 Summary
**接口**：`GET /dashboard/summary`

**参数**：
```
viewType: 'year' | 'quarter' | 'month'   // 周期类型
year: number                             // 年（必填）
month?: number                           // 月 viewType=month 时必填
quarter?: number                         // 季 1-4，viewType=quarter 时必填
center: string = '全部'                  // 中心名 / '全部' / '省区'
```

**响应计算逻辑**（DashboardService.getSummary）：
```typescript
{start, end, prevDay} = getPeriodDates(viewType, year, month, quarter)

entryCount      = 新入职数（NewStudentEntry where entryDate∈[start,end]，排除'实习生'，按province+center过滤）
appointmentCount= 任命数（Promotion where transferDate∈[start,end]，排除 O1 和 实习生，按 postCenter 过滤）
endActive       = 期末在职（ActiveStudentCount WHERE date<=end, center=targetCenter ORDER BY date DESC LIMIT 1）
prevActive      = 期初前一天在职（ActiveStudentCount WHERE date=prevDay）

retentionRate   = prevActive > 0 ? (endActive + appointmentCount - entryCount) / prevActive * 100 : 0 （保留2位小数）
appointmentRate = prevActive > 0 ? appointmentCount / prevActive * 100 : 0

// 查询目标值
periodKey = buildPeriodKey() → year / year-Qq / year-mm
target = DashboardTarget[viewType, periodKey, center, province]

return {
  entryCount, retentionRate, appointmentRate,
  entryTarget, retentionTarget, appointmentTarget   // 目标
}
```

---

### 2. 入职趋势
**接口**：`GET /dashboard/entry-trend?startDate=&endDate=&centers=`

- centers: 逗号分隔中心名；或单传 '全部'
- 返回按天聚合的入职人数数组（按中心维度拆分）

---

### 3. 入职明细（按月/季/年）
**接口**：`GET /dashboard/entry-details?year=&quarter?=&month?`
**接口**：`GET /dashboard/entry-details-by-range?startDate=&endDate=&centers?`

返回每个员工的详细入职记录（用于图表钻取）：employeeId, name, center, entryDate, position 等

---

### 4. 任命分布
**接口**：`GET /dashboard/appointment-distribution?center=&year?&quarter?&month?`

按职级维度统计任命数分布（如 M2、M3 等各多少人），center='全部'时省区汇总

---

### 5. 任命明细
**接口**：`GET /dashboard/appointment-details?year=&quarter?=&month?`

返回晋升表详情：异动前后职级、岗位、中心对比

---

### 6. 选拔资格名单
**接口**：`GET /dashboard/selection-eligible?selectionDate=YYYY-MM-DD`

返回满足选拔任职资格条件的员工列表（选拔资格日期按 selection_date 表配置，计算入职时长 & 职级匹配）

---

### 7. 目标设置
**查询**：`GET /dashboard/target?viewType=&periodKey=&center=` → 返回 {entryTarget, retentionTarget, appointmentTarget}

**保存**：`POST /dashboard/target`
```typescript
Body: {
  viewType: 'year' | 'quarter' | 'month',
  periodKey: '2025' | '2025-Q3' | '2025-07',
  center: '郑州' | '省区',
  entryTarget: number,          // 入职目标（整数，人数）
  retentionTarget: number,      // 留存目标率（如 85.5 → 85.5%）
  appointmentTarget: number     // 任命目标率
}
```
内部 upsert：按唯一键 `{viewType, periodKey, center, province}`

---

## 七、指标设置 (/indicator-settings)

> Swagger 标签：指标设置

| 操作 | 方法 | 路径 | 说明 |
|------|------|------|------|
| 查询 | GET | /indicator-settings?key= | 按指标键过滤（可选） |
| 批量更新 | PUT | /indicator-settings/:key | Body：{ settings: [{period, center?, target, basic}] } → 先删该key下所有，再批量插入（事务） |
| 导入Excel | POST | /indicator-settings/import | multipart file字段，列别名自动匹配：指标键/时间段/中心/目标值/基础值；中心值必须在允许列表 |
| 下载模板 | GET | /indicator-settings/template/download | 返回示例 Excel（表头+2行示例） |

**允许中心值**（硬编码在导入校验中）：`['郑州', '漯河', '新乡', '商丘']`
⚠️ 注意：此处尚未改为动态从 sys_province_center 获取，跨省区导入时需扩展允许列表逻辑。

---

## 八、导出通用说明

### 导出模块 1: 通用 Excel 导出
- Employee/ActiveStudent 等模块的"模板下载"接口单独提供（indicator-settings/template/download 已示范）
- 导入均支持 xlsx/xls 两种格式，使用 `xlsx` (SheetJS) 解析
- 日期解析统一使用：`xlsx.SSF.parse_date_code(number)` 处理 Excel 序列日期，`new Date(str)` 处理字符串

### 导出模块 2: AI 数据导出
见切片 08（`/export` 和 `/data-export` 两个独立导出控制器）
