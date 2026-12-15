# Deploy BuildGuard AI

This is the cloud version of the existing BuildGuard dashboard. It runs on Next.js and stores projects in Supabase PostgreSQL, accounts in Supabase Auth and documents in private Supabase Storage. The Horizon Heights demo and rule-based analyst work without an AI key.

## 1. Extract and upload to GitHub

1. Extract `BuildGuard_AI_Cloud.zip`. Open the folder that contains `package.json`.
2. To keep **buildguard-ai.vercel.app**, open your existing BuildGuard project in Vercel and go to **Settings → Git**. Use the repository listed there. Create a branch named `buildguard-cloud` in GitHub.
3. Put the extracted source at that branch's repository root. The root must contain `package.json`, `package-lock.json`, `app/`, `lib/`, `public/`, `sample/`, `supabase/`, and the other source files. If the branch has an older app, remove obsolete code on that branch, including old API routes or a conflicting `vercel.json`. GitHub Desktop is convenient for replacing the working tree and preserves dotfiles. Commit and push the branch.
4. For a separate demo URL, create a private GitHub repo and upload the extracted contents to its default branch. Include `.env.example` and `.gitignore`. Keep actual environment values in Vercel.

## 2. Configure Supabase

1. Open the Supabase project you want to use. The previous BuildGuard Supabase project can be reused. Verify that it is the intended project before running SQL.
2. Open **SQL Editor → New query**. Paste the full contents of `supabase/001_buildguard_cloud.sql` and click **Run**. This creates a private `buildguard` schema and private `buildguard-cloud-documents` bucket. The SQL keeps earlier prototype tables separate.
3. Under **Authentication → Sign In / Providers**, enable the **Email** provider and keep **Confirm email** enabled. Under **Authentication → URL Configuration**, set **Site URL** to your production URL and add its full confirmation callback under **Redirect URLs**, for example `https://buildguard-ai.vercel.app/auth/confirm`. Add the exact preview callback after Vercel assigns that URL. Open confirmation links in the same browser you used to sign up.
4. For your first test, use an email that belongs to the Supabase organization team. Supabase's built-in mailer is restricted to team emails and has a low send limit. For public self-service signup, set up your own SMTP provider in **Authentication → Emails → SMTP Settings**. The application works with Supabase's supported SMTP integrations. You can use an existing or free-tier provider if it suits your usage. Keep the default confirmation template unless your existing template already supports PKCE redirects.
5. In the Supabase **Connect** dialog, copy the **Transaction pooler** URI ending in port **6543**. Replace the password placeholder with your database password, URL-encoding reserved characters such as `@` as `%40`. Under **Database → Settings → SSL Configuration**, download the server root certificate. Copy its full PEM text into `SUPABASE_DB_CA` in Vercel, including the BEGIN and END lines. Server connections verify the pooler certificate and hostname. Review Supabase's SSL enforcement setting before changing it on a project used by other apps.
6. From **Project Settings → API Keys**, copy the project URL, the **Publishable** key and a **Secret** key. A legacy `anon` key and `service_role` key are also supported. Keep the Secret or service-role key server-side.

## 3. Connect and deploy on Vercel

1. If keeping the old URL, use its existing Vercel project and the preview deployment for your branch. For a new project, select **Add New → Project**, import the GitHub repo and choose **Next.js**.
2. In project settings, select **Node.js 24.x**. Use the source folder as **Root Directory**. The install command is `npm ci`, the build command is `npm run build`, and the output directory is the Next.js default. Enable Fluid Compute if your project uses a legacy Functions configuration.
3. Under **Settings → Environment Variables**, add these values for **Preview** and **Production** as appropriate. Each environment's database URL, Auth URL, keys and certificate must belong to the same Supabase project.

| Name | Value |
|---|---|
| `NEXT_PUBLIC_SUPABASE_URL` | Supabase Project URL |
| `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` | Supabase Publishable key or legacy anon key |
| `SUPABASE_SERVICE_ROLE_KEY` | Supabase Secret key or legacy service-role key. Server-only. |
| `DATABASE_URL` | Supabase Transaction pooler URI with its database password. Server-only. |
| `SUPABASE_DB_CA` | Supabase root certificate as PEM text. Literal backslash-n line breaks also work. |
| `APP_URL` | Production URL, such as `https://buildguard-ai.vercel.app`. For previews, set the exact preview origin or leave it empty to use the deployment's request origin. |
| `GEMINI_API_KEY` | Optional. Gemini key, server-only. |
| `GEMINI_MODEL` | Optional. Defaults to `gemini-2.5-flash`. |
| `OPENAI_API_KEY` / `OPENAI_MODEL` | Optional. Preserves the existing OpenAI option when Gemini is unset. |

4. Deploy or redeploy after saving the environment variables. A Vercel preview URL can be restricted by Deployment Protection. Use an allowed preview browser session when testing confirmation links.
5. On the preview, create a company using an email and password, confirm the email, then select **Load sample project**. You should see Horizon Heights and a **40 MT** steel gap. Add a pending PO, approve it, receive a delivery and confirm the stock balance. Upload and download a supporting document. Sign out and sign back in to check persistence.
6. Test a second company with its own account. Its portfolio starts empty, and its session cannot download the first company's document. After these checks, merge the update into the production branch shown in your Vercel project. Vercel deploys to the same production URL.

## Accounts, files and existing data

- The Team screen still lets an Owner create a team account with a role and initial password. Use an email that has not previously registered in the Supabase project. An Owner should share the initial credentials privately. Previously registered Supabase users can sign into the cloud build and create their workspace if they do not have a cloud membership.
- Import each existing Windows project using **Export Excel** on Windows, then **Portfolio → New project** and the exported workbook in the cloud. This brings over editable operational records. Download old attachments and upload them in the matching cloud project. The Windows accounts, password hashes, audit history and old Supabase prototype rows stay in their original systems. Keep the Windows backup if you need those original records.
- For cloud backups, export operational records per project in the app and use the Supabase [backup and restore guide](https://supabase.com/docs/guides/platform/backups) for the database. Back up the private Storage files separately. Database backups contain object metadata, and the objects themselves reside in Storage.
- The app uploads documents directly to Supabase using short-lived, scoped access. Uploads support up to 8 MB, and text extraction for readable PDF and TXT files runs in the browser. Very large workbook imports and portfolio responses are subject to function limits. The existing Excel export includes operational records and a project is created for each import.
- If live AI keys are unset or a live call fails, **Project Analyst** uses the same local rules. Live calls are opt-in per question and send project context and the selected excerpt to the configured provider.

For local development, install Node.js 24, copy `.env.example` to `.env.local`, configure a Supabase project, and run `npm ci` followed by `npm run dev`. The confirmation redirect for development is `http://localhost:3000/auth/confirm`. Use a development Supabase project for local tests that should stay separate from production.

### References

- [Vercel Git deployments](https://vercel.com/docs/git)
- [Vercel environment variables](https://vercel.com/docs/environment-variables)
- [Supabase PostgreSQL connection and TLS](https://supabase.com/docs/guides/database/psql)
- [Supabase Auth email delivery](https://supabase.com/docs/guides/auth/auth-smtp)
