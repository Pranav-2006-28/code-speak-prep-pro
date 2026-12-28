import mongoose, { Schema, Document } from "mongoose";

type DSATopic =
  | "arrays" | "strings" | "linked-lists" | "stacks" | "queues"
  | "trees" | "bst" | "heaps" | "hashmaps" | "recursion"
  | "backtracking" | "greedy" | "dp" | "graphs" | "tries" | "segment-trees";

export interface IQuestion extends Document {

  title: string;
  slug: string;
  description: string;
  difficulty: "easy" | "medium" | "hard";
  topic: DSATopic;
  pattern?: string;
  companyTags: string[];
  constraints: string[];
  examples: { input: string; output: string; explanation?: string }[];
  testCases: { input: string; expectedOutput: string; hidden?: boolean }[];
  starterCode: Map<string, string>;
  solution?: Map<string, string>;
  hints: string[];
  expectedConcepts: string[];
  source: "seed" | "pdf" | "ai" | "manual";
  createdBy?: string;
  createdAt: Date;
  updatedAt: Date;
}

const questionSchema = new Schema<IQuestion>(
  {
    title: { type: String, required: true },
    slug: { type: String, required: true, unique: true },
    description: { type: String, required: true },
    difficulty: { type: String, enum: ["easy", "medium", "hard"], required: true },
    topic: {
      type: String,
      enum: [
        "arrays", "strings", "linked-lists", "stacks", "queues",
        "trees", "bst", "heaps", "hashmaps", "recursion",
        "backtracking", "greedy", "dp", "graphs", "tries", "segment-trees",
      ],
      required: true,
    },
    pattern: { type: String },
    companyTags: [{ type: String }],
    constraints: [{ type: String }],
    examples: [
      {
        input: String,
        output: String,
        explanation: String,
      },
    ],
    testCases: [
      {
        input: { type: String, required: true },
        expectedOutput: { type: String, required: true },
        hidden: { type: Boolean, default: false },
      },
    ],
    starterCode: { type: Map, of: String },
    solution: { type: Map, of: String },
    hints: [{ type: String }],
    expectedConcepts: [{ type: String }],
    source: { type: String, enum: ["seed", "pdf", "ai", "manual"], default: "manual" },
    createdBy: { type: Schema.Types.ObjectId, ref: "User" },
  },
  { timestamps: true }
);

questionSchema.index({ topic: 1, difficulty: 1 });
questionSchema.index({ companyTags: 1 });
questionSchema.index({ title: "text" }); // Text index for similarity searches
questionSchema.index({ topic: 1, title: 1 }); // Fast lookups during AI dedup

export const Question = mongoose.model<IQuestion>("Question", questionSchema);
