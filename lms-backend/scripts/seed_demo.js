const { PrismaClient } = require("@prisma/client");
const bcrypt = require("bcryptjs");

const prisma = new PrismaClient();

const hasModel = (name) => prisma[name] && typeof prisma[name].findFirst === "function";

const demo = {
  admin: {
    email: "admin_demo@example.com",
    name: "Demo Admin",
    role: "ADMIN",
    password: "Admin123!",
  },
  instructor: {
    email: "instructor_demo@example.com",
    name: "Demo Instructor",
    role: "INSTRUCTOR",
    password: "Instructor123!",
  },
  student: {
    email: "student_demo@example.com",
    name: "Demo Student",
    role: "STUDENT",
    password: "Student123!",
  },
  course: { title: "Demo Course", description: "Assessment demo course" },
  exam: { title: "Demo Assessment", duration: 45 },
};

async function main() {
  await prisma.$connect();
  const adminHash = await bcrypt.hash(demo.admin.password, 10);
  const instructorHash = await bcrypt.hash(demo.instructor.password, 10);
  const studentHash = await bcrypt.hash(demo.student.password, 10);

  const admin = await prisma.user.upsert({
    where: { email: demo.admin.email },
    update: { name: demo.admin.name, role: demo.admin.role, password: adminHash },
    create: { ...demo.admin, password: adminHash },
  });

  const instructor = await prisma.user.upsert({
    where: { email: demo.instructor.email },
    update: { name: demo.instructor.name, role: demo.instructor.role, password: instructorHash },
    create: { ...demo.instructor, password: instructorHash },
  });

  const student = await prisma.user.upsert({
    where: { email: demo.student.email },
    update: { name: demo.student.name, role: demo.student.role, password: studentHash },
    create: { ...demo.student, password: studentHash },
  });

  let course = await prisma.course.findFirst({
    where: { title: demo.course.title, instructorId: instructor.id },
  });
  if (!course) {
    course = await prisma.course.create({
      data: {
        title: demo.course.title,
        description: demo.course.description,
        instructorId: instructor.id,
      },
    });
  }

  await prisma.enrollment.upsert({
    where: { userId_courseId: { userId: student.id, courseId: course.id } },
    update: {},
    create: { userId: student.id, courseId: course.id },
  });

  let exam = await prisma.exam.findFirst({
    where: { title: demo.exam.title, courseId: course.id },
  });
  if (!exam) {
    exam = await prisma.exam.create({
      data: {
        title: demo.exam.title,
        duration: demo.exam.duration,
        courseId: course.id,
      },
    });
  }

  if (hasModel("courseModule") && hasModel("courseContentItem")) {
    let moduleOne = await prisma.courseModule.findFirst({
      where: { courseId: course.id, title: "Getting Started" },
    });
    if (!moduleOne) {
      moduleOne = await prisma.courseModule.create({
        data: { courseId: course.id, title: "Getting Started", description: "Intro module", order: 1 },
      });
    }

    let moduleTwo = await prisma.courseModule.findFirst({
      where: { courseId: course.id, title: "Resources" },
    });
    if (!moduleTwo) {
      moduleTwo = await prisma.courseModule.create({
        data: { courseId: course.id, title: "Resources", description: "Reference materials", order: 2 },
      });
    }

    const markdownItem = await prisma.courseContentItem.findFirst({
      where: { moduleId: moduleOne.id, title: "Welcome Note" },
    });
    if (!markdownItem) {
      await prisma.courseContentItem.create({
        data: {
          moduleId: moduleOne.id,
          title: "Welcome Note",
          type: "RICH_TEXT",
          order: 1,
          content: "<h3>Welcome</h3><p>This is the demo course overview.</p>",
        },
      });
    }

    const pdfItem = await prisma.courseContentItem.findFirst({
      where: { moduleId: moduleTwo.id, title: "Syllabus PDF" },
    });
    if (!pdfItem) {
      await prisma.courseContentItem.create({
        data: {
          moduleId: moduleTwo.id,
          title: "Syllabus PDF",
          type: "PDF_URL",
          order: 1,
          content: "",
          url: "https://example.com/demo.pdf",
        },
      });
    }
  }

  await prisma.question.deleteMany({ where: { examId: exam.id } });

  const mcq = await prisma.question.create({
    data: {
      examId: exam.id,
      question_text: "What is 2 + 2?",
      type: "MCQ",
      option_a: "3",
      option_b: "4",
      option_c: "5",
      option_d: "6",
      correct_answer: "B",
    },
  });

  const tf = await prisma.question.create({
    data: {
      examId: exam.id,
      question_text: "The earth is round.",
      type: "TRUE_FALSE",
      correct_answer: "TRUE",
      tfCorrect: true,
    },
  });

  const fillBlank = await prisma.question.create({
    data: {
      examId: exam.id,
      question_text: "2 + 2 equals ____.",
      type: "FILL_BLANK",
      correct_answer: "",
      blankAnswer: "4",
    },
  });

  let section = null;
  if (hasModel("examBlueprint") && hasModel("examSection")) {
    const blueprint = await prisma.examBlueprint.upsert({
      where: { examId: exam.id },
      update: {},
      create: { examId: exam.id },
    });

    if (hasModel("examSectionQuestion")) {
      await prisma.examSectionQuestion.deleteMany({
        where: { section: { blueprintId: blueprint.id } },
      });
    }
    await prisma.examSection.deleteMany({ where: { blueprintId: blueprint.id } });

    section = await prisma.examSection.create({
      data: {
        blueprintId: blueprint.id,
        order: 0,
        mode: "FIXED",
        count: 3,
        questions: hasModel("examSectionQuestion")
          ? {
              create: [
                { questionId: mcq.id, order: 0 },
                { questionId: tf.id, order: 1 },
                { questionId: fillBlank.id, order: 2 },
              ],
            }
          : undefined,
      },
    });
  }

  await prisma.examSubmission.deleteMany({ where: { examId: exam.id, studentId: student.id } });

  const attempt = await prisma.examSubmission.create({
    data: {
      examId: exam.id,
      studentId: student.id,
      submittedAt: new Date(),
      score: 83,
    },
  });

  if (hasModel("attemptQuestion")) {
    await prisma.attemptQuestion.createMany({
      data: [
        { attemptId: attempt.id, questionId: mcq.id, order: 0, sectionId: section?.id ?? null },
        { attemptId: attempt.id, questionId: tf.id, order: 1, sectionId: section?.id ?? null },
        { attemptId: attempt.id, questionId: fillBlank.id, order: 2, sectionId: section?.id ?? null },
      ],
    });
  }

  await prisma.examSubmissionAnswer.createMany({
    data: [
      {
        submissionId: attempt.id,
        questionId: mcq.id,
        answer: "B",
      },
      {
        submissionId: attempt.id,
        questionId: tf.id,
        answer: "TRUE",
      },
      {
        submissionId: attempt.id,
        questionId: fillBlank.id,
        answer: "4",
      },
    ],
  });

  if (hasModel("gradeItem") && hasModel("gradeEntry")) {
    let gradeItem = await prisma.gradeItem.findFirst({ where: { examId: exam.id } });
    if (!gradeItem) {
      gradeItem = await prisma.gradeItem.create({
        data: { examId: exam.id, courseId: course.id, name: exam.title, maxPoints: 6 },
      });
    } else {
      await prisma.gradeItem.update({
        where: { id: gradeItem.id },
        data: { maxPoints: 6, name: exam.title, courseId: course.id },
      });
    }

    await prisma.gradeEntry.upsert({
      where: { gradeItemId_userId: { gradeItemId: gradeItem.id, userId: student.id } },
      update: { pointsEarned: 5, status: "FINAL" },
      create: { gradeItemId: gradeItem.id, userId: student.id, pointsEarned: 5, status: "FINAL" },
    });
  }

  console.log("Seed demo OK.");
  console.log("Admin:", demo.admin.email, demo.admin.password);
  console.log("Instructor:", demo.instructor.email, demo.instructor.password);
  console.log("Student:", demo.student.email, demo.student.password);
  console.log("Course ID:", course.id);
  console.log("Exam ID:", exam.id);
}

main()
  .catch((err) => {
    console.error("Seed demo failed:", err);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
