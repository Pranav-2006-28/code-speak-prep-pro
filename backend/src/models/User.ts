import mongoose, { Schema, Document } from "mongoose";

export interface IUser extends Document {

  name: string;
  email: string;
  passwordHash?: string;
  googleId?: string;
  role: "user" | "admin";
  profilePhoto?: string;
  college?: string;
  branch?: string;
  graduationYear?: number;
  targetRole?: string;
  targetCompany?: string;
  targetCompanies?: string[];
  refreshTokenHash?: string;
  passwordResetToken?: string;
  passwordResetExpires?: Date;
  failedLoginAttempts: number;
  lockedUntil?: Date;
  lastLogin?: Date;
  createdAt: Date;
  updatedAt: Date;
}

const userSchema = new Schema<IUser>(
  {
    name: { type: String, required: true, trim: true, maxlength: 100 },
    email: { type: String, required: true, unique: true, lowercase: true, trim: true, maxlength: 255 },
    passwordHash: { type: String, select: false },
    googleId: { type: String, unique: true, sparse: true },
    role: { type: String, enum: ["user", "admin"], default: "user" },
    profilePhoto: { type: String },
    college: { type: String, trim: true, maxlength: 200 },
    branch: { type: String, trim: true, maxlength: 100 },
    graduationYear: { type: Number, min: 2000, max: 2040 },
    targetRole: { type: String, trim: true, maxlength: 100 },
    targetCompany: { type: String, trim: true, maxlength: 100 },
    targetCompanies: [{ type: String, maxlength: 100 }],
    refreshTokenHash: { type: String, select: false },
    passwordResetToken: { type: String, select: false },
    passwordResetExpires: { type: Date, select: false },
    failedLoginAttempts: { type: Number, default: 0, select: false },
    lockedUntil: { type: Date, select: false },
    lastLogin: { type: Date },
  },
  {
    timestamps: true,
    toJSON: {
      transform(_, ret: any) {
        delete ret.passwordHash;
        delete ret.refreshTokenHash;
        delete ret.passwordResetToken;
        delete ret.passwordResetExpires;
        delete ret.failedLoginAttempts;
        delete ret.lockedUntil;
        delete ret.__v;
        return ret;
      },
    },
  }
);

export const User = mongoose.model<IUser>("User", userSchema);

