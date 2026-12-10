UPDATE "product_costs" AS c
SET "filament_grams" = CASE WHEN v."name" LIKE '%,01' THEN 35 ELSE 70 END,
    "filament_price_per_kg" = 68,
    "failure_reserve" = NULL,
    "updated_at" = now()
FROM "product_variants" AS v
WHERE v."id" = c."variant_id"
  AND v."product_id" = 'b07485bf-d6fc-40c7-b38e-53bc641d3d6c'
  AND (v."name" LIKE '%,01' OR v."name" LIKE '%,02');
