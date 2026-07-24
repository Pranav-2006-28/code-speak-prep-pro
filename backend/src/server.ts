import "./config/env"; // validate env first
import { connectDB } from "./config/db";
import "./config/cloudinary"; // initialize Cloudinary
import app from "./app";
import { env } from "./config/env";

async function main() {
  await connectDB();
  app.listen(parseInt(env.PORT), () => {
    console.log(`🚀 InterviewVerse API running on http://localhost:${env.PORT}`);
    console.log(`📊 Environment: ${env.NODE_ENV}`);
    console.log(`🔗 Health check: http://localhost:${env.PORT}/health`);
  });
}

main().catch((err) => {
  console.error("Failed to start server:", err);
  process.exit(1);
});
