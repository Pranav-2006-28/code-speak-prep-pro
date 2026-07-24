import multer from "multer";
import { CloudinaryStorage } from "multer-storage-cloudinary";
import { cloudinary } from "../config/cloudinary";

// Resume storage (PDF → raw resource type)
const resumeStorage = new CloudinaryStorage({
  cloudinary: cloudinary.v2,
  params: {
    folder: "interviewverse/resumes",
    resource_type: "raw",
    allowed_formats: ["pdf"],
  } as any,
});

// Audio storage (WebM → video resource type)
const audioStorage = new CloudinaryStorage({
  cloudinary: cloudinary.v2,
  params: {
    folder: "interviewverse/audio",
    resource_type: "video",
  } as any,
});

// Profile photo storage
const photoStorage = new CloudinaryStorage({
  cloudinary: cloudinary.v2,
  params: {
    folder: "interviewverse/avatars",
    resource_type: "image",
    transformation: [{ width: 400, height: 400, crop: "fill" }],
  } as any,
});

export const uploadResume = multer({
  storage: resumeStorage,
  limits: { fileSize: 10 * 1024 * 1024 }, // 10MB
  fileFilter(_req, file, cb) {
    if (file.mimetype === "application/pdf") {
      cb(null, true);
    } else {
      cb(new Error("Only PDF files are allowed for resumes"));
    }
  },
});

export const uploadAudio = multer({
  storage: audioStorage,
  limits: { fileSize: 25 * 1024 * 1024 }, // 25MB
});

export const uploadPhoto = multer({
  storage: photoStorage,
  limits: { fileSize: 5 * 1024 * 1024 }, // 5MB
  fileFilter(_req, file, cb) {
    if (file.mimetype.startsWith("image/")) {
      cb(null, true);
    } else {
      cb(new Error("Only image files are allowed"));
    }
  },
});

// For PDF uploaded locally (for pdf-parse then Cloudinary manually)
export const uploadPdfMemory = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 10 * 1024 * 1024 },
  fileFilter(_req, file, cb) {
    if (file.mimetype === "application/pdf") {
      cb(null, true);
    } else {
      cb(new Error("Only PDF files are allowed"));
    }
  },
});
