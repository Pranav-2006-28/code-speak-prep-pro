import mongoose, { Schema, Document } from "mongoose";

export interface IUserProgress extends Document {
  userId: string;
  problemId: string;
  status: "solved" | "attempted";
  attempts: number;
  lastSubmissionId?: string;
  createdAt: Date;
  updatedAt: Date;
}

const userProgressSchema = new Schema<IUserProgress>(
  {
    userId: { type: Schema.Types.ObjectId as any, ref: "User", required: true },
    problemId: { type: Schema.Types.ObjectId as any, ref: "Question", required: true },
    status: { type: String, enum: ["solved", "attempted"], required: true },
    attempts: { type: Number, default: 1 },
    lastSubmissionId: { type: Schema.Types.ObjectId as any, ref: "Submission" },
  },
  { timestamps: true }
);

userProgressSchema.index({ userId: 1, problemId: 1 }, { unique: true });

export const UserProgress = mongoose.model<IUserProgress>("UserProgress", userProgressSchema);
