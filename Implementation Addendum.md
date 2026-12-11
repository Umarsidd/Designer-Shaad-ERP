# DESIGNER SHAAD ERP — Implementation Addendum

Append this addendum to the end of the Master Development Prompt. If any earlier instruction conflicts with this addendum, follow this addendum.

## 1. Delivery sequence and phase gate

Work in small, reviewable releases. Complete and verify **Phases 1–3 only** for the first delivery:

- **Phase 1:** Project setup, architecture, Supabase configuration and authentication.
- **Phase 2:** Admin and Manager dashboards, customer management and order booking.
- **Phase 3:** Secure Tracking ID system and public tracking page.

After Phase 3, provide a concise handoff listing what works, migrations/configuration required, checks performed, and known gaps. Stop before implementing Phase 4 or later until the client asks to continue. Keep the architecture ready for later phases, but do not add placeholder buttons or pretend later-phase functionality is complete. For each phase, implement real functionality and report only checks actually performed; do not claim comprehensive testing without evidence.

## 2. WhatsApp and customer messaging

For the initial release, do not make the official Meta WhatsApp Cloud API a prerequisite. Use a practical, low-cost messaging path such as a `wa.me` click-to-chat link with a prefilled message, or another client-approved provider if one is already available. A redirect/click-to-chat flow opens WhatsApp for a human to review and send; it is **not** automatic delivery. Clearly label the action and never record it as sent or delivered unless a provider confirms that status.

Keep messaging behind a provider interface so an official Meta Cloud API can be added later. Do not hunt for or integrate unofficial WhatsApp APIs, browser automation, or services that bypass Meta's supported flows. Do not promise a free messaging channel or assume any provider is free. Before activating an automated provider, document its costs and required account setup. If the official Meta API is selected later, require business/account and phone-number setup, credentials, approved templates where required, and customer opt-in records; keep secrets server-side. Orders and tracking must continue to work when messaging is unavailable.

## 3. GST and invoice safeguards

Treat GST billing as a later phase. Do not invent the business's GSTIN, registration status, tax rates, place-of-supply rules, invoice wording, or other tax settings. Before enabling production GST invoices, make those values configurable and have the business provide and verify its actual registration and applicable settings. Clearly distinguish a non-GST bill from a GST tax invoice.

Preserve issued invoices and their historical PDF/details. Do not silently delete an issued financial record; use a controlled cancellation or credit-note audit trail. Until GST configuration is supplied and verified, use clearly marked development/sample data only and do not present it as a compliant live invoice.

## 4. Supabase Free Tier and hosting limits

The initial deployment may start on Supabase Free Tier, but describe it as subject to current capacity, storage, uptime, and service limits—not unlimited or guaranteed free. Avoid paid services unless the client/admin approves them. Keep uploads appropriately sized, avoid unnecessary file duplication, and provide export/backup guidance. Document any capacity limit or paid upgrade that blocks the planned workload.
