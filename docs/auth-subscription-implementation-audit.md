# Authentication, Authorization & Subscription Billing

Date: 2026-12-01
Repository: abdullacavadov/logistics_app
Working branch: feature/auth-subscription-system

## Product decisions

- SMS/OTP provider: Poçt Göyərçini (PG365 SMS API).
- Payment provider: Kapital Bank E-commerce API.
- Phone verification is mandatory before an authenticated session is issued.
- Subscription billing is one monthly USD base price multiplied by the user's profile-country multiplier.
- The multiplier is read from `users.country_id` on every new charge; company country, phone prefix, vehicle count, and client-supplied country are not used.
- Failed recurring payments retry daily for up to five days. Carrier entitlements remain in grace during that period, then are restricted.
- Load creation is shipper-only. Carrier route creation is carrier-only and requires an entitled subscription.
- Contact details are available to the load owner/admin and to verified carriers with an entitled subscription, subject to the source contact-consent flag.
- No currency selector or subscription packages. New subscription charges are USD only.

## Provider documentation reviewed

### Poçt Göyərçini — SMS API v1.0.4

The supplied 31-page PDF specifies:

- API use requires an activated Posta Güvercini merchant service and provider-issued PublicKey/PrivateKey.
- Requests must use HTTPS and JSON.
- Each request sends `Content-Type: application/json`, `Authorization: Bearer {PrivateKey}`, and `publicKey` as a query parameter.
- OTP SMS endpoint: `POST /gateway/api/sms/v1/message/send`.
- Required request fields include `Text`, `Purpose`, and `Receivers`; `Purpose` supports `OTP`, `INF`, and `ADV`.
- Accepted recipients are returned in `Result.ReceiversAccepted`; the provider message-recipient ID is used for later status inquiries.
- `Status: 200` means the request was accepted for sending, not proof of final delivery.
- API host, keys, and approved sender/originator must be supplied by the provider. Do not invent or hardcode them.

Current implementation:
- `PostaGuverciniSmsService` uses the documented endpoint, bearer key, public-key query parameter, OTP purpose, and accepted-recipient response.
- API host and credentials are read from `.env` via `PG365_API_URL`, `PG365_PUBLIC_KEY`, and `PG365_PRIVATE_KEY`.
- The default OTP message is Latin-safe; an approved sender can be configured with `PG365_ORIGINATOR`.

### Kapital Bank — E-commerce API

The supplied 22-page PDF specifies:

- Test base URL: `https://txpgtst.kapitalbank.az/api`.
- Production base URL: `https://e-commerce.kapitalbank.az/api`.
- Every operation uses HTTP Basic Authentication with the merchant username/password.
- Order creation is `POST /order`; the HPP response includes an order ID, password, status, and hosted payment URL.
- The browser redirect's `STATUS` value can be temporary. The server must verify the order with `GET /order/{ID}`; detail parameters `tranDetailLevel=2`, `tokenDetailLevel=2`, and `orderDetailLevel=2` return transaction/token/order information.
- The documented recurring purchase flow is: create an `Order_REC` order, call `POST /order/{ID}/set-src-token?password=...` with `order.initiationEnvKind=Server` and `token.storedId`, then execute `POST /order/{ID}/exec-tran`.
- The recurring flow is described as not requiring CVV2 or 3-D Secure checks.
- HPP card capture uses `hppCofCapturePurposes` and an `AddCard` purpose. The detailed order response exposes `storedTokens[].id`; this is the reusable stored-card ID. The response also includes masked display metadata in `srcToken`.
- Order statuses include `FullyPaid`, `PartiallyPaid`, `Declined`, `Cancelled`, `Expired`, `Refunded`, and others. Only verified full payment may activate/extend a subscription.
- The PDF examples show AZN. The application enforces USD, but the merchant account must be enabled by Kapital Bank to accept/settle USD. This must be confirmed with the bank before production.

Current implementation:
- `KapitalBankService` uses BasicAuth and the documented order, stored-token, execute-transaction, and order-detail endpoints.
- Initial HPP checkout creates an `Order_SMS` order with the card-capture purposes; the browser redirect is never trusted as payment proof.
- The return endpoint verifies the order directly with Kapital Bank.
- The recurring command creates `Order_REC`, attaches the encrypted stored token, executes the recurring purchase, and polls non-final bank states before attempting another charge.
- Provider credentials are environment-only: `KAPITAL_BANK_API_URL`, `KAPITAL_BANK_USERNAME`, and `KAPITAL_BANK_PASSWORD`.
- No PAN or CVV is stored. Stored token IDs and order passwords are encrypted; a SHA-256 token hash supports deduplication.

## Repository implementation on this branch

### Phone verification
- Added `phone_verification_challenges` migration and `PhoneVerificationService`.
- OTP is six digits, hashed at rest, expires after five minutes, is single-use, and has a five-attempt limit.
- Daily send throttling and resend cooldown/limits are enforced server-side.
- Registration no longer logs the user in; it returns a verification ID and sends OTP.
- Login with valid credentials but an unverified phone issues OTP and does not create a session.
- Verification logs the user in only after successful OTP validation.
- `EnsurePhoneIsVerified` protects all authenticated API routes, including existing sessions.
- Added the phone verification screen and register/login navigation.

### Subscription and payments
- Added an additive migration for country multipliers, a single global monthly USD base price, saved payment methods, and payment/subscription snapshots and retry fields.
- Legacy subscription plan/payment records are preserved; new subscriptions no longer require a plan row.
- The admin UI now edits one monthly USD base price and country multipliers.
- The quote and checkout use the user's profile country only.
- Initial checkout stores the bank token when returned; recurring renewals use the stored token.
- Every payment snapshots base USD amount, country multiplier, country ID/name/code, and final USD amount. The subscription page exposes USD-only payment history with those snapshots.
- Retry/grace state is server-controlled. A scheduled command runs hourly, retries failed charges daily, polls pending bank orders, and disables auto-renew after the five-day window. Amount/currency mismatches, partial payments, and lost create-order responses are held for manual reconciliation rather than risking a duplicate charge.
- Route creation is guarded by carrier role and active/grace entitlement on the API and UI.
- The old AZN test-plan seed was removed.

### Contact privacy and role gates
- Load detail responses now expose raw contact name/phone/profile URL only to the owner/admin or a verified carrier with an entitled subscription and source consent.
- Unauthorized responses mask the name/phone and omit the raw phone, profile URL, and WhatsApp source URL.
- Contact action buttons remain visible; unauthorized clicks open an access modal.
- Route forms require carrier role and subscription. Load forms require shipper role.
- The nested sidebar path matcher keeps the parent navigation item active.

## Environment and operations

Configure secrets on the server; never commit them:

- `PG365_API_URL`, `PG365_PUBLIC_KEY`, `PG365_PRIVATE_KEY`, optional `PG365_ORIGINATOR`.
- `KAPITAL_BANK_API_URL`, `KAPITAL_BANK_USERNAME`, `KAPITAL_BANK_PASSWORD`.
- `FRONTEND_URL` for the bank return redirect; `APP_URL` must be the public backend URL.

After review:
1. Run the new migrations.
2. Set the single monthly USD base price and each country's multiplier in the admin subscription settings.
3. Configure the official provider credentials and confirm USD merchant settlement with Kapital Bank.
4. Configure the Laravel scheduler (the recurring command is scheduled hourly; production must run Laravel's scheduler).
5. Run backend tests, frontend typecheck/build, and sandbox end-to-end tests before production.

## Remaining work / verification

- An authenticated payment-status refresh endpoint re-queries Kapital Bank order details; the subscription page exposes this action for pending payments.
- Run the PHP unit/feature suite and frontend typecheck/build in the project's normal development environment; this branch has not been merged or deployed.
- Test PG365 delivery with the real merchant API host, keys, and approved sender.
- Test Kapital Bank HPP card capture, stored-token response, recurring transaction, status polling, declines, refunds, and USD acceptance in the bank's sandbox.
- Audit any future messaging/contact endpoints before enabling them; the current API repository has no separate live-chat send endpoint to protect.
- Add an admin reconciliation workflow for unresolved partial/mismatched payments; these intentionally block another checkout until reviewed.
- A shared field-validation/focus helper is now applied to all six form pages found in the repository audit: registration, login, load create/edit, carrier route creation, vehicle create/edit, and admin subscription pricing. Country multiplier actions also show inline errors and focus the affected input.
- Run interactive regression checks for all six form pages; verify API field-name mappings against live 422 responses.
- Add an admin reconciliation workflow for unresolved partial/mismatched payments; these intentionally block another checkout until reviewed.
- Confirm the actual local/production database baseline matches existing tables/columns before applying additive migrations. The checked-in reference SQL is not proof of the live database schema.
