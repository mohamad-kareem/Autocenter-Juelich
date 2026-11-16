import mongoose from "mongoose";

/**
 * The "Ankauf-Gehirn" – one document with all knowledge the Ankauf-Check decides with:
 * settings, known weak points, cost words, demand rules and what was learned from own sales.
 */
const DealBrainSchema = new mongoose.Schema(
  {
    _id: { type: String, default: "main" },
    seedVersion: { type: Number, default: 0 },
    /** delivered knowledge already merged into this brain (lib/brainSeed.js KNOWLEDGE_VERSION) */
    knowledgeVersion: { type: Number, default: 0 },
    settings: { type: mongoose.Schema.Types.Mixed, default: {} },
    issues: { type: [mongoose.Schema.Types.Mixed], default: [] },
    costWords: { type: [mongoose.Schema.Types.Mixed], default: [] },
    demand: { type: mongoose.Schema.Types.Mixed, default: {} },
    /** statistics from own contracts, cars and purchases (see lib/brainServer.js) */
    learned: { type: mongoose.Schema.Types.Mixed, default: null },
    learnedAt: { type: Date, default: null },
    updatedBy: { type: String, default: "" },
  },
  { timestamps: true, minimize: false },
);

// a running dev server keeps the old model – recompile when the new field is missing
if (mongoose.models.DealBrain && !mongoose.models.DealBrain.schema.path("knowledgeVersion")) {
  mongoose.deleteModel("DealBrain");
}

export default mongoose.models.DealBrain || mongoose.model("DealBrain", DealBrainSchema);
