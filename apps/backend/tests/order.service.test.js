const { Prisma } = require("@prisma/client");

const Decimal = Prisma.Decimal;

const mockTx = {
  address: { findFirst: jest.fn() },
  cart: { findUnique: jest.fn() },
  cartItem: { deleteMany: jest.fn() },
  coupon: { findUnique: jest.fn(), findMany: jest.fn(), updateMany: jest.fn() },
  order: {
    create: jest.fn(),
    findFirst: jest.fn(),
    findUnique: jest.fn(),
    updateMany: jest.fn(),
  },
};

const mockPrisma = {
  $transaction: jest.fn(),
  order: {
    count: jest.fn(),
    findMany: jest.fn(),
    findFirst: jest.fn(),
  },
  orderRating: { upsert: jest.fn() },
};

// What it does to the stock is tested with a real database: tests/integration/orders.test.js.
const mockInventory = {
  takeStock: jest.fn(),
  returnStock: jest.fn(),
  showStock: jest.fn(),
};

jest.mock("../src/lib/prisma", () => mockPrisma);
jest.mock("../src/services/inventory.service", () => mockInventory);

const orderService = require("../src/services/order.service");

const USER_ID = "8c04efed-21f2-4389-9782-e4ec3aacd702";
const OTHER_USER_ID = "6e94238a-09f7-451a-ac9a-832e7d4e8086";
const ADDRESS_ID = "6260e191-dbb1-44a5-a204-ac8347a21ba5";
const ORDER_ID = "a1aa64e6-67e4-4b07-80b1-da9ec83cac93";

function makeAddress() {
  return {
    id: ADDRESS_ID,
    userId: USER_ID,
    fullName: "Asha Rao",
    phone: "9876543210",
    line1: "12 Market Road",
    line2: null,
    city: "Bengaluru",
    state: "Karnataka",
    postalCode: "560001",
    country: "IN",
  };
}

function makeCartItem(overrides = {}) {
  return {
    id: "a49f1f9c-444f-4ad9-9f97-b87750462861",
    quantity: 2,
    variant: {
      id: "143be465-3d74-4e62-a818-af46e9ea885d",
      sku: "TEE-BLK-M",
      title: "Black / M",
      price: new Decimal("100.00"),
      stock: 5,
      isActive: true,
      product: {
        id: "57e0d023-87fe-4c40-98c4-4b6f93ab1831",
        name: "Classic Tee",
        image: "https://images.example/classic-tee.jpg",
        images: [],
        isActive: true,
      },
    },
    ...overrides,
  };
}

function makeCart(items = [makeCartItem()]) {
  return {
    id: "13656f30-b4bd-449e-a826-bf539450bc29",
    userId: USER_ID,
    items,
  };
}

function makeOrder(overrides = {}) {
  return {
    id: ORDER_ID,
    orderNumber: "ORD-2026-ABC1234567",
    userId: USER_ID,
    status: "PENDING",
    subtotal: new Decimal("200.00"),
    discount: new Decimal("0.00"),
    shippingFee: new Decimal("5.00"),
    tax: new Decimal("9.76"),
    total: new Decimal("205.00"),
    currency: "INR",
    shippingName: "Asha Rao",
    shippingPhone: "9876543210",
    shippingLine1: "12 Market Road",
    shippingLine2: null,
    shippingCity: "Bengaluru",
    shippingState: "Karnataka",
    shippingPostalCode: "560001",
    shippingCountry: "IN",
    couponCode: null,
    placedAt: new Date("2026-08-11T12:00:00.000Z"),
    updatedAt: new Date("2026-08-11T12:00:00.000Z"),
    items: [
      {
        id: "ddd9ae1d-960d-43ca-be3f-576548441668",
        orderId: ORDER_ID,
        variantId: "143be465-3d74-4e62-a818-af46e9ea885d",
        productName: "Classic Tee",
        imageUrl: "https://images.example/classic-tee.jpg",
        variantTitle: "Black / M",
        sku: "TEE-BLK-M",
        unitPrice: new Decimal("100.00"),
        quantity: 2,
        lineTotal: new Decimal("200.00"),
      },
    ],
    payments: [
      {
        id: "4644ad1f-84dc-41bc-b6e0-3fc1a8474d82",
        orderId: ORDER_ID,
        provider: "razorpay",
        providerOrderId: null,
        providerPaymentId: null,
        amount: new Decimal("205.00"),
        currency: "INR",
        status: "PENDING",
        rawPayload: null,
        createdAt: new Date("2026-08-11T12:00:00.000Z"),
        updatedAt: new Date("2026-08-11T12:00:00.000Z"),
      },
    ],
    ...overrides,
  };
}

beforeEach(() => {
  jest.clearAllMocks();
  mockPrisma.$transaction.mockImplementation((callback) => callback(mockTx));
  mockTx.address.findFirst.mockResolvedValue(makeAddress());
  mockTx.cart.findUnique.mockResolvedValue(makeCart());
  mockTx.cartItem.deleteMany.mockResolvedValue({ count: 1 });
  mockTx.coupon.updateMany.mockResolvedValue({ count: 1 });
  mockTx.coupon.findMany.mockResolvedValue([]);
  mockTx.order.create.mockResolvedValue(makeOrder());
  mockTx.order.findUnique.mockResolvedValue(makeOrder());
  mockTx.order.updateMany.mockResolvedValue({ count: 1 });
  mockInventory.takeStock.mockResolvedValue({ changes: [], missing: null });
  mockInventory.returnStock.mockResolvedValue([]);
});

describe("createOrder", () => {
  test("creates snapshots, totals, and a pending payment while retaining the cart", async () => {
    const result = await orderService.createOrder(USER_ID, {
      addressId: ADDRESS_ID,
    });

    expect(mockTx.address.findFirst).toHaveBeenCalledWith({
      where: { id: ADDRESS_ID, userId: USER_ID },
    });
    expect(mockTx.cart.findUnique).toHaveBeenCalledWith(
      expect.objectContaining({ where: { userId: USER_ID } }),
    );

    const createData = mockTx.order.create.mock.calls[0][0].data;
    expect(createData.subtotal.toFixed(2)).toBe("200.00");
    expect(createData.discount.toFixed(2)).toBe("0.00");
    expect(createData.shippingFee.toFixed(2)).toBe("5.00");
    expect(createData.tax.toFixed(2)).toBe("9.76"); // 5% inside the 205
    expect(createData.total.toFixed(2)).toBe("205.00");
    expect(createData.shippingName).toBe("Asha Rao");
    expect(createData.items.create[0]).toEqual(
      expect.objectContaining({
        productName: "Classic Tee",
        imageUrl: "https://images.example/classic-tee.jpg",
        variantTitle: "Black / M",
        sku: "TEE-BLK-M",
        quantity: 2,
      }),
    );
    expect(createData.items.create[0].unitPrice.toFixed(2)).toBe("100.00");
    expect(createData.items.create[0].lineTotal.toFixed(2)).toBe("200.00");
    expect(createData.payments.create.status).toBe("PENDING");
    expect(createData.payments.create.amount.toFixed(2)).toBe("205.00");
    expect(createData.expiresAt).toBeInstanceOf(Date);
    expect(mockInventory.takeStock).toHaveBeenCalledWith(mockTx, [
      expect.objectContaining({ variantId: "143be465-3d74-4e62-a818-af46e9ea885d", quantity: 2 }),
    ]);
    expect(mockTx.cartItem.deleteMany).not.toHaveBeenCalled();
    expect(result).toMatchObject({ total: "205.00", includedTax: "9.76", tax: "0.00" });
    expect(result.items[0].unitPrice).toBe("100.00");
    expect(result.paymentStatus).toBe("PENDING");
    expect(result.payments[0]).not.toHaveProperty("rawPayload");
    expect(mockPrisma.$transaction).toHaveBeenCalledWith(expect.any(Function), {
      maxWait: 10000,
      timeout: 30000,
    });
  });

  test("aborts order creation with 409 Conflict when variant stock cannot be reserved", async () => {
    mockInventory.takeStock.mockImplementationOnce(async (tx, items) => ({ changes: [], missing: items[0] }));

    await expect(
      orderService.createOrder(USER_ID, { addressId: ADDRESS_ID }),
    ).rejects.toMatchObject({
      statusCode: 409,
      message: "Insufficient stock for Classic Tee (Black / M)",
    });

    expect(mockTx.order.create).not.toHaveBeenCalled();
    expect(mockInventory.showStock).not.toHaveBeenCalled();
  });

  test("uses authoritative prices for multiple cart items", async () => {
    const second = makeCartItem({
      id: "e80cadf0-4be8-4926-b202-2857761dd20c",
      quantity: 3,
      variant: {
        ...makeCartItem().variant,
        id: "e7485911-340c-46ea-a18e-b52f957bda76",
        sku: "CAP-RED",
        title: "Red",
        price: new Decimal("25.50"),
        product: {
          id: "243be0bc-e8e0-40f5-a09d-85980c20f9ae",
          name: "Everyday Cap",
          image: null,
          images: [{ url: "https://images.example/everyday-cap.jpg" }],
          isActive: true,
        },
      },
    });
    mockTx.cart.findUnique.mockResolvedValue(
      makeCart([makeCartItem(), second]),
    );

    await orderService.createOrder(USER_ID, { addressId: ADDRESS_ID });

    const data = mockTx.order.create.mock.calls[0][0].data;
    expect(data.subtotal.toFixed(2)).toBe("276.50");
    expect(data.tax.toFixed(2)).toBe("13.40");
    expect(data.total.toFixed(2)).toBe("281.50");
    expect(data.items.create).toHaveLength(2);
    expect(data.items.create[1].imageUrl).toBe(
      "https://images.example/everyday-cap.jpg",
    );
  });

  test("saves the photo of the colour that was bought", async () => {
    const { variant } = makeCartItem();
    const images = ["White", "Black"].map((colorName) => ({ url: `https://images.example/${colorName}.jpg`, colorName }));
    mockTx.cart.findUnique.mockResolvedValue(
      makeCart([makeCartItem({ variant: { ...variant, colorName: "Black", product: { ...variant.product, images } } })]),
    );

    await orderService.createOrder(USER_ID, { addressId: ADDRESS_ID });

    const [item] = mockTx.order.create.mock.calls[0][0].data.items.create;
    expect(item.imageUrl).toBe("https://images.example/Black.jpg");
  });

  test("rejects a missing address without leaking ownership", async () => {
    mockTx.address.findFirst.mockResolvedValue(null);

    await expect(
      orderService.createOrder(USER_ID, { addressId: ADDRESS_ID }),
    ).rejects.toMatchObject({ statusCode: 404, message: "Address not found" });
    expect(mockTx.order.create).not.toHaveBeenCalled();
  });

  test("rejects an empty cart", async () => {
    mockTx.cart.findUnique.mockResolvedValue(makeCart([]));

    await expect(
      orderService.createOrder(USER_ID, { addressId: ADDRESS_ID }),
    ).rejects.toMatchObject({ statusCode: 400, message: "Cart is empty" });
  });

  test("rejects a missing product relation", async () => {
    mockTx.cart.findUnique.mockResolvedValue(
      makeCart([makeCartItem({ variant: null })]),
    );

    await expect(
      orderService.createOrder(USER_ID, { addressId: ADDRESS_ID }),
    ).rejects.toMatchObject({
      statusCode: 400,
      message: "Cart contains a product that is no longer available",
    });
  });

  test("rejects inactive products and variants", async () => {
    const item = makeCartItem();
    item.variant.isActive = false;
    mockTx.cart.findUnique.mockResolvedValue(makeCart([item]));

    await expect(
      orderService.createOrder(USER_ID, { addressId: ADDRESS_ID }),
    ).rejects.toMatchObject({ statusCode: 400 });
  });

  test("rejects insufficient stock", async () => {
    const item = makeCartItem();
    item.variant.stock = 1;
    mockTx.cart.findUnique.mockResolvedValue(makeCart([item]));

    await expect(
      orderService.createOrder(USER_ID, { addressId: ADDRESS_ID }),
    ).rejects.toMatchObject({
      statusCode: 400,
      message: expect.stringContaining("Only 1"),
    });
  });

  test("says so when nothing is left", async () => {
    const item = makeCartItem();
    item.variant.stock = 0;
    mockTx.cart.findUnique.mockResolvedValue(makeCart([item]));

    await expect(
      orderService.createOrder(USER_ID, { addressId: ADDRESS_ID }),
    ).rejects.toMatchObject({
      statusCode: 400,
      message: "Classic Tee (Black / M) is out of stock",
    });
  });

  test("validates and atomically consumes a coupon", async () => {
    mockTx.coupon.findUnique.mockResolvedValue({
      id: "ec1b0683-f423-43bd-8b0f-e84fbad10e16",
      code: "SAVE10",
      discountType: "PERCENT",
      value: new Decimal("10.00"),
      minOrderTotal: new Decimal("100.00"),
      maxDiscount: null,
      usageLimit: 10,
      usedCount: 2,
      startsAt: null,
      expiresAt: null,
      isActive: true,
    });

    await orderService.createOrder(USER_ID, {
      addressId: ADDRESS_ID,
      couponCode: "SAVE10",
    });

    const data = mockTx.order.create.mock.calls[0][0].data;
    expect(data.discount.toFixed(2)).toBe("20.00");
    expect(data.tax.toFixed(2)).toBe("8.81");
    expect(data.total.toFixed(2)).toBe("185.00");
    expect(data.couponCode).toBe("SAVE10");
    expect(mockTx.coupon.updateMany).toHaveBeenCalledWith(
      expect.objectContaining({ data: { usedCount: { increment: 1 } } }),
    );
  });

  test("applies the best automatic offer when no code is typed", async () => {
    mockTx.coupon.findMany.mockResolvedValue([
      {
        id: "0b0c7d0e-2f63-4c1e-9d55-7b51a3c2f001",
        code: "EXTRA50",
        discountType: "FIXED",
        value: new Decimal("50.00"),
        minOrderTotal: new Decimal("150.00"),
        maxDiscount: null,
        usageLimit: null,
        usedCount: 0,
        startsAt: null,
        expiresAt: null,
        isActive: true,
        autoApply: true,
      },
    ]);

    await orderService.createOrder(USER_ID, { addressId: ADDRESS_ID });

    // Searched inside the checkout transaction, then consumed like a typed code.
    expect(mockTx.coupon.findMany).toHaveBeenCalledWith(
      expect.objectContaining({ where: expect.objectContaining({ autoApply: true, isActive: true }) }),
    );
    expect(mockTx.coupon.updateMany).toHaveBeenCalledWith(
      expect.objectContaining({ data: { usedCount: { increment: 1 } } }),
    );
    const data = mockTx.order.create.mock.calls[0][0].data;
    expect(data.discount.toFixed(2)).toBe("50.00");
    expect(data.tax.toFixed(2)).toBe("7.38");
    expect(data.total.toFixed(2)).toBe("155.00");
    expect(data.couponCode).toBe("EXTRA50");
  });

  test("a typed code wins only when it takes off more than the automatic offer", async () => {
    const automatic = {
      id: "0b0c7d0e-2f63-4c1e-9d55-7b51a3c2f001",
      code: "EXTRA50",
      discountType: "FIXED",
      value: new Decimal("50.00"),
      minOrderTotal: null,
      maxDiscount: null,
      usageLimit: null,
      usedCount: 0,
      startsAt: null,
      expiresAt: null,
      isActive: true,
      autoApply: true,
    };
    const typed = (code, percent) => ({
      id: "ec1b0683-f423-43bd-8b0f-e84fbad10e16",
      code,
      discountType: "PERCENT",
      value: new Decimal(percent),
      minOrderTotal: null,
      maxDiscount: null,
      usageLimit: null,
      usedCount: 0,
      startsAt: null,
      expiresAt: null,
      isActive: true,
    });
    mockTx.coupon.findMany.mockResolvedValue([automatic]);

    // 30% of 200 = 60 beats the automatic 50.
    mockTx.coupon.findUnique.mockResolvedValue(typed("SAVE30", "30.00"));
    await orderService.createOrder(USER_ID, { addressId: ADDRESS_ID, couponCode: "SAVE30" });
    let data = mockTx.order.create.mock.calls[0][0].data;
    expect(data.couponCode).toBe("SAVE30");
    expect(data.discount.toFixed(2)).toBe("60.00");

    // 10% of 200 = 20 loses to it, so the shopper still gets the 50 they were shown.
    mockTx.coupon.findUnique.mockResolvedValue(typed("SAVE10", "10.00"));
    await orderService.createOrder(USER_ID, { addressId: ADDRESS_ID, couponCode: "SAVE10" });
    data = mockTx.order.create.mock.calls[1][0].data;
    expect(data.couponCode).toBe("EXTRA50");
    expect(data.discount.toFixed(2)).toBe("50.00");
    expect(mockTx.coupon.updateMany).toHaveBeenCalledTimes(2);
  });

  test("explains when the automatic offer runs out mid-checkout", async () => {
    mockTx.coupon.findMany.mockResolvedValue([
      {
        id: "0b0c7d0e-2f63-4c1e-9d55-7b51a3c2f001",
        code: "EXTRA50",
        discountType: "FIXED",
        value: new Decimal("50.00"),
        minOrderTotal: null,
        maxDiscount: null,
        usageLimit: 1,
        usedCount: 0,
        startsAt: null,
        expiresAt: null,
        isActive: true,
        autoApply: true,
      },
    ]);
    // Another checkout took the last use between the search and the update.
    mockTx.coupon.updateMany.mockResolvedValue({ count: 0 });

    await expect(orderService.createOrder(USER_ID, { addressId: ADDRESS_ID })).rejects.toMatchObject({
      statusCode: 409,
      message: expect.stringContaining("automatic offer has just ended"),
    });
    expect(mockTx.order.create).not.toHaveBeenCalled();
  });

  test("rejects an exhausted coupon", async () => {
    mockTx.coupon.findUnique.mockResolvedValue({
      id: "ec1b0683-f423-43bd-8b0f-e84fbad10e16",
      code: "USED",
      discountType: "FIXED",
      value: new Decimal("20.00"),
      minOrderTotal: null,
      maxDiscount: null,
      usageLimit: 1,
      usedCount: 1,
      startsAt: null,
      expiresAt: null,
      isActive: true,
    });

    await expect(
      orderService.createOrder(USER_ID, {
        addressId: ADDRESS_ID,
        couponCode: "USED",
      }),
    ).rejects.toMatchObject({
      statusCode: 400,
      message: "Coupon usage limit has been reached",
    });
  });

  test("does not clear the cart if order creation fails", async () => {
    mockTx.order.create.mockRejectedValue(new Error("database write failed"));

    await expect(
      orderService.createOrder(USER_ID, { addressId: ADDRESS_ID }),
    ).rejects.toThrow("database write failed");
    expect(mockTx.cartItem.deleteMany).not.toHaveBeenCalled();
  });
});

describe("order retrieval", () => {
  test("lists only the authenticated user's orders with pagination", async () => {
    const order = makeOrder();
    order.items[0].variant = {
      product: {
        id: "57e0d023-87fe-4c40-98c4-4b6f93ab1831",
        slug: "classic-tee",
        image: "https://images.example/classic-tee.jpg",
        images: [],
      },
    };
    mockPrisma.order.count.mockResolvedValue(1);
    mockPrisma.order.findMany.mockResolvedValue([order]);

    const result = await orderService.listOrders(USER_ID, {
      page: 2,
      limit: 5,
    });

    expect(mockPrisma.order.findMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { userId: USER_ID },
        skip: 5,
        take: 5,
      }),
    );
    expect(result.items[0].total).toBe("205.00");
    expect(result.items[0].items[0].productId).toBe(
      "57e0d023-87fe-4c40-98c4-4b6f93ab1831",
    );
    expect(result.pagination).toEqual(
      expect.objectContaining({ page: 2, limit: 5, total: 1, hasPrev: true }),
    );
  });

  test("gets an order with ownership in the query", async () => {
    mockPrisma.order.findFirst.mockResolvedValue(makeOrder());

    await orderService.getOrder(USER_ID, ORDER_ID);

    expect(mockPrisma.order.findFirst).toHaveBeenCalledWith(
      expect.objectContaining({ where: { id: ORDER_ID, userId: USER_ID } }),
    );
  });

  test("says what the GST is on, as long as that makes the tax the order was sold with", async () => {
    const order = makeOrder();
    mockPrisma.order.findFirst.mockResolvedValue(order);
    expect(await orderService.getOrder(USER_ID, ORDER_ID)).toMatchObject({
      includedTax: "9.76",
      taxes: [
        { on: "Classic Tee", percent: 5, amount: "9.52" },
        { on: "delivery", percent: 5, amount: "0.24" },
      ],
    });

    // Moved to the bags since, which have another rate.
    order.items[0] = { ...order.items[0], variant: { product: { images: [], category: { slug: "accessories-bags" } } } };
    expect(await orderService.getOrder(USER_ID, ORDER_ID)).toMatchObject({ includedTax: "9.76", taxes: [] });
  });

  test("an order from before January 2027 keeps the tax that was added to its prices", async () => {
    mockPrisma.order.findFirst.mockResolvedValue(
      makeOrder({ tax: new Decimal("36.00"), total: new Decimal("241.00") }),
    );

    expect(await orderService.getOrder(USER_ID, ORDER_ID)).toMatchObject({
      subtotal: "200.00",
      shippingFee: "5.00",
      tax: "36.00",
      includedTax: "0.00",
      taxes: [],
      total: "241.00",
    });
  });

  test("returns a current product image for a legacy item without a snapshot", async () => {
    const legacyOrder = makeOrder();
    legacyOrder.items[0] = {
      ...legacyOrder.items[0],
      imageUrl: null,
      variant: {
        product: {
          slug: "classic-tee",
          image: null,
          images: [{ url: "https://images.example/legacy-item.jpg" }],
        },
      },
    };
    mockPrisma.order.findFirst.mockResolvedValue(legacyOrder);

    const result = await orderService.getOrder(USER_ID, ORDER_ID);

    expect(result.items[0].imageUrl).toBe(
      "https://images.example/legacy-item.jpg",
    );
    expect(result.items[0]).not.toHaveProperty("variant");
    expect(result.items[0].productSlug).toBe("classic-tee");
  });

  test("hides another user's order behind a 404", async () => {
    mockPrisma.order.findFirst.mockResolvedValue(null);

    await expect(
      orderService.getOrder(OTHER_USER_ID, ORDER_ID),
    ).rejects.toMatchObject({ statusCode: 404, message: "Order not found" });
  });
});

describe("cancelOrder", () => {
  test.each(["PENDING", "CONFIRMED"])("cancels a %s order", async (status) => {
    mockTx.order.findFirst.mockResolvedValue(makeOrder({ status }));
    mockTx.order.findUnique.mockResolvedValue(
      makeOrder({ status: "CANCELLED" }),
    );

    const result = await orderService.cancelOrder(USER_ID, ORDER_ID);

    expect(mockTx.order.updateMany).toHaveBeenCalledWith({
      where: {
        id: ORDER_ID,
        userId: USER_ID,
        status: { in: ["PENDING", "CONFIRMED"] },
      },
      data: { status: "CANCELLED" },
    });
    expect(result.status).toBe("CANCELLED");
    expect(result.paymentStatus).toBe("PENDING");
  });

  test("with unpaidOnly, a confirmed order is left alone", async () => {
    mockTx.order.findFirst.mockResolvedValue(makeOrder({ status: "CONFIRMED" }));

    await expect(
      orderService.cancelOrder(USER_ID, ORDER_ID, { unpaidOnly: true }),
    ).rejects.toMatchObject({ statusCode: 409 });
    expect(mockTx.order.updateMany).not.toHaveBeenCalled();
  });

  test("releases a reserved coupon exactly when cancellation wins", async () => {
    mockTx.order.findFirst.mockResolvedValue(
      makeOrder({ status: "PENDING", couponCode: "SAVE10" }),
    );
    mockTx.order.findUnique.mockResolvedValue(
      makeOrder({ status: "CANCELLED", couponCode: "SAVE10" }),
    );

    await orderService.cancelOrder(USER_ID, ORDER_ID);

    expect(mockTx.coupon.updateMany).toHaveBeenCalledWith({
      where: { code: "SAVE10", usedCount: { gt: 0 } },
      data: { usedCount: { decrement: 1 } },
    });
    expect(mockInventory.returnStock).toHaveBeenCalledWith(mockTx, [
      expect.objectContaining({ variantId: "143be465-3d74-4e62-a818-af46e9ea885d", quantity: 2 }),
    ]);
  });

  test("rejects an already cancelled order", async () => {
    mockTx.order.findFirst.mockResolvedValue(
      makeOrder({ status: "CANCELLED" }),
    );

    await expect(
      orderService.cancelOrder(USER_ID, ORDER_ID),
    ).rejects.toMatchObject({
      statusCode: 409,
      message: "Order is already cancelled",
    });
  });

  test.each(["PACKED", "SHIPPED", "DELIVERED", "RETURNED"])(
    "rejects cancellation in %s status",
    async (status) => {
      mockTx.order.findFirst.mockResolvedValue(makeOrder({ status }));

      await expect(
        orderService.cancelOrder(USER_ID, ORDER_ID),
      ).rejects.toMatchObject({ statusCode: 409 });
    },
  );

  test("cannot cancel another user's order", async () => {
    mockTx.order.findFirst.mockResolvedValue(null);

    await expect(
      orderService.cancelOrder(OTHER_USER_ID, ORDER_ID),
    ).rejects.toMatchObject({ statusCode: 404, message: "Order not found" });
    expect(mockTx.order.updateMany).not.toHaveBeenCalled();
  });
});

describe("releaseExpiredReservations", () => {
  test("cancels expired PENDING orders and restores reserved inventory", async () => {
    const expiredOrder = makeOrder({
      id: "exp-order-1",
      status: "PENDING",
      couponCode: "SAVE20",
      items: [
        {
          variantId: "var-1",
          quantity: 3,
        },
      ],
    });

    mockPrisma.order.findMany.mockResolvedValue([expiredOrder]);
    mockTx.order.updateMany.mockResolvedValue({ count: 1 });
    mockTx.coupon.updateMany.mockResolvedValue({ count: 1 });

    const count = await orderService.releaseExpiredReservations();

    expect(count).toBe(1);
    expect(mockTx.order.updateMany).toHaveBeenCalledWith({
      where: { id: "exp-order-1", status: "PENDING" },
      data: { status: "CANCELLED" },
    });
    expect(mockInventory.returnStock).toHaveBeenCalledWith(mockTx, expiredOrder.items);
    expect(mockTx.coupon.updateMany).toHaveBeenCalledWith({
      where: { code: "SAVE20", usedCount: { gt: 0 } },
      data: { usedCount: { decrement: 1 } },
    });
  });

  test("leaves an order alone that was paid in the meantime, and goes on after one that fails", async () => {
    const orders = ["paid", "broken", "expired"].map((id) => makeOrder({ id }));
    mockPrisma.order.findMany.mockResolvedValue(orders);
    mockTx.order.updateMany.mockImplementation(async ({ where }) => {
      if (where.id === "broken") throw new Error("connection lost");
      return { count: where.id === "paid" ? 0 : 1 };
    });

    await expect(orderService.releaseExpiredReservations()).resolves.toBe(1);

    expect(mockInventory.returnStock).toHaveBeenCalledTimes(1);
    expect(mockInventory.showStock).toHaveBeenCalledTimes(1);
  });

  test("returns 0 when no reservations have expired", async () => {
    mockPrisma.order.findMany.mockResolvedValue([]);

    const count = await orderService.releaseExpiredReservations();

    expect(count).toBe(0);
    expect(mockTx.order.updateMany).not.toHaveBeenCalled();
  });
});

describe("order rating", () => {
  beforeEach(() => {
    mockPrisma.order.findFirst.mockReset();
    mockPrisma.orderRating.upsert.mockReset();
  });

  test("saves a rating on the customer's own paid order", async () => {
    mockPrisma.order.findFirst.mockResolvedValue({ id: ORDER_ID, payments: [{ id: "p" }] });
    mockPrisma.orderRating.upsert.mockResolvedValue({ orderId: ORDER_ID, rating: 3 });

    await expect(orderService.rateOrder(USER_ID, ORDER_ID, 3)).resolves.toEqual({
      orderId: ORDER_ID,
      rating: 3,
    });
    expect(mockPrisma.order.findFirst.mock.calls[0][0].where).toEqual({
      id: ORDER_ID,
      userId: USER_ID,
    });
  });

  test("hides another customer's order and refuses an unpaid one", async () => {
    mockPrisma.order.findFirst.mockResolvedValueOnce(null);
    await expect(orderService.rateOrder(OTHER_USER_ID, ORDER_ID, 3)).rejects.toMatchObject({ statusCode: 404 });
    mockPrisma.order.findFirst.mockResolvedValueOnce({ id: ORDER_ID, payments: [] });
    await expect(orderService.rateOrder(USER_ID, ORDER_ID, 3)).rejects.toMatchObject({ statusCode: 409 });
    expect(mockPrisma.orderRating.upsert).not.toHaveBeenCalled();
  });
});
