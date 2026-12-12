import app from "./app";
import { testDatabaseConnection, pool } from "./config/db";

const PORT = Number(process.env.PORT || 5000);

async function startServer() {
  try {
    await testDatabaseConnection();

    app.listen(PORT, process.env.HOST || "127.0.0.1", () => {
      console.log(`SehatLink backend running on port ${PORT}`);
      console.log(`http://localhost:${PORT}`);
    });

  } catch (error) {
    console.error("Server startup failed:", error);
    await pool.end();
    process.exit(1);
  }
}

startServer();