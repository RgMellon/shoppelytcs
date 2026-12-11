ALTER TABLE "product_costs"
  DROP COLUMN "filament_grams",
  DROP COLUMN "filament_price_per_kg",
  DROP COLUMN "filament_cost",
  DROP COLUMN "energy_cost",
  DROP COLUMN "failure_reserve",
  DROP COLUMN "shopee_fee_pct",
  DROP COLUMN "ads_cost";

DROP TABLE "profitability_snapshots";
