-- Add QuestionType enum for question type
DO $$
BEGIN
    IF NOT EXISTS (SELECT 1 FROM pg_type WHERE typname = 'QuestionType') THEN
        CREATE TYPE "QuestionType" AS ENUM ('MCQ', 'TRUE_FALSE');
    END IF;
END$$;

-- Add type and tf_correct columns to Question
ALTER TABLE "Question" ADD COLUMN IF NOT EXISTS "type" "QuestionType" NOT NULL DEFAULT 'MCQ';
ALTER TABLE "Question" ADD COLUMN IF NOT EXISTS "tf_correct" BOOLEAN;
