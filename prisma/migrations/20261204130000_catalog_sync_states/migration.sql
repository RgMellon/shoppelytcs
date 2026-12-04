-- CreateTable
CREATE TABLE "catalog_sync_states" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "user_id" UUID NOT NULL,
    "shop_id" BIGINT NOT NULL,
    "started_at" TIMESTAMPTZ NOT NULL,
    "finished_at" TIMESTAMPTZ,
    "status" VARCHAR(50),
    "products_found" INTEGER NOT NULL DEFAULT 0,
    "products_saved" INTEGER NOT NULL DEFAULT 0,
    "variants_saved" INTEGER NOT NULL DEFAULT 0,
    "products_failed" INTEGER NOT NULL DEFAULT 0,
    "products_deactivated" INTEGER NOT NULL DEFAULT 0,
    "errors" JSONB NOT NULL DEFAULT '[]',
    "last_synced_at" TIMESTAMPTZ,

    CONSTRAINT "catalog_sync_states_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "catalog_sync_states_user_id_shop_id_key" ON "catalog_sync_states"("user_id", "shop_id");

-- AddForeignKey
ALTER TABLE "catalog_sync_states" ADD CONSTRAINT "catalog_sync_states_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

