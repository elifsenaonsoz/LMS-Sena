const prisma = require('../prisma/client');

async function main() {
    console.log('Force cleaning all courses...');

    try {
        // 1. Exam related (Answers, Submissions, Questions...)
        console.log('Deleting exam submission answers...');
        await prisma.examSubmissionAnswer.deleteMany({});

        console.log('Deleting attempt questions...');
        await prisma.attemptQuestion.deleteMany({});

        console.log('Deleting plagiarism checks...');
        await prisma.plagiarismCheck.deleteMany({});

        console.log('Deleting exam submissions...');
        await prisma.examSubmission.deleteMany({});

        console.log('Deleting SEB unlocks...');
        await prisma.examSebUnlock.deleteMany({});

        console.log('Deleting exam section questions...');
        await prisma.examSectionQuestion.deleteMany({});

        console.log('Deleting exam sections...');
        await prisma.examSection.deleteMany({});

        console.log('Deleting exam blueprints...');
        await prisma.examBlueprint.deleteMany({});

        console.log('Deleting rubrics...');
        await prisma.rubric.deleteMany({});

        console.log('Deleting questions...');
        await prisma.question.deleteMany({});

        console.log('Deleting grade entries...');
        await prisma.gradeEntry.deleteMany({});

        console.log('Deleting grade items...');
        await prisma.gradeItem.deleteMany({});

        console.log('Deleting exams...');
        await prisma.exam.deleteMany({});

        // 2. Assignment related
        console.log('Deleting assignment submissions...');
        await prisma.assignmentSubmission.deleteMany({});

        console.log('Deleting assignments...');
        await prisma.assignment.deleteMany({});

        // 3. Course Content related
        console.log('Deleting content item progress...');
        await prisma.contentItemProgress.deleteMany({});

        console.log('Deleting content item unlocks...');
        await prisma.contentItemUnlock.deleteMany({});

        console.log('Deleting content items...');
        await prisma.courseContentItem.deleteMany({});

        console.log('Deleting modules...');
        await prisma.courseModule.deleteMany({});

        // 4. Course Enrollment/Progress related
        console.log('Deleting course progress...');
        await prisma.courseProgress.deleteMany({});

        console.log('Deleting course unlocks...');
        await prisma.courseUnlock.deleteMany({});

        console.log('Deleting enrollments...');
        await prisma.enrollment.deleteMany({});

        console.log('Deleting course prerequisites...');
        await prisma.coursePrerequisite.deleteMany({});

        // 5. Finally Courses
        console.log('Deleting courses...');
        await prisma.course.deleteMany({});

        console.log('Clean slate ready.');
    } catch (err) {
        // If it fails, log but allow to proceed if specific table deletes fail but others work
        console.error('Partial cleanup error:', err);
        // Consider allowing failure? For now just log.
    }
}

main()
    .catch(e => {
        console.error(e);
        process.exit(1);
    })
    .finally(async () => {
        await prisma.$disconnect();
    });
