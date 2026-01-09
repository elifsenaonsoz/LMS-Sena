export async function getApiErrorMessage(err, fallback = "Something went wrong") {
  if (!err) return fallback;
  const status = err?.response?.status;
  const data = err?.response?.data;
  let message = null;

  if (data instanceof Blob) {
    try {
      const text = await data.text();
      try {
        const parsed = JSON.parse(text);
        message = parsed?.error || parsed?.message || text;
      } catch {
        message = text;
      }
    } catch {
      message = null;
    }
  } else if (typeof data === "string") {
    try {
      const parsed = JSON.parse(data);
      message = parsed?.error || parsed?.message || data;
    } catch {
      message = data;
    }
  } else if (data && typeof data === "object") {
    message = data.error || data.message || null;
  }

  if (!message && err?.message) message = err.message;
  if (!message) message = fallback;

  return status ? `Status ${status}: ${message}` : message;
}
