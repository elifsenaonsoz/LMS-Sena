-- Enforce single submission per exam per student
CREATE UNIQUE INDEX IF NOT EXISTS "ExamSubmission_examId_studentId_key"
ON "ExamSubmission" ("examId", "studentId");
