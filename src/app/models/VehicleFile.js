import mongoose from "mongoose";

/** Photo of the registration document (Fahrzeugschein), stored outside the vehicle document. */
const VehicleFileSchema = new mongoose.Schema(
  {
    vehicle: { type: mongoose.Schema.Types.ObjectId, ref: "Vehicle", required: true, index: true },
    kind: { type: String, default: "registration" },
    data: { type: Buffer, required: true },
    contentType: { type: String, default: "image/webp" },
  },
  { timestamps: true },
);

export default mongoose.models.VehicleFile || mongoose.model("VehicleFile", VehicleFileSchema);
