-- Extend QuestionType enum with ORDERING
DO $$
BEGIN
    IF NOT EXISTS (SELECT 1 FROM pg_enum WHERE enumlabel = 'ORDERING' AND enumtypid = '"QuestionType"'::regtype) THEN
        ALTER TYPE "QuestionType" ADD VALUE 'ORDERING';
    END IF;
END$$;

-- Add ordering_items column to Question
ALTER TABLE "Question" ADD COLUMN IF NOT EXISTS "ordering_items" TEXT[];
