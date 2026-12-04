-- DropIndex
DROP INDEX "products_item_id_key";

-- AlterTable
ALTER TABLE "product_variants" ADD COLUMN     "is_active" BOOLEAN NOT NULL DEFAULT true;

-- AlterTable
ALTER TABLE "products" ADD COLUMN     "shop_id" BIGINT NOT NULL;

-- CreateIndex
CREATE UNIQUE INDEX "products_user_id_item_id_key" ON "products"("user_id", "item_id");

