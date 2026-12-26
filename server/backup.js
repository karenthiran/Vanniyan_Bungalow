import {
  emptyState,
  calculateElectricity,
  round,
  validMonth,
  validDate,
  shiftMonth,
  RuleError,
  roomName,
  roomLabel,
  roomNameKey,
} from "../shared/domain.js";
import { randomUUID } from "node:crypto";
const fail = (m) => {
  throw new RuleError(m);
};
const finite = (n) => typeof n === "number" && Number.isFinite(n) && n >= 0;
const cleanString = (v, max = 1000) => typeof v === "string" && v.length <= max;
const idsUnique = (arr) =>
  new Set(arr.map((x) => x.id)).size === arr.length &&
  arr.every(
    (x) => typeof x.id === "string" && x.id.length > 0 && x.id.length <= 100,
  );
const pairsUnique = (arr, key) => new Set(arr.map(key)).size === arr.length;
const monthEnd = (m) =>
  new Date(Date.parse(shiftMonth(m, 1) + "-01T00:00:00Z") - 86400000)
    .toISOString()
    .slice(0, 10);
const settingsCheck = (s) =>
  s &&
  cleanString(s.property, 120) &&
  !!s.property &&
  cleanString(s.address, 300) &&
  cleanString(s.phone, 60) &&
  finite(s.rate) &&
  finite(s.fixed) &&
  Number.isInteger(s.dueDay) &&
  s.dueDay >= 1 &&
  s.dueDay <= 28 &&
  [0, 1].includes(s.dueOffset) &&
  typeof s.rateConfigured === "boolean";
export function validateBackup(s) {
  if (
    !s ||
    s.schema !== 2 ||
    ![
      "rooms",
      "tenants",
      "rentals",
      "readings",
      "bills",
      "payments",
      "solar",
    ].every((k) => Array.isArray(s[k])) ||
    !settingsCheck(s.settings)
  )
    fail("Backup format or settings are invalid.");
  if (
    s.rooms.length !== 14 ||
    !Array.from({ length: 14 }, (_, i) => i + 1).every((n) =>
      s.rooms.some((r) => r.id === n),
    )
  )
    fail("Backup must contain rooms 1–14 exactly once.");
  for (const r of s.rooms)
    if (
      !["Standard", "Deluxe", "Family"].includes(r.type) ||
      !["Occupied", "Vacant", "Maintenance"].includes(r.status) ||
      !finite(r.defaultRent) ||
      !finite(r.initialReading) ||
      !cleanString(r.notes) ||
      (r.name !== undefined &&
        (!cleanString(r.name, 80) || /[\x00-\x1f\x7f]/.test(r.name)))
    )
      fail("Invalid room.");
  if (!pairsUnique(s.rooms, (r) => roomNameKey(roomLabel(s, r.id))))
    fail("Duplicate room names.");
  for (const key of [
    "tenants",
    "rentals",
    "readings",
    "bills",
    "payments",
    "solar",
  ])
    if (!idsUnique(s[key])) fail("Invalid/duplicate IDs in " + key + ".");
  const roomExists = (n) => s.rooms.some((r) => r.id === n),
    tenantExists = (id) => s.tenants.some((t) => t.id === id);
  for (const t of s.tenants)
    if (
      !cleanString(t.name, 120) ||
      !t.name.trim() ||
      !cleanString(t.phone, 60) ||
      !cleanString(t.email, 150) ||
      !cleanString(t.notes)
    )
      fail("Invalid tenant.");
  for (const r of s.rentals) {
    validDate(r.start);
    if (r.end) {
      validDate(r.end);
      if (r.end < r.start) fail("Invalid rental dates.");
    }
    if (
      !roomExists(r.roomId) ||
      !tenantExists(r.tenantId) ||
      !finite(r.rent) ||
      !finite(r.deposit) ||
      !cleanString(r.notes) ||
      typeof r.end !== "string"
    )
      fail("Invalid rental.");
  }
  if (
    !pairsUnique(
      s.rentals.filter((r) => !r.end),
      (x) => x.roomId,
    ) ||
    !pairsUnique(
      s.rentals.filter((r) => !r.end),
      (x) => x.tenantId,
    )
  )
    fail("Duplicate active rentals.");
  for (const r of s.rooms)
    if (
      (r.status === "Occupied") !==
      s.rentals.some((x) => x.roomId === r.id && !x.end)
    )
      fail("Room occupancy and rental records disagree.");
  for (const x of s.readings) {
    validMonth(x.month);
    validDate(x.date);
    if (
      !roomExists(x.roomId) ||
      ![x.previous, x.current, x.rate, x.fixed].every(finite) ||
      x.current < x.previous
    )
      fail("Invalid meter reading.");
  }
  if (!pairsUnique(s.readings, (r) => r.roomId + "-" + r.month))
    fail("Duplicate meter reading.");
  for (const b of s.bills) {
    validMonth(b.month);
    validDate(b.issued);
    validDate(b.due);
    if (
      !roomExists(b.roomId) ||
      !tenantExists(b.tenantId) ||
      !s.rentals.some(
        (r) =>
          r.id === b.rentalId &&
          r.roomId === b.roomId &&
          r.tenantId === b.tenantId,
      ) ||
      !cleanString(b.number, 100) ||
      !b.number ||
      !cleanString(b.tenant, 120) ||
      !cleanString(b.phone, 60) ||
      (b.roomName !== undefined &&
        (!cleanString(b.roomName, 80) || /[\x00-\x1f\x7f]/.test(b.roomName))) ||
      ![
        b.previous,
        b.current,
        b.units,
        b.rate,
        b.fixed,
        b.rent,
        b.electricity,
        b.total,
      ].every(finite) ||
      b.current < b.previous ||
      round(b.current - b.previous) !== b.units ||
      calculateElectricity(b.previous, b.current, b.rate, b.fixed) !==
        b.electricity ||
      round(b.rent + b.electricity) !== b.total
    )
      fail("Invalid bill totals or references.");
  }
  if (
    !pairsUnique(s.bills, (b) => b.number) ||
    !pairsUnique(s.bills, (b) => b.roomId + "-" + b.month)
  )
    fail("Duplicate bills.");
  for (const p of s.payments) {
    validDate(p.date);
    if (
      !s.bills.some((b) => b.id === p.billId) ||
      !finite(p.amount) ||
      p.amount <= 0 ||
      !["Cash", "Bank transfer", "Card", "Other"].includes(p.method) ||
      !cleanString(p.reference, 120) ||
      !cleanString(p.note)
    )
      fail("Invalid payment.");
  }
  for (const b of s.bills)
    if (
      round(
        s.payments
          .filter((p) => p.billId === b.id)
          .reduce((sum, p) => sum + p.amount, 0),
      ) > b.total
    )
      fail("Payments exceed invoice balance.");
  for (const x of s.solar) {
    validMonth(x.month);
    if (
      ![x.generated, x.exported, x.rate].every(finite) ||
      x.exported > x.generated ||
      !cleanString(x.notes)
    )
      fail("Invalid solar record.");
  }
  if (!pairsUnique(s.solar, (x) => x.month)) fail("Duplicate solar records.");
  return s;
}
// Previous version did not retain lease history. Reconstruct historical leases from
// invoice snapshots grouped by occupant. Preserve all invoice totals and payment IDs.
// Historical start/end dates are estimates based on invoice months, never legal agreement dates.
export function convertLegacy(old) {
  if (
    old?.schema !== 1 ||
    !old.settings ||
    !["rooms", "readings", "bills", "payments", "solar"].every((k) =>
      Array.isArray(old[k]),
    )
  )
    fail("Unrecognized version 1 backup.");
  const s = emptyState(),
    groups = new Map();
  s.settings = {
    ...s.settings,
    property: old.settings.property,
    address: old.settings.address || "",
    phone: old.settings.phone || "",
    rate: old.settings.rate,
    fixed: old.settings.fixed,
    dueDay: old.settings.dueDay,
    dueOffset: 0,
    rateConfigured: true,
  };
  s.rooms = old.rooms.map((r) => ({
    id: r.id,
    name: roomName(r.id),
    type: r.type,
    status: r.status,
    defaultRent: r.rent,
    initialReading: r.initialReading,
    notes: r.notes || "",
  }));
  s.readings = old.readings.map((r) => ({ ...r, id: randomUUID() }));
  s.payments = old.payments.map((p) => ({
    ...p,
    reference: p.reference || "",
    note: p.note || "",
  }));
  s.solar = old.solar.map((p) => ({
    ...p,
    id: p.id || randomUUID(),
    notes: p.notes || "",
  }));
  for (const r of old.rooms) {
    const invoices = old.bills
      .filter((b) => b.roomId === r.id)
      .sort((a, b) => a.month.localeCompare(b.month));
    let activeGroup = null;
    for (const b of invoices) {
      // Group only consecutive invoices for the same named occupant; gaps
      // and changed names get a distinct historical rental.
      if (
        !activeGroup ||
        activeGroup.name !== b.tenant ||
        shiftMonth(activeGroup.last, 1) !== b.month
      ) {
        const tenant = {
          id: randomUUID(),
          name: b.tenant,
          phone: b.phone || "",
          email: "",
          notes: "Migrated from previous invoice snapshot",
        };
        const rental = {
          id: randomUUID(),
          roomId: r.id,
          tenantId: tenant.id,
          start: b.month + "-01",
          end: monthEnd(b.month),
          rent: b.rent,
          deposit: 0,
          notes: "Estimated agreement dates from historical invoices",
        };
        s.tenants.push(tenant);
        s.rentals.push(rental);
        activeGroup = { name: b.tenant, last: b.month, tenant, rental };
      } else {
        activeGroup.last = b.month;
        activeGroup.rental.end = monthEnd(b.month);
        activeGroup.rental.rent = b.rent;
      }
      s.bills.push({
        ...b,
        tenantId: activeGroup.tenant.id,
        rentalId: activeGroup.rental.id,
        phone: b.phone || "",
      });
    }
    if (r.status === "Occupied") {
      const start = r.start;
      if (!start) fail("Missing move-in date for " + roomName(r.id));
      validDate(start);
      if (
        activeGroup &&
        activeGroup.name === r.tenant &&
        start <= monthEnd(activeGroup.last)
      ) {
        activeGroup.rental.start =
          start < activeGroup.rental.start ? start : activeGroup.rental.start;
        activeGroup.rental.end = "";
        activeGroup.rental.rent = r.rent;
        activeGroup.rental.deposit = r.deposit;
        activeGroup.rental.notes =
          "Migrated active agreement; verify move-in date";
        activeGroup.tenant.phone = r.phone || "";
      } else {
        const t = {
          id: randomUUID(),
          name: r.tenant,
          phone: r.phone || "",
          email: "",
          notes: "Imported current tenant",
        };
        s.tenants.push(t);
        s.rentals.push({
          id: randomUUID(),
          roomId: r.id,
          tenantId: t.id,
          start,
          end: "",
          rent: r.rent,
          deposit: r.deposit,
          notes: "Imported active rental",
        });
      }
    }
  }
  return validateBackup(s);
}
