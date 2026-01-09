-- DropForeignKey
ALTER TABLE "AttemptQuestion" DROP CONSTRAINT "AttemptQuestion_attemptId_fkey";

-- DropForeignKey
ALTER TABLE "AttemptQuestion" DROP CONSTRAINT "AttemptQuestion_questionId_fkey";

-- DropForeignKey
ALTER TABLE "AttemptQuestion" DROP CONSTRAINT "AttemptQuestion_sectionId_fkey";

-- DropForeignKey
ALTER TABLE "ExamBlueprint" DROP CONSTRAINT "ExamBlueprint_examId_fkey";

-- DropForeignKey
ALTER TABLE "ExamSection" DROP CONSTRAINT "ExamSection_blueprintId_fkey";

-- DropForeignKey
ALTER TABLE "ExamSection" DROP CONSTRAINT "ExamSection_categoryId_fkey";

-- DropForeignKey
ALTER TABLE "ExamSection" DROP CONSTRAINT "ExamSection_tagId_fkey";

-- DropForeignKey
ALTER TABLE "ExamSectionQuestion" DROP CONSTRAINT "ExamSectionQuestion_questionId_fkey";

-- DropForeignKey
ALTER TABLE "ExamSectionQuestion" DROP CONSTRAINT "ExamSectionQuestion_sectionId_fkey";

-- DropForeignKey
ALTER TABLE "GradeEntry" DROP CONSTRAINT "GradeEntry_gradeItemId_fkey";

-- DropForeignKey
ALTER TABLE "GradeEntry" DROP CONSTRAINT "GradeEntry_userId_fkey";

-- DropForeignKey
ALTER TABLE "GradeItem" DROP CONSTRAINT "GradeItem_courseId_fkey";

-- DropForeignKey
ALTER TABLE "GradeItem" DROP CONSTRAINT "GradeItem_examId_fkey";

-- DropForeignKey
ALTER TABLE "PlagiarismCheck" DROP CONSTRAINT "PlagiarismCheck_submissionId_fkey";

-- DropForeignKey
ALTER TABLE "QuestionCategoryQuestion" DROP CONSTRAINT "QuestionCategoryQuestion_categoryId_fkey";

-- DropForeignKey
ALTER TABLE "QuestionCategoryQuestion" DROP CONSTRAINT "QuestionCategoryQuestion_questionId_fkey";

-- DropForeignKey
ALTER TABLE "QuestionTagQuestion" DROP CONSTRAINT "QuestionTagQuestion_questionId_fkey";

-- DropForeignKey
ALTER TABLE "QuestionTagQuestion" DROP CONSTRAINT "QuestionTagQuestion_tagId_fkey";

-- DropForeignKey
ALTER TABLE "Rubric" DROP CONSTRAINT "Rubric_questionId_fkey";

-- AlterTable
ALTER TABLE "GradeEntry" ALTER COLUMN "updatedAt" DROP DEFAULT;

-- AddForeignKey
ALTER TABLE "QuestionCategoryQuestion" ADD CONSTRAINT "QuestionCategoryQuestion_questionId_fkey" FOREIGN KEY ("questionId") REFERENCES "Question"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "QuestionCategoryQuestion" ADD CONSTRAINT "QuestionCategoryQuestion_categoryId_fkey" FOREIGN KEY ("categoryId") REFERENCES "QuestionCategory"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "QuestionTagQuestion" ADD CONSTRAINT "QuestionTagQuestion_questionId_fkey" FOREIGN KEY ("questionId") REFERENCES "Question"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "QuestionTagQuestion" ADD CONSTRAINT "QuestionTagQuestion_tagId_fkey" FOREIGN KEY ("tagId") REFERENCES "QuestionTag"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Rubric" ADD CONSTRAINT "Rubric_questionId_fkey" FOREIGN KEY ("questionId") REFERENCES "Question"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ExamBlueprint" ADD CONSTRAINT "ExamBlueprint_examId_fkey" FOREIGN KEY ("examId") REFERENCES "Exam"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ExamSection" ADD CONSTRAINT "ExamSection_blueprintId_fkey" FOREIGN KEY ("blueprintId") REFERENCES "ExamBlueprint"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ExamSection" ADD CONSTRAINT "ExamSection_categoryId_fkey" FOREIGN KEY ("categoryId") REFERENCES "QuestionCategory"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ExamSection" ADD CONSTRAINT "ExamSection_tagId_fkey" FOREIGN KEY ("tagId") REFERENCES "QuestionTag"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ExamSectionQuestion" ADD CONSTRAINT "ExamSectionQuestion_sectionId_fkey" FOREIGN KEY ("sectionId") REFERENCES "ExamSection"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ExamSectionQuestion" ADD CONSTRAINT "ExamSectionQuestion_questionId_fkey" FOREIGN KEY ("questionId") REFERENCES "Question"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "AttemptQuestion" ADD CONSTRAINT "AttemptQuestion_attemptId_fkey" FOREIGN KEY ("attemptId") REFERENCES "ExamSubmission"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "AttemptQuestion" ADD CONSTRAINT "AttemptQuestion_questionId_fkey" FOREIGN KEY ("questionId") REFERENCES "Question"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "AttemptQuestion" ADD CONSTRAINT "AttemptQuestion_sectionId_fkey" FOREIGN KEY ("sectionId") REFERENCES "ExamSection"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "GradeItem" ADD CONSTRAINT "GradeItem_courseId_fkey" FOREIGN KEY ("courseId") REFERENCES "Course"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "GradeItem" ADD CONSTRAINT "GradeItem_examId_fkey" FOREIGN KEY ("examId") REFERENCES "Exam"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "GradeEntry" ADD CONSTRAINT "GradeEntry_gradeItemId_fkey" FOREIGN KEY ("gradeItemId") REFERENCES "GradeItem"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "GradeEntry" ADD CONSTRAINT "GradeEntry_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "PlagiarismCheck" ADD CONSTRAINT "PlagiarismCheck_submissionId_fkey" FOREIGN KEY ("submissionId") REFERENCES "ExamSubmission"("id") ON DELETE CASCADE ON UPDATE CASCADE;
