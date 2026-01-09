const prisma = require('../prisma/client');

// GET /courses
exports.getCourses = async (req, res) => {
  try {
    const courses = await prisma.course.findMany({
      orderBy: { id: 'asc' },
      select: {
        id: true,
        title: true,
        description: true,
        instructor: { select: { id: true, name: true, email: true, role: true } },
        _count: { select: { enrollments: true, exams: true } },
      },
    });

    const shaped = courses.map((c) => ({
      id: c.id,
      title: c.title,
      description: c.description,
      instructor: c.instructor,
      enrollmentsCount: c._count.enrollments,
      examsCount: c._count.exams,
    }));

    res.json(shaped);
  } catch (error) {
    res.status(500).json({ error: 'Failed to fetch courses' });
  }
};

// POST /courses
exports.createCourse = async (req, res) => {
  const { title, description } = req.body;
  const instructorId = req.user.id; // From JWT token via requireAuth middleware

  // Validate req.user exists and role is INSTRUCTOR (defensive check, route already enforces)
  if (!req.user || !req.user.id) {
    return res.status(401).json({ error: 'Unauthorized' });
  }

  if (req.user.role !== 'INSTRUCTOR') {
    return res.status(403).json({ error: 'Only INSTRUCTOR users can create courses' });
  }

  // Validation
  const titleOk = typeof title === 'string' && title.trim().length > 0;
  if (!titleOk) return res.status(400).json({ error: 'title must be a non-empty string' });

  try {
    // Check if instructor exists in database (defensive check)
    const instructor = await prisma.user.findUnique({
      where: { id: instructorId },
      select: { id: true, name: true, email: true, role: true },
    });

    if (!instructor) return res.status(404).json({ error: 'Instructor not found' });
    if (instructor.role !== 'INSTRUCTOR') {
      return res.status(403).json({ error: 'Only users with role INSTRUCTOR can create courses' });
    }

    const created = await prisma.course.create({
      data: {
        title: title.trim(),
        description: typeof description === 'string' ? description : '',
        instructorId,
      },
      select: {
        id: true,
        title: true,
        description: true,
        instructor: { select: { id: true, name: true, email: true, role: true } },
        _count: { select: { enrollments: true, exams: true } },
      },
    });

    res.status(201).json({
      id: created.id,
      title: created.title,
      description: created.description,
      instructor: created.instructor,
      enrollmentsCount: created._count.enrollments,
      examsCount: created._count.exams,
    });
  } catch (error) {
    res.status(500).json({ error: 'Failed to create course' });
  }
};

/*
TEST (curl)

1) Instructor login and export TOKEN:
TOKEN=$(curl -X POST http://localhost:3000/auth/login \
  -H "Content-Type: application/json" \
  -d '{"email":"instructor@example.com","password":"password123"}' | jq -r '.token')
echo "TOKEN=$TOKEN"

2) POST /courses (instructor, no instructorId in body):
curl -X POST http://localhost:3000/courses \
  -H "Content-Type: application/json" \
  -H "Authorization: Bearer $TOKEN" \
  -d '{"title":"Algorithms","description":"Week 1"}'

3) GET /courses:
curl -H "Authorization: Bearer $TOKEN" http://localhost:3000/courses
*/
