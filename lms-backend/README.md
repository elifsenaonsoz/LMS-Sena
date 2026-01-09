# Backend Setup (Postgres + Prisma)

1) Create the DB user and database
```sql
psql -U postgres -c "CREATE USER lms_user WITH PASSWORD 'lms_pass';"
psql -U postgres -c "CREATE DATABASE lms_db OWNER lms_user;"
psql -U postgres -d lms_db -c "GRANT ALL PRIVILEGES ON SCHEMA public TO lms_user;"
```

2) Apply Prisma migrations
```bash
cd lms-backend
npm install
npm run dev  # in another terminal to keep the server running
npx prisma migrate dev
```

DEV NOTE: For reliable migrate dev runs, set `SHADOW_DATABASE_URL` (e.g. `postgresql://lms_user:lms_pass@localhost:5432/lms_db_shadow`).

# Course Content Pack v1

Run the demo seed and verification scripts:
```bash
cd lms-backend
npm run seed:demo
npm run verify:smoke
npm run verify:content
```

Demo credentials (from seed):
- Admin: admin_demo@example.com / Admin123!
- Instructor: instructor_demo@example.com / Instructor123!
- Student: student_demo@example.com / Student123!
The seed script prints the demo Course ID and Exam ID on completion.

Course Content API (v1 endpoints):
- GET `/courses/:courseId/modules`
- POST `/courses/:courseId/modules`
- PUT `/modules/:moduleId`
- DELETE `/modules/:moduleId`
- POST `/modules/:moduleId/reorder`
- GET `/modules/:moduleId/items`
- POST `/modules/:moduleId/items`
- PUT `/items/:itemId`
- DELETE `/items/:itemId`
- POST `/modules/:moduleId/items/reorder`
- POST `/items/:itemId/progress`
- GET `/courses/:courseId/progress`

Other key commands:
```bash
cd lms-backend
npm run dev
npm run seed:demo
npm run verify:smoke
npm run verify:content
```
