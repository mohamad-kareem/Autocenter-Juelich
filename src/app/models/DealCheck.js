import mongoose from "mongoose";

/** One "Ankauf-Check": a listing analysed for buying (market data + calculation). */
const DealCheckSchema = new mongoose.Schema(
  {
    url: { type: String, default: "" },
    source: { type: String, default: "" },
    vehicle: { type: mongoose.Schema.Types.Mixed, default: {} },
    description: { type: String, default: "" },
    research: { type: mongoose.Schema.Types.Mixed, default: {} },
    comps: { type: [mongoose.Schema.Types.Mixed], default: [] },
    market: { type: mongoose.Schema.Types.Mixed, default: null },
    risks: { type: [mongoose.Schema.Types.Mixed], default: [] },
    extras: { type: [mongoose.Schema.Types.Mixed], default: [] },
    /** brain results: matching weak points, demand / standing time, own similar sales, parameters used */
    issues: { type: [mongoose.Schema.Types.Mixed], default: [] },
    demand: { type: mongoose.Schema.Types.Mixed, default: null },
    ownSales: { type: [mongoose.Schema.Types.Mixed], default: [] },
    params: { type: mongoose.Schema.Types.Mixed, default: null },
    /** driving time company → car ({ minutes, km }) – for the driver's cost */
    travel: { type: mongoose.Schema.Types.Mixed, default: null },
    /** realistic sale price the check predicted – compared later with the real sale (learning) */
    predictedSale: { type: Number, default: null },
    predictedSaleBase: { type: Number, default: null },
    brainVersion: { type: Number, default: 0 },
    /** what really happened: bought for … (and sold for …) – the brain learns from it */
    purchase: {
      type: new mongoose.Schema(
        {
          price: { type: Number, default: null },
          date: { type: String, default: "" },
          vin: { type: String, default: "" },
          by: { type: String, default: "" },
          soldPrice: { type: Number, default: null },
          soldDate: { type: String, default: "" },
        },
        { _id: false },
      ),
      default: null,
    },
    sources: { type: [mongoose.Schema.Types.Mixed], default: [] },
    /** own searches on AutoScout24 / Kleinanzeigen (links to the result lists) */
    searches: { type: [mongoose.Schema.Types.Mixed], default: [] },
    model: { type: String, default: "" },
    /** market research failed (quota, timeout …) – market value is entered by hand */
    aiError: { type: String, default: "" },
    // summary for the list
    verdict: { type: String, default: "" },
    profit: { type: Number, default: null },
    createdBy: { type: String, default: "" },
  },
  { timestamps: true },
);

DealCheckSchema.index({ createdAt: -1 });

export default mongoose.models.DealCheck || mongoose.model("DealCheck", DealCheckSchema);
