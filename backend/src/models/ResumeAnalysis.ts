import mongoose, { Schema, Document } from "mongoose";

export interface IResumeAnalysis extends Document {

  userId: string;
  fileName: string;
  cloudinaryUrl?: string;
  atsScore: number;
  formattingScore: number;
  keywordScore: number;
  projectScore: number;
  experienceScore: number;
  missingKeywords: string[];
  suggestions: string[];
  aiRewrites?: { original: string; improved: string }[];
  createdAt: Date;
  updatedAt: Date;
}

const resumeAnalysisSchema = new Schema<IResumeAnalysis>(
  {
    userId: { type: Schema.Types.ObjectId as any, ref: "User", required: true },
    fileName: { type: String, required: true },
    cloudinaryUrl: { type: String },
    atsScore: { type: Number, default: 0 },
    formattingScore: { type: Number, default: 0 },
    keywordScore: { type: Number, default: 0 },
    projectScore: { type: Number, default: 0 },
    experienceScore: { type: Number, default: 0 },
    missingKeywords: [{ type: String }],
    suggestions: [{ type: String }],
    aiRewrites: [
      {
        original: String,
        improved: String,
      },
    ],
  },
  { timestamps: true }
);

resumeAnalysisSchema.index({ userId: 1, createdAt: -1 });

export const ResumeAnalysis = mongoose.model<IResumeAnalysis>("ResumeAnalysis", resumeAnalysisSchema);
