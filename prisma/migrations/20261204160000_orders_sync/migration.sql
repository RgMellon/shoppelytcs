-- DropIndex
DROP INDEX "orders_order_sn_key";

-- AlterTable
ALTER TABLE "orders" ADD COLUMN     "shop_id" BIGINT NOT NULL;

-- AlterTable
ALTER TABLE "order_items" ADD COLUMN     "promotion_group_id" BIGINT,
ADD COLUMN     "promotion_type" VARCHAR(50);

-- AlterTable
ALTER TABLE "order_sync_logs" DROP COLUMN "error",
ADD COLUMN     "errors" JSONB NOT NULL DEFAULT '[]',
ADD COLUMN     "finished_at" TIMESTAMPTZ,
ADD COLUMN     "listing_complete" BOOLEAN NOT NULL DEFAULT false,
ADD COLUMN     "shop_id" BIGINT NOT NULL,
ADD COLUMN     "trigger" VARCHAR(20) NOT NULL;

-- CreateIndex
CREATE UNIQUE INDEX "orders_user_id_order_sn_key" ON "orders"("user_id", "order_sn");

-- CreateIndex
CREATE INDEX "idx_order_items_order" ON "order_items"("order_id");

-- CreateIndex
CREATE INDEX "idx_order_sync_logs_owner" ON "order_sync_logs"("user_id", "shop_id", "created_at");

