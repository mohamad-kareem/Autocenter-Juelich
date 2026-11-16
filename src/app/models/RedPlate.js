import mongoose from "mongoose";

/** A red number plate of the dealer (e.g. "DN-06123"). */
const RedPlateSchema = new mongoose.Schema(
  {
    number: { type: String, required: true, trim: true, uppercase: true, maxlength: 20 },
    sort: { type: Number, default: 0 },
  },
  { timestamps: true },
);

RedPlateSchema.index({ number: 1 }, { unique: true });

export default mongoose.models.RedPlate || mongoose.model("RedPlate", RedPlateSchema);
