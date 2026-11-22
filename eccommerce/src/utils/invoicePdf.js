const cleanText = (value) =>
  String(value ?? "")
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[₹]/g, "INR ")
    .replace(/[^\x20-\x7E]/g, " ")
    .replace(/\s+/g, " ")
    .trim();

const escapePdfText = (value) =>
  cleanText(value).replace(/\\/g, "\\\\").replace(/\(/g, "\\(").replace(/\)/g, "\\)");

const money = (value, currency = "INR") => {
  const amount = Number(value ?? 0);
  const formatted = Number.isFinite(amount)
    ? new Intl.NumberFormat("en-IN", {
      minimumFractionDigits: 2,
      maximumFractionDigits: 2,
    }).format(amount)
    : "0.00";
  return `${currency || "INR"} ${formatted}`;
};

const date = (value) => {
  if (!value) return "Date unavailable";
  const parsed = new Date(value);
  if (Number.isNaN(parsed.getTime())) return cleanText(value);
  return new Intl.DateTimeFormat("en-IN", {
    day: "2-digit",
    month: "short",
    year: "numeric",
  }).format(parsed);
};

const wrapText = (value, maxLength = 62) => {
  const words = cleanText(value).split(" ").filter(Boolean);
  const lines = [];
  let line = "";

  words.forEach((word) => {
    const chunks = word.match(new RegExp(`.{1,${maxLength}}`, "g")) ?? [word];
    chunks.forEach((chunk) => {
      if (!line) {
        line = chunk;
      } else if (`${line} ${chunk}`.length <= maxLength) {
        line += ` ${chunk}`;
      } else {
        lines.push(line);
        line = chunk;
      }
    });
  });

  if (line) lines.push(line);
  return lines.length ? lines : [""];
};

const textWidth = (value, size) => cleanText(value).length * size * 0.52;

function createInvoicePages(order) {
  const pages = [];
  let commands = [];
  let y = 0;
  const currency = order.currency || "INR";
  const customerName = order.shippingName || order.user?.fullName || "Customer";
  const orderNumber = order.orderNumber || order.id || "Order";

  const text = (value, x, baseline, size = 9, bold = false, color = "0.12 0.12 0.12") => {
    commands.push(
      `${color} rg BT /${bold ? "F2" : "F1"} ${size} Tf 1 0 0 1 ${x.toFixed(2)} ${baseline.toFixed(2)} Tm (${escapePdfText(value)}) Tj ET`,
    );
  };

  const line = (x1, y1, x2, y2, color = "0.86 0.86 0.84", width = 0.7) => {
    commands.push(`${color} RG ${width} w ${x1} ${y1} m ${x2} ${y2} l S`);
  };

  const fillRect = (x, bottom, width, height, color = "0.96 0.95 0.93") => {
    commands.push(`${color} rg ${x} ${bottom} ${width} ${height} re f`);
  };

  const addPage = (continued = false) => {
    if (commands.length) pages.push(commands);
    commands = [];
    y = 790;

    text("CISECO", 48, y, 15, true);
    text("ORDER INVOICE", 412, y + 1, 9, true, "0.38 0.38 0.36");
    if (continued) text("CONTINUED", 480, y - 13, 7, false, "0.55 0.55 0.53");
    line(48, 770, 547, 770, "0.12 0.12 0.12", 1.2);

    if (continued) {
      y = 738;
      drawItemsHeader();
    }
  };

  const drawItemsHeader = () => {
    fillRect(48, y - 7, 499, 25);
    text("ITEM DESCRIPTION", 56, y + 1, 7, true, "0.38 0.38 0.36");
    text("QTY", 374, y + 1, 7, true, "0.38 0.38 0.36");
    text("UNIT PRICE", 415, y + 1, 7, true, "0.38 0.38 0.36");
    text("AMOUNT", 495, y + 1, 7, true, "0.38 0.38 0.36");
    y -= 29;
  };

  addPage();
  text(`Invoice ${orderNumber}`, 48, 742, 19, true);
  text(`Invoice date  ${date(order.placedAt)}`, 48, 724, 9, false, "0.42 0.42 0.40");
  text(`Payment status  ${order.paymentStatus || order.status || "Pending"}`, 48, 708, 9, false, "0.42 0.42 0.40");
  text(`Order status  ${order.status || "Pending"}`, 48, 692, 9, false, "0.42 0.42 0.40");

  text("BILL TO", 48, 657, 8, true, "0.42 0.42 0.40");
  text(customerName, 48, 641, 10, true);
  text(order.user?.email || "", 48, 626, 8.5, false, "0.32 0.32 0.30");
  text(order.shippingPhone || order.user?.phone || "", 48, 612, 8.5, false, "0.32 0.32 0.30");

  text("SHIP TO", 315, 657, 8, true, "0.42 0.42 0.40");
  const addressLines = [
    order.shippingLine1,
    order.shippingLine2,
    [order.shippingCity, order.shippingState, order.shippingPostalCode].filter(Boolean).join(", "),
    order.shippingCountry === "IN" ? "India" : order.shippingCountry,
  ].filter(Boolean);
  text(customerName, 315, 641, 10, true);
  addressLines.slice(0, 4).forEach((addressLine, index) => {
    text(addressLine, 315, 626 - index * 14, 8.5, false, "0.32 0.32 0.30");
  });

  const paymentReference = order.payments?.find((payment) => payment.providerPaymentId)?.providerPaymentId;
  const rawProvider = order.payments?.[0]?.provider || "Online payment";
  const provider = rawProvider === "razorpay" ? "Razorpay" : rawProvider;
  text(`Payment method  ${provider}`, 48, 563, 8.5, false, "0.32 0.32 0.30");
  if (paymentReference) text(`Payment reference  ${paymentReference}`, 48, 549, 8.5, false, "0.32 0.32 0.30");

  y = 518;
  drawItemsHeader();

  const items = Array.isArray(order.items) ? order.items : [];
  items.forEach((item) => {
    const description = [item.productName || "Item", item.variantTitle, item.sku ? `SKU ${item.sku}` : ""]
      .filter(Boolean)
      .join(" · ");
    const descriptionLines = wrapText(description, 56);
    const rowHeight = Math.max(27, descriptionLines.length * 11 + 10);

    if (y - rowHeight < 205) {
      addPage(true);
    }

    descriptionLines.forEach((descriptionLine, index) => {
      text(descriptionLine, 56, y - 1 - index * 11, 8.5, index === 0);
    });
    text(String(item.quantity ?? 1), 380, y - 1, 8.5);

    const unitPrice = money(item.unitPrice, currency);
    text(unitPrice, 415, y - 1, 8.1);
    const lineTotal = money(item.lineTotal ?? Number(item.unitPrice ?? 0) * Number(item.quantity ?? 1), currency);
    text(lineTotal, 547 - textWidth(lineTotal, 8.1), y - 1, 8.1, true);

    y -= rowHeight;
    line(48, y, 547, y, "0.91 0.91 0.89", 0.45);
    y -= 8;
  });

  if (y < 202) addPage(true);

  const summaryRows = [
    ["Subtotal", money(order.subtotal, currency)],
    ...(Number(order.discount) > 0 ? [["Discount", `-${money(order.discount, currency)}`]] : []),
    ["Shipping", money(order.shippingFee, currency)],
    ["Tax", money(order.tax, currency)],
  ];
  y -= 10;
  summaryRows.forEach(([label, value]) => {
    text(label, 355, y, 8.5, false, "0.38 0.38 0.36");
    text(value, 547 - textWidth(value, 8.5), y, 8.5);
    y -= 15;
  });
  line(355, y + 5, 547, y + 5, "0.12 0.12 0.12", 0.9);
  y -= 13;
  const total = money(order.total, currency);
  text("TOTAL", 355, y, 10, true);
  text(total, 547 - textWidth(total, 10), y, 10, true);

  pages.push(commands);

  pages.forEach((page, index) => {
    page.push("0.88 0.88 0.86 RG 0.6 w 48 49 m 547 49 l S");
    page.push(`0.48 0.48 0.46 rg BT /F1 7 Tf 1 0 0 1 48 34 Tm (Generated electronically from the order record) Tj ET`);
    const pageLabel = `Page ${index + 1} of ${pages.length}`;
    const pageLabelX = 547 - pageLabel.length * 7 * 0.52;
    page.push(`0.48 0.48 0.46 rg BT /F1 7 Tf 1 0 0 1 ${pageLabelX.toFixed(2)} 34 Tm (${pageLabel}) Tj ET`);
  });

  return pages;
}

function createPdfBytes(pageCommands) {
  const objects = new Map();
  const pageObjectIds = pageCommands.map((_, index) => 5 + index * 2);
  const contentsObjectIds = pageCommands.map((_, index) => 6 + index * 2);
  const infoId = 5 + pageCommands.length * 2;

  objects.set(1, `<< /Type /Catalog /Pages 2 0 R >>`);
  objects.set(2, `<< /Type /Pages /Kids [${pageObjectIds.map((id) => `${id} 0 R`).join(" ")}] /Count ${pageCommands.length} >>`);
  objects.set(3, `<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica /Encoding /WinAnsiEncoding >>`);
  objects.set(4, `<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold /Encoding /WinAnsiEncoding >>`);

  pageCommands.forEach((page, index) => {
    const pageId = pageObjectIds[index];
    const streamId = contentsObjectIds[index];
    const stream = `${page.join("\n")}\n`;
    objects.set(
      pageId,
      `<< /Type /Page /Parent 2 0 R /MediaBox [0 0 595 842] /Resources << /Font << /F1 3 0 R /F2 4 0 R >> >> /Contents ${streamId} 0 R >>`,
    );
    objects.set(streamId, `<< /Length ${stream.length} >>\nstream\n${stream}endstream`);
  });
  objects.set(infoId, `<< /Title (Order invoice) /Creator (Ciseco Store) >>`);

  const maxId = infoId;
  let pdf = "%PDF-1.4\n";
  const offsets = new Array(maxId + 1).fill(0);
  for (let id = 1; id <= maxId; id += 1) {
    offsets[id] = pdf.length;
    pdf += `${id} 0 obj\n${objects.get(id)}\nendobj\n`;
  }

  const xrefOffset = pdf.length;
  pdf += `xref\n0 ${maxId + 1}\n0000000000 65535 f \n`;
  for (let id = 1; id <= maxId; id += 1) {
    pdf += `${String(offsets[id]).padStart(10, "0")} 00000 n \n`;
  }
  pdf += `trailer\n<< /Size ${maxId + 1} /Root 1 0 R /Info ${infoId} 0 R >>\nstartxref\n${xrefOffset}\n%%EOF`;

  return new TextEncoder().encode(pdf);
}

export function downloadInvoicePdf(order) {
  const pdfBytes = createPdfBytes(createInvoicePages(order));
  const blob = new Blob([pdfBytes], { type: "application/pdf" });
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement("a");
  const fileId = cleanText(order.orderNumber || order.id || "order").replace(/[^a-zA-Z0-9_-]/g, "-");

  anchor.href = url;
  anchor.download = `Invoice-${fileId || "order"}.pdf`;
  anchor.rel = "noopener";
  if ("download" in anchor) {
    document.body.appendChild(anchor);
    anchor.click();
    anchor.remove();
  } else {
    window.open(url, "_blank", "noopener,noreferrer");
  }
  window.setTimeout(() => URL.revokeObjectURL(url), 60_000);
}
