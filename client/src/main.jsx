import React, { useState, useEffect, useRef, useCallback } from "react";
import { createRoot } from "react-dom/client";
import { flushSync } from "react-dom";
import {
  LayoutDashboard,
  BedDouble,
  Users,
  Zap,
  ReceiptText,
  Wallet,
  ChartNoAxesCombined,
  Sun,
  Settings as SettingsIcon,
  ShieldCheck,
  ScrollText,
  CalendarDays,
  Plus,
  Search,
  Download,
  Check,
  Clock,
  Printer,
  Pencil,
  Info,
  Menu,
  X,
  LogOut,
  RefreshCw,
  LockKeyhole,
  ArrowLeft,
  ChevronRight,
  Database,
  Share2,
} from "lucide-react";
import {
  money,
  round,
  day,
  currentMonth,
  monthLabel,
  shortMonth,
  shiftMonth,
  roomName,
  roomLabel,
  billRoomLabel,
  total,
  billPaid,
  balance,
  billStatus,
  activeRental,
  getTenant,
  occupied,
  previousReading,
  previewBills,
  calculateElectricity,
  overlaps,
} from "../../shared/domain.js";
import { api, commandRoute, csv, download } from "./api.js";
import { createInvoicePdf, shareOrDownloadPdf } from "./invoice-pdf.js";
import "./styles.css";

const NAV = [
  ["dashboard", "Dashboard", LayoutDashboard],
  ["rooms", "Rooms", BedDouble],
  ["tenants", "Tenants", Users],
  ["meter", "Meter Readings", Zap],
  ["bill", "Monthly Bills", ReceiptText],
  ["payments", "Payments", Wallet],
  ["report", "Reports", ChartNoAxesCombined],
  ["solar", "Solar Plant", Sun],
  ["settings", "Settings", SettingsIcon, true],
  ["users", "Staff Accounts", ShieldCheck, true],
  ["audit", "Activity Log", ScrollText, true],
];
const iconMap = {
  rooms: BedDouble,
  meter: Zap,
  bill: ReceiptText,
  wallet: Wallet,
  clock: Clock,
  check: Check,
  payments: Wallet,
  solar: Sun,
  users: Users,
  report: ChartNoAxesCombined,
};
const Button = ({
  children,
  icon: Icon,
  kind = "",
  small = false,
  ...props
}) => (
  <button
    type="button"
    className={"btn " + kind + (small ? " small" : "")}
    {...props}
  >
    {Icon && <Icon size={17} />} {children}
  </button>
);
function Field({ label, name, type = "text", value, options, help, ...props }) {
  const id = "field-" + name;
  return (
    <div className="field">
      <label htmlFor={id}>{label}</label>
      {options ? (
        <select name={name} id={id} defaultValue={value ?? ""} {...props}>
          {options.map((o) =>
            typeof o === "string" ? (
              <option key={o} value={o}>
                {o}
              </option>
            ) : (
              <option key={o.value} value={o.value}>
                {o.label}
              </option>
            ),
          )}
        </select>
      ) : (
        <input
          name={name}
          id={id}
          type={type}
          defaultValue={value ?? ""}
          {...props}
        />
      )}
      {help && <small>{help}</small>}
    </div>
  );
}
const numField = (label, name, value = 0, extra = {}) => (
  <Field
    key={name}
    label={label}
    name={name}
    type="number"
    value={value}
    min="0"
    step="0.01"
    required
    {...extra}
  />
);
function Status({ value }) {
  const color =
    {
      Occupied: "green",
      Vacant: "gray",
      Maintenance: "gold",
      Paid: "green",
      Unpaid: "gold",
      Partial: "blue",
      Overdue: "red",
      Recorded: "green",
      Missing: "gold",
      Active: "green",
      Closed: "gray",
      Disabled: "red",
      Admin: "blue",
      Staff: "gray",
    }[value] || "gray";
  return (
    <span className={"status " + color}>
      <i className="dot" />
      {value}
    </span>
  );
}
function Stat({ label, value, sub, icon, color = "" }) {
  const I = iconMap[icon] || Info;
  return (
    <div className="stat">
      <div className="stat-top">
        <span>{label}</span>
        <span className={"stat-icon " + color}>
          <I size={19} />
        </span>
      </div>
      <div className="stat-value">{value}</div>
      <small>{sub}</small>
    </div>
  );
}
function Head({ title, sub, children }) {
  return (
    <div className="page-head">
      <div>
        <h1>{title}</h1>
        <p>{sub}</p>
      </div>
      <div className="head-actions">{children}</div>
    </div>
  );
}
function Panel({ title, sub, action, children, body = false }) {
  return (
    <section className="panel">
      {title && (
        <div className="panel-head">
          <div>
            <h2>{title}</h2>
            {sub && <p>{sub}</p>}
          </div>
          {action}
        </div>
      )}
      {body ? <div className="panel-body">{children}</div> : children}
    </section>
  );
}
function Table({ headers, rows, empty = "No records found." }) {
  return (
    <div className="table-wrap">
      <table className="data-table">
        <thead>
          <tr>
            {headers.map((h) => (
              <th key={h}>{h}</th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.length ? (
            rows.map((row) => (
              <tr key={row.key}>
                {row.cells.map((c, i) => (
                  <td key={i}>{c}</td>
                ))}
              </tr>
            ))
          ) : (
            <tr>
              <td colSpan={headers.length}>
                <div className="empty">
                  <strong>{empty}</strong>
                </div>
              </td>
            </tr>
          )}
        </tbody>
      </table>
    </div>
  );
}
function SearchBar({
  value,
  onChange,
  placeholder = "Search by room or tenant…",
}) {
  return (
    <label className="search">
      <Search size={17} />
      <input
        aria-label={placeholder}
        placeholder={placeholder}
        value={value}
        onChange={(e) => onChange(e.target.value)}
      />
    </label>
  );
}
function Filter({ value, onChange, options, label = "Filter status" }) {
  return (
    <select
      className="control"
      aria-label={label}
      value={value}
      onChange={(e) => onChange(e.target.value)}
    >
      {options.map((x) => (
        <option key={x} value={x}>
          {x}
        </option>
      ))}
    </select>
  );
}
function MonthPicker({ month, setMonth }) {
  return (
    <label className="month-field">
      <CalendarDays size={17} />
      <input
        aria-label="Billing month"
        type="month"
        value={month}
        onChange={(e) => setMonth(e.target.value || currentMonth())}
      />
    </label>
  );
}
function Summary({ rows, totalRow }) {
  return (
    <div className="summary-box">
      {rows.map(([label, value]) => (
        <div className="line" key={label}>
          <span>{label}</span>
          <b>{value}</b>
        </div>
      ))}
      {totalRow && (
        <div className="line total">
          <span>{totalRow[0]}</span>
          <b>{totalRow[1]}</b>
        </div>
      )}
    </div>
  );
}
function FormActions({ close, busy, label = "Save" }) {
  return (
    <div className="form-actions">
      {close && (
        <Button onClick={close} disabled={busy}>
          Cancel
        </Button>
      )}
      <button className="btn primary" type="submit" disabled={busy}>
        {busy ? "Saving…" : label}
      </button>
    </div>
  );
}
function Form({ children, onSubmit, close, busy, label }) {
  const [localError, setLocalError] = useState("");
  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        setLocalError("");
        const values = Object.fromEntries(new FormData(e.currentTarget));
        try {
          onSubmit(values);
        } catch (err) {
          setLocalError(err.message);
        }
      }}
    >
      {localError && (
        <p className="notice error-note" role="alert">
          {localError}
        </p>
      )}
      {children}
      <FormActions close={close} busy={busy} label={label} />
    </form>
  );
}
function Modal({ title, children, onClose, busy }) {
  const panel = useRef(null);
  useEffect(() => {
    const before = document.activeElement;
    const el = panel.current;
    el.focus();
    const handler = (e) => {
      if (e.key === "Escape" && !busy) {
        e.preventDefault();
        onClose();
      }
      if (e.key === "Tab") {
        const f = [
          ...el.querySelectorAll(
            "button:not([disabled]),input:not([disabled]),select:not([disabled]),textarea:not([disabled]),a[href]",
          ),
        ].filter((x) => x.offsetParent !== null);
        if (!f.length) return;
        if (
          e.shiftKey &&
          (document.activeElement === f[0] || document.activeElement === el)
        ) {
          e.preventDefault();
          f.at(-1).focus();
        } else if (!e.shiftKey && document.activeElement === f.at(-1)) {
          e.preventDefault();
          f[0].focus();
        }
      }
    };
    document.addEventListener("keydown", handler);
    document.body.style.overflow = "hidden";
    return () => {
      document.removeEventListener("keydown", handler);
      document.body.style.overflow = "";
      before?.focus?.();
    };
  }, [onClose, busy]);
  return (
    <div
      className="modal-backdrop"
      onClick={(e) => {
        if (e.target === e.currentTarget && !busy) onClose();
      }}
    >
      <section
        className="modal"
        tabIndex={-1}
        ref={panel}
        role="dialog"
        aria-modal="true"
        aria-labelledby="modal-title"
      >
        <div className="modal-head">
          <h2 id="modal-title">{title}</h2>
          <button
            className="icon-btn"
            type="button"
            aria-label="Close dialog"
            onClick={onClose}
            disabled={busy}
          >
            <X />
          </button>
        </div>
        <div id="modal-body">{children}</div>
      </section>
    </div>
  );
}
function Invoice({ state, bill }) {
  return (
    <article className="invoice">
      <div className="invoice-brand">
        <img src="/logo.png" alt="Vanniyan emblem" />
        <div>
          <h2>{state.settings.property}</h2>
          <p>{state.settings.address || "Monthly guest-home rental"}</p>
          <p>{state.settings.phone}</p>
        </div>
      </div>
      <h3>Monthly rental invoice</h3>
      <div className="invoice-meta">
        {[
          ["Invoice", bill.number],
          ["Billing month", monthLabel(bill.month)],
          ["Tenant / room", bill.tenant + " · " + billRoomLabel(bill)],
          ["Due date", bill.due],
          ["Issued on", bill.issued],
          ["Status", <Status value={billStatus(state, bill)} />],
        ].map(([label, value]) => (
          <div key={label}>
            <span>{label}</span>
            <b>{value}</b>
          </div>
        ))}
      </div>
      <Table
        headers={["Description", "Amount"]}
        rows={[
          { key: "rent", cells: ["Monthly room rent", money(bill.rent)] },
          {
            key: "electricity",
            cells: [
              `Electricity: ${bill.previous} → ${bill.current} kWh (${bill.units} units × ${money(bill.rate)})`,
              money(round(bill.electricity - bill.fixed)),
            ],
          },
          {
            key: "fixed",
            cells: ["Fixed electricity charge", money(bill.fixed)],
          },
        ]}
      />
      <Summary
        rows={[
          ["Total invoice", money(bill.total)],
          ["Payments received", money(billPaid(state, bill.id))],
        ]}
        totalRow={["Balance due", money(balance(state, bill))]}
      />
      <p className="invoice-footer">
        Thank you for staying at {state.settings.property}.
      </p>
      <p className="invoice-credit">
        Developed by <strong>Prime Technologies</strong>
      </p>
    </article>
  );
}
function Receipt({ state, payment }) {
  const b = state.bills.find((b) => b.id === payment.billId);
  return (
    <article className="invoice">
      <div className="invoice-brand">
        <img src="/logo.png" alt="Vanniyan emblem" />
        <div>
          <h2>{state.settings.property}</h2>
          <p>Payment receipt</p>
        </div>
      </div>
      <div className="invoice-meta">
        {[
          ["Invoice", b.number],
          ["Date", payment.date],
          ["Tenant", b.tenant],
          ["Room", billRoomLabel(b)],
          ["Method", payment.method],
          ["Reference", payment.reference || "—"],
        ].map(([label, value]) => (
          <div key={label}>
            <span>{label}</span>
            <b>{value}</b>
          </div>
        ))}
      </div>
      <Summary
        rows={[["Current invoice balance", money(balance(state, b))]]}
        totalRow={["Amount received", money(payment.amount)]}
      />
      <p className="invoice-footer">Receipt ID: {payment.id}</p>
    </article>
  );
}

function Login({ onLogin }) {
  const [error, setError] = useState(""),
    [busy, setBusy] = useState(false);
  async function submit(e) {
    e.preventDefault();
    setBusy(true);
    setError("");
    const f = Object.fromEntries(new FormData(e.currentTarget));
    try {
      const data = await api("/auth/login", "POST", f);
      onLogin(data.user);
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  }
  return (
    <div className="login-shell">
      <section className="login-brand">
        <div className="login-brand-inner">
          <img src="/logo.png" alt="Vanniyan Bungalow emblem" />
          <h1>Vanniyan Bungalow</h1>
          <p>Rooms Management System</p>
        </div>
      </section>
      <section className="login-side">
        <div className="login-card">
          <div className="login-mark">
            <LockKeyhole size={25} />
          </div>
          <h2>Welcome back</h2>
          <p>Sign in to manage your property.</p>
          {error && (
            <div className="notice error-note" role="alert">
              {error}
            </div>
          )}
          <form onSubmit={submit}>
            <Field
              name="email"
              label="Email address"
              type="email"
              autoComplete="username"
              required
              placeholder="name@example.com"
            />
            <Field
              name="password"
              label="Password"
              type="password"
              autoComplete="current-password"
              required
              placeholder="Enter password"
            />
            <button
              className="btn primary login-submit"
              type="submit"
              disabled={busy}
            >
              {busy ? "Signing in…" : "Sign in"}
            </button>
          </form>
          <p className="login-help">Administrator or staff account required.</p>
        </div>
      </section>
    </div>
  );
}

function Dashboard({ state, month, setMonth, go, open, admin }) {
  const bs = state.bills.filter((b) => b.month === month),
    collected = round(bs.reduce((a, b) => a + billPaid(state, b.id), 0)),
    billed = total(bs, "total"),
    remaining = round(billed - collected);
  const count = state.rooms.filter((r) => r.status === "Occupied").length,
    maint = state.rooms.filter((r) => r.status === "Maintenance").length,
    vac = 14 - count - maint,
    expected = state.rentals
      .filter((r) => overlaps(r, month))
      .map((r) => r.roomId),
    missing = expected.filter(
      (id) => !state.readings.some((x) => x.roomId === id && x.month === month),
    ).length;
  const history = Array.from({ length: 6 }, (_, i) => {
      const m = shiftMonth(month, i - 5),
        b = state.bills.filter((x) => x.month === m);
      return {
        m,
        billed: total(b, "total"),
        paid: round(b.reduce((a, x) => a + billPaid(state, x.id), 0)),
      };
    }),
    max = Math.max(1, ...history.map((x) => x.billed));
  const recent = [...state.payments]
    .sort((a, b) => b.date.localeCompare(a.date))
    .slice(0, 5);
  return (
    <>
      <Head
        title="Dashboard"
        sub="Your room rentals, energy use and monthly collections."
      >
        <MonthPicker month={month} setMonth={setMonth} />
        {admin && (
          <Button
            kind="primary"
            icon={Plus}
            onClick={() => open({ type: "generate" })}
          >
            Generate monthly bills
          </Button>
        )}
      </Head>
      <div className="stats">
        <Stat
          label="Occupied rooms"
          value={count + " / 14"}
          sub={vac + " vacant · " + maint + " maintenance"}
          icon="rooms"
        />
        <Stat
          label="Total billed"
          value={money(billed)}
          sub={monthLabel(month)}
          icon="bill"
          color="gold"
        />
        <Stat
          label="Collected"
          value={money(collected)}
          sub={
            billed
              ? Math.round((collected / billed) * 100) + "% of monthly bills"
              : "No bills yet"
          }
          icon="wallet"
          color="green"
        />
        <Stat
          label="Outstanding"
          value={money(remaining)}
          sub={
            bs.filter((b) => balance(state, b) > 0).length +
            " bills with balance"
          }
          icon="clock"
          color="blue"
        />
      </div>
      <div className="dashboard-grid">
        <Panel
          title="Revenue overview"
          sub="Monthly billed amounts and collections"
          action={
            <div className="legend">
              <span>
                <i />
                Billed
              </span>
              <span>
                <i className="alt" />
                Paid
              </span>
            </div>
          }
          body
        >
          <div className="bar-chart">
            {history.map((x) => (
              <div
                className="bar-group"
                key={x.m}
                title={
                  monthLabel(x.m) +
                  ": " +
                  money(x.billed) +
                  " billed / " +
                  money(x.paid) +
                  " paid"
                }
              >
                <div
                  className="bar"
                  style={{ height: (x.billed / max) * 100 + "%" }}
                />
                <div
                  className="bar alt"
                  style={{ height: (x.paid / max) * 100 + "%" }}
                />
              </div>
            ))}
          </div>
          <div className="bar-labels">
            {history.map((x) => (
              <span key={x.m}>{shortMonth(x.m)}</span>
            ))}
          </div>
        </Panel>
        <Panel
          title="Room occupancy"
          sub="Current property status"
          action={
            <button className="view-link" onClick={() => go("rooms")}>
              View rooms
            </button>
          }
          body
        >
          <div className="donut-wrap">
            <div
              className="donut"
              style={{
                background: `conic-gradient(#8e2429 0 ${(count / 14) * 100}%,#d8ba89 ${(count / 14) * 100}% ${((count + vac) / 14) * 100}%,#b9b3ac ${((count + vac) / 14) * 100}% 100%)`,
              }}
            >
              <div className="donut-hole">
                <strong>{Math.round((count / 14) * 100)}%</strong>
                <span>Occupied</span>
              </div>
            </div>
            <div className="occ-legend">
              {[
                ["Occupied", count, "#8e2429"],
                ["Vacant", vac, "#d8ba89"],
                ["Maintenance", maint, "#b9b3ac"],
              ].map(([label, n, color]) => (
                <div className="occ-row" key={label}>
                  <span>
                    <i className="dot" style={{ background: color }} />
                    {label}
                  </span>
                  <b>{n}</b>
                </div>
              ))}
            </div>
          </div>
          <div className="progress">
            <div
              style={{
                width:
                  ((expected.length - missing) / Math.max(1, expected.length)) *
                    100 +
                  "%",
              }}
            />
          </div>
          <div className="occ-row">
            <span>Meter readings for rental rooms</span>
            <b>
              {expected.length - missing} / {expected.length}
            </b>
          </div>
          {missing > 0 && (
            <button className="view-link" onClick={() => go("meter")}>
              {missing} readings pending
            </button>
          )}
        </Panel>
      </div>
      <div className="section-title">
        <div>
          <h2>Room overview</h2>
          <p>Occupancy across all 14 guest rooms</p>
        </div>
        <button className="view-link" onClick={() => go("rooms")}>
          Manage rooms
        </button>
      </div>
      <div className="room-mini-grid">
        {state.rooms.map((r) => (
          <button className="room-mini" key={r.id} onClick={() => go("rooms")}>
            <span className="room-name">
              <span className="room-label" title={roomLabel(state, r.id)}>
                {roomLabel(state, r.id)}
              </span>
              <i
                className="dot"
                style={{
                  background: {
                    Occupied: "#33835c",
                    Vacant: "#b1a9a0",
                    Maintenance: "#d1a44b",
                  }[r.status],
                }}
              />
            </span>
            <small>{occupied(state, r.id)?.name || r.status}</small>
          </button>
        ))}
      </div>
      <div className="section-title">
        <div>
          <h2>Recent payments</h2>
          <p>Latest recorded collections</p>
        </div>
        <button className="view-link" onClick={() => go("payments")}>
          All payments
        </button>
      </div>
      <Panel>
        <Table
          headers={["Date", "Room", "Tenant", "Method", "Amount"]}
          rows={recent.map((p) => {
            const b = state.bills.find((b) => b.id === p.billId);
            return {
              key: p.id,
              cells: [
                p.date,
                billRoomLabel(b),
                b.tenant,
                p.method,
                <b>{money(p.amount)}</b>,
              ],
            };
          })}
          empty="No payments recorded."
        />
      </Panel>
    </>
  );
}
function useFilter() {
  const [query, setQuery] = useState(""),
    [filter, setFilter] = useState("All");
  const match = (...v) =>
    v.join(" ").toLowerCase().includes(query.toLowerCase());
  return { query, setQuery, filter, setFilter, match };
}
function Rooms({ state, open, admin }) {
  const f = useFilter(),
    rows = state.rooms.filter(
      (r) =>
        (f.filter === "All" || r.status === f.filter) &&
        f.match(
          roomLabel(state, r.id),
          roomName(r.id),
          occupied(state, r.id)?.name,
          r.type,
        ),
    );
  return (
    <>
      <Head
        title="Rooms"
        sub="Manage occupancy and rental rates for all 14 rooms."
      />
      <Panel>
        <div className="toolbar">
          <SearchBar value={f.query} onChange={f.setQuery} />
          <div className="filter-row">
            <Filter
              value={f.filter}
              onChange={f.setFilter}
              options={["All", "Occupied", "Vacant", "Maintenance"]}
            />
            <span className="inline-muted">{rows.length} rooms</span>
          </div>
        </div>
      </Panel>
      <div className="room-grid">
        {rows.map((r) => {
          const lease = activeRental(state, r.id),
            t = occupied(state, r.id),
            latest = [...state.readings]
              .filter((x) => x.roomId === r.id)
              .sort((a, b) => b.month.localeCompare(a.month))[0];
          return (
            <article className="room-card" key={r.id}>
              <div className="room-top">
                <span className="room-icon">
                  <BedDouble />
                </span>
                <Status value={r.status} />
              </div>
              <h3 className="room-title">{roomLabel(state, r.id)}</h3>
              <p>
                {roomLabel(state, r.id) !== roomName(r.id)
                  ? roomName(r.id) + " · "
                  : ""}
                {r.type} room
              </p>
              <div className="info-row">
                <span>Tenant</span>
                <b>{t?.name || "—"}</b>
              </div>
              <div className="info-row">
                <span>Monthly rent</span>
                <b>{money(lease?.rent ?? r.defaultRent)}</b>
              </div>
              <div className="info-row">
                <span>Latest meter</span>
                <b>{latest?.current ?? r.initialReading} kWh</b>
              </div>
              {admin ? (
                <div className="room-actions">
                  <Button
                    icon={Pencil}
                    onClick={() => open({ type: "room", id: r.id })}
                  >
                    Room details
                  </Button>
                  {lease ? (
                    <Button
                      onClick={() => open({ type: "rental", id: lease.id })}
                    >
                      Manage rental
                    </Button>
                  ) : (
                    r.status === "Vacant" && (
                      <Button
                        kind="primary"
                        icon={Plus}
                        onClick={() => open({ type: "assign", id: r.id })}
                      >
                        Assign tenant
                      </Button>
                    )
                  )}
                </div>
              ) : null}
            </article>
          );
        })}
      </div>
      {!rows.length && <div className="empty">No matching rooms.</div>}
    </>
  );
}
function Tenants({ state, open, admin }) {
  const f = useFilter(),
    rows = state.rentals
      .filter(
        (r) =>
          (f.filter === "All" || (r.end ? "Closed" : "Active") === f.filter) &&
          f.match(
            getTenant(state, r.tenantId)?.name,
            getTenant(state, r.tenantId)?.phone,
            roomLabel(state, r.roomId),
            roomName(r.roomId),
          ),
      )
      .sort(
        (a, b) =>
          Number(!!a.end) - Number(!!b.end) || b.start.localeCompare(a.start),
      );
  return (
    <>
      <Head
        title="Tenants & rentals"
        sub="Active tenants, rental agreements and checkout history."
      >
        {admin && (
          <Button
            kind="primary"
            icon={Plus}
            onClick={() => open({ type: "assign" })}
          >
            Assign tenant
          </Button>
        )}
      </Head>
      <Panel>
        <div className="toolbar">
          <SearchBar value={f.query} onChange={f.setQuery} />
          <Filter
            value={f.filter}
            onChange={f.setFilter}
            options={["All", "Active", "Closed"]}
          />
        </div>
        <Table
          headers={[
            "Tenant",
            "Room",
            "Contact",
            "Move-in",
            "Checkout",
            "Rent",
            "Deposit",
            "Status",
            "Actions",
          ]}
          rows={rows.map((r) => {
            const t = getTenant(state, r.tenantId);
            return {
              key: r.id,
              cells: [
                <strong>{t.name}</strong>,
                roomLabel(state, r.roomId),
                t.phone || "—",
                r.start,
                r.end || "—",
                money(r.rent),
                money(r.deposit),
                <Status value={r.end ? "Closed" : "Active"} />,
                admin && !r.end ? (
                  <div className="actions">
                    <Button
                      small
                      icon={Pencil}
                      onClick={() => open({ type: "rental", id: r.id })}
                    >
                      Edit
                    </Button>
                    <Button
                      small
                      kind="danger"
                      onClick={() => open({ type: "checkout", id: r.id })}
                    >
                      Checkout
                    </Button>
                  </div>
                ) : (
                  "—"
                ),
              ],
            };
          })}
          empty="No rental agreements yet."
        />
      </Panel>
    </>
  );
}
function Meter({ state, month, setMonth, open }) {
  const f = useFilter(),
    data = state.readings.filter((r) => r.month === month),
    rows = state.rooms.filter(
      (r) =>
        f.match(
          roomLabel(state, r.id),
          roomName(r.id),
          occupied(state, r.id)?.name,
        ) &&
        (f.filter === "All" ||
          (data.some((x) => x.roomId === r.id) ? "Recorded" : "Missing") ===
            f.filter),
    );
  const units = round(data.reduce((a, x) => a + x.current - x.previous, 0)),
    charge = round(
      data.reduce(
        (a, x) =>
          a + calculateElectricity(x.previous, x.current, x.rate, x.fixed),
        0,
      ),
    );
  return (
    <>
      <Head
        title="Electricity meter readings"
        sub="Record each room’s separate electricity meter for monthly billing."
      >
        <MonthPicker month={month} setMonth={setMonth} />
        <Button
          kind="primary"
          icon={Plus}
          onClick={() => open({ type: "reading" })}
        >
          Record reading
        </Button>
      </Head>
      {!state.settings.rateConfigured && (
        <div className="notice">
          An administrator must configure electricity charges in Settings before
          recording readings.
        </div>
      )}
      <div className="meter-summary">
        <Stat
          label="Readings recorded"
          value={data.length + " / 14"}
          sub="All room meters"
          icon="meter"
        />
        <Stat
          label="Electricity used"
          value={units.toLocaleString() + " kWh"}
          sub={monthLabel(month)}
          icon="meter"
          color="gold"
        />
        <Stat
          label="Electricity charges"
          value={money(charge)}
          sub="Recorded room usage"
          icon="wallet"
          color="green"
        />
      </div>
      <Panel>
        <div className="toolbar">
          <SearchBar value={f.query} onChange={f.setQuery} />
          <Filter
            value={f.filter}
            onChange={f.setFilter}
            options={["All", "Recorded", "Missing"]}
          />
        </div>
        <Table
          headers={[
            "Room",
            "Current tenant",
            "Previous (kWh)",
            "Current (kWh)",
            "Usage (kWh)",
            "Charge",
            "Status",
            "Action",
          ]}
          rows={rows.map((r) => {
            const x = data.find((x) => x.roomId === r.id),
              locked = state.bills.some(
                (b) => b.roomId === r.id && b.month === month,
              );
            return {
              key: r.id,
              cells: [
                <b>{roomLabel(state, r.id)}</b>,
                occupied(state, r.id)?.name || "—",
                x?.previous ?? previousReading(state, r.id, month),
                x?.current ?? "—",
                x ? round(x.current - x.previous) : "—",
                x
                  ? money(
                      calculateElectricity(
                        x.previous,
                        x.current,
                        x.rate,
                        x.fixed,
                      ),
                    )
                  : "—",
                <Status value={x ? "Recorded" : "Missing"} />,
                locked ? (
                  <span className="muted">Billed</span>
                ) : (
                  <Button
                    small
                    icon={x ? Pencil : Plus}
                    onClick={() => open({ type: "reading", id: r.id })}
                  >
                    {x ? "Edit" : "Record"}
                  </Button>
                ),
              ],
            };
          })}
        />
      </Panel>
    </>
  );
}
function billsCSV(state, month) {
  const bs = state.bills.filter((b) => b.month === month);
  download(
    "Vanniyan-bills-" + month + ".csv",
    csv([
      [
        "Invoice",
        "Room",
        "Tenant",
        "Month",
        "Rent LKR",
        "Previous kWh",
        "Current kWh",
        "Usage kWh",
        "Electricity LKR",
        "Total LKR",
        "Paid LKR",
        "Balance LKR",
        "Status",
      ],
      ...bs.map((b) => [
        b.number,
        billRoomLabel(b),
        b.tenant,
        b.month,
        b.rent,
        b.previous,
        b.current,
        b.units,
        b.electricity,
        b.total,
        billPaid(state, b.id),
        balance(state, b),
        billStatus(state, b),
      ]),
    ]),
    "text/csv;charset=utf-8",
  );
}
function Bills({ state, month, setMonth, open, admin, sharePdf, sharing }) {
  const f = useFilter(),
    all = state.bills.filter((b) => b.month === month),
    rows = all
      .filter(
        (b) =>
          f.match(
            b.number,
            b.tenant,
            billRoomLabel(b),
            roomName(b.roomId),
            roomLabel(state, b.roomId),
          ) &&
          (f.filter === "All" || billStatus(state, b) === f.filter),
      )
      .sort((a, b) => a.roomId - b.roomId),
    amount = total(all, "total"),
    paid = round(all.reduce((a, b) => a + billPaid(state, b.id), 0));
  return (
    <>
      <Head
        title="Monthly bills"
        sub="Generate itemized rent and electricity invoices and monitor outstanding balances."
      >
        <MonthPicker month={month} setMonth={setMonth} />
        {admin && (
          <Button
            kind="primary"
            icon={Plus}
            onClick={() => open({ type: "generate" })}
          >
            Generate bills
          </Button>
        )}
      </Head>
      <div className="stats">
        <Stat
          label="Bills generated"
          value={all.length}
          sub={monthLabel(month)}
          icon="bill"
        />
        <Stat
          label="Total billed"
          value={money(amount)}
          sub="Rent + electricity"
          icon="wallet"
          color="gold"
        />
        <Stat
          label="Collected"
          value={money(paid)}
          sub="Payments applied"
          icon="check"
          color="green"
        />
        <Stat
          label="Balance due"
          value={money(amount - paid)}
          sub="Selected invoice month"
          icon="clock"
          color="blue"
        />
      </div>
      <Panel>
        <div className="toolbar">
          <SearchBar value={f.query} onChange={f.setQuery} />
          <div className="filter-row">
            <Filter
              value={f.filter}
              onChange={f.setFilter}
              options={["All", "Paid", "Unpaid", "Partial", "Overdue"]}
            />
            {admin && (
              <Button
                small
                icon={Download}
                onClick={() => billsCSV(state, month)}
              >
                Export CSV
              </Button>
            )}
          </div>
        </div>
        <Table
          headers={[
            "Invoice",
            "Room / tenant",
            "Rent",
            "Electricity",
            "Total",
            "Balance",
            "Status",
            "Actions",
          ]}
          rows={rows.map((b) => ({
            key: b.id,
            cells: [
              <>
                <b>{b.number}</b>
                <span className="sub">Due {b.due}</span>
              </>,
              <>
                {billRoomLabel(b)}
                <span className="sub">{b.tenant}</span>
              </>,
              money(b.rent),
              money(b.electricity),
              <b>{money(b.total)}</b>,
              money(balance(state, b)),
              <Status value={billStatus(state, b)} />,
              <div className="actions bill-actions">
                <Button
                  small
                  icon={ReceiptText}
                  onClick={() => open({ type: "invoice", id: b.id })}
                >
                  View
                </Button>
                <Button
                  small
                  icon={Share2}
                  disabled={sharing}
                  title="Share or download invoice PDF"
                  onClick={() => sharePdf(b)}
                >
                  Share PDF
                </Button>
                {balance(state, b) > 0 && (
                  <Button
                    small
                    icon={Plus}
                    onClick={() => open({ type: "pay", id: b.id })}
                  >
                    Pay
                  </Button>
                )}
              </div>,
            ],
          }))}
          empty="No bills generated for this month."
        />
      </Panel>
    </>
  );
}
function Payments({ state, month, setMonth, open, admin }) {
  const f = useFilter(),
    all = state.payments.filter((p) => p.date.slice(0, 7) === month),
    rows = all
      .filter((p) => {
        const b = state.bills.find((b) => b.id === p.billId);
        return (
          f.match(
            b.number,
            b.tenant,
            billRoomLabel(b),
            roomName(b.roomId),
            roomLabel(state, b.roomId),
            p.reference,
            p.method,
          ) &&
          (f.filter === "All" || p.method === f.filter)
        );
      })
      .sort((a, b) => b.date.localeCompare(a.date));
  const exportFile = () =>
    download(
      "Vanniyan-payments-" + month + ".csv",
      csv([
        [
          "Date",
          "Invoice",
          "Room",
          "Tenant",
          "Method",
          "Reference",
          "Amount LKR",
        ],
        ...all.map((p) => {
          const b = state.bills.find((b) => b.id === p.billId);
          return [
            p.date,
            b.number,
            billRoomLabel(b),
            b.tenant,
            p.method,
            p.reference,
            p.amount,
          ];
        }),
      ]),
      "text/csv;charset=utf-8",
    );
  return (
    <>
      <Head
        title="Payments"
        sub="Record full and partial payments against monthly invoices."
      >
        <MonthPicker month={month} setMonth={setMonth} />
        <Button
          kind="primary"
          icon={Plus}
          onClick={() => open({ type: "pay" })}
        >
          Record payment
        </Button>
      </Head>
      <div className="meter-summary">
        <Stat
          label="Payments received"
          value={money(total(all, "amount"))}
          sub={monthLabel(month)}
          icon="wallet"
          color="green"
        />
        <Stat
          label="Transactions"
          value={all.length}
          sub="Payment date in selected month"
          icon="payments"
        />
        <Stat
          label="All unpaid balance"
          value={money(state.bills.reduce((a, b) => a + balance(state, b), 0))}
          sub="Across every invoice"
          icon="clock"
          color="gold"
        />
      </div>
      <Panel>
        <div className="toolbar">
          <SearchBar value={f.query} onChange={f.setQuery} />
          <div className="filter-row">
            <Filter
              value={f.filter}
              onChange={f.setFilter}
              options={["All", "Cash", "Bank transfer", "Card", "Other"]}
            />
            {admin && (
              <Button small icon={Download} onClick={exportFile}>
                Export CSV
              </Button>
            )}
          </div>
        </div>
        <Table
          headers={[
            "Date",
            "Invoice",
            "Room / tenant",
            "Method",
            "Reference",
            "Amount",
            "Action",
          ]}
          rows={rows.map((p) => {
            const b = state.bills.find((x) => x.id === p.billId);
            return {
              key: p.id,
              cells: [
                p.date,
                b.number,
                <>
                  {billRoomLabel(b)}
                  <span className="sub">{b.tenant}</span>
                </>,
                p.method,
                p.reference || "—",
                <b>{money(p.amount)}</b>,
                <Button
                  small
                  icon={Printer}
                  onClick={() => open({ type: "receipt", id: p.id })}
                >
                  Receipt
                </Button>,
              ],
            };
          })}
          empty="No payments in this month."
        />
      </Panel>
    </>
  );
}
function Reports({ state, month, setMonth, admin }) {
  const bs = state.bills.filter((b) => b.month === month),
    rent = total(bs, "rent"),
    elec = total(bs, "electricity"),
    amount = total(bs, "total"),
    paid = round(bs.reduce((a, b) => a + billPaid(state, b.id), 0)),
    solar = state.solar.find((x) => x.month === month),
    cash = total(
      state.payments.filter((p) => p.date.slice(0, 7) === month),
      "amount",
    );
  const line = (label, v) => (
    <div className="report-item" key={label}>
      <span>{label}</span>
      <b>{v}</b>
    </div>
  );
  return (
    <>
      <Head
        title="Reports"
        sub="Review monthly income, electricity usage and outstanding balances."
      >
        <MonthPicker month={month} setMonth={setMonth} />
        {admin && (
          <Button
            kind="primary"
            icon={Download}
            onClick={() => billsCSV(state, month)}
          >
            Export report
          </Button>
        )}
      </Head>
      <div className="stats">
        <Stat
          label="Rent billed"
          value={money(rent)}
          sub={monthLabel(month)}
          icon="rooms"
        />
        <Stat
          label="Electricity billed"
          value={money(elec)}
          sub="Room electricity"
          icon="meter"
          color="gold"
        />
        <Stat
          label="Collected"
          value={money(paid)}
          sub="Payments against month invoices"
          icon="wallet"
          color="green"
        />
        <Stat
          label="Outstanding"
          value={money(amount - paid)}
          sub="Month invoice balance"
          icon="clock"
          color="blue"
        />
      </div>
      <div className="settings-grid">
        <Panel title="Monthly summary" body>
          {line("Rent billed", money(rent))}
          {line("Electricity billed", money(elec))}
          {line("Total invoices", money(amount))}
          {line("Payments on invoices", money(paid))}
          {line("Cash received in month", money(cash))}
          {line(
            "Solar export estimate",
            money(solar ? solar.exported * solar.rate : 0),
          )}
        </Panel>
        <Panel title="Billing performance" body>
          {line("Generated invoices", bs.length)}
          {line(
            "Paid invoices",
            bs.filter((b) => balance(state, b) === 0).length,
          )}
          {line(
            "Outstanding invoices",
            bs.filter((b) => balance(state, b) > 0).length,
          )}
          {line(
            "Electricity usage",
            round(
              state.readings
                .filter((x) => x.month === month)
                .reduce((a, r) => a + r.current - r.previous, 0),
            ) + " kWh",
          )}
          {line(
            "Collection rate",
            amount ? Math.round((paid / amount) * 100) + "%" : "—",
          )}
          <div className="progress">
            <div
              style={{ width: (amount ? (paid / amount) * 100 : 0) + "%" }}
            />
          </div>
        </Panel>
      </div>
      <div className="section-title">
        <h2>Room balances</h2>
      </div>
      <Panel>
        <Table
          headers={[
            "Room",
            "Tenant",
            "Rent",
            "Electricity",
            "Total",
            "Paid",
            "Balance",
          ]}
          rows={bs.map((b) => ({
            key: b.id,
            cells: [
              billRoomLabel(b),
              b.tenant,
              money(b.rent),
              money(b.electricity),
              money(b.total),
              money(billPaid(state, b.id)),
              money(balance(state, b)),
            ],
          }))}
          empty="No generated invoices."
        />
      </Panel>
    </>
  );
}
function Solar({ state, month, setMonth, open }) {
  const s = state.solar.find((x) => x.month === month);
  return (
    <>
      <Head
        title="Solar plant"
        sub="Track monthly energy generation and estimated export income."
      >
        <MonthPicker month={month} setMonth={setMonth} />
        <Button
          kind="primary"
          icon={Plus}
          onClick={() => open({ type: "solar" })}
        >
          {s ? "Edit month" : "Add solar record"}
        </Button>
      </Head>
      <div className="stats">
        <Stat
          label="Generated"
          value={s ? s.generated + " kWh" : "—"}
          sub="Selected month"
          icon="solar"
          color="gold"
        />
        <Stat
          label="Exported"
          value={s ? s.exported + " kWh" : "—"}
          sub="Grid export"
          icon="meter"
          color="green"
        />
        <Stat
          label="Used on-site"
          value={s ? round(s.generated - s.exported) + " kWh" : "—"}
          sub="Generation minus export"
          icon="meter"
          color="blue"
        />
        <Stat
          label="Export estimate"
          value={s ? money(s.exported * s.rate) : "—"}
          sub="Export units × rate"
          icon="wallet"
        />
      </div>
      <Panel
        title="Monthly solar records"
        sub="Separate from room electricity charges."
      >
        <Table
          headers={[
            "Month",
            "Generated kWh",
            "Exported kWh",
            "Rate / kWh",
            "Estimated income",
            "Notes",
            "Action",
          ]}
          rows={[...state.solar]
            .sort((a, b) => b.month.localeCompare(a.month))
            .map((x) => ({
              key: x.id,
              cells: [
                monthLabel(x.month),
                x.generated,
                x.exported,
                money(x.rate),
                money(x.exported * x.rate),
                x.notes || "—",
                <Button
                  small
                  icon={Pencil}
                  onClick={() => open({ type: "solar", month: x.month })}
                >
                  Edit
                </Button>,
              ],
            }))}
          empty="No solar records yet."
        />
      </Panel>
    </>
  );
}
function SettingsPage({ state, save, busy, open }) {
  const s = state.settings;
  return (
    <>
      <Head
        title="Settings"
        sub="Manage property details, electricity charges and billing defaults."
      />
      <div className="settings-grid">
        <Panel title="Property & billing settings" body>
          <Form
            onSubmit={(v) => save("settings.save", v, false)}
            busy={busy}
            label="Save settings"
          >
            <Field
              label="Property name"
              name="property"
              value={s.property}
              required
            />
            <Field label="Address" name="address" value={s.address} />
            <Field label="Contact number" name="phone" value={s.phone} />
            <div className="form-grid">
              {numField("Electricity rate (LKR / kWh)", "rate", s.rate)}
              {numField("Fixed electricity charge (LKR)", "fixed", s.fixed)}
            </div>
            <div className="form-grid">
              <Field
                label="Payment due day (1–28)"
                name="dueDay"
                type="number"
                value={s.dueDay}
                min="1"
                max="28"
                required
              />
              <Field
                label="Due month"
                name="dueOffset"
                value={s.dueOffset}
                options={[
                  { value: 0, label: "Billing month" },
                  { value: 1, label: "Following month" },
                ]}
              />
            </div>
            <p className="hint">
              Set your actual internal electricity tariff. Changes only affect
              new readings or unissued invoices. Issued bills remain unchanged.
            </p>
          </Form>
        </Panel>
        <Panel title="Data management" body>
          <div className="report-item">
            <span>Database</span>
            <span className="status green">
              <i className="dot" />
              MongoDB Atlas
            </span>
          </div>
          <div className="report-item">
            <span>Export business backup</span>
            <Button
              small
              icon={Download}
              onClick={() =>
                download(
                  "Vanniyan-backup-" + day() + ".json",
                  JSON.stringify(state, null, 2),
                  "application/json",
                )
              }
            >
              Export JSON
            </Button>
          </div>
          <p className="hint">
            Business backups include rooms, rentals, bills and payments, not
            account passwords. Keep them in secure storage. Restore into a fresh
            database using the included import command.
          </p>
          <div className="report-item">
            <span>My password</span>
            <Button
              small
              icon={LockKeyhole}
              onClick={() => open({ type: "password" })}
            >
              Change password
            </Button>
          </div>
        </Panel>
      </div>
    </>
  );
}
function UsersPage({ open, version }) {
  const [rows, setRows] = useState([]),
    [error, setError] = useState(""),
    [loading, setLoading] = useState(true);
  useEffect(() => {
    let done = false;
    setLoading(true);
    api("/admin/users")
      .then((x) => !done && setRows(x.users))
      .catch((e) => !done && setError(e.message))
      .finally(() => !done && setLoading(false));
    return () => {
      done = true;
    };
  }, [version]);
  return (
    <>
      <Head
        title="Staff accounts"
        sub="Create and manage access for your team."
      >
        <Button
          kind="primary"
          icon={Plus}
          onClick={() => open({ type: "user-create" })}
        >
          Add staff
        </Button>
      </Head>
      {error && <div className="notice error-note">{error}</div>}
      <Panel>
        <Table
          headers={["Name", "Email", "Role", "Status", "Actions"]}
          rows={rows.map((u) => ({
            key: u.id,
            cells: [
              <b>{u.name}</b>,
              u.email,
              <Status value={u.role === "admin" ? "Admin" : "Staff"} />,
              <Status value={u.active ? "Active" : "Disabled"} />,
              u.role === "staff" ? (
                <Button
                  small
                  icon={Pencil}
                  onClick={() => open({ type: "user-edit", user: u })}
                >
                  Manage
                </Button>
              ) : (
                "—"
              ),
            ],
          }))}
          empty={loading ? "Loading staff accounts…" : "No accounts found."}
        />
      </Panel>
      <p className="hint">
        Staff can record meter readings, payments and solar records, and view
        the operational dashboard. Only administrators can change rents, issue
        bills, manage users and export business data.
      </p>
    </>
  );
}
function AuditPage({ version }) {
  const [rows, setRows] = useState([]),
    [error, setError] = useState("");
  useEffect(() => {
    let done = false;
    api("/admin/activity")
      .then((x) => !done && setRows(x.activity))
      .catch((e) => !done && setError(e.message));
    return () => {
      done = true;
    };
  }, [version]);
  return (
    <>
      <Head
        title="Activity log"
        sub="Review the latest 250 operational and user-management events."
      />{" "}
      {error && <div className="notice error-note">{error}</div>}
      <Panel>
        <Table
          headers={["Date / time (Sri Lanka)", "User", "Action", "Record"]}
          rows={rows.map((x) => ({
            key: x.id,
            cells: [
              new Date(x.timestamp).toLocaleString("en-LK", {
                timeZone: "Asia/Colombo",
              }),
              x.actorName,
              x.action,
              x.entity,
            ],
          }))}
          empty="No recorded activity."
        />
      </Panel>
    </>
  );
}

function RoomForm({ state, id, submit, close, busy }) {
  const r = state.rooms.find((x) => x.id === id),
    lease = activeRental(state, id),
    hasHistory = state.readings.some((x) => x.roomId === id);
  return (
    <Form
      onSubmit={(v) =>
        submit("room.update", {
          ...v,
          roomId: id,
          initialReading: hasHistory ? r.initialReading : v.initialReading,
          status: lease ? "Occupied" : v.status,
        })
      }
      close={close}
      busy={busy}
      label="Save room"
    >
      <Summary rows={[["Room code (fixed)", roomName(r.id)]]} />
      <Field
        name="name"
        label="Room name"
        value={roomLabel(state, r.id)}
        maxLength={80}
        required
        help="Choose a unique display name. The room code, rental history and issued invoices stay unchanged."
      />
      <Field
        name="type"
        label="Room type"
        value={r.type}
        options={["Standard", "Deluxe", "Family"]}
      />
      <Field
        name="status"
        label="Status"
        value={r.status}
        options={lease ? ["Occupied"] : ["Vacant", "Maintenance"]}
      />
      <div className="form-grid">
        {numField("Default monthly rent (LKR)", "defaultRent", r.defaultRent)}
        {numField("Initial meter (kWh)", "initialReading", r.initialReading, {
          disabled: hasHistory,
        })}
      </div>
      <Field name="notes" label="Notes" value={r.notes} />
      {hasHistory && (
        <p className="hint">
          Initial meter reading is locked after meter history has been recorded.
        </p>
      )}
    </Form>
  );
}
function AssignForm({ state, id, submit, close, busy }) {
  const vacant = state.rooms.filter((r) => r.status === "Vacant"),
    [roomId, setRoomId] = useState(String(id ?? vacant[0]?.id ?? "")),
    [tenant, setTenant] = useState(""),
    [rent, setRent] = useState(
      state.rooms.find((r) => r.id === Number(roomId))?.defaultRent ?? 0,
    );
  const eligible = state.tenants.filter(
    (t) => !state.rentals.some((r) => r.tenantId === t.id && !r.end),
  );
  if (!vacant.length)
    return <div className="empty">No vacant rooms are available.</div>;
  return (
    <Form
      onSubmit={(v) =>
        submit("tenant.assign", { ...v, roomId, tenantId: tenant })
      }
      close={close}
      busy={busy}
      label="Assign tenant"
    >
      <div className="field">
        <label htmlFor="assign-room">Vacant room</label>
        <select
          id="assign-room"
          value={roomId}
          onChange={(e) => {
            setRoomId(e.target.value);
            setRent(
              state.rooms.find((r) => r.id === Number(e.target.value))
                ?.defaultRent ?? 0,
            );
          }}
        >
          {vacant.map((r) => (
            <option key={r.id} value={r.id}>
              {roomLabel(state, r.id)} — {r.type}
            </option>
          ))}
        </select>
      </div>
      <div className="field">
        <label htmlFor="assign-tenant">Tenant</label>
        <select
          id="assign-tenant"
          value={tenant}
          onChange={(e) => setTenant(e.target.value)}
        >
          <option value="">New tenant</option>
          {eligible.map((t) => (
            <option key={t.id} value={t.id}>
              {t.name}
            </option>
          ))}
        </select>
      </div>
      {!tenant && (
        <>
          <Field name="name" label="Tenant name" required />
          <div className="form-grid">
            <Field name="phone" label="Contact number" type="tel" />
            <Field name="email" label="Email" type="email" />
          </div>
          <Field name="tenantNotes" label="Tenant notes" />
        </>
      )}
      <div className="form-grid">
        <div className="field">
          <label htmlFor="assign-rent">Monthly rent (LKR)</label>
          <input
            name="rent"
            id="assign-rent"
            type="number"
            value={rent}
            onChange={(e) => setRent(e.target.value)}
            min="0"
            step=".01"
            required
          />
        </div>
        {numField("Deposit (LKR)", "deposit", 0)}
      </div>
      <Field
        name="start"
        label="Move-in date"
        type="date"
        value={day()}
        max={day()}
        required
      />
      <Field name="notes" label="Agreement notes" />
      <p className="hint">
        One tenancy per room per billing month. No automatic proration or
        mid-month electricity split.
      </p>
    </Form>
  );
}
function RentalForm({ state, id, submit, close, busy }) {
  const r = state.rentals.find((x) => x.id === id),
    t = getTenant(state, r.tenantId);
  return (
    <Form
      onSubmit={(v) => submit("rental.update", { ...v, rentalId: id })}
      close={close}
      busy={busy}
      label="Save rental"
    >
      <Summary
        rows={[
          ["Room", roomLabel(state, r.roomId)],
          ["Move-in date", r.start],
        ]}
      />
      <Field name="name" label="Tenant name" value={t.name} required />
      <div className="form-grid">
        <Field name="phone" label="Contact number" value={t.phone} type="tel" />
        <Field name="email" label="Email" value={t.email} type="email" />
      </div>
      <Field name="tenantNotes" label="Tenant notes" value={t.notes} />
      <div className="form-grid">
        {numField("Monthly rent (LKR)", "rent", r.rent)}
        {numField("Deposit (LKR)", "deposit", r.deposit)}
      </div>
      <Field name="notes" label="Agreement notes" value={r.notes} />
      <p className="hint">
        Issued invoices are preserved. Updated rent applies when unissued
        monthly bills are generated.
      </p>
    </Form>
  );
}
function CheckoutForm({ state, id, submit, close, busy }) {
  const r = state.rentals.find((x) => x.id === id),
    tenant = getTenant(state, r.tenantId);
  return (
    <Form
      onSubmit={(v) => submit("rental.checkout", { ...v, rentalId: id })}
      close={close}
      busy={busy}
      label="Confirm checkout"
    >
      <Summary
        rows={[
          ["Room", roomLabel(state, r.roomId)],
          ["Tenant", tenant.name],
          ["Move-in date", r.start],
        ]}
      />
      <Field
        name="end"
        label="Checkout date"
        type="date"
        value={day()}
        min={r.start}
        max={day()}
        required
      />
      <p className="notice">
        The room will become vacant. Unpaid invoices and past rental records
        remain available. A new lease for the room can start in the following
        billing month.
      </p>
    </Form>
  );
}
function ReadingForm({ state, id, month, submit, close, busy, admin }) {
  const [roomId, setRoomId] = useState(String(id ?? state.rooms[0].id));
  const r = state.rooms.find((x) => x.id === Number(roomId)),
    x = state.readings.find((x) => x.roomId === r.id && x.month === month),
    prev = x?.previous ?? previousReading(state, r.id, month),
    locked = state.bills.some((b) => b.roomId === r.id && b.month === month);
  const [current, setCurrent] = useState(x?.current ?? prev),
    [rate, setRate] = useState(x?.rate ?? state.settings.rate),
    [fixed, setFixed] = useState(x?.fixed ?? state.settings.fixed);
  function choose(value) {
    const rx = state.readings.find(
      (x) => x.roomId === Number(value) && x.month === month,
    );
    setRoomId(value);
    setCurrent(rx?.current ?? previousReading(state, Number(value), month));
    setRate(rx?.rate ?? state.settings.rate);
    setFixed(rx?.fixed ?? state.settings.fixed);
  }
  return (
    <>
      <div className="field">
        <label htmlFor="reading-room">Room</label>
        <select
          id="reading-room"
          value={roomId}
          onChange={(e) => choose(e.target.value)}
        >
          {state.rooms.map((r) => (
            <option key={r.id} value={r.id}>
              {roomLabel(state, r.id)} —{" "}
              {occupied(state, r.id)?.name || r.status}
            </option>
          ))}
        </select>
      </div>
      {locked ? (
        <p className="notice">
          This reading is locked because an invoice was generated.
        </p>
      ) : !state.settings.rateConfigured ? (
        <p className="notice">
          Configure the electricity tariff in Settings first.
        </p>
      ) : (
        <Form
          key={roomId}
          onSubmit={(v) =>
            submit("reading.save", {
              ...v,
              roomId,
              month,
              current,
              ...(admin ? { rate, fixed } : {}),
            })
          }
          close={close}
          busy={busy}
          label="Save reading"
        >
          <Summary
            rows={[
              ["Billing month", monthLabel(month)],
              ["Previous reading", prev + " kWh"],
            ]}
          />
          <div className="field">
            <label htmlFor="current-meter">Current reading (kWh)</label>
            <input
              id="current-meter"
              type="number"
              value={current}
              onChange={(e) => setCurrent(e.target.value)}
              min={prev}
              step=".01"
              required
            />
          </div>
          <div className="form-grid">
            <div className="field">
              <label htmlFor="reading-rate">Rate (LKR / kWh)</label>
              <input
                id="reading-rate"
                type="number"
                value={rate}
                onChange={(e) => setRate(e.target.value)}
                min="0"
                step=".01"
                required
                disabled={!admin}
              />
            </div>
            <div className="field">
              <label htmlFor="reading-fixed">Fixed charge (LKR)</label>
              <input
                id="reading-fixed"
                type="number"
                value={fixed}
                onChange={(e) => setFixed(e.target.value)}
                min="0"
                step=".01"
                required
                disabled={!admin}
              />
            </div>
          </div>
          <Field
            name="date"
            label="Reading date"
            type="date"
            value={x?.date ?? day()}
            max={day()}
            required
          />
          <Summary
            rows={[
              [
                "Consumption",
                round(Math.max(0, Number(current) - prev)) + " kWh",
              ],
            ]}
            totalRow={[
              "Estimated electricity charge",
              money(
                calculateElectricity(
                  prev,
                  Math.max(prev, Number(current)),
                  Number(rate),
                  Number(fixed),
                ),
              ),
            ]}
          />
          {state.readings.some((x) => x.roomId === r.id && x.month > month) && (
            <p className="hint">
              Later readings exist. The meter value cannot be changed
              retroactively.
            </p>
          )}
        </Form>
      )}
    </>
  );
}
function GenerateForm({ state, month, submit, close, busy }) {
  const p = previewBills(state, month);
  return (
    <>
      <Summary
        rows={[
          ["Billing month", monthLabel(month)],
          ["Existing invoices", p.existing],
          ["Skipped rooms", p.skipped.length],
        ]}
        totalRow={["New bills", p.available.length]}
      />
      {p.skipped.length > 0 && (
        <div className="notice">
          {p.skipped.map((x) => (
            <div key={x.roomId}>
              {roomLabel(state, x.roomId)} — {x.reason}
            </div>
          ))}
        </div>
      )}
      <Table
        headers={["Room", "Tenant", "Rent", "Electricity", "Total"]}
        rows={p.available.map((b) => ({
          key: b.roomId,
          cells: [
            billRoomLabel(b),
            b.tenant,
            money(b.rent),
            money(b.electricity),
            money(b.total),
          ],
        }))}
        empty="No new bills are ready."
      />
      <p className="hint">
        The server recalculates totals, prevents duplicate invoices and skips
        missing readings. Monthly rent is not prorated.
      </p>
      <div className="form-actions">
        <Button onClick={close} disabled={busy}>
          Cancel
        </Button>
        <Button
          kind="primary"
          onClick={() => submit("bill.generate", { month })}
          disabled={busy || !p.available.length}
        >
          {busy
            ? "Generating…"
            : "Generate " +
              p.available.length +
              (p.available.length === 1 ? " bill" : " bills")}
        </Button>
      </div>
    </>
  );
}
function PayForm({ state, id, submit, close, busy }) {
  const outstanding = state.bills
    .filter((b) => balance(state, b) > 0)
    .sort((a, b) => b.month.localeCompare(a.month) || a.roomId - b.roomId);
  const [billId, setBillId] = useState(id ?? outstanding[0]?.id ?? "");
  const b = outstanding.find((x) => x.id === billId);
  if (!b)
    return <div className="empty">There are no outstanding invoices.</div>;
  return (
    <>
      <div className="field">
        <label htmlFor="pay-bill">Outstanding invoice</label>
        <select
          id="pay-bill"
          value={billId}
          onChange={(e) => setBillId(e.target.value)}
        >
          {outstanding.map((b) => (
            <option key={b.id} value={b.id}>
              {b.number} — {b.tenant} — {money(balance(state, b))}
            </option>
          ))}
        </select>
      </div>
      <Form
        key={billId}
        onSubmit={(v) => submit("payment.record", { ...v, billId })}
        close={close}
        busy={busy}
        label="Record payment"
      >
        <Summary
          rows={[
            ["Invoice", b.number],
            ["Tenant", b.tenant],
            ["Room", billRoomLabel(b)],
          ]}
          totalRow={["Balance due", money(balance(state, b))]}
        />
        {numField("Payment amount (LKR)", "amount", balance(state, b), {
          min: ".01",
          max: balance(state, b),
        })}
        <Field
          name="date"
          label="Payment date"
          type="date"
          value={day()}
          min={b.issued}
          max={day()}
          required
        />
        <Field
          name="method"
          label="Payment method"
          options={["Cash", "Bank transfer", "Card", "Other"]}
          value="Cash"
        />
        <Field name="reference" label="Transaction reference" />
        <Field name="note" label="Notes" />
      </Form>
    </>
  );
}
function SolarForm({ state, month, submit, close, busy }) {
  const x = state.solar.find((x) => x.month === month);
  return (
    <Form
      onSubmit={(v) => submit("solar.save", { ...v, month })}
      close={close}
      busy={busy}
      label="Save solar record"
    >
      <Summary rows={[["Month", monthLabel(month)]]} />
      {numField("Energy generated (kWh)", "generated", x?.generated ?? 0)}
      {numField("Energy exported (kWh)", "exported", x?.exported ?? 0)}
      {numField("Export rate (LKR / kWh)", "rate", x?.rate ?? 0)}
      <Field name="notes" label="Notes" value={x?.notes} />
      <p className="hint">
        Income is an estimate (exported units × export rate), not a utility
        statement.
      </p>
    </Form>
  );
}
function UserForm({ user, submit, close, busy }) {
  return (
    <Form
      onSubmit={(v) =>
        submit({ ...v, ...(user ? { active: v.active === "true" } : {}) })
      }
      close={close}
      busy={busy}
      label={user ? "Save staff" : "Create staff"}
    >
      <Field label="Full name" name="name" value={user?.name} required />
      {!user && (
        <Field label="Email address" name="email" type="email" required />
      )}
      {user && (
        <Field
          label="Account status"
          name="active"
          value={String(user.active)}
          options={[
            { value: "true", label: "Active" },
            { value: "false", label: "Disabled" },
          ]}
        />
      )}
      <Field
        label={user ? "New password (optional)" : "Temporary password"}
        name="password"
        type="password"
        autoComplete="new-password"
        minLength={12}
        required={!user}
        help="Minimum 12 characters. Share initial credentials securely; staff can change their own password."
      />
      <p className="hint">
        Staff cannot edit rental terms, issue invoices, change billing defaults,
        manage users or export backups.
      </p>
    </Form>
  );
}
function PasswordForm({ submit, close, busy }) {
  return (
    <Form
      onSubmit={(v) => {
        if (v.newPassword !== v.confirm)
          throw Error("New passwords do not match.");
        submit({ oldPassword: v.oldPassword, newPassword: v.newPassword });
      }}
      close={close}
      busy={busy}
      label="Change password"
    >
      <Field
        name="oldPassword"
        label="Current password"
        type="password"
        required
        autoComplete="current-password"
      />
      <Field
        name="newPassword"
        label="New password"
        type="password"
        required
        minLength={12}
        autoComplete="new-password"
      />
      <Field
        name="confirm"
        label="Confirm new password"
        type="password"
        required
        minLength={12}
        autoComplete="new-password"
      />
    </Form>
  );
}
const titles = {
  room: "Manage room",
  assign: "Assign tenant",
  rental: "Rental details",
  checkout: "Confirm checkout",
  reading: "Meter reading",
  generate: "Generate monthly invoices",
  invoice: "Monthly invoice",
  pay: "Record payment",
  receipt: "Payment receipt",
  solar: "Monthly solar record",
  "user-create": "Create staff account",
  "user-edit": "Manage staff account",
  password: "Change password",
};
function Management({ user, onLogout }) {
  const [state, setState] = useState(null),
    [revision, setRevision] = useState(0),
    [loading, setLoading] = useState(true),
    [loadError, setLoadError] = useState(""),
    [page, setPage] = useState(
      NAV.some(
        ([k, , , admin]) =>
          k === location.hash.slice(1) && (!admin || user.role === "admin"),
      )
        ? location.hash.slice(1)
        : "dashboard",
    ),
    [month, setMonth] = useState(currentMonth()),
    [dialog, setDialog] = useState(null),
    [busy, setBusy] = useState(false),
    [toast, setToast] = useState(null),
    [sidebar, setSidebar] = useState(false),
    [sidebarHidden, setSidebarHidden] = useState(() => {
      try {
        return localStorage.getItem("vanniyan.sidebar.collapsed") === "1";
      } catch {
        return false;
      }
    }),
    [mobile, setMobile] = useState(
      () => window.matchMedia("(max-width: 850px)").matches,
    ),
    [sharing, setSharing] = useState(false),
    [print, setPrint] = useState(null),
    [adminVersion, setAdminVersion] = useState(0);
  const timer = useRef(null),
    pending = useRef(false),
    sharePending = useRef(false),
    brandLogo = useRef(null),
    toggleRef = useRef(null),
    drawerCloseRef = useRef(null),
    admin = user.role === "admin";
  const notify = (message, error = false) => {
    clearTimeout(timer.current);
    setToast({ message, error });
    timer.current = setTimeout(() => setToast(null), 5000);
  };
  useEffect(() => () => clearTimeout(timer.current), []);
  useEffect(() => {
    const query = window.matchMedia("(max-width: 850px)");
    const change = () => {
      setMobile(query.matches);
      setSidebar(false);
    };
    query.addEventListener("change", change);
    return () => query.removeEventListener("change", change);
  }, []);
  useEffect(() => {
    try {
      localStorage.setItem(
        "vanniyan.sidebar.collapsed",
        sidebarHidden ? "1" : "0",
      );
    } catch {
      /* storage may be unavailable */
    }
  }, [sidebarHidden]);
  const closeSidebar = useCallback(() => {
    setSidebar(false);
    requestAnimationFrame(() => toggleRef.current?.focus());
  }, []);
  useEffect(() => {
    if (!mobile || !sidebar) return;
    drawerCloseRef.current?.focus();
    const onKey = (e) => {
      if (e.key === "Escape") {
        e.preventDefault();
        closeSidebar();
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [mobile, sidebar, closeSidebar]);
  function toggleSidebar() {
    if (mobile) setSidebar((s) => !s);
    else setSidebarHidden((s) => !s);
  }
  async function sharePdf(bill) {
    if (sharePending.current) return;
    sharePending.current = true;
    setSharing(true);
    try {
      const file = createInvoicePdf(state, bill, brandLogo.current);
      const result = await shareOrDownloadPdf(file, navigator, download);
      if (result === "downloaded")
        notify(
          "Invoice PDF downloaded. Attach it in WhatsApp, email or another app.",
        );
    } catch (e) {
      notify(
        "Unable to create invoice PDF. " +
          (e.message || "Please try Print / Save PDF."),
        true,
      );
    } finally {
      sharePending.current = false;
      setSharing(false);
    }
  }
  const load = useCallback(async () => {
    setLoading(true);
    setLoadError("");
    try {
      const x = await api("/state");
      setState(x.state);
      setRevision(x.revision);
    } catch (e) {
      if (e.status === 401) onLogout();
      else setLoadError(e.message);
    } finally {
      setLoading(false);
    }
  }, [onLogout]);
  useEffect(() => {
    load();
  }, [load]);
  // Selecting a section always closes navigation. Preserve the desktop
  // hide/show preference when navigating from a mobile drawer.
  const hideSidebarForNavigation = useCallback(() => {
    const nav = document.getElementById("main-sidebar");
    const isMobile = window.matchMedia("(max-width: 850px)").matches;
    const restoreFocus =
      nav?.contains(document.activeElement) ||
      (isMobile && nav?.classList.contains("open"));
    setSidebar(false);
    if (!isMobile) setSidebarHidden(true);
    if (restoreFocus) requestAnimationFrame(() => toggleRef.current?.focus());
  }, []);
  const go = useCallback(
    (p) => {
      if (!NAV.some(([k, , , a]) => k === p && (!a || admin))) return;
      hideSidebarForNavigation();
      setPage(p);
      location.hash = p;
      window.scrollTo(0, 0);
    },
    [admin, hideSidebarForNavigation],
  );
  useEffect(() => {
    const handle = () => {
      const p = location.hash.slice(1);
      if (p !== page && NAV.some(([k, , , a]) => k === p && (!a || admin))) {
        hideSidebarForNavigation();
        setPage(p);
      }
    };
    window.addEventListener("hashchange", handle);
    return () => window.removeEventListener("hashchange", handle);
  }, [admin, page, hideSidebarForNavigation]);
  const close = useCallback(() => setDialog(null), []);
  const open = useCallback((d) => setDialog(d), []);
  async function submit(action, input, closeOnSuccess = true) {
    if (pending.current) return;
    pending.current = true;
    setBusy(true);
    try {
      const [method, path] = commandRoute(action, input),
        data = await api(path, method, { revision, input });
      setState(data.state);
      setRevision(data.revision);
      setAdminVersion((v) => v + 1);
      if (closeOnSuccess) close();
      notify(data.message || "Saved.");
      if (action === "bill.generate") go("bill");
    } catch (e) {
      if (e.status === 401) onLogout();
      else {
        notify(e.message, true);
        if (e.status === 409) {
          close();
          await load();
        }
      }
    } finally {
      pending.current = false;
      setBusy(false);
    }
  }
  async function userAction(path, method, data) {
    if (pending.current) return;
    pending.current = true;
    setBusy(true);
    try {
      const x = await api(path, method, data);
      setAdminVersion((v) => v + 1);
      close();
      notify(x.message || "Account updated.");
    } catch (e) {
      if (e.status === 401) onLogout();
      else notify(e.message, true);
    } finally {
      pending.current = false;
      setBusy(false);
    }
  }
  async function logout() {
    try {
      await api("/auth/logout", "POST", {});
    } catch (e) {
      if (e.status !== 401) {
        notify(e.message, true);
        return;
      }
    }
    onLogout();
  }
  function printDocument(component) {
    flushSync(() => setPrint(component));
    window.print();
  }
  const props = {
    state,
    month,
    setMonth,
    open,
    go,
    admin,
    save: submit,
    busy,
    version: adminVersion,
    sharePdf,
    sharing,
  };
  const views = {
    dashboard: Dashboard,
    rooms: Rooms,
    tenants: Tenants,
    meter: Meter,
    bill: Bills,
    payments: Payments,
    report: Reports,
    solar: Solar,
    settings: SettingsPage,
    users: UsersPage,
    audit: AuditPage,
  };
  const View = views[page] ?? Dashboard;
  function renderDialog() {
    if (!dialog || !state) return null;
    const d = dialog,
      common = {
        state,
        id: d.id,
        month: d.month ?? month,
        submit,
        close,
        busy,
        admin,
      };
    let body;
    switch (d.type) {
      case "room":
        body = <RoomForm {...common} />;
        break;
      case "assign":
        body = <AssignForm {...common} />;
        break;
      case "rental":
        body = <RentalForm {...common} />;
        break;
      case "checkout":
        body = <CheckoutForm {...common} />;
        break;
      case "reading":
        body = <ReadingForm {...common} />;
        break;
      case "generate":
        body = <GenerateForm {...common} />;
        break;
      case "pay":
        body = <PayForm {...common} />;
        break;
      case "solar":
        body = <SolarForm {...common} />;
        break;
      case "invoice": {
        const b = state.bills.find((x) => x.id === d.id);
        if (!b) return null;
        body = (
          <>
            <Invoice state={state} bill={b} />
            <div className="form-actions invoice-actions">
              {balance(state, b) > 0 && (
                <Button
                  icon={Plus}
                  onClick={() => open({ type: "pay", id: b.id })}
                >
                  Record payment
                </Button>
              )}
              <Button
                icon={Printer}
                onClick={() =>
                  printDocument(<Invoice state={state} bill={b} />)
                }
              >
                Print / Save PDF
              </Button>
              <Button
                kind="primary"
                icon={Share2}
                disabled={sharing}
                onClick={() => sharePdf(b)}
              >
                {sharing ? "Preparing…" : "Share PDF"}
              </Button>
            </div>
          </>
        );
        break;
      }
      case "receipt": {
        const p = state.payments.find((x) => x.id === d.id);
        if (!p) return null;
        body = (
          <>
            <Receipt state={state} payment={p} />
            <div className="form-actions">
              <Button
                kind="primary"
                icon={Printer}
                onClick={() =>
                  printDocument(<Receipt state={state} payment={p} />)
                }
              >
                Print / Save PDF
              </Button>
            </div>
          </>
        );
        break;
      }
      case "user-create":
        body = (
          <UserForm
            {...common}
            submit={(v) => userAction("/admin/users", "POST", v)}
          />
        );
        break;
      case "user-edit":
        body = (
          <UserForm
            {...common}
            user={d.user}
            submit={(v) => userAction("/admin/users/" + d.user.id, "PUT", v)}
          />
        );
        break;
      case "password":
        body = (
          <PasswordForm
            {...common}
            submit={(v) => userAction("/auth/password", "POST", v)}
          />
        );
        break;
      default:
        return null;
    }
    return (
      <Modal
        key={d.type + ":" + (d.id ?? "")}
        title={titles[d.type]}
        onClose={close}
        busy={busy}
      >
        {body}
      </Modal>
    );
  }
  const initials = user.name.slice(0, 1).toUpperCase();
  return (
    <>
      <div className={"shell" + (sidebarHidden ? " sidebar-hidden" : "")}>
        {mobile && sidebar && (
          <button
            type="button"
            className="sidebar-scrim"
            aria-label="Close navigation"
            tabIndex={-1}
            onClick={closeSidebar}
          />
        )}
        <aside
          id="main-sidebar"
          className={"sidebar " + (sidebar ? "open" : "")}
          inert={(mobile ? !sidebar : sidebarHidden) ? true : undefined}
        >
          <div className="brand">
            <img ref={brandLogo} src="/logo.png" alt="Vanniyan emblem" />
            <div>
              <strong>VANNIYAN</strong>
              <span>BUNGALOW</span>
            </div>
            {mobile && (
              <button
                ref={drawerCloseRef}
                className="drawer-close"
                type="button"
                aria-label="Close navigation"
                onClick={closeSidebar}
              >
                <X size={19} />
              </button>
            )}
          </div>
          <div className="workspace-label">MANAGEMENT</div>
          <nav aria-label="Main navigation">
            {NAV.filter(([, , , onlyAdmin]) => !onlyAdmin || admin).map(
              ([key, label, Icon]) => (
                <button
                  key={key}
                  className={"nav-button " + (page === key ? "active" : "")}
                  aria-current={page === key ? "page" : undefined}
                  aria-label={label}
                  title={label}
                  onClick={() => go(key)}
                >
                  <Icon />
                  <span>{label}</span>
                </button>
              ),
            )}
          </nav>
          <div className="sidebar-bottom">
            <div className="property">
              <span className="property-icon">VB</span>
              <div>
                <b>Vanniyan Bungalow</b>
                <small>14 guest rooms</small>
              </div>
            </div>
            <div className="admin">
              <span className="avatar">{initials}</span>
              <div>
                <b>{user.name}</b>
                <small>{admin ? "Administrator" : "Staff"}</small>
              </div>
              <button
                className="logout-icon"
                aria-label="Sign out"
                title="Sign out"
                onClick={logout}
              >
                <LogOut size={17} />
              </button>
            </div>
            <p className="sidebar-credit">
              Developed by <strong>Prime Technologies</strong>
            </p>
          </div>
        </aside>
        <main className="main" inert={mobile && sidebar ? true : undefined}>
          <header className="topbar">
            <button
              ref={toggleRef}
              className="icon-btn sidebar-toggle"
              type="button"
              aria-controls="main-sidebar"
              aria-expanded={mobile ? sidebar : !sidebarHidden}
              aria-label={
                mobile
                  ? sidebar
                    ? "Close navigation"
                    : "Open navigation"
                  : sidebarHidden
                    ? "Show sidebar"
                    : "Hide sidebar"
              }
              title={
                mobile
                  ? "Toggle navigation"
                  : sidebarHidden
                    ? "Show sidebar"
                    : "Hide sidebar"
              }
              onClick={toggleSidebar}
            >
              <Menu />
            </button>
            <div className="breadcrumb">
              Management <span>/</span>{" "}
              <b>{NAV.find(([k]) => k === page)?.[1]}</b>
            </div>
            <div className="top-actions">
              <span
                className={
                  "storage " + (loadError ? "error" : busy ? "" : "online")
                }
              >
                <i />
                {busy
                  ? "Saving…"
                  : loadError
                    ? "Not connected"
                    : loading
                      ? "Connecting"
                      : "MongoDB synced"}
              </span>
              <button
                className="icon-btn"
                title="Refresh records"
                aria-label="Refresh records"
                onClick={load}
                disabled={busy}
              >
                <RefreshCw />
              </button>
              <button
                className="top-avatar account-button"
                aria-label="Change account password"
                title="Change password"
                onClick={() => open({ type: "password" })}
              >
                {initials}
              </button>
            </div>
          </header>
          <div className="content">
            {loading ? (
              <div className="loading">Loading property records…</div>
            ) : loadError ? (
              <div className="notice error-note">
                <b>Unable to load your records.</b>
                <p>{loadError}</p>
                <Button kind="primary" onClick={load}>
                  Try again
                </Button>
              </div>
            ) : (
              state && <View key={page} {...props} />
            )}
          </div>
        </main>
      </div>
      {renderDialog()}
      {toast && (
        <div className={"toast " + (toast.error ? "error" : "")} role="status">
          {toast.message}
        </div>
      )}
      <div id="print-area">{print}</div>
    </>
  );
}
function App() {
  const [user, setUser] = useState(null),
    [loading, setLoading] = useState(true);
  useEffect(() => {
    let done = false;
    api("/auth/me")
      .then((x) => !done && setUser(x.user))
      .catch(() => {})
      .finally(() => !done && setLoading(false));
    return () => {
      done = true;
    };
  }, []);
  const logout = useCallback(() => {
    setUser(null);
    location.hash = "";
  }, []);
  if (loading)
    return (
      <div className="login-loading">
        <img src="/logo.png" alt="Vanniyan Bungalow" />
        <p>Loading management portal…</p>
      </div>
    );
  return user ? (
    <Management user={user} onLogout={logout} />
  ) : (
    <Login onLogin={setUser} />
  );
}
createRoot(document.getElementById("root")).render(<App />);
