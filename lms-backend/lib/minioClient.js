const Minio = require("minio");

const normalizeEndpoint = () => {
  const raw = process.env.MINIO_ENDPOINT || "localhost";
  let endPoint = raw;
  let port = process.env.MINIO_PORT ? Number(process.env.MINIO_PORT) : undefined;
  let useSSL = process.env.MINIO_USE_SSL === "true";

  if (raw.startsWith("http://") || raw.startsWith("https://")) {
    const url = new URL(raw);
    endPoint = url.hostname;
    port = url.port ? Number(url.port) : url.protocol === "https:" ? 443 : 80;
    useSSL = url.protocol === "https:";
  } else if (raw.includes(":")) {
    const [host, portString] = raw.split(":");
    endPoint = host;
    if (portString) port = Number(portString);
  }

  if (!port || Number.isNaN(port)) port = 9000;
  return { endPoint, port, useSSL };
};

const { endPoint, port, useSSL } = normalizeEndpoint();
const minioClient = new Minio.Client({
  endPoint,
  port,
  useSSL,
  accessKey: process.env.MINIO_ACCESS_KEY || "",
  secretKey: process.env.MINIO_SECRET_KEY || "",
});

const bucketName = process.env.MINIO_BUCKET || "lms-files";

const ensureBucket = async () => {
  const exists = await minioClient.bucketExists(bucketName);
  if (!exists) {
    await minioClient.makeBucket(bucketName, "us-east-1");
  }
};

module.exports = { minioClient, bucketName, ensureBucket };
