import cloudinary from "cloudinary";
import { env, isCloudinaryConfigured } from "./env";

if (isCloudinaryConfigured()) {
  cloudinary.v2.config({
    cloud_name: env.CLOUDINARY_CLOUD_NAME,
    api_key: env.CLOUDINARY_API_KEY,
    api_secret: env.CLOUDINARY_API_SECRET,
  });
} else {
  console.warn("⚠️  Cloudinary not fully configured — file uploads will be skipped or return 503.");
}

export { cloudinary, isCloudinaryConfigured };
