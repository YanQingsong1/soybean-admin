# 08 - 后端 API - AI助手与数据导出知识库

## 一、AI 对话控制器 (/ai-chat)

---

### 1. 流式对话（SSE）
**接口**：`POST /ai-chat/completions`  
**响应**：`Content-Type: text/event-stream; charset=utf-8`（Server-Sent Events 流式）

**请求体**：
```typescript
{
  messages: [
    { role: 'system', content: '你是人才管理助手...' },
    { role: 'user', content: '帮我查河南省区本月入职了多少人' }
  ],
  model?: 'cloud' | 'local' | 'siliconflow:deepseek-chat',  // 可选，默认 'cloud'
  conversationId?: string  // 新会话可不传，后端自动生成或前端传入
}
```

**SSE 事件流格式**（每个事件以 `data: {...}\n\n` 分隔）：
```
# 流式 token 增量
data: { "type": "delta", "content": "帮", "isPartial": true }
data: { "type": "delta", "content": "你", "isPartial": true }

# 工具调用增量（tool_call 每个参数字符都流回，实现打字机效果）
data: { "type": "tool_call_delta", "toolName": "sql_query",
        "toolArgs": "{\"sql\":\"SEL", "isPartial": true }
data: { "type": "tool_call_delta", "toolName": "sql_query",
        "toolArgs": "ECT * FROM employee WHERE province = 'henan'\"", "isPartial": false }

# 工具执行完成结果
data: { "type": "tool_result", "toolName": "sql_query",
        "toolResult": { "ok": true, "rowCount": 23, "rows": [...] } }

# 最终回答结束标记
data: { "type": "final", "content": "本月入职共计 23 人。" }

data: [DONE]

# 异常
data: { "type": "error", "error": "数据库连接超时" }
```

**关键头部**（防止 Nginx 缓冲）：
```
Cache-Control: no-cache
Connection: keep-alive
X-Accel-Buffering: no
Transfer-Encoding: chunked
_compress = false  (Fastify 级别禁用压缩)
```

---

### 2. 获取可用模型列表
**接口**：`GET /ai-chat/models`

**响应**：
```typescript
{
  providers: [
    {
      provider: 'siliconflow',
      label: '硅基流动',
      models: [
        { name: 'deepseek-chat', displayName: 'DeepSeek-V3 (默认)' },
        { name: 'Qwen/Qwen2.5-72B-Instruct', displayName: 'Qwen2.5 72B' }
      ]
    },
    // 仅当 backend/models/ 目录下有 .gguf 文件时才出现此段
    {
      provider: 'local',
      label: '本地模型',
      models: [
        { name: 'qwen2.5-7b-instruct', displayName: 'Qwen2.5 7B 本地 (默认)' }
      ]
    }
  ]
}
```

**云端模型名格式**：调用时使用 `{provider}:{model}` 完整格式；无前缀的模型名（如 `doubao-seed-2-0-pro`）会被 CloudLlmClient 自动路由到 `siliconflow:deepseek-chat` 兜底。

---

### 3. 用户确认 / 用户输入（ask_user 工具交互）

#### 等待用户确认
**接口**：`POST /ai-chat/confirm`
```typescript
Body: { conversationId, confirmed: boolean }
```
用途：当模型调用 `ask_user` 工具，需要用户确认某项操作（如"是否导出1000行数据？"）。

#### 等待用户自由输入
**接口**：`POST /ai-chat/user-input`  [SSE 流式响应，同 /completions]
```typescript
Body: { conversationId, userInput: "我要按中心分组统计" }
```
用途：`ask_user` 工具需要用户提供额外信息（如筛选条件、分组维度）。处理流程同 /completions 步骤 3-5（复用工具链）。

---

### 4. 会话管理

| 操作 | 方法 | 路径 | 说明 |
|------|------|------|------|
| 会话列表 | GET | /ai-chat/conversations?page=&pageSize=&keyword= | 当前登录用户会话；keyword 模糊匹配 title |
| 会话详情 | GET | /ai-chat/conversations/:id | 元数据（不含消息） |
| 消息列表 | GET | /ai-chat/conversations/:id/messages | 按 seq ASC 返回所有角色消息（含 toolName/toolArgs/toolResult） |
| 删除会话 | DELETE | /ai-chat/conversations/:id | 级联删除 AiChatMessage（ON DELETE CASCADE） |

---

### 5. 导出历史
| 操作 | 方法 | 路径 | 说明 |
|------|------|------|------|
| 历史列表 | GET | /ai-chat/export-history?page=&pageSize=20 | 当前用户的 AI 导出记录（文件名、查询文本、行数） |
| 删除历史 | POST | /ai-chat/export-history/:id/delete | 物理删除记录（可同步删除文件，取决于 DataExportService 实现） |

---

## 二、数据导出控制器 (/data-export + /export)

### 1. DataExportController（AI 查询结果导出）
由 AI `export_data` 工具内部调用，或前端手动触发：

| 操作 | 方法 | 路径 | 说明 |
|------|------|------|------|
| 导出Excel | POST | /data-export/excel | Body：{ queryText, sqlText?, columns, conditions, rows } → 生成 xlsx 文件并上传 OSS，返回下载链接，插入 ExportHistory |
| 批量导出 | POST | /data-export/batch | 多个查询一次导出多 sheet |

**导出文件命名**：`{yyyyMMdd_HHmmss}_{查询摘要}.xlsx`，摘要取 queryText 前20字符。
**列定义 columns**：`[{ key: 'employeeId', title: '工号' }, { key: 'name', title: '姓名' }, ...]`

---

### 2. ExportController（传统业务报表导出）
针对各业务模块的独立导出：

| 模块 | 接口 | 说明 |
|------|------|------|
| 员工在职 | POST | /export/employee?format=xlsx&center=&name= | 按当前筛选条件导出员工明细 Excel |
| 新锐生入职 | POST | /export/new-student-entry | 入职清单 |
| 晋升 | POST | /export/promotion | 晋升异动清单 |
| 盘点 | POST | /export/review?tabCategory=主管 | 盘点结果 + 评估状态导出（含 WPS 同步状态标识） |

---

## 三、本地模型控制 (/local-model)

> LocalModelProcessService：负责 Ollama 服务进程（localhost:8080）的生命周期管理

| 操作 | 方法 | 路径 | 说明 |
|------|------|------|------|
| 启动服务 | POST | /local-model/start | 拉起 Ollama 进程，加载默认模型；健康检查通过后返回 |
| 停止服务 | POST | /local-model/stop | 优雅停止 Ollama 进程（释放 GPU 显存） |
| 状态查询 | GET | /local-model/status | 返回 { running: bool, modelLoaded: 'qwen2.5-7b', gpuUsage?: string } |
| 模型列表 | GET | /local-model/list | 扫描 backend/models/*.gguf 目录，返回发现的模型 |
| 加载模型 | POST | /local-model/load?model=qwen2.5-7b | 切换加载指定模型（卸载当前，加载新模型） |

**前端本地模型自动启动偏好**（用户偏好）：启用本地模型时前端不要求用户手动敲命令，先调用 /status，未运行则自动调用 /start 再请求对话。

**本地模型错误处理**（LocalLlmClient 内置）：
- `ECONNRESET` / `ECONNREFUSED` / 超时 → 最多重试 **2次**，每次间隔 **3秒**
- 连续调用之间内置 **500ms** 延迟（排队化，避免并发打爆本地推理）
- 单个中心（如"郑州"）失败不影响其他中心：每个中心独立 try/catch，失败记录 toolError

---

## 四、知识库切片管理 (/knowledge-chunks)

> Controller 使用 `@BypassTransform()` 跳过全局响应包装，但实际仍手动返回 ApiRes。

| 操作 | 方法 | 路径 | 说明 |
|------|------|------|------|
| 分页查询 | GET | /knowledge-chunks?page=1&pageSize=10&search= | search 关键词模糊匹配 content |
| 新增切片 | POST | /knowledge-chunks | Body：{ content: string } → 1. 清洗 2. Embedding API 生成 1024 维向量 3. INSERT knowledge_chunks 返回新记录id |
| 删除切片 | DELETE | /knowledge-chunks/:id | 物理删除 |

**切片管理推荐流程**（UI 集成）：
```
用户粘贴文档 → 前端按 "段落+空行" 分块 → 每块调 POST /knowledge-chunks 入库
           → AI Chat 中用户提问 → rag_search skill → 向量 Top-K 召回 → 注入上下文
```

**向量相似度查询**（Skill rag_search 内部）：
```sql
SELECT content, 1 - (embedding <=> $1::vector(1024)) AS similarity
FROM knowledge_chunks
ORDER BY embedding <=> $1::vector(1024)
LIMIT 5
```
- `<=>` 是 pgvector 的余弦距离操作符（0=完全相同，2=正交相反）
- similarity 转换：`1 - distance` → 范围 [0,1]，越大越相似

---

## 五、统一 Skill 库（Agent 工具集）

AiChatService 注册的 5 个核心 Skill（云模型和本地模型共享同一 Skill 库）：

| Skill 名 | 参数 | 功能 | 安全限制 |
|----------|------|------|----------|
| `call_api` | { method, url, body?, query? } | 调用白名单内业务 API | ① URL 规范化（去重斜杠/补前缀） ② 仅允许业务路径白名单 ③ Authorization 自动加 "Bearer " ④ 默认 30s 超时 |
| `sql_query` | { sql: string } | 执行只读 SQL 查询 | ① 禁用关键字：INSERT/UPDATE/DELETE/DROP/ALTER/TRUNCATE/CREATE/EXEC ② 禁用多语句（; 阻断） ③ 自动去末尾 ; ④ 强制注入 province = 'activeProvince' 条件 ⑤ 统一返回 {ok, rowCount, rows} |
| `rag_search` | { query: string, topK?: 5 } | 向量检索知识库 | 仅从 knowledge_chunks 读取，无写操作；用户问题 Embedding 同维度 |
| `ask_user` | { prompt: string, type: 'confirm'\|'input' } | 暂停 Agent 循环，等待用户回复 | ① 发送 type=tool_wait 给前端 ② 用户通过 /confirm 或 /user-input 回复 ③ 恢复循环，把用户输入作为 tool_result 传给 LLM |
| `export_data` | { columns, rows, queryText, conversationId? } | 导出查询结果 Excel | ① 行数上限 10万 ② 文件名安全校验 ③ 插入 ExportHistory ④ 返回 OSS 下载链接（含过期时间） |

**Agent Loop 伪代码**（AiChatService.streamChat）：
```
messages = [...历史, user_msg]
persist(user_msg)

WHILE true:
  resp_stream = llm.chat(messages, tools=Skill.definitions, stream=true)
  assistant_msg = consume_stream(resp_stream)     # 同步 SSE 到前端
  persist(assistant_msg)

  IF assistant_msg 无 tool_calls:
    BREAK  # 完成
  END

  tool_results = []
  FOR EACH tool_call IN assistant_msg.tool_calls:
    try:
      result = SkillRegistry.execute(tool_call.name, tool_call.args, ctx={token, userId, conversationId})
      tool_result = { ok: true, data: result }
    catch e:
      tool_result = { ok: false, error: e.message }
    persist_tool_result(assistant_msg.id, tool_call.name, tool_result)
    tool_results.append(tool_result)
    SSE emit tool_result_event
  END

  messages.append(assistant_msg)
  messages.append({role:'tool', content: JSON(tool_results)})  # 回填给 LLM
LOOP

SSE emit final + [DONE]
```

---

## 六、查询模板管理 (/query-template)

> 隐含在 QueryTemplateService 中（虽无独立 Controller，但 Skill 和 UI 可扩展接口）

查询模板是用户保存的"常用查询组合"：
- fields：列定义数组（哪些列展示）
- baseConditions：基础筛选条件对象（如 `{center: '郑州', entryDateStart: '2025-01-01'}`）
- tableName：目标业务表名（employee / talent_review 等）

AI SQL 生成时可查询用户的 QueryTemplate 列表 → 获取最匹配模板 → 基于模板生成 SQL，减少幻觉。

---

## 七、安全与限流

1. **JWT 必带**：除 /auth/login、/auth/refreshToken、/route/getConstantRoutes 标注 @Public 外，所有 API 需要 `Authorization: Bearer {accessToken}`。
2. **SSE 限流**：同一会话同时只允许 1 个流式请求（AiChatService 内部 conversationId 级别加锁）。
3. **SQL 只读**：sql_query Skill 强制只读 + 强制注入 province 隔离条件。
4. **API 白名单**：call_api 仅能访问预设路径，禁止自定义任意 URL。
5. **导出审计**：每次 export_data 写入 ExportHistory 不可删除（软删除可选）。
