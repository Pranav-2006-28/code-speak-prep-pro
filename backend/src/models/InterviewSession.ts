import mongoose, { Schema, Document } from "mongoose";

export interface IInterviewSession extends Document {

  userId: string;
  type: "hr" | "technical" | "gd";
  role?: string;
  questions: {
    question: string;
    answer: string;
    audioUrl?: string;
    score: number;
    feedback: string;
  }[];
  scores: {
    confidence: number;
    communication: number;
    grammar: number;
    vocabulary: number;
    professionalism: number;
    technical?: number;
  };
  overallScore: number;
  durationMinutes?: number;
  createdAt: Date;
  updatedAt: Date;
}

const interviewSessionSchema = new Schema<IInterviewSession>(
  {
    userId: { type: Schema.Types.ObjectId as any, ref: "User", required: true },
    type: { type: String, enum: ["hr", "technical", "gd"], required: true },
    role: { type: String },
    questions: [
      {
        question: String,
        answer: String,
        audioUrl: String,
        score: Number,
        feedback: String,
      },
    ],
    scores: {
      confidence: { type: Number, default: 0 },
      communication: { type: Number, default: 0 },
      grammar: { type: Number, default: 0 },
      vocabulary: { type: Number, default: 0 },
      professionalism: { type: Number, default: 0 },
      technical: { type: Number },
    },
    overallScore: { type: Number, default: 0 },
    durationMinutes: { type: Number, default: 0 },
  },
  { timestamps: true }
);

interviewSessionSchema.index({ userId: 1, createdAt: -1 });

export const InterviewSession = mongoose.model<IInterviewSession>(
  "InterviewSession",
  interviewSessionSchema
);
