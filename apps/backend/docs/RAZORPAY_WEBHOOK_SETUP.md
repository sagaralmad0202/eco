# Razorpay webhook setup (test mode)

This repository currently allows Razorpay **test-mode keys only**. This runbook configures webhook recovery in a test/staging environment; it does not authorize live payments.

## Prerequisites

1. Deploy the backend migration from the backend directory:

   ```sh
   npx prisma migrate deploy
   ```

2. Configure `RAZORPAY_KEY_ID` (`rzp_test_…`), `RAZORPAY_KEY_SECRET`, and a distinct, high-entropy `RAZORPAY_WEBHOOK_SECRET` in the backend environment. The webhook secret is not the API key secret.
3. Make the backend reachable over HTTPS at `/api/payments/webhook`. Do not configure a loopback or private development address as the provider callback URL.

## Provider configuration

In the Razorpay **Test Mode** webhook settings, register the HTTPS endpoint and set its secret to the exact value of `RAZORPAY_WEBHOOK_SECRET`. Subscribe to:

- `payment.captured`
- `payment.failed`

The application verifies the signature over the exact raw request bytes. A proxy in front of the API must forward the body unchanged.

## Verification

1. Complete a test-mode payment and confirm the order is finalized if its reservation is still valid.
2. Cause a test payment failure and confirm the event is recorded.
3. Redeliver the same event and confirm the inbox acknowledges it as a duplicate without applying the payment transition again.
4. Send a request with an invalid signature and confirm it receives `401` and creates no inbox row.
5. As an administrator, inspect `GET /api/admin/payments/webhook-review` for failed or captured-but-unfulfillable events. The endpoint is read-only; investigate `NEEDS_REVIEW` events and perform any refund through the provider’s controlled support process.

Before rotating the webhook secret, account for provider retries signed with the previous secret. The current service accepts one configured secret, so coordinate rotation after outstanding retries are drained or add overlapping-secret support before rotation.

## Current operational limits

- Webhook processing is synchronous in the API request. Transient processing failures return `5xx` so Razorpay can redeliver.
- Saving a card is a Rs 1 payment (order note `purpose: card_verification`) with no local order. It is refunded when the app confirms it, and by the `payment.captured` webhook if the app never does, so keep that event subscribed.
- Apart from that Rs 1, there is no scheduled reconciliation, automated refund execution, or operator action/audit UI.
- Do not enable live payment credentials until those gaps and staging race/failure tests are closed.
