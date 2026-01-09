export default function ErrorBanner({ message }) {
  if (!message) return null;
  const text =
    typeof message === "string" ? message : JSON.stringify(message, null, 2);
  return (
    <div className="error-banner">
      <strong>Error:</strong> <span>{text}</span>
    </div>
  );
}
