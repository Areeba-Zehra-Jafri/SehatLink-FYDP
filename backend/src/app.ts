import express from "express";
import cors from "cors";
import helmet from "helmet";
import pool  from "./config/db";
import discoveryRoutes from "./routes/discovery.routes";
import authRoutes from "./routes/auth.routes";
import patientRoutes from "./routes/patient.routes";
import hospitalRoutes from "./routes/hospital.routes";

const app = express();

app.use(helmet());

app.use(cors({
  origin: [
    "http://localhost:3000",
    "http://localhost:5173",
    "http://localhost:3001"
  ]
}));

app.use(express.json());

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

app.use("/api/hospital", hospitalRoutes);

app.use("/api", patientRoutes);

export default app;