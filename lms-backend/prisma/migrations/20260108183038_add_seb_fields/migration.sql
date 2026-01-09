-- AlterTable
ALTER TABLE "Exam" ADD COLUMN     "exam_password_hash" TEXT,
ADD COLUMN     "require_seb" BOOLEAN NOT NULL DEFAULT false,
ADD COLUMN     "seb_browser_exam_key" TEXT,
ADD COLUMN     "seb_config_file_name" TEXT,
ADD COLUMN     "seb_config_path" TEXT;
