jest.mock("../src/lib/prisma", () => ({
  user: { findUnique: jest.fn() },
  paymentWebhookEvent: { findMany: jest.fn() },
}));

const request = require("supertest");
const prisma = require("../src/lib/prisma");
const app = require("../src/app");
const { signAccessToken } = require("../src/utils/jwt");

function tokenFor(role) {
  return signAccessToken({ id: `user-${role.toLowerCase()}`, role });
}

describe("admin payment operations routes", () => {
  beforeEach(() => {
    jest.clearAllMocks();
    prisma.user.findUnique.mockImplementation(async ({ where }) => ({
      id: where.id,
      email: "operator@example.test",
      fullName: "Payment Operator",
      role: where.id.endsWith("admin") ? "ADMIN" : "CUSTOMER",
      isActive: true,
      emailVerifiedAt: new Date(),
      avatarUrl: null,
      address: null,
    }));
    prisma.paymentWebhookEvent.findMany.mockResolvedValue([]);
  });

  test("requires a signed-in administrator", async () => {
    const unauthenticated = await request(app).get(
      "/api/admin/payments/webhook-review",
    );
    expect(unauthenticated.status).toBe(401);

    const customer = await request(app)
      .get("/api/admin/payments/webhook-review")
      .set("Authorization", `Bearer ${tokenFor("CUSTOMER")}`);
    expect(customer.status).toBe(403);
    expect(prisma.paymentWebhookEvent.findMany).not.toHaveBeenCalled();
  });

  test("allows an administrator to list the bounded review queue", async () => {
    const response = await request(app)
      .get("/api/admin/payments/webhook-review?limit=25")
      .set("Authorization", `Bearer ${tokenFor("ADMIN")}`);

    expect(response.status).toBe(200);
    expect(response.body).toMatchObject({
      success: true,
      status: "NEEDS_REVIEW",
      data: [],
      page: { limit: 25, hasMore: false, nextCursor: null },
    });
    expect(prisma.paymentWebhookEvent.findMany).toHaveBeenCalledWith(
      expect.objectContaining({ where: { status: "NEEDS_REVIEW" } }),
    );
  });
});
