import { SELLER } from "./seller";

const withoutAccents = (value) =>
  String(value ?? "")
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "");

const cleanText = (value) =>
  withoutAccents(value)
    .replace(/[₹]/g, "INR ")
    .replace(/[^\x20-\x7E]/g, " ")
    .replace(/\s+/g, " ")
    .trim();

/** Has this text letters or digits that the two fonts of the invoice lack, like those of Hindi? */
const needsDrawing = (value) => /(?![\x20-\x7E])[\p{L}\p{N}]/u.test(withoutAccents(value));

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
    timeZone: "Asia/Kolkata",
  }).format(parsed);
};

// How wide the characters from space to "~" are in the two fonts of the invoice,
// in thousandths of the font size.
const HELVETICA = [
  278, 278, 355, 556, 556, 889, 667, 191, 333, 333, 389, 584, 278, 333, 278, 278, 556, 556, 556,
  556, 556, 556, 556, 556, 556, 556, 278, 278, 584, 584, 584, 556, 1015, 667, 667, 722, 722, 667,
  611, 778, 722, 278, 500, 667, 556, 833, 722, 778, 667, 778, 722, 667, 611, 722, 667, 944, 667,
  667, 611, 278, 278, 278, 469, 556, 333, 556, 556, 500, 556, 556, 278, 556, 556, 222, 222, 500,
  222, 833, 556, 556, 556, 556, 333, 500, 278, 556, 500, 722, 500, 500, 500, 334, 260, 334, 584,
];
const HELVETICA_BOLD = [
  278, 333, 474, 556, 556, 889, 722, 238, 333, 333, 389, 584, 278, 333, 278, 278, 556, 556, 556,
  556, 556, 556, 556, 556, 556, 556, 333, 333, 584, 584, 584, 611, 975, 722, 722, 722, 722, 667,
  611, 778, 722, 278, 556, 722, 611, 833, 722, 778, 667, 778, 722, 667, 611, 722, 667, 944, 667,
  667, 611, 333, 278, 333, 584, 556, 333, 556, 611, 556, 611, 556, 333, 611, 611, 278, 278, 556,
  278, 889, 611, 611, 611, 611, 389, 556, 333, 611, 556, 778, 556, 556, 500, 389, 280, 389, 584,
];

const DOTS = 6; // for each point of the page, which makes 432 dpi

let canvas;
/** Here the browser writes what those fonts cannot. It has letters for every script. */
const brush = (size, bold) => {
  canvas ??= document.createElement("canvas");
  const context = canvas.getContext("2d", { willReadFrequently: true });
  context.font = `${bold ? "bold " : ""}${size * DOTS}px Helvetica, Arial, sans-serif`;
  return context;
};

/** A text as a picture, with an empty dot on every side. Four dots make one hex digit. */
const drawText = (value, size, bold) => {
  const box = brush(size, bold).measureText(value);
  const left = Math.ceil(box.actualBoundingBoxLeft) + 1;
  const above = Math.ceil(box.actualBoundingBoxAscent) + 1;
  const width = Math.ceil((left + box.actualBoundingBoxRight + 1) / 8) * 8; // whole bytes
  const height = above + Math.ceil(box.actualBoundingBoxDescent) + 1;

  Object.assign(canvas, { width, height }); // makes it forget its font
  const context = brush(size, bold);
  context.fillText(value, left, above);
  const { data } = context.getImageData(0, 0, width, height);
  let dots = "";
  for (let i = 3; i < data.length; i += 16) {
    dots += [0, 4, 8, 12].reduce((digit, next) => digit * 2 + (data[i + next] > 127 ? 1 : 0), 0).toString(16);
  }
  return { dots, width, height, left, above };
};

const textWidth = (value, size, bold = false) => {
  if (needsDrawing(value)) return brush(size, bold).measureText(value).width / DOTS;
  const widths = bold ? HELVETICA_BOLD : HELVETICA;
  const width = [...cleanText(value)].reduce((sum, character) => sum + widths[character.charCodeAt(0) - 32], 0);
  return (width * size) / 1000;
};

/** Breaks a text into lines of at most `width`, inside a word only if the word alone is wider. */
const wrapText = (value, width, size, bold = false) => {
  const fits = (candidate) => textWidth(candidate, size, bold) <= width;
  const words = needsDrawing(value) ? value.trim().split(/\s+/) : cleanText(value).split(" ");
  const lines = [];
  let line = "";

  words.forEach((word) => {
    const longer = line ? `${line} ${word}` : word;
    if (fits(longer)) {
      line = longer;
      return;
    }
    if (line) lines.push(line);
    line = "";
    (word.match(/.\p{M}*/gsu) ?? []).forEach((letter) => { // together with its vowel signs
      if (!fits(line + letter)) {
        lines.push(line);
        line = "";
      }
      line += letter;
    });
  });

  return [...lines, line];
};

function createInvoicePages(order) {
  const pages = [];
  const pictures = [];
  let commands = [];
  let y = 0;
  const currency = order.currency || "INR";
  const customerName = order.shippingName || order.user?.fullName || "Customer";
  const orderNumber = order.orderNumber || order.id || "Order";

  const text = (value, x, baseline, size = 9, bold = false, color = "0.12 0.12 0.12") => {
    if (needsDrawing(value)) {
      const { left, above, ...picture } = drawText(value, size, bold);
      pictures.push(picture);
      const place = [picture.width, 0, 0, picture.height, x * DOTS - left, baseline * DOTS - (picture.height - above)];
      commands.push(`q ${color} rg ${place.map((dots) => (dots / DOTS).toFixed(2)).join(" ")} cm /P${pictures.length} Do Q`);
      return;
    }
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
    y = 738;

    text("eco", 48, 790, 15, true);
    text("ORDER INVOICE", 412, 791, 9, true, "0.38 0.38 0.36");
    if (continued) text("CONTINUED", 480, 777, 7, false, "0.55 0.55 0.53");
    line(48, 770, 547, 770, "0.12 0.12 0.12", 1.2);
  };

  const drawItemsHeader = () => {
    fillRect(48, y - 7, 499, 25);
    text("ITEM DESCRIPTION", 56, y + 1, 7, true, "0.38 0.38 0.36");
    text("QTY", 374, y + 1, 7, true, "0.38 0.38 0.36");
    text("UNIT PRICE", 415, y + 1, 7, true, "0.38 0.38 0.36");
    text("AMOUNT", 495, y + 1, 7, true, "0.38 0.38 0.36");
    y -= 29;
  };

  /** A heading with a name and details under it. Returns how far down they reach. */
  const drawContact = (heading, name, details, x, top) => {
    const columnWidth = 232;
    text(heading, x, top, 8, true, "0.42 0.42 0.40");
    let baseline = top - 4;
    wrapText(name, columnWidth, 10, true).forEach((nameLine) => {
      baseline -= 12;
      text(nameLine, x, baseline, 10, true);
    });
    baseline -= 1;
    details.filter(Boolean).flatMap((detail) => wrapText(detail, columnWidth, 8.5)).forEach((detailLine) => {
      baseline -= 14;
      text(detailLine, x, baseline, 8.5, false, "0.32 0.32 0.30");
    });
    return baseline;
  };

  addPage();
  text(`Invoice ${orderNumber}`, 48, 742, 19, true);
  text(`Invoice date  ${date(order.placedAt)}`, 48, 724, 9, false, "0.42 0.42 0.40");
  text(`Payment status  ${order.paymentStatus || order.status || "Pending"}`, 48, 708, 9, false, "0.42 0.42 0.40");
  text(`Order status  ${order.status || "Pending"}`, 48, 692, 9, false, "0.42 0.42 0.40");

  const sellerEnd = drawContact("SOLD BY", SELLER.name, [
    ...SELLER.address,
    SELLER.gstin && `GSTIN ${SELLER.gstin}`,
    SELLER.pan && `PAN ${SELLER.pan}`,
  ], 315, 724);

  // Names and addresses that need more lines push the rest of the page down.
  const contactsTop = Math.min(692, sellerEnd) - 35;
  const billToEnd = drawContact("BILL TO", customerName, [
    order.user?.email,
    order.shippingPhone || order.user?.phone,
  ], 48, contactsTop);
  const shipToEnd = drawContact("SHIP TO", customerName, [
    order.shippingLine1,
    order.shippingLine2,
    [order.shippingCity, order.shippingState, order.shippingPostalCode].filter(Boolean).join(", "),
    order.shippingCountry === "IN" ? "India" : order.shippingCountry,
  ], 315, contactsTop);
  y = Math.min(contactsTop - 73, billToEnd, shipToEnd) - 21;

  const paymentReference = order.payments?.find((payment) => payment.providerPaymentId)?.providerPaymentId;
  const rawProvider = order.payments?.[0]?.provider || "Online payment";
  const provider = rawProvider === "razorpay" ? "Razorpay" : rawProvider;
  text(`Payment method  ${provider}`, 48, y, 8.5, false, "0.32 0.32 0.30");
  if (paymentReference) text(`Payment reference  ${paymentReference}`, 48, y - 14, 8.5, false, "0.32 0.32 0.30");

  y -= 45;
  if (y < 300) addPage(true); // no room left for an item and the totals
  drawItemsHeader();

  const items = Array.isArray(order.items) ? order.items : [];
  items.forEach((item) => {
    const description = [item.productName || "Item", item.variantTitle, item.sku ? `SKU ${item.sku}` : ""]
      .filter(Boolean)
      .join(" · ");
    const descriptionLines = wrapText(description, 250, 8.5, true);
    const rowHeight = Math.max(27, descriptionLines.length * 11 + 10);

    if (y - rowHeight < 205) { // below that is the room for the totals
      addPage(true);
      drawItemsHeader();
    }

    descriptionLines.forEach((descriptionLine, index) => {
      text(descriptionLine, 56, y - 1 - index * 11, 8.5, index === 0);
    });
    text(String(item.quantity ?? 1), 380, y - 1, 8.5);

    const unitPrice = money(item.unitPrice, currency);
    text(unitPrice, 415, y - 1, 8.1);
    const lineTotal = money(item.lineTotal ?? Number(item.unitPrice ?? 0) * Number(item.quantity ?? 1), currency);
    text(lineTotal, 547 - textWidth(lineTotal, 8.1, true), y - 1, 8.1, true);

    y -= rowHeight;
    line(48, y, 547, y, "0.91 0.91 0.89", 0.45);
    y -= 8;
  });

  const summaryRows = [
    ["Subtotal", money(order.subtotal, currency)],
    ...(Number(order.discount) > 0 ? [["Discount", `-${money(order.discount, currency)}`]] : []),
    ["Shipping", money(order.shippingFee, currency)],
    // Only orders from before January 2027 had tax added to the prices.
    ...(Number(order.tax) > 0 ? [["Tax", money(order.tax, currency)]] : []),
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
  text(total, 547 - textWidth(total, 10, true), y, 10, true);
  if (Number(order.includedTax) > 0) {
    const gst = money(order.includedTax, currency);
    y -= 15;
    text("GST included in the total", 355, y, 8.5, false, "0.38 0.38 0.36");
    text(gst, 547 - textWidth(gst, 8.5), y, 8.5);

    // What it is on, worded like on the order page. There is no list when the server cannot tell.
    (order.taxes ?? []).forEach(({ on, percent, amount }) => {
      const part = money(amount, currency);
      const labelLines = wrapText(`GST${percent ? ` ${percent}%` : ""} on ${on}`, 184 - textWidth(part, 7.5), 7.5);
      const height = labelLines.length * 10 + 3;
      if (y - height < 60) addPage(true);
      labelLines.forEach((labelLine, index) => {
        text(labelLine, 355, y - 13 - index * 10, 7.5, false, "0.38 0.38 0.36");
      });
      text(part, 547 - textWidth(part, 7.5), y - 13, 7.5, false, "0.38 0.38 0.36");
      y -= height;
    });
  }

  pages.push(commands);

  pages.forEach((page, index) => {
    page.push("0.88 0.88 0.86 RG 0.6 w 48 49 m 547 49 l S");
    page.push(`0.48 0.48 0.46 rg BT /F1 7 Tf 1 0 0 1 48 34 Tm (Generated electronically from the order record) Tj ET`);
    const pageLabel = `Page ${index + 1} of ${pages.length}`;
    const pageLabelX = 547 - textWidth(pageLabel, 7);
    page.push(`0.48 0.48 0.46 rg BT /F1 7 Tf 1 0 0 1 ${pageLabelX.toFixed(2)} 34 Tm (${pageLabel}) Tj ET`);
  });

  return { pages, pictures };
}

function createPdfBytes({ pages: pageCommands, pictures }) {
  const objects = new Map();
  const pageObjectIds = pageCommands.map((_, index) => 5 + index * 2);
  const contentsObjectIds = pageCommands.map((_, index) => 6 + index * 2);
  const infoId = 5 + pageCommands.length * 2;
  const pictureId = (index) => infoId + 1 + index;
  const pictureNames = pictures.map((_, index) => `/P${index + 1} ${pictureId(index)} 0 R`).join(" ");
  const resources = `<< /Font << /F1 3 0 R /F2 4 0 R >>${pictureNames && ` /XObject << ${pictureNames} >>`} >>`;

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
      `<< /Type /Page /Parent 2 0 R /MediaBox [0 0 595 842] /Resources ${resources} /Contents ${streamId} 0 R >>`,
    );
    objects.set(streamId, `<< /Length ${stream.length} >>\nstream\n${stream}endstream`);
  });
  objects.set(infoId, `<< /Title (Order invoice) /Creator (eco) >>`);
  pictures.forEach(({ dots, width, height }, index) => {
    // A stencil: where a dot is 1, the colour of the text goes through.
    const stencil = `/Type /XObject /Subtype /Image /ImageMask true /Decode [1 0] /Width ${width} /Height ${height}`;
    objects.set(
      pictureId(index),
      `<< ${stencil} /Filter /ASCIIHexDecode /Length ${dots.length + 1} >>\nstream\n${dots}>\nendstream`,
    );
  });

  const maxId = infoId + pictures.length;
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
