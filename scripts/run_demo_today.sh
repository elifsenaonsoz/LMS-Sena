set -euo pipefail

ROOT="$(cd "$(dirname "$0")/.." && pwd)"
echo "[RUN] repo: $ROOT"

# Backend
echo "[RUN] backend..."
(cd "$ROOT/lms-backend" && node app.js 2>&1 | tee "$ROOT/logs/backend_live.txt") &
BACK_PID=$!

# Wait health
echo "[RUN] waiting for health..."
for i in $(seq 1 30); do
  if curl -s http://localhost:3000/health | grep -q '"ok"'; then
    echo "[OK] backend healthy"
    break
  fi
  sleep 1
done

# Frontend
echo "[RUN] frontend..."
(cd "$ROOT/lms-frontend" && npm run dev 2>&1 | tee "$ROOT/logs/frontend_live.txt") &
FE_PID=$!

echo ""
echo "OPEN:"
echo "  Web:    http://localhost:5173"
echo "  OMRNEW: http://localhost:5173/omrnew"
echo ""
echo "Press Ctrl+C to stop."

cleanup () {
  echo "[STOP] stopping..."
  kill "$FE_PID" "$BACK_PID" 2>/dev/null || true
}
trap cleanup INT TERM

wait
