# BuildGuard AI migration and testing report

## Migration

The cloud app starts from the existing Windows source. The React dashboard, stylesheet, construction module schemas, workbook mapping and deterministic calculation engine carry forward. The interface adds email-based sign-in, confirmation and workspace onboarding. Existing procurement approvals, order and inventory calculations, costing, progress, billing, site diary, audit views, PDF/TXT excerpts, and Excel import and export are available. The starter Horizon Heights scenario retains its 40 MT steel shortfall. Four additional sample workbooks are bundled.

Next.js App Router serves the existing client bundle, the JSON API, the confirmation callback and the protected download route. Request-time persistence uses Supabase PostgreSQL. Deployment builds the static client and PDF worker from the locked npm dependencies. The Windows runtime, launchers, local SQLite files, local test data, passwords and private environment files are absent from the source package.

Projects retain the existing versioned record model as PostgreSQL JSONB. Related document metadata and history entries use relational tables with company/project foreign keys. Record validation, revision checks, transitions and audit writes run in one transaction. Supabase Auth handles sessions, passwords, email registration and sign-in. An Auth trigger provisions owner-created team accounts and constrains the company association to trusted admin metadata.

The API verifies the user with Supabase Auth, resolves their company and applies existing module permissions. Each PostgreSQL transaction runs as a restricted role with its own actor and tenant context. RLS scopes reads and writes, and browser roles lack access to the application schema. Writes in the same project use row locks and stale revision checks. The connection uses TLS and verifies the server certificate and hostname.

Documents go into a private Storage bucket. The API authorizes a signed upload, confirms the uploaded object's size and publishes its metadata. A tenant-authorized download gets a 30-second attachment link. Storage policies block direct reads and writes by browser roles. Deletion immediately removes the document from the workspace; later API activity performs object cleanup after upload tokens expire. Abandoned files can remain in the bucket until cleanup runs.

Gemini is optional and takes precedence when configured. The previously available OpenAI integration is also optional. The locally computed analysis remains available with both providers disabled and if a live request fails.

## Verification

| Check | Result |
|---|---|
| Production build and dependency lock | Next.js production build passed under Node.js 24. |
| SQL migration | Executed twice on PostgreSQL 17.9 with the Supabase roles and the Auth/Storage schema contracts present. Verified the second run succeeds. |
| Auth and company onboarding | Browser registration, sign-in, sign-out, company creation and Owner provisioning of a Viewer passed using test HTTP implementations of the Supabase Auth endpoints and the real database trigger. |
| Projects and Excel | Blank project creation, Horizon Heights loading, import of all five sample workbooks and workbook export passed. |
| Construction workflows | BOQ and vendor edits, requisition creation, pending PO approval, inventory receipt, rejection of excess receipt, schedule changes, budget, an approved bill and site diary writes passed. |
| Risk and analyst | Verified Horizon Heights shows 40 MT short, receipt updates material coverage and bill changes appear in budget analysis. The analyst returned deterministic answers with no provider key. |
| Documents | Tested 7 MiB browser upload, metadata confirmation, byte-for-byte download and removal using a Storage test service. The file bypassed the Next.js request body. |
| Persistence and write conflicts | Records survived fresh sign-in and a production web server restart against the same PostgreSQL database. Stale writes returned 409. |
| Tenant and role isolation | Separate tenants could not see each other's projects or users, ask the analyst about a foreign project, download a foreign document or obtain a foreign upload ticket. Viewer edits and member creation were rejected. Direct PostgreSQL tests checked role RLS, cross-tenant inserts and the Storage bucket's restrictive policy. |
| HTTPS | Production Next.js API accepted same-origin traffic over a local HTTPS proxy and set Secure/HttpOnly cookies. A foreign Origin was rejected. |

The test services exercised the actual production Next.js routes and persisted project data to real PostgreSQL. The production code uses Supabase APIs. No test HTTP services or mock databases ship in this package.

## Live deployment checks still required

- Run the SQL migration in the intended hosted Supabase project. Verify the transaction pooler credentials, TLS certificate and hosted role permissions.
- Verify an actual email arrives and the PKCE confirmation link works for your production and preview URLs. Supabase mail delivery, password recovery settings and provider-specific limits depend on your project.
- Verify signed upload, file metadata, signed download, deletion and delayed cleanup on real Supabase Storage.
- Verify Vercel preview and production builds, domain routing, deployment protection, secure cookies and function limits using the Vercel deployment. Large portfolios should be load-tested. The current API returns workspace project data together, so very large portfolios can reach Vercel response limits.
- Verify live Gemini or OpenAI only if configured. The rule-based flow is ready to test without keys.
- Existing Windows SQLite accounts and records, and the earlier public-schema Supabase prototype records, were not copied. The deployment README explains Excel transfer for operational data, document transfer, and how to keep original history and backups. Cloud backups use Supabase database exports and separate Storage copies.

No hosted infrastructure was changed during the migration.
