#!/bin/bash
# LMS Demo Start Script
# Usage: ./scripts/start_demo.sh

set -e

echo "╔════════════════════════════════════════╗"
echo "║         LMS Demo Startup               ║"
echo "╚════════════════════════════════════════╝"
echo ""

PROJECT_DIR="$(cd "$(dirname "$0")/.." && pwd)"
cd "$PROJECT_DIR"

# Colors
GREEN='\033[0;32m'
YELLOW='\033[1;33m'
NC='\033[0m' # No Color

# Check if backend is already running
if lsof -i :3000 >/dev/null 2>&1; then
    echo -e "${YELLOW}⚠ Backend already running on port 3000${NC}"
else
    echo "1. Starting backend..."
    cd lms-backend
    node app.js > ../logs/backend.log 2>&1 &
    BACKEND_PID=$!
    cd ..
    echo -e "${GREEN}   ✓ Backend started (PID: $BACKEND_PID)${NC}"
    sleep 2
fi

# Check if frontend is already running
if lsof -i :5173 >/dev/null 2>&1; then
    echo -e "${YELLOW}⚠ Frontend already running on port 5173${NC}"
else
    echo "2. Starting frontend..."
    cd lms-frontend
    npm run dev > ../logs/frontend.log 2>&1 &
    FRONTEND_PID=$!
    cd ..
    echo -e "${GREEN}   ✓ Frontend started (PID: $FRONTEND_PID)${NC}"
    sleep 3
fi

# Health check
echo ""
echo "3. Health check..."
if curl -s http://localhost:3000/health | grep -q "ok"; then
    echo -e "${GREEN}   ✓ Backend healthy${NC}"
else
    echo "   ⚠ Backend health check failed"
fi

echo ""
echo "╔════════════════════════════════════════╗"
echo "║            DEMO READY                  ║"
echo "╚════════════════════════════════════════╝"
echo ""
echo "Frontend: http://localhost:5173"
echo "Backend:  http://localhost:3000"
echo ""
echo "Demo Users:"
echo "  Admin:      admin_demo@example.com / Admin123!"
echo "  Instructor: instructor_demo@example.com / Instructor123!"
echo "  Student:    student_demo@example.com / Student123!"
echo ""
echo "Stop: pkill -f 'node app.js' && pkill -f 'vite'"
echo ""

# Open browser
if command -v open &> /dev/null; then
    sleep 2
    open http://localhost:5173
fi
