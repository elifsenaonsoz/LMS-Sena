/*
Run:
  npx prisma generate
  npx prisma migrate deploy
  npm run db:seed
*/

const { PrismaClient } = require('@prisma/client');
const bcrypt = require('bcryptjs');

const prisma = new PrismaClient();

const instructorEmail = 'instructor_test@test.com';
const studentEmail = 'student2@test.com';
const adminEmail = 'admin@test.com';
const defaultPassword = '123456';
const courseTitle = 'SEB Course';
const examTitle = 'final sinavi';
const examDuration = 60;

const questionsSeed = [
  {
    question_text: 'SEB nedir?',
    options: ['Güvenli sınav tarayıcısı', 'Veritabanı', 'Programlama dili', 'Bilgisayar donanımı'],
    correct_answer: 'A',
  },
  {
    question_text: 'Doğru seçenek hangisi?',
    options: ['Seçenek A', 'Seçenek B', 'Seçenek C', 'Seçenek D'],
    correct_answer: 'B',
  },
  {
    question_text: 'Bir sınavda süreyi belirleyen alan hangisidir?',
    options: ['Title', 'Duration', 'Course', 'Question'],
    correct_answer: 'B',
  },
];

async function main() {
  const passwordHash = await bcrypt.hash(defaultPassword, 10);

  const instructor = await prisma.user.upsert({
    where: { email: instructorEmail },
    update: {},
    create: {
      email: instructorEmail,
      password: passwordHash,
      name: 'Seed Instructor',
      role: 'INSTRUCTOR',
    },
  });

  const student = await prisma.user.upsert({
    where: { email: studentEmail },
    update: {},
    create: {
      email: studentEmail,
      password: passwordHash,
      name: 'Seed Student',
      role: 'STUDENT',
    },
  });

  await prisma.user.upsert({
    where: { email: adminEmail },
    update: {},
    create: {
      email: adminEmail,
      password: passwordHash,
      name: 'Seed Admin',
      role: 'ADMIN',
    },
  });

  let course = await prisma.course.findFirst({
    where: { title: courseTitle, instructorId: instructor.id },
  });
  if (!course) {
    course = await prisma.course.create({
      data: {
        title: courseTitle,
        description: 'for SEB exams',
        instructorId: instructor.id,
      },
    });
  }

  await prisma.enrollment.upsert({
    where: { userId_courseId: { userId: student.id, courseId: course.id } },
    update: {},
    create: {
      userId: student.id,
      courseId: course.id,
    },
  });

  let exam = await prisma.exam.findFirst({
    where: { title: examTitle, courseId: course.id },
  });
  if (!exam) {
    exam = await prisma.exam.create({
      data: {
        title: examTitle,
        duration: examDuration,
        sebRequired: true,
        courseId: course.id,
      },
    });
  }

  const existingQuestions = await prisma.question.findMany({ where: { examId: exam.id } });
  if (existingQuestions.length < 3) {
    await prisma.question.deleteMany({ where: { examId: exam.id } });
    for (const q of questionsSeed) {
      await prisma.question.create({
        data: {
          examId: exam.id,
          question_text: q.question_text,
          option_a: q.options[0],
          option_b: q.options[1],
          option_c: q.options[2],
          option_d: q.options[3],
          correct_answer: q.correct_answer,
        },
      });
    }
  }

  console.log('Seed completed.');
  console.log('Instructor:', instructorEmail, defaultPassword);
  console.log('Student:', studentEmail, defaultPassword);
  console.log('Admin:', adminEmail, defaultPassword);
  console.log('Course ID:', course.id);
}

main()
  .catch((e) => {
    console.error(e);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
