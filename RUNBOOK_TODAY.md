# LMS Demo Runbook (8 Ocak 2026)

## Quick Start (Local)

```bash
cd /Users/elifsena/Desktop/Savas_Final

# Terminal 1: Backend
cd lms-backend && node app.js

# Terminal 2: Frontend
cd lms-frontend && npm run dev

# Browser
open http://localhost:5173
```

---

## Demo Users

| Role | Email | Password |
|------|-------|----------|
| **Admin** | admin_demo@example.com | Admin123! |
| **Instructor** | instructor_demo@example.com | Instructor123! |
| **Student** | student_demo@example.com | Student123! |

---

## Environment Variables

### Backend (lms-backend/.env)
```
JWT_SECRET=your-secure-secret-change-in-production
PORT=3000
DATABASE_URL=file:./dev.db
```

### Frontend (lms-frontend/.env)
```
VITE_API_BASE_URL=http://localhost:3000
```

### Mobile (lms-mobile)
```
EXPO_PUBLIC_API_BASE_URL=http://localhost:3000
# Android emulator: http://10.0.2.2:3000
```

### Desktop
```
LMS_API_BASE=http://localhost:3000
```

---

## Run Components

### Backend
```bash
cd lms-backend
npm install
node app.js
# Health check: curl http://localhost:3000/health
```

### Frontend
```bash
cd lms-frontend
npm install
npm run dev    # Development
npm run build  # Production build
```

### Mobile (Expo)
```bash
cd lms-mobile
npm install
npx expo start
# Press 'i' for iOS, 'a' for Android
```

### Desktop (Electron)
```bash
cd lms-desktop
npm install
npm run dev
```

---

## Demo Data (Seed)

```bash
# Run realistic demo seed
node scripts/reset_seed_realistic_demo.js

# Creates:
# - 3 Turkish courses (YZM212, YZM214, YZM216)
# - 3 exams (Vize, OMR Demo, Final)
# - 25 MCQ questions with answer key
```

---

## Verify All

```bash
./scripts/verify_all_today.sh
```

Expected output:
```
✅ Backend OK
✅ SEB OK
✅ OMR OK
✅ Frontend build OK
=== ALL SMOKE TESTS PASSED ===
```

---

## Public Deploy (elifsenaonsosz.site)

### Option A: VPS + Nginx
```bash
# On VPS
sudo apt update && sudo apt install nginx nodejs npm
npm install -g pm2

# Deploy backend
cd lms-backend
npm ci
pm2 start app.js --name lms-backend

# Deploy frontend
cd lms-frontend
npm ci && npm run build
sudo cp -r dist/* /var/www/lms-frontend/

# Nginx config
# / -> static files
# /api -> proxy_pass http://127.0.0.1:3000

# SSL
sudo certbot --nginx -d elifsenaonsosz.site
```

### Option B: Vercel + Render
- Frontend: Vercel (connect repo, auto-deploy)
- Backend: Render (Node.js service)

---

## Troubleshooting

| Issue | Solution |
|-------|----------|
| Port 3000 busy | `lsof -i :3000` → `kill -9 <PID>` |
| OMR deps missing | `pip3 install opencv-python pymupdf numpy` |
| Frontend build fail | `rm -rf node_modules && npm i` |
| Backend restart needed | Ctrl+C → `node app.js` |

---

## OMR Demo

1. Navigate to http://localhost:5173/omrnew
2. Upload: fixtures/optik_sample.jpg
3. Sheet Type: A-B-C-D-E
4. Click "İşle ve Notla"
5. Verify: "✓ GERÇEK TARAMA" badge + overlay
