const { PrismaClient } = require('@prisma/client');
const bcrypt = require('bcrypt');

const prisma = new PrismaClient();

async function main() {
    console.log('--- RESETTING DEMO DATA ---');

    // Clean up in correct order
    // Leaf nodes first
    await prisma.examSebUnlock.deleteMany({});
    await prisma.contentItemUnlock.deleteMany({});
    await prisma.contentItemProgress.deleteMany({});
    await prisma.courseUnlock.deleteMany({});
    await prisma.courseProgress.deleteMany({});

    await prisma.plagiarismCheck.deleteMany({});
    await prisma.attemptQuestion.deleteMany({});
    await prisma.examSubmissionAnswer.deleteMany({});
    await prisma.examSubmission.deleteMany({});

    await prisma.assignmentSubmission.deleteMany({});
    await prisma.gradeEntry.deleteMany({});

    await prisma.examSectionQuestion.deleteMany({});
    await prisma.examSection.deleteMany({});
    await prisma.examBlueprint.deleteMany({});

    await prisma.question.deleteMany({});
    await prisma.exam.deleteMany({});
    await prisma.assignment.deleteMany({});

    await prisma.courseContentItem.deleteMany({});
    await prisma.courseModule.deleteMany({});
    await prisma.coursePrerequisite.deleteMany({});
    await prisma.enrollment.deleteMany({});
    await prisma.course.deleteMany({});
    await prisma.user.deleteMany({});

    console.log('--- DATA CLEARED ---');

    // Create Users
    const passwordHash = await bcrypt.hash('123456', 10);

    const admin = await prisma.user.create({
        data: { name: 'Süper Admin', email: 'admin@demo.local', password: passwordHash, role: 'ADMIN' },
    });

    const instructor = await prisma.user.create({
        data: { name: 'Mehmet Hoca', email: 'hoca@demo.local', password: passwordHash, role: 'INSTRUCTOR' },
    });

    const student = await prisma.user.create({
        data: { name: 'Ahmet Öğrenci', email: 'ogrenci@demo.local', password: passwordHash, role: 'STUDENT' },
    });

    const guest = await prisma.user.create({
        data: { name: 'Misafir Kullanıcı', email: 'guest@demo.local', password: passwordHash, role: 'STUDENT' }, // Guest is basically limited student for now
    });

    console.log('--- USERS CREATED ---');

    // Create Courses
    const coursesData = [
        { title: 'YZM212 Makine Öğrenmesi', desc: 'Denetimli ve denetimsiz öğrenme algoritmaları.' },
        { title: 'YZM214 Optimizasyona Giriş', desc: 'Lineer ve lineer olmayan optimizasyon teknikleri.' },
        { title: 'YZM216 Veri Tabanı Yönetim Sistemleri', desc: 'SQL, normalizasyon ve ilişkisel veritabanları.' },
        { title: 'YZM205 Algoritmalar ve Veri Yapıları', desc: 'Sıralama, arama, ağaçlar ve grafikler.' },
    ];

    const courses = [];
    for (const c of coursesData) {
        const course = await prisma.course.create({
            data: {
                title: c.title,
                description: c.desc,
                instructorId: instructor.id,
            },
        });
        courses.push(course);

        // Modules & Content
        const module1 = await prisma.courseModule.create({
            data: { courseId: course.id, title: 'Hafta 1: Giriş', order: 1 },
        });

        await prisma.courseContentItem.create({
            data: {
                moduleId: module1.id,
                title: 'Ders İzlencesi',
                type: 'RICH_TEXT',
                content: '# Ders İzlencesi\n\nBu derste işlenecek konular aşağıdadır...',
                order: 1,
            },
        });

        const module2 = await prisma.courseModule.create({
            data: { courseId: course.id, title: 'Hafta 2: Temel Kavramlar', order: 2 },
        });

        await prisma.courseContentItem.create({
            data: {
                moduleId: module2.id,
                title: 'Ders Notları (PDF)',
                type: 'PDF_URL',
                url: 'https://www.w3.org/WAI/ER/tests/xhtml/testfiles/resources/pdf/dummy.pdf',
                content: 'PDF Description',
                order: 1,
            },
        });
    }

    console.log('--- COURSES CREATED ---');

    // Create Enrollments
    for (const c of courses) {
        await prisma.enrollment.create({
            data: { userId: student.id, courseId: c.id },
        });
    }
    console.log('--- ENROLLMENTS CREATED ---');

    // Create Exams for YZM212
    const yzm212 = courses.find((c) => c.title.includes('YZM212'));
    if (yzm212) {
        // Vize
        const vize = await prisma.exam.create({
            data: {
                courseId: yzm212.id,
                title: 'YZM212 - Vize (Çoktan Seçmeli)',
                duration: 60,
                sebRequired: false
            },
        });

        // OMR Demo Exam
        const omrExam = await prisma.exam.create({
            data: {
                courseId: yzm212.id,
                title: 'OMR Demo - 25 Soru',
                duration: 30,
                sebRequired: false
            },
        });

        // Add 25 questions to OMR Demo
        const correctOptions = ['A', 'B', 'C', 'D', 'E'];
        for (let i = 1; i <= 25; i++) {
            await prisma.question.create({
                data: {
                    examId: omrExam.id,
                    question_text: `Demo Soru ${i}`,
                    type: 'MCQ',
                    option_a: 'Seçenek A',
                    option_b: 'Seçenek B',
                    option_c: 'Seçenek C',
                    option_d: 'Seçenek D',
                    correct_answer: correctOptions[(i - 1) % 5],
                    points: 4
                }
            });
        }
    }

    console.log('--- EXAMS CREATED ---');
    console.log('--- DONE ---');

    console.log(`\nCREDENTIALS:
  Admin: admin@demo.local / 123456
  Instructor: hoca@demo.local / 123456
  Student: ogrenci@demo.local / 123456
  Guest: guest@demo.local / 123456
  `);
}

main()
    .catch((e) => {
        console.error(e);
        process.exit(1);
    })
    .finally(async () => {
        await prisma.$disconnect();
    });
