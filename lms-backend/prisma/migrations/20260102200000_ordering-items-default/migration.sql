UPDATE "Question"
SET "ordering_items" = ARRAY[]::TEXT[]
WHERE "ordering_items" IS NULL;

ALTER TABLE "Question"
ALTER COLUMN "ordering_items" SET DEFAULT ARRAY[]::TEXT[];

ALTER TABLE "Question"
ALTER COLUMN "ordering_items" SET NOT NULL;
