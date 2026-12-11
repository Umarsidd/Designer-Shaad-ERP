# Designer Shaad ERP

Mobile-first tailoring operations app built with Next.js and Supabase. It includes staff authentication, customer and multi-garment order management, private fitting references, production stages, billing, payment tracking, inventory, customer ledger, reports, employee administration, and public order/invoice views.

## Local setup

1. Install Node.js 20 or newer.
2. Create a Supabase project and copy `.env.example` to `.env.local`.
3. Set `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_ANON_KEY`, and `NEXT_PUBLIC_SITE_URL`. Set `SUPABASE_SERVICE_ROLE_KEY` only on the server; the employee invitation action needs it to create Auth invitations.
4. Apply every SQL migration in `supabase/migrations/` in filename order. Never run only the first migration on a fresh project.
5. In Supabase Auth, keep public sign-up disabled. Create the first staff user, then insert its profile using the bootstrap SQL at the end of the first migration. The first profile must have the `admin` role.
6. Configure Supabase Auth email/SMTP and the site redirect URLs for `/auth/callback` and `/setup-password` before inviting employees.
7. Run `npm install` and `npm run dev`, then open `http://localhost:3000`.

## Included workflows

- Admin and manager staff access. Managers see their assigned orders; customer finance, GST, inventory and billing administration are admin-only.
- Customer records with optional GST details, opening balance, and recorded WhatsApp opt-in/out.
- Bookings with up to ten garments/services, measurements, instructions, expected date and private JPG/PNG/WebP reference photos (up to 5 MB each).
- Garment-level production stages and assignment of orders to active managers.
- GST/non-GST invoice records, configurable business settings and invoice templates, payment entries, cancellation audit trail, printable invoice view, and bearer-token public invoice view.
- Inventory stock movements, low-stock alerts, and optional order/garment links.
- Customer ledger, CSV reports, employee invitations, order tracking, and manual WhatsApp message drafts.

## Operational constraints

- GST invoices require an admin to enter the business's actual registration details and explicitly choose supply type and place of supply for each invoice. Confirm invoice format and tax treatment with a qualified GST professional before issuing real bills. Issued invoices are cancelled with an audit trail; they are not deleted.
- The app does not send WhatsApp messages through an API. It opens a WhatsApp click-to-chat draft only for customers with a recorded opt-in; staff must review and send it.
- Invoice pages are print-ready and can be saved as PDF from the browser. The app does not create or store a signed PDF document.
- Supabase Free tier has database, storage and service limits. Configure backups, HTTPS hosting, retention, recovery, and monitoring before production use.
- Public tracking and invoice tokens are bearer links. Share them only with the relevant customer.

## Checks and release readiness

Apply migrations to a non-production Supabase project and verify auth redirects, manager/admin access, image upload, invoice totals, cancellation/payment history, and public tracking before launch. GST setup and real customer data are not preconfigured. WhatsApp API delivery, payment gateway, automated backups, deployment, and stored PDF generation are outside the current implementation.
