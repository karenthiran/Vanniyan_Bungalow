import mongoose from "mongoose";
const { Schema } = mongoose;
const str = (required = false) => ({
  type: String,
  required,
  default: required ? undefined : "",
});
const amount = (required = true) => ({ type: Number, required, min: 0 });
const id = { type: String, required: true };
const roomId = { type: Number, required: true, min: 1, max: 14 };
const define = (name, collection, fields, indexes = []) => {
  const schema = new Schema(
    { _id: { type: String, required: true }, ...fields },
    {
      collection,
      versionKey: false,
      id: false,
      strict: "throw",
      minimize: false,
    },
  );
  for (const [fields, options] of indexes) schema.index(fields, options);
  return mongoose.models[name] || mongoose.model(name, schema);
};
export const Room = define(
  "Room",
  "rooms",
  {
    id: roomId,
    name: { type: String, trim: true, maxLength: 80, default: "" },
    type: {
      type: String,
      enum: ["Standard", "Deluxe", "Family"],
      required: true,
    },
    status: {
      type: String,
      enum: ["Vacant", "Occupied", "Maintenance"],
      required: true,
    },
    defaultRent: amount(),
    initialReading: amount(),
    notes: str(),
  },
  [[{ id: 1 }, { unique: true }]],
);
export const Tenant = define("Tenant", "tenants", {
  id,
  name: str(true),
  phone: str(),
  email: str(),
  notes: str(),
});
export const Rental = define(
  "Rental",
  "rentals",
  {
    id,
    roomId,
    tenantId: id,
    start: str(true),
    end: str(),
    rent: amount(),
    deposit: amount(),
    notes: str(),
  },
  [
    [{ roomId: 1, start: 1 }, {}],
    [{ roomId: 1 }, { unique: true, partialFilterExpression: { end: "" } }],
    [{ tenantId: 1 }, { unique: true, partialFilterExpression: { end: "" } }],
  ],
);
export const Reading = define(
  "Reading",
  "meter_readings",
  {
    id,
    roomId,
    month: str(true),
    previous: amount(),
    current: amount(),
    rate: amount(),
    fixed: amount(),
    date: str(true),
  },
  [[{ roomId: 1, month: 1 }, { unique: true }]],
);
export const Bill = define(
  "Bill",
  "bills",
  {
    id,
    number: str(true),
    roomId,
    roomName: { type: String, trim: true, maxLength: 80, default: "" },
    rentalId: id,
    tenantId: id,
    tenant: str(true),
    phone: str(),
    month: str(true),
    rent: amount(),
    previous: amount(),
    current: amount(),
    units: amount(),
    rate: amount(),
    fixed: amount(),
    electricity: amount(),
    total: amount(),
    issued: str(true),
    due: str(true),
  },
  [
    [{ number: 1 }, { unique: true }],
    [{ roomId: 1, month: 1 }, { unique: true }],
    [{ month: 1 }, {}],
  ],
);
export const Payment = define(
  "Payment",
  "payments",
  {
    id,
    billId: id,
    amount: { type: Number, required: true, min: 0.01 },
    date: str(true),
    method: {
      type: String,
      enum: ["Cash", "Bank transfer", "Card", "Other"],
      required: true,
    },
    reference: str(),
    note: str(),
  },
  [
    [{ billId: 1 }, {}],
    [{ date: 1 }, {}],
  ],
);
export const Solar = define(
  "Solar",
  "solar_readings",
  {
    id,
    month: str(true),
    generated: amount(),
    exported: amount(),
    rate: amount(),
    notes: str(),
  },
  [[{ month: 1 }, { unique: true }]],
);
export const Settings = define("Settings", "settings", {
  property: str(true),
  address: str(),
  phone: str(),
  rate: amount(),
  fixed: amount(),
  dueDay: { type: Number, min: 1, max: 28, required: true },
  dueOffset: { type: Number, enum: [0, 1], required: true },
  rateConfigured: { type: Boolean, required: true },
});
export const Meta = define("Meta", "app_meta", {
  revision: { type: Number, min: 0, required: true },
});
export const User = define(
  "User",
  "users",
  {
    name: str(true),
    email: str(true),
    passwordHash: { type: String, required: true, select: false },
    role: { type: String, enum: ["admin", "staff"], required: true },
    active: { type: Boolean, required: true },
    sessionVersion: amount(),
    createdAt: { type: Date, required: true },
  },
  [[{ email: 1 }, { unique: true }]],
);
export const Audit = define(
  "Audit",
  "activity_logs",
  {
    actorId: str(true),
    actorName: str(true),
    action: str(true),
    entity: str(),
    timestamp: { type: Date, required: true },
  },
  [[{ timestamp: -1 }, {}]],
);
export const collectionModels = {
  rooms: Room,
  tenants: Tenant,
  rentals: Rental,
  readings: Reading,
  bills: Bill,
  payments: Payment,
  solar: Solar,
};
export const models = [
  ...Object.values(collectionModels),
  Settings,
  Meta,
  User,
  Audit,
];
