const request = require("supertest");

const app = require("../src/app");

describe("payment route boundaries", () => {
  test.each([
    [
      "/api/payments/razorpay/create-order",
      { orderId: "a1aa64e6-67e4-4b07-80b1-da9ec83cac93" },
    ],
    [
      "/api/payments/razorpay/verify",
      {
        orderId: "a1aa64e6-67e4-4b07-80b1-da9ec83cac93",
        razorpayPaymentId: "pay_TestPayment123",
        razorpayOrderId: "order_TestOrder123",
        razorpaySignature: "0".repeat(64),
      },
    ],
    ["/api/payments/saved-cards/verification", {}],
    ["/api/payments/saved-cards/verification/confirm", {}],
  ])("requires authentication for POST %s", async (path, body) => {
    const response = await request(app).post(path).send(body);

    expect(response.status).toBe(401);
    expect(response.body.message).toBe("Missing access token");
  });

  test("accepts provider callbacks without shopper auth but verifies their signature", async () => {
    const response = await request(app)
      .post("/api/payments/webhook")
      .set("Content-Type", "application/json")
      .set("x-razorpay-event-id", "evt_invalid_signature")
      .set("x-razorpay-signature", "0".repeat(64))
      .send(JSON.stringify({ event: "payment.captured" }));

    expect(response.status).toBe(401);
    expect(response.body.message).toBe("Razorpay webhook signature is invalid");
    expect(response.body.message).not.toBe("Missing access token");
  });
});
