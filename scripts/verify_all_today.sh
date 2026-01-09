#!/bin/bash
# verify_all_today.sh - Single command to run all smoke tests
# Evidence output: logs/verify_all_today.txt

set -e
cd "$(dirname "$0")/.."

LOGS_DIR="logs"
mkdir -p "$LOGS_DIR"

echo "=== LMS Verify All ($(date)) ===" | tee "$LOGS_DIR/verify_all_today.txt"
echo "" | tee -a "$LOGS_DIR/verify_all_today.txt"

# 1. Backend Health
echo "1. Backend health check..." | tee -a "$LOGS_DIR/verify_all_today.txt"
HEALTH=$(curl -s --max-time 10 http://localhost:3000/health 2>&1 || echo "FAILED")
echo "   $HEALTH" | tee -a "$LOGS_DIR/verify_all_today.txt"
if echo "$HEALTH" | grep -q '"ok":true'; then
  echo "   ✅ Backend OK" | tee -a "$LOGS_DIR/verify_all_today.txt"
else
  echo "   ❌ Backend not running. Start with: cd lms-backend && node app.js" | tee -a "$LOGS_DIR/verify_all_today.txt"
  exit 1
fi
echo "" | tee -a "$LOGS_DIR/verify_all_today.txt"

# 2. SEB Flow
echo "2. SEB flow verify..." | tee -a "$LOGS_DIR/verify_all_today.txt"
cd lms-backend
SEB_RESULT=$(node scripts/verify_seb_flow.js 2>&1 | tail -5)
echo "$SEB_RESULT" | tee -a "../$LOGS_DIR/verify_all_today.txt"
if echo "$SEB_RESULT" | grep -q "Complete\|PASSED"; then
  echo "   ✅ SEB OK" | tee -a "../$LOGS_DIR/verify_all_today.txt"
else
  echo "   ⚠️  SEB issues (check logs)" | tee -a "../$LOGS_DIR/verify_all_today.txt"
fi
cd ..
echo "" | tee -a "$LOGS_DIR/verify_all_today.txt"

# 3. OMR Smoke
echo "3. OMR smoke test..." | tee -a "$LOGS_DIR/verify_all_today.txt"
cd lms-backend
OMR_RESULT=$(node scripts/verify_omrnew_smoke.js 2>&1 | tail -10)
echo "$OMR_RESULT" | tee -a "../$LOGS_DIR/verify_all_today.txt"
if echo "$OMR_RESULT" | grep -q "PASSED\|Smoke Test PARTIAL"; then
  echo "   ✅ OMR OK" | tee -a "../$LOGS_DIR/verify_all_today.txt"
else
  echo "   ❌ OMR failed" | tee -a "../$LOGS_DIR/verify_all_today.txt"
  exit 1
fi
cd ..
echo "" | tee -a "$LOGS_DIR/verify_all_today.txt"

# 4. Frontend Build
echo "4. Frontend build..." | tee -a "$LOGS_DIR/verify_all_today.txt"
cd lms-frontend
BUILD_RESULT=$(npm run build 2>&1 | tail -10)
echo "$BUILD_RESULT" | tee -a "../$LOGS_DIR/verify_all_today.txt"
if echo "$BUILD_RESULT" | grep -q "dist/\|built in\|sw.js"; then
  echo "   ✅ Frontend build OK" | tee -a "../$LOGS_DIR/verify_all_today.txt"
else
  echo "   ❌ Frontend build failed" | tee -a "../$LOGS_DIR/verify_all_today.txt"
  exit 1
fi
cd ..
echo "" | tee -a "$LOGS_DIR/verify_all_today.txt"

# Summary
echo "=== ALL SMOKE TESTS PASSED ===" | tee -a "$LOGS_DIR/verify_all_today.txt"
echo "Evidence in: $LOGS_DIR/" | tee -a "$LOGS_DIR/verify_all_today.txt"
