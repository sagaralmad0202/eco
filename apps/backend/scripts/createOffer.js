// Create or update a coupon from the command line (there is no admin screen
// for coupons yet). With --auto it becomes an automatic offer: the product
// page shows "₹250 off applied for you" and checkout applies it whenever the
// shopper types no code.
//
//   node scripts/createOffer.js --code EXTRA250 --amount 250 --min 999 --auto
//   node scripts/createOffer.js --code FESTIVE10 --percent 10 --max 300 --auto --ends 2026-12-31
//   node scripts/createOffer.js --code EXTRA250 --off          switch it off
//
//   --amount N    fixed rupees off            --percent N   percent off (1-90)
//   --max N       cap for a percent offer     --min N       minimum goods subtotal
//   --limit N     total number of uses        --starts / --ends YYYY-MM-DD (IST)
//   --auto        apply without a code        --off         deactivate

const { Prisma } = require("@prisma/client");

const Decimal = Prisma.Decimal;

function parseArgs(argv) {
  const value = (flag) => {
    const i = argv.indexOf(flag);
    return i >= 0 ? argv[i + 1] : undefined;
  };
  const money = (flag) => {
    const raw = value(flag);
    if (raw === undefined) return undefined;
    if (!/^\d{1,8}(\.\d{1,2})?$/.test(raw)) throw new Error(`${flag} must be rupees, e.g. 250`);
    return new Decimal(raw);
  };
  const day = (flag, time) => {
    const raw = value(flag);
    if (raw === undefined) return undefined;
    if (!/^\d{4}-\d{2}-\d{2}$/.test(raw)) throw new Error(`${flag} must be YYYY-MM-DD`);
    return new Date(`${raw}T${time}+05:30`);
  };

  const code = value("--code")?.trim().toUpperCase();
  if (!code || !/^[A-Z0-9_-]{3,32}$/.test(code)) throw new Error("--code is required: 3-32 letters, digits, - or _");

  const off = argv.includes("--off");
  const amount = money("--amount");
  const percent = value("--percent");
  if (!off && (amount === undefined) === (percent === undefined)) {
    throw new Error("Give exactly one of --amount or --percent");
  }
  if (percent !== undefined && !/^([1-9]|[1-8]\d|90)$/.test(percent)) {
    throw new Error("--percent must be a whole number from 1 to 90");
  }
  const limit = value("--limit");
  if (limit !== undefined && !/^[1-9]\d{0,6}$/.test(limit)) throw new Error("--limit must be a positive whole number");

  return {
    code,
    off,
    discountType: percent !== undefined ? "PERCENT" : "FIXED",
    value: percent !== undefined ? new Decimal(percent) : amount,
    maxDiscount: money("--max"),
    minOrderTotal: money("--min"),
    usageLimit: limit === undefined ? undefined : Number(limit),
    startsAt: day("--starts", "00:00:00"),
    expiresAt: day("--ends", "23:59:59.999"),
    autoApply: argv.includes("--auto"),
  };
}

async function createOffer(prisma, options) {
  if (options.off) {
    const result = await prisma.coupon.updateMany({ where: { code: options.code }, data: { isActive: false } });
    console.log(result.count ? `${options.code} switched off.` : `No coupon called ${options.code}.`);
    return;
  }
  const data = {
    discountType: options.discountType,
    value: options.value,
    maxDiscount: options.maxDiscount ?? null,
    minOrderTotal: options.minOrderTotal ?? null,
    usageLimit: options.usageLimit ?? null,
    startsAt: options.startsAt ?? null,
    expiresAt: options.expiresAt ?? null,
    autoApply: options.autoApply,
    isActive: true,
  };
  const coupon = await prisma.coupon.upsert({
    where: { code: options.code },
    create: { code: options.code, ...data },
    update: data,
  });
  const what = coupon.discountType === "PERCENT"
    ? `${coupon.value}% off${coupon.maxDiscount ? ` (up to ₹${coupon.maxDiscount})` : ""}`
    : `₹${coupon.value} off`;
  console.log(
    `${coupon.code}: ${what}` +
      (coupon.minOrderTotal ? ` on orders of ₹${coupon.minOrderTotal}+` : "") +
      (coupon.usageLimit ? `, ${coupon.usageLimit} uses` : "") +
      (coupon.expiresAt ? `, until ${coupon.expiresAt.toISOString()}` : "") +
      (coupon.autoApply ? ". Applied automatically when no code is typed." : ". Shoppers must type the code."),
  );
}

if (require.main === module) {
  require("dotenv").config();
  const { PrismaClient } = require("@prisma/client");
  const prisma = new PrismaClient();
  Promise.resolve()
    .then(() => createOffer(prisma, parseArgs(process.argv.slice(2))))
    .catch((error) => {
      console.error("Could not save the offer:", error.message);
      process.exitCode = 1;
    })
    .finally(async () => {
      await prisma.$disconnect();
      process.exit();
    });
}

module.exports = { parseArgs };
