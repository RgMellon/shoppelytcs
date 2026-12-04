-- CreateTable
CREATE TABLE "shopee_credentials" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "user_id" UUID NOT NULL,
    "shop_id" BIGINT NOT NULL,
    "access_token" TEXT NOT NULL,
    "refresh_token" TEXT NOT NULL,
    "expires_at" TIMESTAMPTZ NOT NULL,
    "created_at" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "shopee_credentials_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "products" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "user_id" UUID NOT NULL,
    "item_id" BIGINT NOT NULL,
    "name" TEXT NOT NULL,
    "status" VARCHAR(50),
    "has_model" BOOLEAN NOT NULL DEFAULT false,
    "synced_at" TIMESTAMPTZ,
    "created_at" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "products_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "product_variants" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "product_id" UUID NOT NULL,
    "model_id" BIGINT NOT NULL,
    "name" VARCHAR(255),
    "price" DECIMAL(10,2),
    "original_price" DECIMAL(10,2),
    "stock_available" INTEGER NOT NULL DEFAULT 0,
    "stock_reserved" INTEGER NOT NULL DEFAULT 0,
    "synced_at" TIMESTAMPTZ,
    "created_at" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "product_variants_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "product_costs" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "variant_id" UUID NOT NULL,
    "filament_cost" DECIMAL(10,2),
    "energy_cost" DECIMAL(10,2),
    "packaging_cost" DECIMAL(10,2),
    "failure_reserve" DECIMAL(10,2),
    "shopee_fee_pct" DECIMAL(5,4),
    "ads_cost" DECIMAL(10,2),
    "notes" TEXT,
    "created_at" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "product_costs_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "orders" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "user_id" UUID NOT NULL,
    "order_sn" VARCHAR(100) NOT NULL,
    "status" VARCHAR(50) NOT NULL,
    "total_amount" DECIMAL(10,2),
    "buyer_paid_amount" DECIMAL(10,2),
    "pay_time" TIMESTAMPTZ,
    "create_time" TIMESTAMPTZ NOT NULL,
    "update_time" TIMESTAMPTZ,
    "created_at" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "orders_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "order_items" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "order_id" UUID NOT NULL,
    "item_id" BIGINT NOT NULL,
    "model_id" BIGINT,
    "item_name" TEXT,
    "model_name" VARCHAR(255),
    "qty" INTEGER NOT NULL,
    "discounted_price" DECIMAL(10,2),
    "original_price" DECIMAL(10,2),
    "created_at" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "order_items_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "order_sync_logs" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "user_id" UUID NOT NULL,
    "synced_from" TIMESTAMPTZ NOT NULL,
    "synced_to" TIMESTAMPTZ NOT NULL,
    "orders_found" INTEGER NOT NULL DEFAULT 0,
    "orders_saved" INTEGER NOT NULL DEFAULT 0,
    "status" VARCHAR(50),
    "error" TEXT,
    "created_at" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "order_sync_logs_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ad_campaigns" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "user_id" UUID NOT NULL,
    "campaign_id" BIGINT NOT NULL,
    "ad_name" TEXT,
    "ad_type" VARCHAR(50),
    "placement" VARCHAR(50),
    "campaign_status" VARCHAR(50),
    "synced_at" TIMESTAMPTZ,
    "created_at" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "ad_campaigns_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ad_daily_performance" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "campaign_id" BIGINT NOT NULL,
    "date" DATE NOT NULL,
    "impression" INTEGER NOT NULL DEFAULT 0,
    "clicks" INTEGER NOT NULL DEFAULT 0,
    "ctr" DECIMAL(8,6),
    "expense" DECIMAL(10,2) NOT NULL DEFAULT 0,
    "direct_order" INTEGER NOT NULL DEFAULT 0,
    "broad_order" INTEGER NOT NULL DEFAULT 0,
    "direct_gmv" DECIMAL(10,2) NOT NULL DEFAULT 0,
    "broad_gmv" DECIMAL(10,2) NOT NULL DEFAULT 0,
    "direct_roas" DECIMAL(8,4),
    "broad_roas" DECIMAL(8,4),
    "direct_acos" DECIMAL(8,4),
    "broad_acos" DECIMAL(8,4),
    "created_at" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "ad_daily_performance_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ad_sync_logs" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "user_id" UUID NOT NULL,
    "synced_from" DATE NOT NULL,
    "synced_to" DATE NOT NULL,
    "campaigns_found" INTEGER NOT NULL DEFAULT 0,
    "campaigns_synced" INTEGER NOT NULL DEFAULT 0,
    "campaigns_failed" INTEGER NOT NULL DEFAULT 0,
    "status" VARCHAR(50),
    "error" TEXT,
    "created_at" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "ad_sync_logs_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "profitability_snapshots" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "user_id" UUID NOT NULL,
    "item_id" BIGINT,
    "model_id" BIGINT,
    "period_start" DATE,
    "period_end" DATE,
    "revenue" DECIMAL(10,2),
    "production_cost" DECIMAL(10,2),
    "shopee_fee" DECIMAL(10,2),
    "ads_expense" DECIMAL(10,2),
    "net_profit" DECIMAL(10,2),
    "margin_pct" DECIMAL(6,4),
    "status" VARCHAR(20),
    "diagnosis" TEXT[],
    "calculated_at" TIMESTAMPTZ,

    CONSTRAINT "profitability_snapshots_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "products_item_id_key" ON "products"("item_id");

-- CreateIndex
CREATE INDEX "idx_products_user" ON "products"("user_id");

-- CreateIndex
CREATE INDEX "idx_product_variants_product" ON "product_variants"("product_id");

-- CreateIndex
CREATE UNIQUE INDEX "product_variants_product_id_model_id_key" ON "product_variants"("product_id", "model_id");

-- CreateIndex
CREATE UNIQUE INDEX "product_costs_variant_id_key" ON "product_costs"("variant_id");

-- CreateIndex
CREATE UNIQUE INDEX "orders_order_sn_key" ON "orders"("order_sn");

-- CreateIndex
CREATE INDEX "idx_orders_user_status" ON "orders"("user_id", "status");

-- CreateIndex
CREATE INDEX "idx_orders_create_time" ON "orders"("create_time");

-- CreateIndex
CREATE INDEX "idx_order_items_item_id" ON "order_items"("item_id");

-- CreateIndex
CREATE INDEX "idx_order_items_model_id" ON "order_items"("model_id");

-- CreateIndex
CREATE UNIQUE INDEX "ad_campaigns_campaign_id_key" ON "ad_campaigns"("campaign_id");

-- CreateIndex
CREATE INDEX "idx_ad_campaigns_user" ON "ad_campaigns"("user_id");

-- CreateIndex
CREATE INDEX "idx_ad_performance_campaign_date" ON "ad_daily_performance"("campaign_id", "date");

-- CreateIndex
CREATE UNIQUE INDEX "ad_daily_performance_campaign_id_date_key" ON "ad_daily_performance"("campaign_id", "date");

-- AddForeignKey
ALTER TABLE "shopee_credentials" ADD CONSTRAINT "shopee_credentials_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "products" ADD CONSTRAINT "products_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "product_variants" ADD CONSTRAINT "product_variants_product_id_fkey" FOREIGN KEY ("product_id") REFERENCES "products"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "product_costs" ADD CONSTRAINT "product_costs_variant_id_fkey" FOREIGN KEY ("variant_id") REFERENCES "product_variants"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "orders" ADD CONSTRAINT "orders_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "order_items" ADD CONSTRAINT "order_items_order_id_fkey" FOREIGN KEY ("order_id") REFERENCES "orders"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "order_sync_logs" ADD CONSTRAINT "order_sync_logs_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ad_campaigns" ADD CONSTRAINT "ad_campaigns_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ad_daily_performance" ADD CONSTRAINT "ad_daily_performance_campaign_id_fkey" FOREIGN KEY ("campaign_id") REFERENCES "ad_campaigns"("campaign_id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ad_sync_logs" ADD CONSTRAINT "ad_sync_logs_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "profitability_snapshots" ADD CONSTRAINT "profitability_snapshots_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
