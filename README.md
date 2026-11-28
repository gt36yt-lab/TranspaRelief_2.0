# TranspaRelief

A nationwide Philippine disaster-response coordination demo for participating
Local Government Units across Luzon, Visayas, and Mindanao. It combines
disaster reporting with family needs, relief claims, donor updates, and a
Stellar-backed public ledger.

This is a **frontend-only** build: Vite + React + TypeScript + Tailwind CSS,
with real `@stellar/stellar-sdk` + `@stellar/freighter-api` wiring for wallet
connect, balance reads, and signing/submitting a payment. All family, ledger,
and fund figures are sample data (`src/data/mockData.ts`) — there is no
backend or database.

## Getting started

```bash
npm install
npm run dev
```

Open the printed local URL. To try the live Stellar flow on the Donate page
you'll need the [Freighter](https://www.freighter.app/) browser extension
set to **Testnet**.

```bash
npm run build     # production build (runs tsc -b, then vite build)
npm run preview   # serve the production build locally
npm run lint      # oxlint
```

## Configuration

Copy `.env.example` to `.env.local` to point the app at a real LGU wallet
instead of the bundled demo keypair:

```bash
VITE_STELLAR_NETWORK=testnet   # or "public"
VITE_LGU_WALLET=G...           # the LGU's real Stellar public key
```

Without a `.env.local`, the app reads `src/data/mockData.ts`, which contains
a validly-formatted but **unfunded** testnet keypair — live balance/payment
reads will gracefully fall back to the cached sample figures.

## Pages

| Route       | Purpose |
| ----------- | ------- |
| `/`         | Nationwide Philippine Disaster Watch — island-group map, disaster search and filters, national impact counters, and update feed; local sample fund and needs dashboard remains available below |
| `/families` | Nationwide Family Registry — filter by island group, PSGC region, province/city, and barangay; view privacy-safe household records |
| `/disaster/:disasterId` | Public local command view — location, status, situation log, supporting documents, campaign link, and CSV export |
| `/ledger`   | Public Stellar ledger feed — donor inflows and vendor outflows, each with a Stellar Expert link |
| `/admin`    | LGU Management Portal — disaster report review and lifecycle, family registry, weighted needs assessments, budget, payouts, help requests, verification approvals, and family message threads |
| `/donate`   | Browse regional disaster campaigns and tag a contribution to a disaster; GCash, Maya, and PayPal remain local demo checkout paths |
| `/help`     | Submit and track help requests, or message the LGU response team for a registered family |

## Accounts and verification (local demo)

- The Disaster Watch is a browser-local coordination demo. Its seeded Luzon,
  Visayas, and Mindanao events are illustrative scenarios, not official or
  real-time emergency alerts; consult local government and national agencies
  for current instructions. The PSGC location catalog currently includes
  Negros Island Region (NIR) alongside the 17 original regions. The Super Admin
  can create reports and set map coordinates; verified LGU Personnel and the
  Super Admin can review reports and post updates in `/admin`.
- The map silhouette is a simplified [Natural Earth](https://www.naturalearthdata.com/)
  boundary. Seed pins use city-level reference coordinates from
  [OpenStreetMap](https://www.openstreetmap.org/copyright), not incident-level
  geolocation; newly submitted reports can be pinned manually on the map.
- Four demo identities are available: Super Admin, LGU Personnel, Affected
  Family, and Donor. Quick demo sign-in buttons are provided on `/login`.
- LGU registrations require position, employee ID, and an uploaded ID image.
  Island group, region, province, and city/municipality are captured for
  applications across the current PSGC region catalog. They remain pending until approved by
  the Super Admin; no more than 10 registered LGU personnel can be verified.
- Family registrations include household details, a proof-of-impact image, and
  nationwide location details, an affected incident, and an optional browser
  geotag. They remain ineligible for relief allocation
  until verified after an on-site inspection by verified LGU Personnel or the
  Super Admin.
- Uploaded evidence is resized to at most 600 pixels wide and stored as JPEG
  data URLs in browser local storage, with a storage budget guard.
- Donors can choose whether their name appears publicly. Anonymous donations
  display as “Anonymous Donor” while keeping the amount and transaction hash.
- Verified LGU Personnel and the Super Admin can record household needs
  assessments using the 40/30/20/10 weighted factors. Scores and assessment
  history persist in browser local storage, update the family priority, and
  appear on the family card.
- Family urgency labels are standardized as Very High Priority, High Priority,
  Moderate Priority, and Low Priority. Legacy browser records are normalized
  when loaded so they remain visible in cards and registry filters.
- Existing browser records may contain family donations; new donor contributions
  are directed to disaster campaigns rather than individual households. LGU
  allocations create ready-to-claim relief records for verified families. The
  matching family account must submit a
  signed receipt (scan or e-signature) and a handover photo to mark the
  package “Claimed & Verified”; the public family card and ledger link to the
  stored proof.
- Families can exchange local in-app messages with verified LGU Personnel or
  the Super Admin. Donor contribution feeds record received, allocated, and
  claimed milestones, with claimed-proof links on the ledger. These message
  threads and donor updates are browser-local demo data.
- These are client-side demo workflows, not secure identity or authorization
  controls. Accounts, evidence, and approvals are local to the browser; a
  production service needs server-side identity checks, access control,
  encrypted evidence storage, and auditable approval records.

## Stellar integration notes

- `src/lib/stellar.ts` wraps `Horizon.Server` for balance/payment reads and
  Freighter for `requestAccess` / `signTransaction`. It builds a native XLM
  payment with `TransactionBuilder`, signs it via Freighter, and submits it
  to Horizon.
- Non-native assets (USDC/PHPC) are shown for PHP-conversion context on the
  Donate page, but require a trustline to their issuer before a real
  transfer can be signed — the live "sign & send" button is scoped to XLM
  for this demo.
- GCash, Maya, and PayPal currently run as provider-ready demo modes: they
  generate a local payment reference and ledger entry without charging an
  account. Real payments require a backend, provider credentials, signed
  checkout requests, webhook verification, and server-side ledger recording.
- Keep provider secret keys off the Vite client. A production integration must
  confirm payment from a verified server webhook before marking a donation
  settled.

## Offline field operations

- Family registrations created in the LGU portal are written to local storage
  immediately, even when the device is offline. They replay into the local
  registry when the browser emits an `online` event.
- The field form creates an expanded `TR|FAM2|...` SMS relay payload with
  household location fields; legacy `TR|FAM|...` payloads remain importable.
  A production SMS gateway should authenticate and validate relay payloads
  before importing them into a central registry.
- Supplier payouts use a local two-of-three approval queue in the demo. The
  Soroban contract also exposes `configure_signers`, `propose_payout`,
  `approve_payout`, and `get_payout`; deploy and wire those calls before
  treating a payout as on-chain approved.
- Local storage is a resilience cache, not a secure database. Production
  deployments need encrypted device storage, authenticated field-worker
  identities, replay protection, and server-side conflict resolution.

## Identity interoperability

- Family registration accepts a National ID or existing LGU household
  reference, normalizes it locally, and stores only a SHA-256 hash.
- Set `VITE_IDENTITY_API_URL` to a backend adapter that accepts `{ identityHash }`
  and returns `{ verified: boolean }`. The frontend never sends the raw ID.
- A real National ID or government database integration must be authorized by
  the responsible agency, use a server-side credentialed connection, enforce
  consent and minimum-data access, and maintain an audit trail. The bundled
  fallback is a clearly labeled demo registry response, not a government
  identity verification.
- Hashing alone is not a complete privacy guarantee for low-entropy identifiers;
  production systems should use an agency-issued tokenization or keyed HMAC
  service so hashes cannot be reversed by guessing.
- A Friendbot button appears on Testnet so you can fund a fresh Freighter
  wallet with test XLM before trying the payment flow end-to-end.
- The ledger feed and hero wallet tracker are written to read live Horizon
  data (`fetchAccountBalances`, `fetchRecentPayments`) and fall back to the
  cached mock data on any error (e.g. an unfunded/nonexistent account) —
  swap in a real, funded LGU wallet to see it go fully live.

## Design system

The visual language borrows from two things this project bridges: municipal
paperwork (manifest tables, ink-stamp approvals, dashed tear-lines) and
storm/orbit charts (the contour rings behind the hero, a nod to both a
typhoon's eye and the Stellar network itself). Type is Space Grotesk for
display, Inter for body copy, and JetBrains Mono for all figures, addresses,
and transaction hashes.

## Known trade-offs (frontend-only demo)

- Authentication and verification are demo-only and browser-local; they do not
  protect `/admin` from a user who can modify local storage or run the client
  directly.
- Ledger transaction hashes are illustrative sample data, so their Stellar
  Expert links won't resolve to a real transaction.
- The production bundle includes the full `@stellar/stellar-sdk`; splitting
  it behind a lazy-loaded `/donate` route would meaningfully shrink the
  initial JS payload for a real deployment. The PSGC package also adds a
  substantial nationwide address catalog to the client bundle.
