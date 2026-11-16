import mongoose from "mongoose";

const { Schema } = mongoose;

const BuyerSchema = new Schema(
  {
    name: { type: String, default: "" },
    street: { type: String, default: "" },
    zip: { type: String, default: "" },
    city: { type: String, default: "" },
    phone: { type: String, default: "" },
    email: { type: String, default: "" },
    idNumber: { type: String, default: "" },
  },
  { _id: false },
);

const CarSchema = new Schema(
  {
    name: { type: String, default: "" },
    vin: { type: String, default: "" },
    firstRegistration: { type: String, default: "" },
    mileage: { type: Number, default: null },
    fuel: { type: String, default: "" },
    power: { type: String, default: "" },
    gearbox: { type: String, default: "" },
    internalNumber: { type: String, default: "" },
    adId: { type: String, default: "" },
  },
  { _id: false },
);

const LogSchema = new Schema(
  {
    at: { type: Date, default: Date.now },
    by: { type: String, default: "" },
    action: { type: String, default: "" },
    changes: { type: [{ field: String, from: String, to: String, _id: false }], default: [] },
  },
  { _id: false },
);

/** Kaufvertrag. Never deleted – a given number stays forever. */
const ContractSchema = new Schema(
  {
    company: { type: String, default: "ac" },
    /** 26-114 – assigned on save, empty for drafts */
    number: { type: String, default: "" },
    /** number this contract had before it was given back (cancelled with "Nummer wieder vergeben") */
    formerNumber: { type: String, default: "" },
    year: { type: Number, default: null },
    seq: { type: Number, default: null },
    status: { type: String, enum: ["draft", "active", "cancelled"], default: "draft", index: true },
    /** moved to the Archiv by hand (contracts of past years are in the Archiv anyway) */
    archived: { type: Boolean, default: false, index: true },
    archivedAt: { type: Date, default: null },
    archivedBy: { type: String, default: "" },

    /** YYYY-MM-DD */
    date: { type: String, required: true },
    buyer: { type: BuyerSchema, default: () => ({}) },
    customerId: { type: Schema.Types.ObjectId, ref: "Customer", default: null, index: true },
    vehicle: { type: CarSchema, default: () => ({}) },
    vehicleId: { type: Schema.Types.ObjectId, ref: "Vehicle", default: null, index: true },

    warranty: { type: String, enum: ["12m", "none"], default: "12m" },
    agreements: { type: [String], default: [] },
    otherInfo: { type: String, default: "" },

    handover: {
      brief: { type: Boolean, default: true },
      schein: { type: Boolean, default: true },
      tuevUntil: { type: String, default: "" },
      keyCount: { type: Number, default: 2 },
      sendLater: { type: Boolean, default: false },
    },

    total: { type: Number, default: 0 },
    deposit: { type: Number, default: 0 },
    paymentMethod: { type: String, enum: ["cash", "transfer", "financing"], default: "cash" },

    paid: { type: Boolean, default: false },
    paidAt: { type: String, default: "" },


    cancelledAt: { type: Date, default: null },
    cancelledBy: { type: String, default: "" },
    cancelReason: { type: String, default: "" },

    createdBy: { type: String, default: "" },
    createdById: { type: String, default: "" },
    log: { type: [LogSchema], default: [] },
  },
  { timestamps: true },
);

ContractSchema.index({ number: 1 }, { unique: true, partialFilterExpression: { number: { $gt: "" } } });
ContractSchema.index({ company: 1, year: 1, seq: 1 }, { unique: true, partialFilterExpression: { seq: { $gt: 0 } } });
ContractSchema.index({ year: 1, date: -1 });
ContractSchema.index({ "vehicle.vin": 1 });

export default mongoose.models.Contract || mongoose.model("Contract", ContractSchema);
