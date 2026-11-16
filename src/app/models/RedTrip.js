import mongoose from "mongoose";

const { Schema } = mongoose;

/** One use of a red plate (Fahrtenbuch entry). */
const RedTripSchema = new Schema(
  {
    plateId: { type: Schema.Types.ObjectId, ref: "RedPlate", required: true, index: true },
    start: { type: Date, required: true, index: true },
    end: { type: Date, required: true },
    type: { type: String, default: "PKW" },
    /** car name as entered / picked ("BMW 320d …") */
    maker: { type: String, default: "", maxlength: 160 },
    vin: { type: String, default: "", maxlength: 17 },
    vehicleId: { type: Schema.Types.ObjectId, ref: "Vehicle", default: null },
    route: { type: String, default: "", maxlength: 200 },
    driver: { type: String, default: "", maxlength: 80 },
    /** the car's Rotbuch number on this plate when the trip was entered */
    rotbuchNr: { type: Number, default: null },
    marked: { type: Boolean, default: false },
    note: { type: String, default: "", maxlength: 1000 },
    createdBy: { type: String, default: "" },
  },
  { timestamps: true },
);

RedTripSchema.index({ plateId: 1, start: 1 });

export default mongoose.models.RedTrip || mongoose.model("RedTrip", RedTripSchema);
