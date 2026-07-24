import mongoose, { Schema, Document } from "mongoose";

export interface ISubmission extends Document {

  userId: string;
  problemId: string;
  language: "javascript" | "python" | "java" | "cpp";
  sourceCode: string;
  verdict: "accepted" | "wrong-answer" | "tle" | "runtime-error" | "compile-error";
  runtimeMs: number;
  memoryKb: number;
  testResults?: { passed: boolean; input: string; expected: string; actual: string; runtimeMs: number }[];
  createdAt: Date;
  updatedAt: Date;
}

const submissionSchema = new Schema<ISubmission>(
  {
    userId: { type: Schema.Types.ObjectId as any, ref: "User", required: true },
    problemId: { type: Schema.Types.ObjectId as any, ref: "Question", required: true },
    language: {
      type: String,
      enum: ["javascript", "python", "java", "cpp"],
      required: true,
    },
    sourceCode: { type: String, required: true },
    verdict: {
      type: String,
      enum: ["accepted", "wrong-answer", "tle", "runtime-error", "compile-error"],
      required: true,
    },
    runtimeMs: { type: Number, default: 0 },
    memoryKb: { type: Number, default: 0 },
    testResults: [
      {
        passed: Boolean,
        input: String,
        expected: String,
        actual: String,
        runtimeMs: Number,
      },
    ],
  },
  { timestamps: true }
);

submissionSchema.index({ userId: 1, problemId: 1 });
submissionSchema.index({ userId: 1, createdAt: -1 });

export const Submission = mongoose.model<ISubmission>("Submission", submissionSchema);
