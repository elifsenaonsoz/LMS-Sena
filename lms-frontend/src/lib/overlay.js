let lockCount = 0;

function applyLock() {
  if (typeof document === "undefined") return;
  document.body.classList.add("overlay-open");
}

function releaseLock() {
  if (typeof document === "undefined") return;
  document.body.classList.remove("overlay-open");
}

export function lockBodyScroll() {
  lockCount += 1;
  if (lockCount === 1) applyLock();
}

export function unlockBodyScroll() {
  if (lockCount > 0) lockCount -= 1;
  if (lockCount === 0) releaseLock();
}
