const webhookService = require("../services/payment.webhook.service");

async function razorpayWebhook(req, res) {
  try {
    if (!Buffer.isBuffer(req.rawBody)) {
      return res.status(400).json({
        success: false,
        message: "Raw Razorpay webhook body is unavailable",
      });
    }

    const result = await webhookService.handleRazorpayWebhook({
      rawBody: req.rawBody,
      signature: req.get("x-razorpay-signature"),
      eventId: req.get("x-razorpay-event-id"),
      body: req.body,
    });

    return res.status(200).json({
      success: true,
      received: true,
      duplicate: result.duplicate,
      status: result.status,
    });
  } catch (error) {
    req.log?.error(
      { err: error, eventId: req.get("x-razorpay-event-id") },
      "Razorpay webhook processing failed",
    );

    // Invalid credentials/configuration are not transient. Once a signed
    // event enters the processing path, use 5xx so Razorpay redelivers it.
    const statusCode = error.retryWebhook
      ? 500
      : error.statusCode === 401 ||
          error.statusCode === 400 ||
          error.statusCode === 503
        ? error.statusCode
        : 500;
    return res.status(statusCode).json({
      success: false,
      message:
        statusCode === 401 || statusCode === 400 || statusCode === 503
          ? error.message
          : "Webhook processing failed; retry delivery",
    });
  }
}

module.exports = { razorpayWebhook };
