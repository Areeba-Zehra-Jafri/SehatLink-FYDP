import express from "express";
import cors from "cors";
import helmet from "helmet";
import pool  from "./config/db";
import discoveryRoutes from "./routes/discovery.routes";
import authRoutes from "./routes/auth.routes";
import patientRoutes from "./routes/patient.routes";
import hospitalRoutes from "./routes/hospital.routes";
import hospitalRegistrationRoutes from "./routes/hospital-registration.routes";
import systemAdminRoutes from "./routes/system-admin.routes";
import vaultRoutes from "./routes/vault.routes";

const app = express();

app.use(helmet());

const parseOrigins = (value: string | undefined, fallback: string[]) =>
  (value || fallback.join(",")).split(",").map(origin => origin.trim()).filter(Boolean);
const patientOrigins = parseOrigins(process.env.PATIENT_WEB_ORIGINS, ["http://localhost:3000", "http://localhost:5173", "http://127.0.0.1:3000", "http://127.0.0.1:5173"]);
const hospitalOrigins = parseOrigins(process.env.HOSPITAL_WEB_ORIGINS, ["http://localhost:3001", "http://localhost:5174", "http://127.0.0.1:3001", "http://127.0.0.1:5174"]);
const allowedOrigins = new Set([
  ...parseOrigins(process.env.WEB_ORIGINS, []),
  ...patientOrigins,
  ...hospitalOrigins,
]);
app.use(cors({
  origin(origin, callback) {
    if (!origin || allowedOrigins.has(origin)) return callback(null, true);
    return callback(new Error("Origin not allowed"));
  },
  credentials: true
}));

app.use(express.json({ limit: "1mb" }));
app.use((req, _res, next) => {
  const cookies: Record<string, string> = {};
  for (const part of (req.headers.cookie || "").split(";")) {
    const split = part.trim().indexOf("=");
    if (split > 0) {
      const key = part.trim().slice(0, split);
      try { cookies[key] = decodeURIComponent(part.trim().slice(split + 1)); } catch { /* Ignore malformed cookie values. */ }
    }
  }
  req.cookies = cookies;
  next();
});

app.get("/", (req, res) => {
  res.json({
    message: "Welcome to SehatLink API",
    status: "running"
  });
});

app.get("/api/health", async (req, res) => {
  try {
    await pool.query("SELECT 1");

    res.json({
      status: "healthy",
      database: "connected"
    });

  } catch {
    res.status(503).json({
      status: "error",
      database: "disconnected"
    });
  }
});

app.use("/api", discoveryRoutes);

app.use("/api/auth", authRoutes);

app.use("/api/hospital-registration", hospitalRegistrationRoutes);
app.use("/api/system-admin/hospital-applications", systemAdminRoutes);
app.use("/api/hospital", hospitalRoutes);
app.use("/api/vault", vaultRoutes);

app.use("/api", patientRoutes);

export default app;
