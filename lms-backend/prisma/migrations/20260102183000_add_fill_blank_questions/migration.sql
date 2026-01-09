-- Ensure QuestionType enum exists before extending
DO $$
BEGIN
    IF NOT EXISTS (SELECT 1 FROM pg_type WHERE typname IN ('QuestionType', 'questiontype')) THEN
        CREATE TYPE "QuestionType" AS ENUM ('MCQ', 'TRUE_FALSE', 'FILL_BLANK', 'ORDERING');
    END IF;
END$$;

-- Extend QuestionType enum with FILL_BLANK
DO $$
BEGIN
    IF NOT EXISTS (SELECT 1 FROM pg_enum WHERE enumlabel = 'FILL_BLANK' AND enumtypid = '"QuestionType"'::regtype) THEN
        ALTER TYPE "QuestionType" ADD VALUE 'FILL_BLANK';
    END IF;
END$$;

-- Add blank_answer column to Question
ALTER TABLE "Question" ADD COLUMN IF NOT EXISTS "blank_answer" TEXT;
