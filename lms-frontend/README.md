# LMS Frontend

## Setup
```bash
cd lms-frontend
npm install
npm run dev
```

## Build
```bash
cd lms-frontend
npm run build
```

## PWA
The app ships with a minimal PWA configuration:
- Manifest generated via `vite-plugin-pwa`
- Service worker caches static assets
- Offline fallback at `/offline.html`

## Notes
- Use the demo seed from `lms-backend` to populate courses/exams/content.
- Instructor content builder is available under `Manage content`.
