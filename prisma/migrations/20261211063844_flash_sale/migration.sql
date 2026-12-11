-- CreateTable
CREATE TABLE "flash_sale_automations" (
    "user_id" UUID NOT NULL,
    "enabled" BOOLEAN NOT NULL DEFAULT false,
    "updated_at" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "flash_sale_automations_pkey" PRIMARY KEY ("user_id")
);

-- CreateTable
CREATE TABLE "flash_sale_runs" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "user_id" UUID NOT NULL,
    "shop_id" BIGINT NOT NULL,
    "target_day" VARCHAR(10) NOT NULL,
    "trigger" VARCHAR(20) NOT NULL,
    "status" VARCHAR(20) NOT NULL,
    "flash_sale_id" VARCHAR(32),
    "sent" JSONB NOT NULL DEFAULT '[]',
    "rejected" JSONB NOT NULL DEFAULT '[]',
    "error_code" VARCHAR(100),
    "created_at" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "finished_at" TIMESTAMPTZ,

    CONSTRAINT "flash_sale_runs_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "idx_flash_sale_runs_owner" ON "flash_sale_runs"("user_id", "shop_id", "created_at");

-- AddForeignKey
ALTER TABLE "flash_sale_automations" ADD CONSTRAINT "flash_sale_automations_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "flash_sale_runs" ADD CONSTRAINT "flash_sale_runs_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
