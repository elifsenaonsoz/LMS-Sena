-- Extend QuestionType enum
ALTER TYPE "QuestionType" ADD VALUE IF NOT EXISTS 'MULTI_SELECT';
ALTER TYPE "QuestionType" ADD VALUE IF NOT EXISTS 'MATCHING';
ALTER TYPE "QuestionType" ADD VALUE IF NOT EXISTS 'SHORT_ANSWER';
ALTER TYPE "QuestionType" ADD VALUE IF NOT EXISTS 'LONG_ANSWER';
ALTER TYPE "QuestionType" ADD VALUE IF NOT EXISTS 'FILE_UPLOAD';
ALTER TYPE "QuestionType" ADD VALUE IF NOT EXISTS 'CALCULATION';
ALTER TYPE "QuestionType" ADD VALUE IF NOT EXISTS 'HOTSPOT';
ALTER TYPE "QuestionType" ADD VALUE IF NOT EXISTS 'CODE_EXECUTION';
ALTER TYPE "QuestionType" ADD VALUE IF NOT EXISTS 'NUMERIC';
ALTER TYPE "QuestionType" ADD VALUE IF NOT EXISTS 'DATE';
ALTER TYPE "QuestionType" ADD VALUE IF NOT EXISTS 'SCALE';

-- New enums
DO $$ BEGIN
  CREATE TYPE "ExamSectionMode" AS ENUM ('FIXED', 'RANDOM');
EXCEPTION
  WHEN duplicate_object THEN null;
END $$;

DO $$ BEGIN
  CREATE TYPE "SubmissionStatus" AS ENUM ('IN_PROGRESS', 'SUBMITTED', 'GRADED');
EXCEPTION
  WHEN duplicate_object THEN null;
END $$;

DO $$ BEGIN
  CREATE TYPE "GradeStatus" AS ENUM ('DRAFT', 'FINAL');
EXCEPTION
  WHEN duplicate_object THEN null;
END $$;

-- Question extensions
ALTER TABLE "Question"
  ADD COLUMN IF NOT EXISTS "prompt" TEXT,
  ADD COLUMN IF NOT EXISTS "points" INTEGER NOT NULL DEFAULT 1,
  ADD COLUMN IF NOT EXISTS "data" JSONB,
  ADD COLUMN IF NOT EXISTS "difficulty" INTEGER;

UPDATE "Question" SET "prompt" = "question_text" WHERE "prompt" IS NULL;

-- ExamSubmission updates
ALTER TABLE "ExamSubmission"
  ADD COLUMN IF NOT EXISTS "status" "SubmissionStatus" NOT NULL DEFAULT 'IN_PROGRESS',
  ADD COLUMN IF NOT EXISTS "pointsEarned" DOUBLE PRECISION,
  ADD COLUMN IF NOT EXISTS "maxPoints" DOUBLE PRECISION,
  ADD COLUMN IF NOT EXISTS "startedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP;

ALTER TABLE "ExamSubmission" ALTER COLUMN "score" DROP NOT NULL;
ALTER TABLE "ExamSubmission" ALTER COLUMN "submittedAt" DROP NOT NULL;
ALTER TABLE "ExamSubmission" ALTER COLUMN "submittedAt" DROP DEFAULT;

-- ExamSubmissionAnswer updates
ALTER TABLE "ExamSubmissionAnswer"
  ADD COLUMN IF NOT EXISTS "answerJson" JSONB,
  ADD COLUMN IF NOT EXISTS "autoScore" DOUBLE PRECISION,
  ADD COLUMN IF NOT EXISTS "maxScore" DOUBLE PRECISION,
  ADD COLUMN IF NOT EXISTS "requiresManual" BOOLEAN NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS "manualScore" DOUBLE PRECISION,
  ADD COLUMN IF NOT EXISTS "feedback" TEXT;

ALTER TABLE "ExamSubmissionAnswer" ALTER COLUMN "answer" DROP NOT NULL;

-- Question categories/tags
CREATE TABLE IF NOT EXISTS "QuestionCategory" (
  "id" SERIAL PRIMARY KEY,
  "name" TEXT NOT NULL UNIQUE,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS "QuestionTag" (
  "id" SERIAL PRIMARY KEY,
  "name" TEXT NOT NULL UNIQUE,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS "QuestionCategoryQuestion" (
  "questionId" INTEGER NOT NULL,
  "categoryId" INTEGER NOT NULL,
  PRIMARY KEY ("questionId", "categoryId"),
  CONSTRAINT "QuestionCategoryQuestion_questionId_fkey" FOREIGN KEY ("questionId") REFERENCES "Question"("id") ON DELETE CASCADE,
  CONSTRAINT "QuestionCategoryQuestion_categoryId_fkey" FOREIGN KEY ("categoryId") REFERENCES "QuestionCategory"("id") ON DELETE CASCADE
);

CREATE TABLE IF NOT EXISTS "QuestionTagQuestion" (
  "questionId" INTEGER NOT NULL,
  "tagId" INTEGER NOT NULL,
  PRIMARY KEY ("questionId", "tagId"),
  CONSTRAINT "QuestionTagQuestion_questionId_fkey" FOREIGN KEY ("questionId") REFERENCES "Question"("id") ON DELETE CASCADE,
  CONSTRAINT "QuestionTagQuestion_tagId_fkey" FOREIGN KEY ("tagId") REFERENCES "QuestionTag"("id") ON DELETE CASCADE
);

-- Rubrics
CREATE TABLE IF NOT EXISTS "Rubric" (
  "id" SERIAL PRIMARY KEY,
  "questionId" INTEGER NOT NULL UNIQUE,
  "criteria" JSONB NOT NULL,
  "maxPoints" INTEGER NOT NULL,
  "descriptors" JSONB,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "Rubric_questionId_fkey" FOREIGN KEY ("questionId") REFERENCES "Question"("id") ON DELETE CASCADE
);

-- Exam blueprint/sections
CREATE TABLE IF NOT EXISTS "ExamBlueprint" (
  "id" SERIAL PRIMARY KEY,
  "examId" INTEGER NOT NULL UNIQUE,
  CONSTRAINT "ExamBlueprint_examId_fkey" FOREIGN KEY ("examId") REFERENCES "Exam"("id") ON DELETE CASCADE
);

CREATE TABLE IF NOT EXISTS "ExamSection" (
  "id" SERIAL PRIMARY KEY,
  "blueprintId" INTEGER NOT NULL,
  "order" INTEGER NOT NULL DEFAULT 0,
  "mode" "ExamSectionMode" NOT NULL,
  "count" INTEGER NOT NULL,
  "categoryId" INTEGER,
  "tagId" INTEGER,
  "difficulty" INTEGER,
  CONSTRAINT "ExamSection_blueprintId_fkey" FOREIGN KEY ("blueprintId") REFERENCES "ExamBlueprint"("id") ON DELETE CASCADE,
  CONSTRAINT "ExamSection_categoryId_fkey" FOREIGN KEY ("categoryId") REFERENCES "QuestionCategory"("id"),
  CONSTRAINT "ExamSection_tagId_fkey" FOREIGN KEY ("tagId") REFERENCES "QuestionTag"("id")
);

CREATE INDEX IF NOT EXISTS "ExamSection_blueprintId_order_idx" ON "ExamSection"("blueprintId", "order");

CREATE TABLE IF NOT EXISTS "ExamSectionQuestion" (
  "id" SERIAL PRIMARY KEY,
  "sectionId" INTEGER NOT NULL,
  "questionId" INTEGER NOT NULL,
  "order" INTEGER NOT NULL DEFAULT 0,
  CONSTRAINT "ExamSectionQuestion_sectionId_fkey" FOREIGN KEY ("sectionId") REFERENCES "ExamSection"("id") ON DELETE CASCADE,
  CONSTRAINT "ExamSectionQuestion_questionId_fkey" FOREIGN KEY ("questionId") REFERENCES "Question"("id") ON DELETE CASCADE
);

CREATE UNIQUE INDEX IF NOT EXISTS "ExamSectionQuestion_sectionId_questionId_key" ON "ExamSectionQuestion"("sectionId", "questionId");
CREATE INDEX IF NOT EXISTS "ExamSectionQuestion_sectionId_order_idx" ON "ExamSectionQuestion"("sectionId", "order");

-- Attempt questions
CREATE TABLE IF NOT EXISTS "AttemptQuestion" (
  "id" SERIAL PRIMARY KEY,
  "attemptId" INTEGER NOT NULL,
  "questionId" INTEGER NOT NULL,
  "order" INTEGER NOT NULL DEFAULT 0,
  "sectionId" INTEGER,
  CONSTRAINT "AttemptQuestion_attemptId_fkey" FOREIGN KEY ("attemptId") REFERENCES "ExamSubmission"("id") ON DELETE CASCADE,
  CONSTRAINT "AttemptQuestion_questionId_fkey" FOREIGN KEY ("questionId") REFERENCES "Question"("id") ON DELETE CASCADE,
  CONSTRAINT "AttemptQuestion_sectionId_fkey" FOREIGN KEY ("sectionId") REFERENCES "ExamSection"("id")
);

CREATE UNIQUE INDEX IF NOT EXISTS "AttemptQuestion_attemptId_questionId_key" ON "AttemptQuestion"("attemptId", "questionId");
CREATE INDEX IF NOT EXISTS "AttemptQuestion_attemptId_order_idx" ON "AttemptQuestion"("attemptId", "order");

-- Gradebook
CREATE TABLE IF NOT EXISTS "GradeItem" (
  "id" SERIAL PRIMARY KEY,
  "courseId" INTEGER,
  "examId" INTEGER,
  "name" TEXT NOT NULL,
  "maxPoints" DOUBLE PRECISION NOT NULL,
  "weight" DOUBLE PRECISION,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "GradeItem_courseId_fkey" FOREIGN KEY ("courseId") REFERENCES "Course"("id") ON DELETE CASCADE,
  CONSTRAINT "GradeItem_examId_fkey" FOREIGN KEY ("examId") REFERENCES "Exam"("id") ON DELETE CASCADE
);

CREATE INDEX IF NOT EXISTS "GradeItem_courseId_idx" ON "GradeItem"("courseId");
CREATE INDEX IF NOT EXISTS "GradeItem_examId_idx" ON "GradeItem"("examId");

CREATE TABLE IF NOT EXISTS "GradeEntry" (
  "id" SERIAL PRIMARY KEY,
  "gradeItemId" INTEGER NOT NULL,
  "userId" INTEGER NOT NULL,
  "pointsEarned" DOUBLE PRECISION NOT NULL,
  "status" "GradeStatus" NOT NULL DEFAULT 'DRAFT',
  "feedback" TEXT,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "GradeEntry_gradeItemId_fkey" FOREIGN KEY ("gradeItemId") REFERENCES "GradeItem"("id") ON DELETE CASCADE,
  CONSTRAINT "GradeEntry_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE
);

CREATE UNIQUE INDEX IF NOT EXISTS "GradeEntry_gradeItemId_userId_key" ON "GradeEntry"("gradeItemId", "userId");
CREATE INDEX IF NOT EXISTS "GradeEntry_userId_idx" ON "GradeEntry"("userId");

-- Plagiarism checks
CREATE TABLE IF NOT EXISTS "PlagiarismCheck" (
  "id" SERIAL PRIMARY KEY,
  "submissionId" INTEGER NOT NULL,
  "score" DOUBLE PRECISION NOT NULL,
  "details" JSONB NOT NULL,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "PlagiarismCheck_submissionId_fkey" FOREIGN KEY ("submissionId") REFERENCES "ExamSubmission"("id") ON DELETE CASCADE
);

CREATE INDEX IF NOT EXISTS "PlagiarismCheck_submissionId_idx" ON "PlagiarismCheck"("submissionId");
