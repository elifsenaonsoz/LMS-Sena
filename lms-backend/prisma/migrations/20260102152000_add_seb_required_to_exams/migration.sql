-- Add seb_required column with default false
ALTER TABLE "Exam" ADD COLUMN IF NOT EXISTS "seb_required" BOOLEAN NOT NULL DEFAULT false;
