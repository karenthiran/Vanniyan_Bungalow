// Pure business rules, shared by the React UI (display helpers) and Express API.
export const round = (n) =>
  Math.round((Number(n) + Number.EPSILON) * 100) / 100;
export const money = (n) =>
  "LKR " +
  Number(n || 0).toLocaleString("en-LK", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });
export const day = () =>
  new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Colombo",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(new Date());
export const currentMonth = () => day().slice(0, 7);
export const roomName = (n) => "Room " + String(n).padStart(2, "0");
// The immutable numeric ID remains the join key. Labels can change without
// moving rental, meter, invoice, or payment records to another room.
export const roomLabel = (s, n) =>
  s.rooms.find((r) => r.id === Number(n))?.name?.trim() || roomName(n);
export const roomNameKey = (value) =>
  value.normalize("NFKC").trim().replace(/\s+/g, " ").toLocaleLowerCase("en");
// Old invoices have no name snapshot and retain their original numeric label.
export const billRoomLabel = (b) => b.roomName?.trim() || roomName(b.roomId);

export const monthLabel = (m) =>
  new Date(m + "-01T12:00:00Z").toLocaleDateString("en-GB", {
    month: "long",
    year: "numeric",
    timeZone: "UTC",
  });
export const shortMonth = (m) =>
  new Date(m + "-01T12:00:00Z").toLocaleDateString("en-GB", {
    month: "short",
    timeZone: "UTC",
  });
export function shiftMonth(m, n) {
  const [y, mo] = m.split("-").map(Number);
  return new Date(Date.UTC(y, mo - 1 + n, 1)).toISOString().slice(0, 7);
}
export const total = (rows, k) =>
  round(rows.reduce((a, x) => a + Number(x[k] || 0), 0));
export const billPaid = (s, id) =>
  total(
    s.payments.filter((p) => p.billId === id),
    "amount",
  );
export const balance = (s, b) => round(b.total - billPaid(s, b.id));
export const billStatus = (s, b) =>
  balance(s, b) === 0
    ? "Paid"
    : b.due < day()
      ? "Overdue"
      : billPaid(s, b.id) > 0
        ? "Partial"
        : "Unpaid";
export const activeRental = (s, id) =>
  s.rentals.find((r) => r.roomId === id && !r.end);
export const getTenant = (s, id) => s.tenants.find((t) => t.id === id);
export const occupied = (s, id) => {
  const lease = activeRental(s, id);
  return lease ? getTenant(s, lease.tenantId) : null;
};
export const overlaps = (r, m) =>
  r.start < shiftMonth(m, 1) + "-01" && (!r.end || r.end >= m + "-01");
export function previousReading(s, roomId, m) {
  return (
    s.readings
      .filter((x) => x.roomId === roomId && x.month < m)
      .sort((a, b) => b.month.localeCompare(a.month))[0]?.current ??
    s.rooms.find((x) => x.id === roomId)?.initialReading ??
    0
  );
}
export function calculateElectricity(previous, current, rate, fixed = 0) {
  return round(round(current - previous) * rate + fixed);
}
export class RuleError extends Error {
  constructor(message, status = 400) {
    super(message);
    this.status = status;
  }
}
const fail = (m, status) => {
  throw new RuleError(m, status);
};
const id = () => globalThis.crypto.randomUUID();
const MEASURE_MAX = 1000000000;
export function text(v, label, max = 250, required = false) {
  if (typeof v !== "string" && v !== undefined && v !== null)
    fail(label + " must be text.");
  const s = String(v ?? "").trim();
  if (required && !s) fail(label + " is required.");
  if (s.length > max) fail(label + " exceeds " + max + " characters.");
  return s;
}
export function num(v, label, max = MEASURE_MAX, min = 0) {
  if (v === null || v === undefined || v === "" || typeof v === "boolean")
    fail(label + " is required.");
  const n = Number(v);
  if (!Number.isFinite(n) || n < min || n > max)
    fail(label + " must be between " + min + " and " + max + ".");
  return round(n);
}
export function validMonth(m) {
  if (typeof m !== "string" || !/^20\d\d-(0[1-9]|1[0-2])$/.test(m))
    fail("Invalid billing month.");
  return m;
}
export function validDate(d, label = "Date") {
  if (
    typeof d !== "string" ||
    !/^20\d\d-\d\d-\d\d$/.test(d) ||
    !Number.isFinite(Date.parse(d + "T00:00:00Z")) ||
    new Date(d + "T00:00:00Z").toISOString().slice(0, 10) !== d
  )
    fail(label + " is invalid.");
  return d;
}
const notFuture = (d, label) => {
  validDate(d, label);
  if (d > day()) fail(label + " cannot be in the future.");
  return d;
};
const enumValue = (v, options, label) => {
  if (!options.includes(v)) fail("Invalid " + label + ".");
  return v;
};
function findRoom(s, roomId) {
  const r = s.rooms.find((x) => x.id === Number(roomId));
  if (!r) fail("Room not found.", 404);
  return r;
}
function findBill(s, billId) {
  const b = s.bills.find((x) => x.id === billId);
  if (!b) fail("Invoice not found.", 404);
  return b;
}
export function emptyState() {
  return {
    schema: 2,
    rooms: Array.from({ length: 14 }, (_, i) => ({
      id: i + 1,
      name: roomName(i + 1),
      type: i < 8 ? "Standard" : i < 12 ? "Deluxe" : "Family",
      status: "Vacant",
      defaultRent: 0,
      initialReading: 0,
      notes: "",
    })),
    tenants: [],
    rentals: [],
    readings: [],
    bills: [],
    payments: [],
    solar: [],
    settings: {
      property: "Vanniyan Bungalow",
      address: "",
      phone: "",
      rate: 0,
      fixed: 0,
      dueDay: 10,
      dueOffset: 1,
      rateConfigured: false,
    },
  };
}
export const ROLE_ACTIONS = {
  admin: [
    "room.update",
    "tenant.assign",
    "rental.update",
    "rental.checkout",
    "reading.save",
    "bill.generate",
    "payment.record",
    "solar.save",
    "settings.save",
  ],
  staff: ["reading.save", "payment.record", "solar.save"],
};
export function assertAllowed(role, action) {
  if (!ROLE_ACTIONS[role]?.includes(action))
    fail("You do not have permission to perform this action.", 403);
}
export function previewBills(s, m) {
  validMonth(m);
  const available = [],
    skipped = [],
    existing = s.bills.filter((b) => b.month === m);
  for (const room of s.rooms) {
    const leases = s.rentals.filter(
      (r) => r.roomId === room.id && overlaps(r, m),
    );
    if (!leases.length) continue;
    if (existing.some((b) => b.roomId === room.id)) continue;
    if (leases.length !== 1) {
      skipped.push({
        roomId: room.id,
        reason: "Multiple rental periods in this month",
      });
      continue;
    }
    const lease = leases[0],
      tenant = getTenant(s, lease.tenantId),
      reading = s.readings.find((r) => r.roomId === room.id && r.month === m);
    if (!tenant) {
      skipped.push({ roomId: room.id, reason: "Tenant not found" });
      continue;
    }
    if (!reading) {
      skipped.push({ roomId: room.id, reason: "Missing meter reading" });
      continue;
    }
    const units = round(reading.current - reading.previous),
      electricity = calculateElectricity(
        reading.previous,
        reading.current,
        reading.rate,
        reading.fixed,
      );
    available.push({
      roomId: room.id,
      roomName: roomLabel(s, room.id),
      rentalId: lease.id,
      tenantId: tenant.id,
      tenant: tenant.name,
      phone: tenant.phone,
      rent: lease.rent,
      previous: reading.previous,
      current: reading.current,
      units,
      rate: reading.rate,
      fixed: reading.fixed,
      electricity,
      total: round(lease.rent + electricity),
    });
  }
  return { available, skipped, existing: existing.length };
}
export function applyCommand(original, action, input, role) {
  assertAllowed(role, action);
  const s = structuredClone(original);
  const p = input ?? {};
  let result = { message: "Saved." },
    entity = "";
  switch (action) {
    case "room.update": {
      const r = findRoom(s, p.roomId);
      const lease = activeRental(s, r.id);
      const beforeName = roomLabel(s, r.id);
      if (p.name !== undefined) {
        const name = text(p.name, "Room name", 80, true).replace(/\s+/g, " ");
        if (/[\x00-\x1f\x7f]/.test(name))
          fail("Room name contains invalid characters.");
        if (
          s.rooms.some(
            (other) =>
              other.id !== r.id &&
              roomNameKey(roomLabel(s, other.id)) === roomNameKey(name),
          )
        )
          fail("Another room already uses this name.");
        r.name = name;
      }
      r.type = enumValue(p.type, ["Standard", "Deluxe", "Family"], "room type");
      r.defaultRent = num(p.defaultRent, "Default rent");
      r.notes = text(p.notes, "Notes", 1000);
      if (lease) {
        if (p.status !== "Occupied")
          fail("Check out the current tenant before changing room status.");
        r.status = "Occupied";
      } else
        r.status = enumValue(
          p.status,
          ["Vacant", "Maintenance"],
          "room status",
        );
      if (!s.readings.some((x) => x.roomId === r.id)) {
        r.initialReading = num(p.initialReading, "Initial reading");
      } else if (
        p.initialReading !== undefined &&
        Number(p.initialReading) !== r.initialReading
      )
        fail("Initial reading is locked after meter history is recorded.");
      const afterName = roomLabel(s, r.id);
      entity =
        beforeName === afterName
          ? roomName(r.id) + " · " + afterName
          : roomName(r.id) + " · " + beforeName + " → " + afterName;
      result.message = afterName + " updated.";
      break;
    }
    case "tenant.assign": {
      const r = findRoom(s, p.roomId);
      if (r.status !== "Vacant" || activeRental(s, r.id))
        fail("Select a vacant room.");
      const start = notFuture(p.start, "Move-in date");
      // One room / one tenant invoice per billing month. Prevent ambiguous turnover billing.
      if (
        s.rentals.some(
          (x) =>
            x.roomId === r.id &&
            (!x.end || x.end.slice(0, 7) >= start.slice(0, 7)),
        )
      )
        fail(
          "A previous rental overlaps this billing month. Select a move-in month after the previous rental ended.",
        );
      let tenant = p.tenantId
        ? getTenant(s, text(p.tenantId, "Tenant ID", 80, true))
        : null;
      if (p.tenantId && !tenant) fail("Tenant not found.", 404);
      if (!tenant) {
        tenant = {
          id: id(),
          name: text(p.name, "Tenant name", 120, true),
          phone: text(p.phone, "Phone", 60),
          email: text(p.email, "Email", 150),
          notes: text(p.tenantNotes, "Notes", 1000),
        };
        s.tenants.push(tenant);
      }
      if (s.rentals.some((x) => x.tenantId === tenant.id && !x.end))
        fail("This tenant already has an active rental.");
      const lease = {
        id: id(),
        roomId: r.id,
        tenantId: tenant.id,
        start,
        end: "",
        rent: num(p.rent, "Monthly rent"),
        deposit: num(p.deposit, "Deposit"),
        notes: text(p.notes, "Agreement notes", 1000),
      };
      s.rentals.push(lease);
      r.status = "Occupied";
      entity = roomName(r.id) + " · " + roomLabel(s, r.id);
      result = {
        message: "Tenant assigned to " + entity + ".",
        rentalId: lease.id,
      };
      break;
    }
    case "rental.update": {
      const lease = s.rentals.find((x) => x.id === p.rentalId && !x.end);
      if (!lease) fail("Active rental not found.", 404);
      const t = getTenant(s, lease.tenantId);
      t.name = text(p.name, "Tenant name", 120, true);
      t.phone = text(p.phone, "Phone", 60);
      t.email = text(p.email, "Email", 150);
      t.notes = text(p.tenantNotes, "Tenant notes", 1000);
      lease.rent = num(p.rent, "Monthly rent");
      lease.deposit = num(p.deposit, "Deposit");
      lease.notes = text(p.notes, "Agreement notes", 1000);
      entity = roomName(lease.roomId) + " · " + roomLabel(s, lease.roomId);
      result.message =
        "Tenant and rental details updated. Issued bills remain unchanged.";
      break;
    }
    case "rental.checkout": {
      const lease = s.rentals.find((x) => x.id === p.rentalId && !x.end);
      if (!lease) fail("Active rental not found.", 404);
      const end = notFuture(p.end, "Checkout date");
      if (end < lease.start) fail("Checkout cannot precede move-in.");
      if (
        s.bills.some(
          (b) => b.rentalId === lease.id && b.month > end.slice(0, 7),
        )
      )
        fail("An issued invoice exists after the proposed checkout month.");
      lease.end = end;
      findRoom(s, lease.roomId).status = "Vacant";
      entity = roomName(lease.roomId) + " · " + roomLabel(s, lease.roomId);
      result.message =
        "Tenant checked out. Rental history and unpaid invoices are retained.";
      break;
    }
    case "reading.save": {
      const room = findRoom(s, p.roomId),
        m = validMonth(p.month);
      if (m > currentMonth())
        fail("Cannot record future-month meter readings.");
      if (!s.settings.rateConfigured)
        fail("Ask an administrator to configure the electricity tariff first.");
      if (s.bills.some((x) => x.roomId === room.id && x.month === m))
        fail("This reading is locked by an issued invoice.");
      const old = s.readings.find((x) => x.roomId === room.id && x.month === m);
      const prev = old?.previous ?? previousReading(s, room.id, m),
        current = num(p.current, "Current meter reading");
      if (current < prev)
        fail("Current reading cannot be lower than the previous reading.");
      if (
        s.readings.some((x) => x.roomId === room.id && x.month > m) &&
        (!old || old.current !== current)
      )
        fail(
          "Later meter readings exist. The meter value cannot be changed retroactively.",
        );
      const rate =
        role === "admin" && p.rate !== undefined
          ? num(p.rate, "Electricity rate")
          : (old?.rate ?? s.settings.rate);
      const fixed =
        role === "admin" && p.fixed !== undefined
          ? num(p.fixed, "Fixed charge")
          : (old?.fixed ?? s.settings.fixed);
      const readingDate = notFuture(p.date, "Reading date");
      if (readingDate.slice(0, 7) < m)
        fail("Reading date cannot be earlier than billing month.");
      const row = {
        id: old?.id ?? id(),
        roomId: room.id,
        month: m,
        previous: prev,
        current,
        rate,
        fixed,
        date: readingDate,
      };
      if (old) s.readings = s.readings.map((x) => (x.id === old.id ? row : x));
      else s.readings.push(row);
      entity = roomName(room.id) + " · " + roomLabel(s, room.id) + " / " + m;
      result.message = "Meter reading saved.";
      break;
    }
    case "bill.generate": {
      const m = validMonth(p.month);
      if (m > currentMonth()) fail("Cannot invoice a future month.");
      const preview = previewBills(s, m);
      if (!preview.available.length)
        fail(
          "No new invoices are ready. Record missing readings or choose another month.",
        );
      for (const b of preview.available) {
        s.bills.push({
          ...b,
          id: id(),
          number:
            "VB-" +
            m.replace("-", "") +
            "-" +
            String(b.roomId).padStart(2, "0"),
          month: m,
          issued: day(),
          due:
            shiftMonth(m, s.settings.dueOffset) +
            "-" +
            String(s.settings.dueDay).padStart(2, "0"),
        });
      }
      entity = m;
      result = {
        message: preview.available.length + " monthly invoice(s) generated.",
        generated: preview.available.length,
        skipped: preview.skipped,
      };
      break;
    }
    case "payment.record": {
      const b = findBill(s, text(p.billId, "Bill ID", 80, true)),
        amount = num(p.amount, "Payment amount", MEASURE_MAX, 0.01);
      if (amount > balance(s, b))
        fail("Payment exceeds the remaining balance.");
      const date = notFuture(p.date, "Payment date");
      if (date < b.issued)
        fail("Payment date cannot precede invoice issue date.");
      s.payments.push({
        id: id(),
        billId: b.id,
        amount,
        date,
        method: enumValue(
          p.method,
          ["Cash", "Bank transfer", "Card", "Other"],
          "payment method",
        ),
        reference: text(p.reference, "Reference", 120),
        note: text(p.note, "Notes", 1000),
      });
      entity = b.number;
      result.message = "Payment recorded.";
      break;
    }
    case "solar.save": {
      const m = validMonth(p.month);
      if (m > currentMonth()) fail("Cannot record future solar generation.");
      const generated = num(p.generated, "Generated energy"),
        exported = num(p.exported, "Exported energy");
      if (exported > generated)
        fail("Exported energy cannot exceed generated energy.");
      const old = s.solar.find((x) => x.month === m),
        row = {
          id: old?.id ?? id(),
          month: m,
          generated,
          exported,
          rate: num(p.rate, "Export rate"),
          notes: text(p.notes, "Notes", 1000),
        };
      if (old) s.solar = s.solar.map((x) => (x.id === old.id ? row : x));
      else s.solar.push(row);
      entity = m;
      result.message = "Solar record saved.";
      break;
    }
    case "settings.save": {
      const dueDay = Number(p.dueDay),
        dueOffset = Number(p.dueOffset);
      if (
        !Number.isInteger(dueDay) ||
        dueDay < 1 ||
        dueDay > 28 ||
        ![0, 1].includes(dueOffset)
      )
        fail("Choose a due day from 1–28 and the applicable billing month.");
      s.settings = {
        property: text(p.property, "Property name", 120, true),
        address: text(p.address, "Address", 300),
        phone: text(p.phone, "Phone", 60),
        rate: num(p.rate, "Electricity rate"),
        fixed: num(p.fixed, "Fixed charge"),
        dueDay,
        dueOffset,
        rateConfigured: true,
      };
      entity = "Billing defaults";
      result.message =
        "Settings saved. Existing readings and invoices are unchanged.";
      break;
    }
    default:
      fail("Unknown action.", 404);
  }
  return { state: s, result, entity };
}
