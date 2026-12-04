-- AlterTable
ALTER TABLE "shopee_credentials" ADD COLUMN     "refresh_failed_at" TIMESTAMPTZ;

-- CreateIndex
CREATE UNIQUE INDEX "shopee_credentials_user_id_key" ON "shopee_credentials"("user_id");

-- CreateIndex
CREATE UNIQUE INDEX "shopee_credentials_shop_id_key" ON "shopee_credentials"("shop_id");

