-- CreateTable
CREATE TABLE "export_history" (
    "id" SERIAL NOT NULL,
    "user_id" VARCHAR(255) NOT NULL,
    "conversation_id" VARCHAR(255),
    "query_text" TEXT NOT NULL,
    "sql_text" TEXT,
    "columns" JSON,
    "conditions" JSON,
    "result_summary" JSON,
    "excel_file_name" VARCHAR(255),
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "export_history_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "query_template" (
    "id" SERIAL NOT NULL,
    "user_id" VARCHAR(255) NOT NULL,
    "name" VARCHAR(255) NOT NULL,
    "description" TEXT,
    "fields" JSON NOT NULL,
    "base_conditions" JSON,
    "table_name" VARCHAR(255),
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "query_template_pkey" PRIMARY KEY ("id")
);