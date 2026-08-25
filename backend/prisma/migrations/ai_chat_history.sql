-- AI 对话历史功能 - 数据库表结构
-- 执行方式: psql -U <user> -d <db> -f ai_chat_history.sql
-- 或在 DataGrip/Navicat 中直接执行

-- 会话表
CREATE TABLE IF NOT EXISTS ai_chat_conversation (
    id            VARCHAR(64) PRIMARY KEY,
    user_id       VARCHAR(64),
    title         VARCHAR(255) NOT NULL,
    model_type    VARCHAR(32)  NOT NULL,
    message_count INTEGER      NOT NULL DEFAULT 0,
    created_at    TIMESTAMP    NOT NULL DEFAULT NOW(),
    updated_at    TIMESTAMP    NOT NULL DEFAULT NOW()
);

COMMENT ON TABLE  ai_chat_conversation IS 'AI 对话会话表';
COMMENT ON COLUMN ai_chat_conversation.id           IS '会话ID（UUID）';
COMMENT ON COLUMN ai_chat_conversation.user_id      IS '用户ID（可空）';
COMMENT ON COLUMN ai_chat_conversation.title        IS '会话标题（取首条用户消息）';
COMMENT ON COLUMN ai_chat_conversation.model_type   IS '模型类型 cloud/local';
COMMENT ON COLUMN ai_chat_conversation.message_count IS '消息数量';
COMMENT ON COLUMN ai_chat_conversation.created_at   IS '创建时间';
COMMENT ON COLUMN ai_chat_conversation.updated_at   IS '更新时间';

CREATE INDEX idx_ai_chat_conversation_user_id    ON ai_chat_conversation(user_id);
CREATE INDEX idx_ai_chat_conversation_updated_at ON ai_chat_conversation(updated_at DESC);

-- 消息表（含工具调用）
CREATE TABLE IF NOT EXISTS ai_chat_message (
    id              VARCHAR(64) PRIMARY KEY,
    conversation_id VARCHAR(64) NOT NULL,
    role            VARCHAR(32) NOT NULL,
    content         TEXT,
    tool_name       VARCHAR(64),
    tool_args       JSONB,
    tool_result     JSONB,
    tool_error      TEXT,
    thinking        TEXT,
    seq             INTEGER     NOT NULL,
    created_at      TIMESTAMP   NOT NULL DEFAULT NOW(),
    CONSTRAINT fk_ai_chat_message_conversation
        FOREIGN KEY (conversation_id)
        REFERENCES ai_chat_conversation(id)
        ON DELETE CASCADE
);

COMMENT ON TABLE  ai_chat_message IS 'AI 对话消息表（含工具调用记录）';
COMMENT ON COLUMN ai_chat_message.id              IS '消息ID';
COMMENT ON COLUMN ai_chat_message.conversation_id IS '会话ID';
COMMENT ON COLUMN ai_chat_message.role            IS '角色: user/assistant/tool/tool_call';
COMMENT ON COLUMN ai_chat_message.content         IS '消息内容';
COMMENT ON COLUMN ai_chat_message.tool_name       IS '工具名称（仅工具调用）';
COMMENT ON COLUMN ai_chat_message.tool_args       IS '工具参数（JSON）';
COMMENT ON COLUMN ai_chat_message.tool_result     IS '工具结果（JSON）';
COMMENT ON COLUMN ai_chat_message.tool_error      IS '工具错误信息';
COMMENT ON COLUMN ai_chat_message.thinking        IS '思考过程内容';
COMMENT ON COLUMN ai_chat_message.seq             IS '消息序号（同会话内自增）';
COMMENT ON COLUMN ai_chat_message.created_at      IS '创建时间';

CREATE INDEX idx_ai_chat_message_conv_seq ON ai_chat_message(conversation_id, seq);
