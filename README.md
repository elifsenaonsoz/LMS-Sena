# LMS Monorepo

## Backend (lms-backend)
```bash
cd lms-backend
npm install
npx prisma migrate dev
npm run seed:demo
npm run verify:smoke
npm run verify:content
npm run dev
```

Demo credentials (seed):
- Admin: admin_demo@example.com / Admin123!
- Instructor: instructor_demo@example.com / Instructor123!
- Student: student_demo@example.com / Student123!

## Frontend (lms-frontend)
```bash
cd lms-frontend
npm install
npm run dev
npm run build
```

## Desktop App (Electron)
Dev run (3 terminals):
```bash
# terminal 1
cd lms-backend
npm run dev

# terminal 2
cd lms-frontend
npm run dev

# terminal 3
cd lms-desktop
npm install
npm run verify:desktop
npm run dev
```

Production build:
```bash
cd lms-desktop
npm run build:web
npm run dist
```

Demo checklist:
- Tray icon: show/hide/quit
- Set Download Folder (persists)
- Download manager triggers on file downloads
- Sync Course Content for Offline... then open Offline Viewer
- Device Check (Webcam/Mic)

Code signing notes:
- macOS entitlements and signing placeholders are configured in `lms-desktop/package.json`.
- Provide real signing identities via environment or CI when shipping.
