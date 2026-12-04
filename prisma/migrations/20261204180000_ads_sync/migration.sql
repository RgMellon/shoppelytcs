-- DropForeignKey
ALTER TABLE "ad_daily_performance" DROP CONSTRAINT "ad_daily_performance_campaign_id_fkey";

-- DropIndex
DROP INDEX "ad_campaigns_campaign_id_key";

-- DropIndex
DROP INDEX "ad_daily_performance_campaign_id_date_key";

-- DropIndex
DROP INDEX "idx_ad_performance_campaign_date";

-- AlterTable
ALTER TABLE "ad_campaigns" ADD COLUMN     "budget" DECIMAL(12,2),
ADD COLUMN     "ends_at" TIMESTAMPTZ,
ADD COLUMN     "is_listed" BOOLEAN NOT NULL DEFAULT true,
ADD COLUMN     "item_ids" BIGINT[] DEFAULT ARRAY[]::BIGINT[],
ADD COLUMN     "shop_id" BIGINT NOT NULL,
ADD COLUMN     "starts_at" TIMESTAMPTZ;

-- AlterTable
ALTER TABLE "ad_daily_performance" DROP COLUMN "broad_acos",
DROP COLUMN "broad_roas",
DROP COLUMN "campaign_id",
DROP COLUMN "ctr",
DROP COLUMN "direct_acos",
DROP COLUMN "direct_roas",
ADD COLUMN     "ad_campaign_id" UUID NOT NULL,
ADD COLUMN     "broad_items" INTEGER NOT NULL DEFAULT 0,
ADD COLUMN     "direct_items" INTEGER NOT NULL DEFAULT 0,
ALTER COLUMN "expense" SET DATA TYPE DECIMAL(12,2),
ALTER COLUMN "direct_gmv" SET DATA TYPE DECIMAL(12,2),
ALTER COLUMN "broad_gmv" SET DATA TYPE DECIMAL(12,2);

-- AlterTable
ALTER TABLE "ad_sync_logs" DROP COLUMN "error",
ADD COLUMN     "campaign_ids" BIGINT[] DEFAULT ARRAY[]::BIGINT[],
ADD COLUMN     "errors" JSONB NOT NULL DEFAULT '[]',
ADD COLUMN     "finished_at" TIMESTAMPTZ,
ADD COLUMN     "listing_complete" BOOLEAN NOT NULL DEFAULT false,
ADD COLUMN     "shop_id" BIGINT NOT NULL,
ADD COLUMN     "trigger" VARCHAR(20) NOT NULL;

-- CreateIndex
CREATE UNIQUE INDEX "ad_campaigns_user_id_campaign_id_key" ON "ad_campaigns"("user_id", "campaign_id");

-- CreateIndex
CREATE UNIQUE INDEX "ad_daily_performance_ad_campaign_id_date_key" ON "ad_daily_performance"("ad_campaign_id", "date");

-- CreateIndex
CREATE INDEX "idx_ad_sync_logs_owner" ON "ad_sync_logs"("user_id", "shop_id", "created_at");

-- AddForeignKey
ALTER TABLE "ad_daily_performance" ADD CONSTRAINT "ad_daily_performance_ad_campaign_id_fkey" FOREIGN KEY ("ad_campaign_id") REFERENCES "ad_campaigns"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

