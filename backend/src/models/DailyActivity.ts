import mongoose, { Schema, Document } from "mongoose";

export interface IDailyActivity extends Document {
  userId: string;
  date: string; // "YYYY-MM-DD"
  submissions: number;
  solved: number;
  interviewMinutes: number;
  createdAt: Date;
  updatedAt: Date;
}

const dailyActivitySchema = new Schema<IDailyActivity>(
  {
    userId: { type: Schema.Types.ObjectId as any, ref: "User", required: true },
    date: { type: String, required: true },
    submissions: { type: Number, default: 0 },
    solved: { type: Number, default: 0 },
    interviewMinutes: { type: Number, default: 0 },
  },
  { timestamps: true }
);

dailyActivitySchema.index({ userId: 1, date: 1 }, { unique: true });

export const DailyActivity = mongoose.model<IDailyActivity>("DailyActivity", dailyActivitySchema);
