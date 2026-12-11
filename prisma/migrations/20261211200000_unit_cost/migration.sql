ALTER TABLE "product_costs" ADD COLUMN "unit_cost" DECIMAL(10,2);

UPDATE "product_costs"
SET "unit_cost" = ROUND("filament_grams" * "filament_price_per_kg" / 1000, 2)
    + "energy_cost"
    + COALESCE("failure_reserve", 0)
WHERE "filament_grams" IS NOT NULL
  AND "filament_price_per_kg" IS NOT NULL
  AND "energy_cost" IS NOT NULL;
