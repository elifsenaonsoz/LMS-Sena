-- Add seb_password column to Exam
ALTER TABLE "Exam" ADD COLUMN IF NOT EXISTS "seb_password" TEXT;

-- Track SEB unlock sessions per exam/student
CREATE TABLE IF NOT EXISTS "ExamSebUnlock" (
  "id" SERIAL PRIMARY KEY,
  "examId" INTEGER NOT NULL,
  "studentId" INTEGER NOT NULL,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "expiresAt" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "ExamSebUnlock_examId_fkey" FOREIGN KEY ("examId") REFERENCES "Exam"("id") ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT "ExamSebUnlock_studentId_fkey" FOREIGN KEY ("studentId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE
);

CREATE UNIQUE INDEX IF NOT EXISTS "ExamSebUnlock_examId_studentId_key" ON "ExamSebUnlock"("examId", "studentId");
