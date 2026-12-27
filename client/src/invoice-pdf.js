// Browser-only, dependency-free invoice PDF generation. The invoice is rendered
// at print resolution so local-script tenant and room names use browser fonts.
// The resulting image is embedded in a single-page A4 PDF, not uploaded anywhere.
import {
  money,
  round,
  monthLabel,
  billRoomLabel,
  billPaid,
  balance,
  billStatus,
} from "../../shared/domain.js";

const A4_WIDTH = 595.28,
  A4_HEIGHT = 841.89;
const encoder = new TextEncoder();
export function jpegToPdf(jpeg, width, height) {
  if (
    !(jpeg instanceof Uint8Array) ||
    jpeg.length < 4 ||
    jpeg[0] !== 255 ||
    jpeg[1] !== 216 ||
    !Number.isInteger(width) ||
    !Number.isInteger(height) ||
    width <= 0 ||
    height <= 0
  )
    throw Error("Unable to encode the invoice image.");
  const parts = [],
    offsets = [0];
  let length = 0;
  function append(value) {
    const bytes = typeof value === "string" ? encoder.encode(value) : value;
    parts.push(bytes);
    length += bytes.length;
  }
  function object(id, contents) {
    offsets[id] = length;
    append(id + " 0 obj\n");
    for (const part of contents) append(part);
    append("\nendobj\n");
  }
  append("%PDF-1.4\n");
  append(new Uint8Array([37, 226, 227, 207, 211, 10]));
  object(1, ["<< /Type /Catalog /Pages 2 0 R >>"]);
  object(2, ["<< /Type /Pages /Kids [3 0 R] /Count 1 >>"]);
  object(3, [
    `<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${A4_WIDTH} ${A4_HEIGHT}] /Resources << /XObject << /Invoice 4 0 R >> >> /Contents 5 0 R >>`,
  ]);
  object(4, [
    `<< /Type /XObject /Subtype /Image /Width ${width} /Height ${height} /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length ${jpeg.length} >>\nstream\n`,
    jpeg,
    "\nendstream",
  ]);
  const draw = `q\n${A4_WIDTH} 0 0 ${A4_HEIGHT} 0 0 cm\n/Invoice Do\nQ\n`;
  object(5, [
    `<< /Length ${encoder.encode(draw).length} >>\nstream\n`,
    draw,
    "endstream",
  ]);
  const xref = length;
  append("xref\n0 6\n0000000000 65535 f \n");
  for (let i = 1; i <= 5; i++)
    append(String(offsets[i]).padStart(10, "0") + " 00000 n \n");
  append(`trailer\n<< /Size 6 /Root 1 0 R >>\nstartxref\n${xref}\n%%EOF\n`);
  return new Blob(parts, { type: "application/pdf" });
}

export function invoicePdfData(state, bill) {
  return {
    property: state.settings.property || "Vanniyan Bungalow",
    address: state.settings.address || "Monthly guest-home rental",
    phone: state.settings.phone,
    number: bill.number,
    month: monthLabel(bill.month),
    tenant: bill.tenant,
    room: billRoomLabel(bill),
    issued: bill.issued,
    due: bill.due,
    status: billStatus(state, bill),
    rent: bill.rent,
    previous: bill.previous,
    current: bill.current,
    units: bill.units,
    rate: bill.rate,
    // Use the amount from the issued invoice, not the current tariff or
    // a new multiplication that could round differently from the saved bill.
    usage: round(bill.electricity - bill.fixed),
    fixed: bill.fixed,
    electricity: bill.electricity,
    total: bill.total,
    paid: billPaid(state, bill.id),
    balance: balance(state, bill),
  };
}
export function invoicePdfFilename(bill) {
  return (
    (String(bill.number || "Monthly-Invoice")
      .replace(/[^a-zA-Z0-9_-]/g, "-")
      .slice(0, 100) || "Monthly-Invoice") + ".pdf"
  );
}

function drawInvoice(ctx, data, logo) {
  const M = 38,
    W = A4_WIDTH - M * 2,
    R = A4_WIDTH - M;
  const ink = "#282323",
    muted = "#6d625e",
    brand = "#8e2429",
    line = "#e6ddd6";
  const font = (size, bold = false) => {
    ctx.font = `${bold ? "700" : "400"} ${size}px Arial, "Segoe UI", "Noto Sans", "Noto Sans Tamil", "Noto Sans Sinhala", "Nirmala UI", sans-serif`;
  };
  function text(
    value,
    x,
    y,
    size = 12,
    color = ink,
    bold = false,
    align = "left",
  ) {
    font(size, bold);
    ctx.fillStyle = color;
    ctx.textAlign = align;
    ctx.textBaseline = "top";
    ctx.fillText(String(value ?? ""), x, y);
    ctx.textAlign = "left";
  }
  function wrap(value, width, size, bold) {
    font(size, bold);
    const lines = [];
    // Preserve line breaks and wrap long, unbroken names/addresses by grapheme.
    const graphemes = (s) =>
      typeof Intl.Segmenter === "function"
        ? [
            ...new Intl.Segmenter(undefined, {
              granularity: "grapheme",
            }).segment(s),
          ].map((x) => x.segment)
        : Array.from(s);
    for (const paragraph of String(value ?? "").split(/\r?\n/)) {
      let current = "";
      for (const word of paragraph.trim().split(/\s+/)) {
        if (
          ctx.measureText(current ? current + " " + word : word).width <= width
        ) {
          current = current ? current + " " + word : word;
          continue;
        }
        if (current) {
          lines.push(current);
          current = "";
        }
        if (ctx.measureText(word).width <= width) {
          current = word;
          continue;
        }
        for (const part of graphemes(word)) {
          if (current && ctx.measureText(current + part).width > width) {
            lines.push(current);
            current = "";
          }
          current += part;
        }
      }
      lines.push(current);
    }
    return lines;
  }
  function block(
    value,
    x,
    y,
    width,
    size = 12,
    color = ink,
    bold = false,
    leading = size * 1.35,
  ) {
    for (const row of wrap(value, width, size, bold)) {
      text(row, x, y, size, color, bold);
      y += leading;
    }
    return y;
  }
  function rule(y, color = line) {
    ctx.strokeStyle = color;
    ctx.lineWidth = 0.8;
    ctx.beginPath();
    ctx.moveTo(M, y);
    ctx.lineTo(R, y);
    ctx.stroke();
  }
  function pair(label, value, x, y, width) {
    text(label, x, y, 9.5, muted, true);
    return block(value, x, y + 15, width, 12, ink, true) + 6;
  }
  function item(desc, value, y, detail = "") {
    const descriptionWidth = W - 160;
    let bottom = block(desc, M + 10, y + 11, descriptionWidth, 12, ink, true);
    if (detail)
      bottom = block(detail, M + 10, bottom + 3, descriptionWidth, 10, muted);
    text(money(value), R - 10, y + 11, 12, ink, true, "right");
    const next = Math.max(y + 39, bottom + 10);
    rule(next);
    return next;
  }
  ctx.fillStyle = brand;
  ctx.fillRect(0, 0, A4_WIDTH, 7);
  let y = 34;
  const hasLogo =
    logo?.complete && logo.naturalWidth > 0 && logo.naturalHeight > 0;
  const left = hasLogo ? M + 76 : M;
  if (hasLogo) {
    const ratio = Math.min(64 / logo.naturalWidth, 64 / logo.naturalHeight);
    ctx.drawImage(
      logo,
      M + (64 - logo.naturalWidth * ratio) / 2,
      y + (64 - logo.naturalHeight * ratio) / 2,
      logo.naturalWidth * ratio,
      logo.naturalHeight * ratio,
    );
  }
  let header = block(data.property, left, y, R - left, 21, brand, true);
  header = block(data.address, left, header + 2, R - left, 11, muted);
  if (data.phone)
    header = block(data.phone, left, header + 1, R - left, 11, muted);
  y = Math.max(header, y + 64) + 17;
  rule(y, brand);
  y += 20;
  text("MONTHLY RENTAL INVOICE", M, y, 19, ink, true);
  y += 31;
  const col = (W - 24) / 2;
  y =
    Math.max(
      pair("INVOICE NUMBER", data.number, M, y, col),
      pair("BILLING MONTH", data.month, M + col + 24, y, col),
    ) + 8;
  y =
    Math.max(
      pair("TENANT", data.tenant, M, y, col),
      pair("ROOM", data.room, M + col + 24, y, col),
    ) + 8;
  y =
    Math.max(
      pair("ISSUED ON", data.issued, M, y, col),
      pair("DUE DATE", data.due, M + col + 24, y, col),
    ) + 8;
  y = pair("STATUS", data.status, M, y, W) + 8;

  ctx.fillStyle = "#f7f1ed";
  ctx.fillRect(M, y, W, 29);
  text("DESCRIPTION", M + 10, y + 9, 10, muted, true);
  text("AMOUNT", R - 10, y + 9, 10, muted, true, "right");
  y += 29;
  y = item("Monthly room rent", data.rent, y);
  y = item(
    "Electricity usage",
    data.usage,
    y,
    `${data.previous} to ${data.current} kWh\n${data.units} units × ${money(data.rate)} / kWh`,
  );
  y = item("Fixed electricity charge", data.fixed, y);
  y += 19;
  text("Total electricity charge", M + 10, y, 12, muted);
  text(money(data.electricity), R - 10, y, 12, ink, true, "right");
  y += 26;
  text("Total invoice", M + 10, y, 12, ink, true);
  text(money(data.total), R - 10, y, 12, ink, true, "right");
  y += 26;
  text("Payments received", M + 10, y, 12, muted);
  text(money(data.paid), R - 10, y, 12, ink, true, "right");
  y += 28;
  ctx.fillStyle = "#f8edea";
  ctx.fillRect(M, y, W, 48);
  ctx.fillStyle = brand;
  ctx.fillRect(M, y, 4, 48);
  text("BALANCE DUE", M + 13, y + 16, 12, brand, true);
  text(money(data.balance), R - 11, y + 12, 19, brand, true, "right");
  y += 65;
  y = block(
    "Thank you for staying at " + data.property + ".",
    M,
    y,
    W,
    10,
    muted,
  );
  // Place the developer credit at the bottom of the page; unusually long
  // invoice content is still measured and fitted by createInvoicePdf.
  y = Math.max(y + 14, A4_HEIGHT - 66);
  rule(y);
  text(
    "Developed by Prime Technologies",
    A4_WIDTH / 2,
    y + 10,
    10,
    muted,
    true,
    "center",
  );
  return y + 24;
}

export function createInvoicePdf(state, bill, logo) {
  const canvas = document.createElement("canvas"),
    scale = 2.5;
  canvas.width = Math.round(A4_WIDTH * scale);
  canvas.height = Math.round(A4_HEIGHT * scale);
  const ctx = canvas.getContext("2d", { alpha: false });
  if (!ctx) throw Error("PDF generation is unavailable in this browser.");
  const sx = canvas.width / A4_WIDTH,
    sy = canvas.height / A4_HEIGHT;
  const clear = () => {
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.fillStyle = "#fff";
    ctx.fillRect(0, 0, canvas.width, canvas.height);
  };
  const data = invoicePdfData(state, bill);
  clear();
  ctx.setTransform(sx, 0, 0, sy, 0, 0);
  const end = drawInvoice(ctx, data, logo);
  // Keep exceptionally long property addresses or names on the same A4 page.
  if (end > A4_HEIGHT - 30) {
    const fit = (A4_HEIGHT - 30) / end;
    clear();
    ctx.setTransform(
      sx * fit,
      0,
      0,
      sy * fit,
      (canvas.width - canvas.width * fit) / 2,
      0,
    );
    drawInvoice(ctx, data, logo);
  }
  const encoded = canvas.toDataURL("image/jpeg", 0.96).split(",")[1];
  if (!encoded) throw Error("Unable to render this invoice as a PDF.");
  const bytes = Uint8Array.from(atob(encoded), (ch) => ch.charCodeAt(0));
  const pdf = jpegToPdf(bytes, canvas.width, canvas.height);
  return new File([pdf], invoicePdfFilename(bill), { type: "application/pdf" });
}

// Invoke synchronously from a user click, before any asynchronous work, to keep
// the browser's transient activation for the native share sheet. Cancel is not
// a failure; unsupported sharing falls back to a normal private download.
export async function shareOrDownloadPdf(file, nav, save) {
  let supported = false;
  try {
    supported =
      typeof nav?.share === "function" &&
      typeof nav?.canShare === "function" &&
      nav.canShare({ files: [file] });
  } catch {
    /* fallback */
  }
  if (supported) {
    try {
      await nav.share({ files: [file], title: "Monthly rental invoice" });
      return "shared";
    } catch (err) {
      if (err?.name === "AbortError") return "cancelled";
    }
  }
  save(file.name, file, "application/pdf");
  return "downloaded";
}
