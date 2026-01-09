const { PrismaClient } = require('../lms-backend/prisma/client');
const prisma = new PrismaClient();

async function main() {
    console.log('Force cleaning all courses...');

    // Delete in order to satisfy constraints
    // 1. Delete all enrollments
    const deletedEnrollments = await prisma.enrollment.deleteMany({});
    console.log(`Deleted ${deletedEnrollments.count} enrollments`);

    // 2. Delete all submissions (if any)
    const deletedSubmissions = await prisma.examSubmission.deleteMany({});
    console.log(`Deleted ${deletedSubmissions.count} submissions`);

    // 3. Delete all attempts
    const deletedAttempts = await prisma.examAttempt.deleteMany({});
    console.log(`Deleted ${deletedAttempts.count} attempts`);

    // 4. Delete all exam questions
    const deletedQuestions = await prisma.examQuestion.deleteMany({});
    console.log(`Deleted ${deletedQuestions.count} questions`);

    // 5. Delete all exams
    const deletedExams = await prisma.exam.deleteMany({});
    console.log(`Deleted ${deletedExams.count} exams`);

    // 6. Delete all content items
    const deletedItems = await prisma.courseContentItem.deleteMany({});
    console.log(`Deleted ${deletedItems.count} items`);

    // 7. Delete all modules
    const deletedModules = await prisma.courseModule.deleteMany({});
    console.log(`Deleted ${deletedModules.count} modules`);

    // 8. Delete course prerequisites
    const deletedPrereqs = await prisma.coursePrerequisite.deleteMany({});
    console.log(`Deleted ${deletedPrereqs.count} prerequisites`);

    // 9. Delete course progress
    const deletedProgress = await prisma.courseProgress.deleteMany({});
    console.log(`Deleted ${deletedProgress.count} progress records`);

    // 10. Finally delete courses
    const deletedCourses = await prisma.course.deleteMany({});
    console.log(`Deleted ${deletedCourses.count} courses`);

    console.log('Clean slate ready.');
}

main()
    .catch(e => {
        console.error(e);
        process.exit(1);
    })
    .finally(async () => {
        await prisma.$disconnect();
    });
