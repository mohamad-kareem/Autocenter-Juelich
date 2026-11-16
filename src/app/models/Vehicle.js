import mongoose from "mongoose";

const { Schema } = mongoose;

/** One sale of the car – the current one lives in `sale`, older ones in `saleHistory`. */
const SaleSchema = new Schema(
  {
    contractId: { type: Schema.Types.ObjectId, ref: "Contract", default: null },
    contractNumber: { type: String, default: "" },
    /** set when the car was sold with a private contract (TÜV-SÜD-Formular) */
    privateContractId: { type: Schema.Types.ObjectId, ref: "PrivateContract", default: null },
    customerId: { type: Schema.Types.ObjectId, ref: "Customer", default: null },
    buyerName: { type: String, default: "" },
    buyerPhone: { type: String, default: "" },
    buyerAddress: { type: String, default: "" },
    /** YYYY-MM-DD */
    soldAt: { type: String, default: "" },
    handedOverAt: { type: String, default: "" },
    warrantyUntil: { type: String, default: "" },
    /** key number the car had while it was waiting for pickup */
    keyNumber: { type: String, default: "" },
    manual: { type: Boolean, default: false },
    cancelledAt: { type: String, default: "" },
  },
  { _id: false },
);

const ClaimSchema = new Schema(
  {
    date: { type: String, default: "" },
    what: { type: String, default: "", maxlength: 300 },
    where: { type: String, default: "", maxlength: 160 },
    cost: { type: Number, default: 0 },
    createdBy: { type: String, default: "" },
  },
  { timestamps: { createdAt: true, updatedAt: false } },
);

/** Fahrzeugakte – the internal record of a car. The FIN connects it to contract, ad and customer. */
const VehicleSchema = new Schema(
  {
    vin: { type: String, default: "", trim: true },
    adId: { type: String, default: "", index: true },
    name: { type: String, default: "", trim: true, maxlength: 160 },
    internalNumber: { type: String, default: "", maxlength: 40 },
    firstRegistration: { type: String, default: "", maxlength: 20 },
    mileage: { type: Number, default: null },
    fuel: { type: String, default: "" },
    power: { type: String, default: "" },
    gearbox: { type: String, default: "" },
    price: { type: Number, default: null },

    keyNumber: { type: String, default: "", maxlength: 20 },
    keyCount: { type: Number, default: 2 },
    /** short note for the key board, e.g. "Zweitschlüssel im Tresor" */
    keyNote: { type: String, default: "", maxlength: 200 },
    /** colour of the key tag (like Autogalerie) */
    keyColor: { type: String, default: "#000000", maxlength: 7 },
    /** Anzahl Vorbesitzer (null = unbekannt) */
    owners: { type: Number, default: null },
    phase: { type: String, enum: ["werkstatt", "aufbereitung", "platz", "tuev", "verkauft"], default: "platz", index: true },
    tuevStatus: { type: String, enum: ["", "ok", "due", "failed"], default: "" },
    /** YYYY-MM */
    tuevUntil: { type: String, default: "" },
    tankEmpty: { type: Boolean, default: false },
    redPlate: { type: String, default: "", maxlength: 30 },
    inStockSince: { type: String, default: "" },
    notes: { type: String, default: "", maxlength: 2000 },
    hasRegistrationPhoto: { type: Boolean, default: false },

    /** Ankaufdatum (YYYY-MM-DD) – red plates may not be used before it */
    purchaseDate: { type: String, default: "" },
    /** marked for red plates ("Rotkennzeichen") */
    redPlateUse: { type: Boolean, default: false },
    /** red plates the car is entered on, with its number (1–20) in that plate's Rotbuch */
    redPlates: {
      type: [
        {
          plateId: { type: Schema.Types.ObjectId, ref: "RedPlate", required: true },
          nr: { type: Number, default: null },
          _id: false,
        },
      ],
      default: [],
    },

    sale: { type: SaleSchema, default: null },
    saleHistory: { type: [SaleSchema], default: [] },
    claims: { type: [ClaimSchema], default: [] },
  },
  { timestamps: true },
);

VehicleSchema.index({ vin: 1 }, { unique: true, partialFilterExpression: { vin: { $gt: "" } } });
VehicleSchema.index({ "sale.customerId": 1 });
VehicleSchema.index({ phase: 1, "sale.handedOverAt": 1 });

// A running dev server keeps the old model after a change – recompile when a new field is missing
if (mongoose.models.Vehicle && (!mongoose.models.Vehicle.schema.path("sale")?.schema?.path("privateContractId") || !mongoose.models.Vehicle.schema.path("keyColor"))) {
  mongoose.deleteModel("Vehicle");
}

export default mongoose.models.Vehicle || mongoose.model("Vehicle", VehicleSchema);
