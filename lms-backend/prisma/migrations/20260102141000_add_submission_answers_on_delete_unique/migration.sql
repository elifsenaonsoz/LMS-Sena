-- Adjust foreign keys to cascade and enforce unique per question per submission
ALTER TABLE "ExamSubmissionAnswer" DROP CONSTRAINT IF EXISTS "ExamSubmissionAnswer_submissionId_fkey";

ALTER TABLE "ExamSubmissionAnswer"
ADD CONSTRAINT "ExamSubmissionAnswer_submissionId_fkey"
FOREIGN KEY ("submissionId") REFERENCES "ExamSubmission"("id") ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "ExamSubmissionAnswer"
DROP CONSTRAINT IF EXISTS "ExamSubmissionAnswer_questionId_fkey";

ALTER TABLE "ExamSubmissionAnswer"
ADD CONSTRAINT "ExamSubmissionAnswer_questionId_fkey"
FOREIGN KEY ("questionId") REFERENCES "Question"("id") ON DELETE CASCADE ON UPDATE CASCADE;

CREATE UNIQUE INDEX IF NOT EXISTS "ExamSubmissionAnswer_submissionId_questionId_key"
ON "ExamSubmissionAnswer"("submissionId", "questionId");
