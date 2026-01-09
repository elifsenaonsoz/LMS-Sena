const prisma = require('../prisma/client');

// GET /enrollments
const getEnrollments = async (req, res) => {
  try {
    const enrollments = await prisma.enrollment.findMany({
      orderBy: { id: 'asc' },
      select: {
        id: true,
        userId: true,
        courseId: true,
        groupName: true,
        user: {
          select: { id: true, name: true, email: true, role: true },
        },
        course: {
          select: { id: true, title: true },
        },
      },
    });

    return res.json(enrollments);
  } catch (error) {
    return res.status(500).json({ error: 'Failed to fetch enrollments' });
  }
};

// POST /enrollments
const createEnrollment = async (req, res) => {
  try {
    let userId = req.user.id; // Default to self
    const courseId = Number(req.body.courseId);
    const groupName =
      typeof req.body.groupName === 'string' && req.body.groupName.trim()
        ? req.body.groupName.trim()
        : null;

    // If ADMIN or INSTRUCTOR, allow enrolling others by userId in body
    if ((req.user.role === 'ADMIN' || req.user.role === 'INSTRUCTOR') && req.body.userId) {
      const requestedUserId = Number(req.body.userId);
      if (Number.isInteger(requestedUserId)) {
        userId = requestedUserId;
      }
    } else {
      // Enforce self-enrollment for students
      if (req.user.role !== 'STUDENT' && req.user.role !== 'ADMIN' && req.user.role !== 'INSTRUCTOR') {
        return res.status(403).json({ error: 'Unauthorized role' });
      }
    }

    // Validate courseId
    if (!Number.isInteger(courseId) || courseId <= 0) {
      return res.status(400).json({ error: 'courseId must be an integer > 0' });
    }

    // Check if user exists in database (defensive check)
    const user = await prisma.user.findUnique({
      where: { id: userId },
      select: { id: true },
    });

    if (!user) {
      return res.status(404).json({ error: 'User not found' });
    }

    // Check if course exists
    const course = await prisma.course.findUnique({
      where: { id: courseId },
      select: { id: true },
    });

    if (!course) {
      return res.status(404).json({ error: 'Course not found' });
    }

    // Create enrollment
    try {
      const enrollment = await prisma.enrollment.create({
        data: { userId, courseId, groupName },
        select: { id: true, userId: true, courseId: true, groupName: true },
      });

      return res.status(201).json(enrollment);
    } catch (error) {
      // Handle unique constraint violation (already enrolled)
      if (error.code === 'P2002') {
        return res.status(409).json({ error: 'User already enrolled in this course' });
      }
      throw error;
    }
  } catch (error) {
    return res.status(500).json({ error: 'Failed to create enrollment' });
  }
};

module.exports = {
  getEnrollments,
  createEnrollment,
};

/*
TEST (curl)

1) Student login and export TOKEN:
TOKEN=$(curl -X POST http://localhost:3000/auth/login \
  -H "Content-Type: application/json" \
  -d '{"email":"student@example.com","password":"password123"}' | jq -r '.token')
echo "TOKEN=$TOKEN"

2) POST /enrollments (student, no userId in body):
curl -X POST http://localhost:3000/enrollments \
  -H "Content-Type: application/json" \
  -H "Authorization: Bearer $TOKEN" \
  -d '{"courseId":2}'

3) GET /enrollments:
curl -H "Authorization: Bearer $TOKEN" http://localhost:3000/enrollments
*/
