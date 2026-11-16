import mongoose from "mongoose";

/** Buyer – recognised by phone or e-mail, so every person exists once. */
const CustomerSchema = new mongoose.Schema(
  {
    name: { type: String, required: true, trim: true, maxlength: 120 },
    street: { type: String, default: "", trim: true, maxlength: 120 },
    zip: { type: String, default: "", trim: true, maxlength: 10 },
    city: { type: String, default: "", trim: true, maxlength: 80 },
    phone: { type: String, default: "", trim: true, maxlength: 40 },
    phoneNorm: { type: String, default: "", index: true },
    email: { type: String, default: "", trim: true, lowercase: true, maxlength: 120, index: true },
    idNumber: { type: String, default: "", trim: true, maxlength: 40 },
    notes: { type: String, default: "", maxlength: 2000 },
    source: { type: String, enum: ["vertrag", "manuell"], default: "vertrag" },
    /** set when this record was merged into another one (it is then hidden) */
    mergedInto: { type: mongoose.Schema.Types.ObjectId, ref: "Customer", default: null, index: true },
    createdBy: { type: String, default: "" },
  },
  { timestamps: true },
);

CustomerSchema.index({ name: 1 });

export default mongoose.models.Customer || mongoose.model("Customer", CustomerSchema);
