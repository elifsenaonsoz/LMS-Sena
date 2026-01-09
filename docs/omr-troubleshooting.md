# OMR Troubleshooting Guide

## Web: "Frozen" or "Loading..." Forever
**Symptom:** The OMR page says "OpenCV hazırlanıyor..." and never finishes, or the page freezes.

**Cause:**
- Old `opencv-loader.js` conflict or infinite loop.
- **Fix:** The new OMR V2 uses a **server-side pipeline**. The frontend should NOT load OpenCV locally. If you see this, clear your browser cache or ensure you are using the latest `omr_v2` module which bypasses local loading.

**Solution:**
1. Clear Browser Cache.
2. Ensure you are on the `omr_v2` route.
3. Check Browser Console: If you see "OpenCV load timeout", it means the old loader is still active.

## iOS: "Marked: 0" / "OMR Processing Failed"
**Symptom:** You take a photo of a clearly marked paper, but the result says "Marked: 0, Blank: 20".

**Cause:**
- **Lighting:** Shadows on the paper can confuse the binarization threshold.
- **Camera Angle:** Being too far or too close.
- **Thresholds:** The detection sensitivity was too low (fixed in v2.3).

**Solution:**
1. **Use Flash:** Ensure even lighting.
2. **Fill Bubbles Fully:** Small ticks or light marks might be missed.
3. **Debug Mode:** Enable "Debug Mode" in the app (if available) to see the black-and-white view. If bubbles are white but marks are also white (washed out), you need less light/lower exposure.

## Web: "Cannot access uninitialized variable"
**Symptom:** `Render Error` on the whole screen.

**Cause:**
- Circular dependency in React hooks (`startProcessing` called before definition).
- **Fix:** Update to commit `fix-omr-hooks` (fixed in `index.jsx`).

## "Invalid / Expired Token"
**Symptom:** Upload starts but fails immediately with Auth error.

**Solution:**
- The backend token validation might be strict. Log out and Log in again to refresh the JWT token.

## Alignment Issues (Grid Mismatch)
**Symptom:** The overlay boxes don't match the bubbles.

**Check:**
1. **Template:** Ensure you selected the correct template (20 vs 40 questions).
2. **Paper Layout:** The paper MUST have the 4 corner markers (black squares).
3. **Scan Quality:** Ensure all 4 corners are visible in the photo.
