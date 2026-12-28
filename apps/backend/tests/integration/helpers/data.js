const { randomUUID } = require("crypto");
const { hashPassword } = require("../../../src/utils/password");
const { prisma } = require("./app");

// Short makers for the rows a test needs. Every value a test looks at is
// given by the test itself.
let number = 0;
const next = () => (number += 1);

const PASSWORD = "correct-horse-1";
let passwordHash = null;

async function createUser({ role = "CUSTOMER", ...user } = {}) {
  passwordHash ??= await hashPassword(PASSWORD);
  return prisma.user.create({
    data: {
      email: `user${next()}@example.test`,
      fullName: "Asha Rao",
      passwordHash,
      role,
      emailVerifiedAt: new Date(),
      ...user,
    },
  });
}

const createAddress = (user, address = {}) =>
  prisma.address.create({
    data: {
      userId: user.id,
      fullName: user.fullName,
      phone: "9876543210",
      line1: "12 MG Road",
      city: "Bengaluru",
      state: "Karnataka",
      postalCode: "560001",
      ...address,
    },
  });

const createCategory = (category = {}) =>
  prisma.category.create({ data: { name: `Category ${next()}`, slug: `category-${number}`, ...category } });

/** A product with one variant per entry of `sizes`: { size, stock, price }. */
async function createProduct({ sizes = [{}], ...product } = {}) {
  const id = next();
  return prisma.product.create({
    data: {
      name: `Product ${id}`,
      slug: `product-${id}`,
      brand: "Eco",
      image: `https://res.cloudinary.com/demo/image/upload/v1/p${id}.png`,
      publishedAt: new Date(Date.UTC(2026, 0, 1, 0, id)),
      images: { create: [{ url: `https://res.cloudinary.com/demo/image/upload/v1/p${id}-a.png`, position: 0 }] },
      variants: {
        create: sizes.map(({ size = "M", stock = 10, price = "100.00", ...variant }, i) => ({
          sku: `SKU-${id}-${i}`,
          title: `Blue / ${size}`,
          size,
          sizeSystem: "ALPHA",
          sizeSort: i,
          colorName: "Blue",
          colorFamily: "blue",
          stock,
          price,
          ...variant,
        })),
      },
      ...product,
    },
    include: { variants: { orderBy: { sku: "asc" } } },
  });
}

/** Puts these in the customer's cart: [variant, quantity] pairs. */
async function fillCart(user, lines) {
  await prisma.cart.upsert({
    where: { userId: user.id },
    create: { userId: user.id, items: { create: lines.map(([variant, quantity]) => ({ variantId: variant.id, quantity })) } },
    update: {
      items: { deleteMany: {}, create: lines.map(([variant, quantity]) => ({ variantId: variant.id, quantity })) },
    },
  });
}

const stockOf = async (variant) =>
  (await prisma.productVariant.findUniqueOrThrow({ where: { id: variant.id }, select: { stock: true } })).stock;

/**
 * Exactly so many of them got an order, and the others were told that it is
 * sold out: 409 when somebody was quicker, 400 when it was gone before their turn.
 */
function expectOrders(answers, count) {
  const statuses = answers.map(({ status }) => status);
  expect(statuses.filter((status) => status === 201)).toHaveLength(count);
  expect(statuses.filter((status) => ![201, 400, 409].includes(status))).toEqual([]);
}

module.exports = {
  PASSWORD,
  createUser,
  createAddress,
  createCategory,
  createProduct,
  fillCart,
  stockOf,
  expectOrders,
  key: randomUUID,
};
