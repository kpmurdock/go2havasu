# Stripe Checkout — preview only

This branch preserves the current homepage and adds a separate merchandise shop linked from the footer and search. It restores the previous concept products at $29, $27 and $18. Prices are server-owned in `api/checkout.js`, not accepted from the client. No live payments, tax, shipping charges or fulfillment are enabled. The server refuses production and live keys even if accidentally configured.

## Configure Vercel (Preview, scoped to feature/stripe-checkout-test)
1. In Stripe Dashboard, select a test sandbox. Create a test secret API key (sk_test_...). Never share it in chat or Git.
2. In Vercel Project Settings > Environment Variables, add `STRIPE_SECRET_KEY` as a sensitive Preview-only variable for this branch. The deployment uses VERCEL_URL / VERCEL_BRANCH_URL from Vercel, not an untrusted Host header.
3. In Stripe test-mode Workbench > Webhooks, create an endpoint for the stable branch preview URL + /api/stripe-webhook. Select checkout.session.completed and checkout.session.async_payment_succeeded. The preview is protected by Vercel Authentication; use Vercel's automation protection bypass specifically for webhook delivery (Stripe endpoint URL with x-vercel-protection-bypass query parameter). Keep that bypass secret private; do not disable protection globally.
4. Save the endpoint's whsec_ signing secret as the sensitive Preview-only branch-scoped `STRIPE_WEBHOOK_SECRET` in Vercel. Redeploy the branch preview after configuration.
5. On the preview shop choose quantities, use Stripe's test card 4242 4242 4242 4242, a future expiration, any test CVC, and fictitious US shipping details. Check the test dashboard for paid session and webhook delivery HTTP 200, and verify cancellation retains the cart. Try declined card 4000 0000 0000 0002. Never use real payment details.
6. Run `node --test tests/stripe.test.cjs` for mocked API and signed webhook tests.

The webhook verifies the exact raw bytes with HMAC-SHA256, timestamp tolerance and constant-time comparison. It ignores unrelated events; paid test sessions are logged without customer data. It deliberately does not ship merchandise, send emails or modify inventory. Repeated deliveries cause no business side effects. Stripe's test dashboard is the order record. A return URL is NOT proof of payment.

Before any production release: approve actual product variants, pricing, inventory, shipping rates, tax, returns/privacy policies and durable idempotent fulfillment keyed by Checkout Session ID. Configure production credentials separately, implement the live-mode release deliberately, and obtain owner approval. Never merge or promote this preview automatically.
