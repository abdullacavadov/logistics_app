# Authentication, Authorization, Subscription & Validation Audit

Date: 2026-12-01
Repository: abdullacavadov/logistics_app
Working branch: feature/auth-subscription-system

## Confirmed product decisions

- SMS/OTP provider: Poçt Göyərçini.
- Payment provider: Kapital Bank.
- Subscription billing: one monthly USD base price multiplied by the user's profile-country multiplier.
- Failed recurring charge: retry for 3–5 days, then restrict subscription entitlements.
- Phone verification is mandatory before login.
- Contact data is visible only to authenticated carriers with an entitled subscription.
- Load creation is shipper-only; carrier route creation is carrier-only and requires an active subscription.
- Validation UX is global: all forms, including load and route create/edit forms, must focus and scroll to the first invalid field and render the field error directly below its input/select.

## Repository findings (default branch inspected)

### Authentication
- `app/Http/Controllers/Api/V1/AuthController.php`: registration creates the user and immediately logs them in; there is no OTP verification step.
- Login checks blocked accounts and credentials but does not enforce `phone_verified_at`.
- `app/Models/User.php` already casts `phone_verified_at` to datetime.
- `frontend/src/features/auth/RegisterPage.tsx` currently navigates to the application after registration.
- `frontend/src/features/auth/LoginPage.tsx` renders mutation errors as a general form-level message.
- `routes/api.php` has register/login endpoints but no phone verification or OTP endpoints.

### Contact privacy
- `database/migrations/2026_11_24_000001_create_load_source_details_table.php` defines `contact_name`, `contact_phone`, `contact_visible`, and consent metadata.
- `LoadController::publicQuery()` selects contact fields conditionally on `contact_visible`; that is not an entitlement check.
- `GET /loads/{id}` is public in `routes/api.php`.
- The API response must be made entitlement-aware; frontend-only masking is not a security boundary.
- Live messaging endpoints must also be audited and protected; hiding a button is insufficient.

### Roles and subscriptions
- `LoadController::store()` already has a shipper-role guard.
- `CarrierRouteController::store()` and update use `ensureCarrier()`, but route creation currently lacks the required active-subscription gate.
- `SubscriptionService::hasActiveCarrierSubscription()` exists and treats paid-through cancelled subscriptions as active until expiry.
- `SubscriptionController.php` currently implements country-specific plans and a vehicle-count price calculation; its quote currently uses company country before profile country and reports `payment_available: false`.
- `subscriptions`, `payments`, `payment_events`, and `subscription_plans` are referenced by application code and the reference schema. Preserve their data and reconcile the actual database schema before changing columns or constraints.
- `docs/reference_schema.sql` labels itself as a design/reference schema ("FİKİRLƏŞİRİK"), so it is not proof of the live production schema.
- `DatabaseSeeder.php` inserts a test subscription plan in AZN. This must be replaced with non-destructive, production-safe seed/configuration behavior as part of the pricing migration.

### Validation
- Laravel controllers already use request validation in several write paths, including load and route APIs.
- Frontend validation is inconsistent. For example, `RegisterPage.tsx` shows the first backend validation message globally, and load/route forms need a systematic field-level audit.
- Implement a shared validation contract and reusable field error/focus utilities, then migrate all forms rather than only registration.

## Provider integration constraints discovered from public information

### Poçt Göyərçini
- The provider's current public product information advertises OTP SMS and API integration, but the publicly readable page does not expose the API endpoint, authentication scheme, request/response schema, delivery/error codes, or sandbox details.
- Do not invent endpoint URLs or request fields. Obtain the merchant/API integration pack and credentials, then implement the adapter against the supplied specification.
- Public reference: https://www.figensoft.com/az/mehsullar/posta-guvercini

### Kapital Bank
- Public information confirms Kapital Bank's business API portal, but the public portal content available to this audit does not establish that the relevant product supports recurring card-on-file merchant payments.
- Do not confuse the bank's general/open banking API with its merchant e-commerce gateway.
- Obtain the merchant e-commerce integration pack and written confirmation of recurring/unscheduled merchant-initiated transactions, card tokenization, 3-D Secure flows, payment status inquiry, refunds/reversals, and webhook/callback verification.
- Public references: https://api.birbank.business/ and https://birbank.az/en/news/openapi

## Security and data rules for implementation

1. OTP challenges must store only a hash of the code, expire, be single-use, have attempt/send throttles, and never be logged in plaintext.
2. Registration must not create an authenticated session until the phone is verified. Existing unverified accounts must be blocked at login and offered verification/resend.
3. Contact fields must be omitted or masked server-side for unauthorized callers. Never send the raw phone/WhatsApp destination and rely on CSS/JS to hide it.
4. Every protected route/message/contact action must check the same server-side policy.
5. Subscription price calculation must use the user's `users.country_id`, not company country, vehicle count, phone prefix, or client-supplied country.
6. Every payment must snapshot base USD price, multiplier, country, and final USD amount. Later profile/price changes must not rewrite historical payments.
7. Payment success must be based on verified provider confirmation, not browser redirects. Webhook/callback processing must be authenticated and idempotent.
8. Retry scheduling must be server-side and idempotent. Access is restricted once the paid period expires; grace/retry policy must be explicit and consistent.
9. Never store PAN/CVV. Store only provider-issued reusable payment tokens/references and safe card display metadata where supported.
10. All money amounts are USD. Remove currency choice from subscription UI and enforce USD in the backend.

## Implementation sequence

1. Complete live schema/migration inventory and compare it with the reference schema; identify any manually managed baseline tables.
2. Add phone verification domain/service and Poçt Göyərçini adapter after obtaining the provider API contract.
3. Enforce phone verification during login and adjust registration/verification UX.
4. Centralize role/subscription policies and enforce shipper/carrier gates on both UI and API.
5. Protect load contact fields and all messaging/contact endpoints.
6. Replace legacy plan/vehicle-count pricing with one base monthly USD price and per-country multiplier, using profile country.
7. Implement Kapital Bank payment adapter only against the supplied merchant e-commerce specification; add idempotent callbacks, tokenization, recurring schedule, and retries.
8. Add subscription management, payment history, card management, cancellation, and failure UI.
9. Introduce shared field-level validation/focus behavior and apply it to every form, including load and route create/edit.
10. Run backend tests, frontend typecheck/build, and authorization/payment regression tests.

## Current blocker before live provider integration

The provider names are confirmed, but the private merchant integration contracts and credentials are not in the repository. Implementation can proceed on provider-independent domain, policies, schema, and UI, but the final live SMS/payment transport must wait for the official integration packs. No credentials should be committed to Git.
