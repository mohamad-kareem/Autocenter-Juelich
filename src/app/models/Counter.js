import mongoose from "mongoose";

/** Contract number sequence – one document per company and year, e.g. "ac-2026". */
const CounterSchema = new mongoose.Schema({
  _id: { type: String, required: true },
  seq: { type: Number, default: 0 },
  /** numbers given back (cancelled / deleted contracts) – used first, smallest first */
  free: { type: [Number], default: [] },
});

export default mongoose.models.Counter || mongoose.model("Counter", CounterSchema);
