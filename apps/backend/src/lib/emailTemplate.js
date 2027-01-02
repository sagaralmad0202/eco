// The one look for every eco email: the words as plain text and as HTML.
//
// Tables and inline styles on purpose. Outlook and Gmail drop style sheets,
// flexbox and web fonts, so this is the layout that survives everywhere.
//
// Plain text alongside HTML is not optional courtesy: some corporate clients
// strip HTML entirely, and a mail with no text part scores worse in spam
// filters.

// Names and messages come from people and go into HTML. Without escaping, a
// display name with a <script> tag would run in the recipient's mail client.
function escapeHtml(value) {
  return String(value)
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

const FONT = "font-family:system-ui,-apple-system,'Segoe UI',Roboto,sans-serif";
const MUTED = "color:#707072";
const LINE = "border-top:1px solid #e5e5e5";

const paragraph = (text, style = "") =>
  `<p style="margin:0 0 16px;font-size:16px;line-height:24px;${style}">${escapeHtml(text)}</p>`;

function stepsHtml({ names, reached }) {
  const cells = names.map((name, i) => {
    const done = i <= reached;
    return `<td width="${Math.floor(100 / names.length)}%" valign="top" style="padding:0 4px 0 0">
        <div style="height:4px;border-radius:2px;background:${done ? "#111111" : "#e5e5e5"}"></div>
        <div style="padding-top:8px;font-size:13px;line-height:18px;${i === reached ? "font-weight:600" : done ? "" : MUTED}">${escapeHtml(name)}</div>
      </td>`;
  });
  return `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="margin:0 0 24px"><tr>${cells.join("")}</tr></table>`;
}

const rowHtml = ([label, value], style) =>
  `<tr>
      <td valign="top" style="padding:10px 12px 10px 0;font-size:14px;line-height:20px;${style}">${escapeHtml(label)}</td>
      <td valign="top" align="right" style="padding:10px 0;font-size:14px;line-height:20px;white-space:nowrap;${style}">${escapeHtml(value)}</td>
    </tr>`;

// Mail programs cannot show a picture that only exists on our own computer.
const canShow = (url) => /^https:\/\//.test(url ?? "");

/** A small JPEG of a Cloudinary picture: Outlook cannot show WebP, and a full-size one is slow on a phone. */
const thumbnail = (url) =>
  /^https:\/\/res\.cloudinary\.com\//.test(url)
    ? url.replace("/image/upload/", "/image/upload/c_fill,w_144,h_180,f_jpg,q_auto/")
    : url;

const TITLE = "margin:0 0 4px;font-size:16px;line-height:24px;font-weight:600";

const deliveryHtml = (dates) =>
  `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="margin:0 0 20px"><tr><td style="padding:16px;background:#f1efea;border-radius:8px">
      <div style="font-size:13px;line-height:18px;color:#585653">Estimated delivery</div>
      <div style="font-size:20px;line-height:28px;font-weight:600">${escapeHtml(dates)}</div>
    </td></tr></table>`;

const itemHtml = ({ name, variant, quantity, price, imageUrl }) =>
  `<tr>
      <td width="72" valign="top" style="padding:16px 16px 16px 0;${LINE}">${
        canShow(imageUrl)
          ? `<img src="${escapeHtml(thumbnail(imageUrl))}" width="72" height="90" alt="" style="display:block;width:72px;height:90px;object-fit:cover;border:0;border-radius:6px;background:#f1efea">`
          : `<div style="width:72px;height:90px;border-radius:6px;background:#f1efea"></div>`
      }</td>
      <td valign="top" style="padding:16px 12px 16px 0;font-size:14px;line-height:20px;${LINE}">
        <div style="font-weight:600">${escapeHtml(name)}</div>
        ${variant ? `<div style="${MUTED}">${escapeHtml(variant)}</div>` : ""}
        <div style="${MUTED}">Quantity: ${escapeHtml(quantity)}</div>
      </td>
      <td valign="top" align="right" style="padding:16px 0;font-size:14px;line-height:20px;font-weight:600;white-space:nowrap;${LINE}">${escapeHtml(price)}</td>
    </tr>`;

const detailHtml = ([label, lines]) =>
  `<div style="padding:16px 0;font-size:14px;line-height:20px;${LINE}">
      <div style="font-weight:600;margin:0 0 4px">${escapeHtml(label)}</div>
      ${[lines].flat().map((text) => `<div style="color:#585653">${escapeHtml(text)}</div>`).join("")}
    </div>`;

/**
 * @param {object} mail
 * @param {string} mail.heading
 * @param {string} [mail.fullName]
 * @param {string[]} mail.paragraphs
 * @param {{ names: string[], reached: number }} [mail.steps] - how far an order is
 * @param {[string, string][]} [mail.rows] - label and value; the last one is the total
 * @param {{ label: string, url: string }} [mail.button]
 * @param {string} [mail.preview] - what the inbox shows next to the subject
 * @param {string} [mail.delivery] - when an order arrives, in words
 * @param {{ name: string, variant?: string, quantity: number, price: string, imageUrl?: string }[]} [mail.items]
 *   what was bought; the button then comes before it, so nobody has to scroll
 * @param {[string, string | string[]][]} [mail.details] - a label and its lines: address, payment
 * @param {{ question: string, label: string, url: string }} [mail.help]
 * @param {string[]} [mail.notes] - small print
 * @returns {{ text: string, html: string }}
 */
function buildEmail({
  heading,
  fullName,
  paragraphs,
  steps,
  rows,
  button,
  preview,
  delivery,
  items = [],
  details = [],
  help,
  notes = [],
}) {
  const greeting = fullName ? `Hi ${fullName},` : "Hi,";

  const text = [
    greeting,
    ...paragraphs,
    delivery && `Estimated delivery: ${delivery}`,
    steps && steps.names.map((name, i) => `[${i <= steps.reached ? "x" : " "}] ${name}`).join("\n"),
    items
      .map(({ name, variant, quantity, price }) => `${name}${variant ? `, ${variant}` : ""} × ${quantity}: ${price}`)
      .join("\n"),
    rows?.length && rows.map(([label, value]) => `${label}: ${value}`).join("\n"),
    ...details.map(([label, lines]) => [`${label}:`, ...[lines].flat()].join("\n")),
    button && `${button.label}:\n${button.url}`,
    help && `${help.question} ${help.label}:\n${help.url}`,
    ...notes,
    "eco",
  ]
    .filter(Boolean)
    .join("\n\n")
    .concat("\n");

  const buttonHtml = button
    ? `<p style="margin:0 0 24px"><a href="${escapeHtml(button.url)}" style="display:inline-block;background:#111111;color:#ffffff;text-decoration:none;padding:14px 28px;border-radius:999px;font-size:16px;line-height:20px;font-weight:600">${escapeHtml(button.label)}</a></p>`
    : "";
  const buttonHelp = button
    ? `<p style="margin:0 0 16px;font-size:12px;line-height:18px;word-break:break-all;${MUTED}">Button not working? Paste this into your browser:<br>${escapeHtml(button.url)}</p>`
    : "";

  const html = `<!doctype html>
<html lang="en">
<head><meta charset="utf-8"><meta name="viewport" content="width=device-width"><title>${escapeHtml(heading)}</title></head>
<body style="margin:0;padding:0;background:#f5f5f5">
${preview ? `<div style="display:none;max-height:0;overflow:hidden">${escapeHtml(preview)}</div>` : ""}
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#f5f5f5"><tr><td align="center" style="padding:24px 12px">
  <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:560px;background:#ffffff;border-radius:12px;${FONT};color:#111111"><tr><td style="padding:32px 24px">
    <div style="font-size:24px;line-height:28px;font-weight:700;margin:0 0 24px">eco</div>
    <h1 style="margin:0 0 16px;font-size:22px;line-height:28px;font-weight:600">${escapeHtml(heading)}</h1>
    ${paragraph(greeting)}
    ${paragraphs.map((p) => paragraph(p)).join("\n    ")}
    ${delivery ? deliveryHtml(delivery) : ""}
    ${steps ? stepsHtml(steps) : ""}
    ${
      items.length
        ? `${buttonHtml}
    <h2 style="${TITLE}">Your items</h2>
    <table role="presentation" width="100%" cellpadding="0" cellspacing="0">${items.map(itemHtml).join("")}</table>`
        : ""
    }
    ${
      rows?.length
        ? `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="margin:0 0 24px">${rows
            .map((row, i) => rowHtml(row, `${LINE};${i === rows.length - 1 ? "font-weight:600" : ""}`))
            .join("")}</table>`
        : ""
    }
    ${details.map(detailHtml).join("")}
    ${items.length ? "" : buttonHtml}
    ${help ? `<p style="margin:0 0 16px;padding-top:16px;font-size:14px;line-height:20px;${LINE}">${escapeHtml(help.question)} <a href="${escapeHtml(help.url)}" style="color:#111111;font-weight:600">${escapeHtml(help.label)}</a></p>` : ""}
    ${buttonHelp}
    ${notes.map((note) => paragraph(note, `font-size:13px;line-height:20px;margin:0 0 8px;${MUTED}`)).join("\n    ")}
  </td></tr></table>
</td></tr></table>
</body>
</html>`;

  return { text, html };
}

module.exports = { buildEmail, escapeHtml };
