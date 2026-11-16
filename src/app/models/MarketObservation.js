import mongoose from "mongoose";

const MarketObservationSchema = new mongoose.Schema({
  _id: String,
  modelKey: { type: String, required: true },
  observedAt: { type: Date, required: true },
  listing: { type: mongoose.Schema.Types.Mixed, required: true },
});

MarketObservationSchema.index({ modelKey: 1, observedAt: -1 });
MarketObservationSchema.index({ observedAt: 1 }, { expireAfterSeconds: 180 * 86400 });

export default mongoose.models.MarketObservation || mongoose.model("MarketObservation", MarketObservationSchema);
