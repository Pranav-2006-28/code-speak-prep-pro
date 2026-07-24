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
  createdAt: Date;
  updatedAt: Date;
}

const userSchema = new Schema<IUser>(
  {
    name: { type: String, required: true, trim: true },
    email: { type: String, required: true, unique: true, lowercase: true, trim: true },
    passwordHash: { type: String },
    googleId: { type: String, unique: true, sparse: true },
    role: { type: String, enum: ["user", "admin"], default: "user" },
    profilePhoto: { type: String },
    college: { type: String },
    branch: { type: String },
    graduationYear: { type: Number },
    targetRole: { type: String },
    targetCompany: { type: String },
    targetCompanies: [{ type: String }],
    refreshTokenHash: { type: String },
    passwordResetToken: { type: String },
    passwordResetExpires: { type: Date },
  },
  {
    timestamps: true,
    toJSON: {
      transform(_, ret) {
        delete ret.passwordHash;
        delete ret.refreshTokenHash;
        delete ret.passwordResetToken;
        delete ret.passwordResetExpires;
        return ret;
      },
    },
  }
);

export const User = mongoose.model<IUser>("User", userSchema);
