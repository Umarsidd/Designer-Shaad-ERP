"use server";

import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import { requireStaff } from "@/lib/auth";
import { createAdminClient } from "@/lib/supabase/admin";

function value(form: FormData, key: string) { return String(form.get(key) ?? "").trim(); }

export async function signIn(form: FormData) {
  const email = value(form, "email");
  const password = value(form, "password");
  if (!email || !password) redirect("/login?error=Enter%20your%20email%20and%20password");
  let supabase;
  try {
    supabase = await createClient();
  } catch {
    redirect("/login?error=Supabase%20is%20not%20configured.%20Copy%20.env.example%20to%20.env.local%20and%20add%20project%20credentials.");
  }
  const { error } = await supabase.auth.signInWithPassword({ email, password });
  if (error) redirect("/login?error=Sign-in%20failed.%20Check%20your%20details%20or%20ask%20your%20admin");
  redirect("/dashboard");
}

export async function signOut() {
  const supabase = await createClient();
  await supabase.auth.signOut();
  redirect("/");
}

export async function addCustomer(form: FormData) {
  const profile = await requireStaff();
  const name = value(form, "name");
  const mobile = value(form, "mobile").replace(/[\s()-]/g, "");
  const whatsapp = value(form, "whatsapp").replace(/[\s()-]/g, "") || null;
  const email = value(form, "email") || null;
  const address = value(form, "address") || null;
  const gstin = value(form, "gstin").toUpperCase() || null;
  const state_code = value(form, "state_code") || null;
  const whatsapp_opt_in = form.get("whatsapp_opt_in") === "on";
  const opening_balance = profile.role === "admin" ? Number(value(form, "opening_balance") || 0) : 0;
  if (!name || !/^\+?[0-9]{8,15}$/.test(mobile) || !Number.isFinite(opening_balance)) redirect("/customers?error=Enter%20a%20name,%20valid%20phone,%20and%20opening%20balance");
  const supabase = await createClient();
  if (whatsapp_opt_in && !whatsapp) redirect("/customers?error=Add%20a%20WhatsApp%20number%20before%20recording%20opt-in");
  const { error } = await supabase.rpc("create_customer_record", { p_name: name, p_mobile: mobile, p_whatsapp: whatsapp, p_email: email, p_address: address, p_gstin: gstin, p_state_code: state_code, p_opening_balance: opening_balance, p_whatsapp_opt_in: whatsapp_opt_in });
  if (error) redirect(`/customers?error=${encodeURIComponent(error.message)}`);
  revalidatePath("/customers");
  redirect("/customers?saved=Customer%20added");
}

export async function updateCustomer(form: FormData) {
  const profile = await requireStaff();
  if (profile.role !== "admin") redirect("/customers?error=Only%20an%20admin%20can%20edit%20customer%20records");
  const id = value(form, "id");
  const name = value(form, "name");
  const mobile = value(form, "mobile").replace(/[\s()-]/g, "");
  const whatsapp = value(form, "whatsapp").replace(/[\s()-]/g, "") || null;
  const email = value(form, "email") || null;
  const address = value(form, "address") || null;
  const gstin = value(form, "gstin").toUpperCase() || null;
  const state_code = value(form, "state_code") || null;
  const whatsapp_opt_in = form.get("whatsapp_opt_in") === "on";
  const opening_balance = Number(value(form, "opening_balance") || 0);
  if (!id || !name || !/^\+?[0-9]{8,15}$/.test(mobile) || !Number.isFinite(opening_balance)) redirect("/customers?error=Enter%20a%20name,%20valid%20phone,%20and%20opening%20balance");
  const supabase = await createClient();
  if (whatsapp_opt_in && !whatsapp) redirect("/customers?error=Add%20a%20WhatsApp%20number%20before%20recording%20opt-in");
  const { error } = await supabase.rpc("update_customer_record", { p_customer_id: id, p_name: name, p_mobile: mobile, p_whatsapp: whatsapp, p_email: email, p_address: address, p_gstin: gstin, p_state_code: state_code, p_opening_balance: opening_balance, p_whatsapp_opt_in: whatsapp_opt_in });
  if (error) redirect(`/customers?error=${encodeURIComponent(error.message)}`);
  revalidatePath("/customers");
  redirect("/customers?saved=Customer%20updated");
}

export async function deleteCustomer(form: FormData) {
  const profile = await requireStaff();
  if (profile.role !== "admin") redirect("/customers?error=Only%20an%20admin%20can%20delete%20customer%20records");
  const id = value(form, "id");
  if (!id) redirect("/customers?error=Missing%20customer%20record");
  const supabase = await createClient();
  const { error } = await supabase.from("customers").delete().eq("id", id);
  if (error) redirect(`/customers?error=${encodeURIComponent(error.message.includes("foreign key") ? "This customer has orders and cannot be deleted." : error.message)}`);
  revalidatePath("/customers");
  redirect("/customers?saved=Customer%20deleted");
}

export async function createOrder(form: FormData) {
  await requireStaff();
  const customerId = value(form, "customer_id");
  const description = value(form, "description") || null;
  const delivery = value(form, "expected_delivery") || null;
  const names = form.getAll("garment_name").map((v) => String(v).trim());
  const categories = form.getAll("category").map((v) => String(v).trim());
  const fabrics = form.getAll("fabric_details").map((v) => String(v).trim());
  const measurements = form.getAll("measurements").map((v) => String(v).trim());
  const designs = form.getAll("design_instructions").map((v) => String(v).trim());
  const specials = form.getAll("special_instructions").map((v) => String(v).trim());
  const quantities = form.getAll("quantity").map((v) => String(v).trim());
  const parseMeasurements = (raw: string) => {
    const pairs = raw.split(/[\n,]+/).map((line) => line.match(/^\s*([^:]{1,60}):\s*(.{1,80})\s*$/)).filter((match): match is RegExpMatchArray => Boolean(match));
    return pairs.length ? Object.fromEntries(pairs.map((match) => [match[1].trim(), match[2].trim()])) : raw ? { Notes: raw.slice(0, 600) } : {};
  };
  const garments = names.map((garment_name, index) => ({
    garment_name,
    category: categories[index] ?? "",
    fabric_details: (fabrics[index] ?? "").slice(0, 500),
    measurements: parseMeasurements(measurements[index] ?? ""),
    design_instructions: (designs[index] ?? "").slice(0, 1000),
    special_instructions: (specials[index] ?? "").slice(0, 1000),
    quantity: Number.parseInt(quantities[index] || "1", 10)
  })).filter((garment) => garment.garment_name);
  if (!customerId || garments.length === 0 || garments.length > 10 || garments.some((g) => !g.category || !Number.isInteger(g.quantity) || g.quantity < 1 || g.quantity > 100)) {
    redirect("/orders?error=Choose%20a%20customer%20and%20enter%201%E2%80%9310%20valid%20garments");
  }
  if (description && description.length > 1000) redirect("/orders?error=Order%20note%20is%20too%20long");
  if (delivery && !/^\d{4}-\d{2}-\d{2}$/.test(delivery)) redirect("/orders?error=Enter%20a%20valid%20delivery%20date");
  const supabase = await createClient();
  const { error } = await supabase.rpc("create_order_with_garments", { p_customer_id: customerId, p_expected_delivery: delivery || null, p_description: description, p_garments: garments, p_assigned_to: value(form, "assigned_to") || null });
  if (error) redirect(`/orders?error=${encodeURIComponent(error.message)}`);
  revalidatePath("/orders");
  revalidatePath("/dashboard");
  redirect("/orders?saved=Order%20booked");
}

export async function updateOrderStatus(form: FormData) {
  await requireStaff();
  const orderId = value(form, "order_id");
  const status = value(form, "status");
  const note = value(form, "note");
  const isPublic = form.get("is_public") === "on";
  const allowed = ["Order Confirmed", "Material Pending", "Material Received", "Cutting Started", "Stitching Started", "Finishing Started", "Ironing Completed", "Quality Check", "Ready for Delivery", "Out for Delivery", "Delivered"];
  if (!allowed.includes(status)) redirect("/orders?error=Invalid%20status");
  const supabase = await createClient();
  const { error } = await supabase.rpc("log_order_update", { p_order_id: orderId, p_status: status, p_note: note || null, p_is_public: isPublic });
  if (error) redirect(`/orders?error=${encodeURIComponent(error.message)}`);
  revalidatePath("/orders");
  revalidatePath(`/track/${value(form, "tracking_id")}`);
  redirect("/orders?saved=Tracking%20status%20updated");
}

export async function updateGarmentStage(form: FormData) {
  await requireStaff();
  const garmentId = value(form, "garment_id");
  const status = value(form, "status");
  const allowed = ["Order Confirmed", "Material Pending", "Material Received", "Cutting Started", "Stitching Started", "Finishing Started", "Ironing Completed", "Quality Check", "Ready for Delivery", "Out for Delivery", "Delivered"];
  if (!garmentId || !allowed.includes(status)) redirect("/production?error=Choose%20a%20valid%20production%20stage");
  const supabase = await createClient();
  const { error } = await supabase.rpc("update_garment_stage", { p_garment_id: garmentId, p_status: status, p_note: value(form, "note") || null, p_is_public: form.get("is_public") === "on" });
  if (error) redirect(`/production?error=${encodeURIComponent(error.message)}`);
  revalidatePath("/production"); revalidatePath("/orders");
  redirect("/production?saved=Garment%20stage%20updated");
}

export async function assignOrder(form: FormData) {
  const profile = await requireStaff();
  if (profile.role !== "admin") redirect("/orders?error=Admin%20access%20required");
  const orderId = value(form, "order_id");
  const managerId = value(form, "manager_id") || null;
  const supabase = await createClient();
  const { error } = await supabase.rpc("assign_order_to_manager", { p_order_id: orderId, p_manager_id: managerId });
  if (error) redirect(`/orders?error=${encodeURIComponent(error.message)}`);
  revalidatePath("/orders"); revalidatePath("/dashboard"); revalidatePath("/production");
  redirect("/orders?saved=Order%20assignment%20updated");
}

export async function updateBusinessSettings(form: FormData) {
  const profile = await requireStaff();
  if (profile.role !== "admin") redirect("/settings?error=Admin%20access%20required");
  const settings = {
    id: 1,
    business_name: value(form, "business_name").slice(0, 120),
    address: value(form, "address").slice(0, 500) || null,
    phone: value(form, "phone").slice(0, 20) || null,
    email: value(form, "email").slice(0, 254) || null,
    gst_registered: form.get("gst_registered") === "on",
    gstin: value(form, "gstin").toUpperCase() || null,
    state_code: value(form, "state_code") || null,
    invoice_prefix: value(form, "invoice_prefix").replace(/[^A-Za-z0-9-]/g, "").slice(0, 12) || "DS",
    invoice_terms: value(form, "invoice_terms").slice(0, 1000) || null,
    signature_name: value(form, "signature_name").slice(0, 120) || null,
    updated_by: profile.id,
    updated_at: new Date().toISOString()
  };
  if (!settings.business_name) redirect("/settings?error=Business%20name%20is%20required");
  if (settings.gst_registered && (!settings.gstin || settings.gstin.length !== 15 || !settings.state_code)) redirect("/settings?error=GST%20registration%20requires%20the%20actual%2015-character%20GSTIN%20and%20state%20code");
  const supabase = await createClient();
  const { error } = await supabase.from("business_settings").upsert(settings, { onConflict: "id" });
  if (error) redirect(`/settings?error=${encodeURIComponent(error.message)}`);
  revalidatePath("/settings"); revalidatePath("/billing");
  redirect("/settings?saved=Business%20settings%20saved");
}

export async function createInvoice(form: FormData) {
  await requireStaff();
  const type = value(form, "invoice_type");
  const customerId = value(form, "customer_id");
  const dueDate = value(form, "due_date") || null;
  const orderId = value(form, "order_id") || null;
  const supplyType = value(form, "supply_type") || null;
  const placeState = value(form, "place_of_supply_state_code") || null;
  const names = form.getAll("item_description").map((v) => String(v).trim());
  const hsn = form.getAll("hsn_sac").map((v) => String(v).trim());
  const qty = form.getAll("item_quantity").map((v) => String(v).trim());
  const units = form.getAll("item_unit").map((v) => String(v).trim());
  const rates = form.getAll("item_rate").map((v) => String(v).trim());
  const discounts = form.getAll("item_discount").map((v) => String(v).trim());
  const taxes = form.getAll("item_tax_rate").map((v) => String(v).trim());
  const items = names.map((description, i) => ({ description, hsn_sac: hsn[i] || null, quantity: Number(qty[i]), unit: units[i] || "pcs", rate: Number(rates[i]), discount: Number(discounts[i] || 0), tax_rate: type === "gst" ? Number(taxes[i] || 0) : 0 })).filter((item) => item.description);
  if (!customerId || !["gst", "non_gst"].includes(type) || !items.length || items.length > 50 || (type==="gst"&&(!["intra","inter"].includes(supplyType??"")||!/^\d{2}$/.test(placeState??""))) || items.some((item) => !Number.isFinite(item.quantity) || item.quantity <= 0 || !Number.isFinite(item.rate) || item.rate < 0 || !Number.isFinite(item.discount) || item.discount < 0 || !Number.isFinite(item.tax_rate) || item.tax_rate < 0 || item.tax_rate > 100)) redirect("/billing?error=Check%20customer,%20place-of-supply,%20tax%20treatment,%20and%20line%20items");
  const supabase = await createClient();
  if (orderId) {
    const { data: order } = await supabase.from("orders").select("id,customer_id").eq("id", orderId).maybeSingle();
    if (!order || order.customer_id !== customerId) redirect("/billing?error=Select%20an%20order%20for%20the%20same%20customer");
  }
  const { data, error } = await supabase.rpc("create_invoice", { p_customer_id: customerId, p_invoice_type: type, p_due_date: dueDate, p_items: items, p_supply_type: supplyType, p_place_of_supply_state_code: placeState, p_template_id: value(form, "template_id") || null });
  if (error) redirect(`/billing?error=${encodeURIComponent(error.message)}`);
  const result = data as { id: string };
  if (orderId) {
    const { error: attachError } = await supabase.rpc("attach_invoice_to_order", { p_invoice_id: result.id, p_order_id: orderId });
    if (attachError) redirect(`/billing/invoices/${result.id}?error=${encodeURIComponent(`Invoice issued but could not attach to order: ${attachError.message}`)}`);
  }
  revalidatePath("/billing"); revalidatePath("/ledger"); revalidatePath("/reports");
  redirect(`/billing/invoices/${result.id}`);
}

export async function recordPayment(form: FormData) {
  await requireStaff();
  const invoiceId = value(form, "invoice_id");
  const amount = Number(value(form, "amount"));
  const mode = value(form, "mode");
  if (!invoiceId || !Number.isFinite(amount) || amount <= 0) redirect("/billing?error=Enter%20a%20valid%20payment");
  const supabase = await createClient();
  const { error } = await supabase.rpc("record_invoice_payment", { p_invoice_id: invoiceId, p_amount: amount, p_mode: mode, p_reference: value(form, "reference") || null, p_remarks: value(form, "remarks") || null, p_received_at: value(form, "received_at") ? new Date(value(form, "received_at")).toISOString() : new Date().toISOString() });
  if (error) redirect(`/billing?error=${encodeURIComponent(error.message)}`);
  revalidatePath("/billing"); revalidatePath("/ledger"); revalidatePath("/reports");
  redirect(`/billing/invoices/${invoiceId}?saved=Payment%20recorded`);
}

export async function cancelInvoice(form: FormData) {
  await requireStaff();
  const invoiceId = value(form, "invoice_id");
  const reason = value(form, "reason");
  const supabase = await createClient();
  const { error } = await supabase.rpc("cancel_invoice", { p_invoice_id: invoiceId, p_reason: reason });
  if (error) redirect(`/billing/invoices/${invoiceId}?error=${encodeURIComponent(error.message)}`);
  revalidatePath("/billing"); revalidatePath("/reports");
  redirect(`/billing/invoices/${invoiceId}?saved=Invoice%20cancelled%20with%20audit%20trail`);
}

export async function addInventoryItem(form: FormData) {
  const profile = await requireStaff();
  if (profile.role !== "admin") redirect("/inventory?error=Admin%20access%20required");
  const name = value(form, "name");
  const quantity = Number(value(form, "quantity") || 0);
  const threshold = Number(value(form, "low_stock_threshold") || 0);
  const price = Number(value(form, "purchase_price") || 0);
  if (!name || !Number.isFinite(quantity) || quantity < 0 || !Number.isFinite(threshold) || threshold < 0 || !Number.isFinite(price) || price < 0) redirect("/inventory?error=Check%20the%20stock%20item%20values");
  const supabase = await createClient();
  const { error } = await supabase.rpc("create_inventory_item", { p_name: name, p_category: value(form, "category") || "Other", p_unit: value(form, "unit") || "pcs", p_initial_quantity: quantity, p_threshold: threshold, p_purchase_price: price, p_supplier: value(form, "supplier") || null });
  if (error) redirect(`/inventory?error=${encodeURIComponent(error.message)}`);
  revalidatePath("/inventory"); revalidatePath("/reports");
  redirect("/inventory?saved=Stock%20item%20added");
}

export async function moveInventory(form: FormData) {
  await requireStaff();
  const itemId = value(form, "item_id");
  const quantity = Number(value(form, "quantity"));
  const type = value(form, "movement_type");
  const supabase = await createClient();
  const { error } = await supabase.rpc("apply_inventory_movement", { p_item_id: itemId, p_type: type, p_quantity: quantity, p_order_id: value(form, "order_id") || null, p_reference: value(form, "reference") || null, p_remarks: value(form, "remarks") || null, p_order_item_id: value(form, "order_item_id") || null });
  if (error) redirect(`/inventory?error=${encodeURIComponent(error.message)}`);
  revalidatePath("/inventory"); revalidatePath("/reports");
  redirect("/inventory?saved=Stock%20movement%20recorded");
}

export async function updateInventoryItem(form: FormData) {
  const profile = await requireStaff();
  if (profile.role !== "admin") redirect("/inventory?error=Admin%20access%20required");
  const itemId = value(form, "item_id");
  const name = value(form, "name");
  const threshold = Number(value(form, "low_stock_threshold"));
  const price = Number(value(form, "purchase_price"));
  const supabase = await createClient();
  const { error } = await supabase.from("inventory_items").update({ name, category: value(form, "category"), unit: value(form, "unit"), low_stock_threshold: threshold, purchase_price: price, supplier: value(form, "supplier") || null, is_active: form.get("is_active") === "on", updated_at: new Date().toISOString() }).eq("id", itemId);
  if (error) redirect(`/inventory?error=${encodeURIComponent(error.message)}`);
  revalidatePath("/inventory");
  redirect("/inventory?saved=Stock%20item%20updated");
}

export async function deleteInventoryItem(form: FormData) {
  const profile = await requireStaff();
  if (profile.role !== "admin") redirect("/inventory?error=Admin%20access%20required");
  const supabase = await createClient();
  const { error } = await supabase.from("inventory_items").delete().eq("id", value(form, "item_id"));
  if (error) redirect(`/inventory?error=${encodeURIComponent(error.message.includes("foreign key")?"This stock item has movement history. Mark it inactive instead.":error.message)}`);
  revalidatePath("/inventory");
  redirect("/inventory?saved=Unused%20stock%20item%20deleted");
}

export async function saveInvoiceTemplate(form: FormData) {
  const profile = await requireStaff();
  if (profile.role !== "admin") redirect("/billing/templates?error=Admin%20access%20required");
  const name = value(form, "name"); const type = value(form, "invoice_type");
  if (!name || !["gst", "non_gst"].includes(type)) redirect("/billing/templates?error=Enter%20a%20template%20name%20and%20type");
  const supabase = await createClient();
  const { error } = await supabase.from("invoice_templates").insert({ name, invoice_type: type, layout: { accent: value(form, "accent") || "#702035", heading: value(form, "heading") || "INVOICE", footer: value(form, "footer") || "" }, is_default: false, created_by: profile.id });
  if (error) redirect(`/billing/templates?error=${encodeURIComponent(error.message)}`);
  revalidatePath("/billing/templates");
  redirect("/billing/templates?saved=Template%20created");
}

export async function setDefaultTemplate(form: FormData) {
  const profile = await requireStaff();
  if (profile.role !== "admin") redirect("/billing/templates?error=Admin%20access%20required");
  const id = value(form, "template_id"); const type = value(form, "invoice_type");
  const supabase = await createClient();
  const { error: clearError } = await supabase.from("invoice_templates").update({ is_default: false }).eq("invoice_type", type);
  if (clearError) redirect(`/billing/templates?error=${encodeURIComponent(clearError.message)}`);
  const { error } = await supabase.from("invoice_templates").update({ is_default: true }).eq("id", id);
  if (error) redirect(`/billing/templates?error=${encodeURIComponent(error.message)}`);
  revalidatePath("/billing/templates");
  redirect("/billing/templates?saved=Default%20template%20updated");
}

export async function updateInvoiceTemplate(form: FormData) {
  const profile = await requireStaff();
  if (profile.role !== "admin") redirect("/billing/templates?error=Admin%20access%20required");
  const id = value(form, "template_id");
  const name = value(form, "name");
  const supabase = await createClient();
  const { error } = await supabase.from("invoice_templates").update({ name, layout: { accent: value(form, "accent") || "#702035", heading: value(form, "heading") || "INVOICE", footer: value(form, "footer") || "" }, is_active: form.get("is_active") === "on" }).eq("id", id);
  if (error) redirect(`/billing/templates?error=${encodeURIComponent(error.message)}`);
  revalidatePath("/billing/templates"); revalidatePath("/billing");
  redirect("/billing/templates?saved=Template%20updated");
}

export async function duplicateInvoiceTemplate(form: FormData) {
  const profile = await requireStaff();
  if (profile.role !== "admin") redirect("/billing/templates?error=Admin%20access%20required");
  const supabase = await createClient();
  const { data: source } = await supabase.from("invoice_templates").select("name,invoice_type,layout").eq("id", value(form, "template_id")).maybeSingle();
  if (!source) redirect("/billing/templates?error=Template%20not%20found");
  const { error } = await supabase.from("invoice_templates").insert({ ...source, name: `${source.name} copy`.slice(0, 80), is_default: false, is_active: true, created_by: profile.id });
  if (error) redirect(`/billing/templates?error=${encodeURIComponent(error.message)}`);
  revalidatePath("/billing/templates");
  redirect("/billing/templates?saved=Template%20duplicated");
}

export async function deleteInvoiceTemplate(form: FormData) {
  const profile = await requireStaff();
  if (profile.role !== "admin") redirect("/billing/templates?error=Admin%20access%20required");
  const supabase = await createClient();
  const { data: template } = await supabase.from("invoice_templates").select("id,is_default,is_active").eq("id", value(form, "template_id")).maybeSingle();
  if (!template) redirect("/billing/templates?error=Template%20not%20found");
  if (template.is_default || template.is_active) redirect("/billing/templates?error=Deactivate%20a%20non-default%20template%20before%20deleting");
  const { error } = await supabase.from("invoice_templates").delete().eq("id", template.id);
  if (error) redirect(`/billing/templates?error=${encodeURIComponent(error.message)}`);
  revalidatePath("/billing/templates");
  redirect("/billing/templates?saved=Inactive%20non-default%20template%20deleted");
}

export async function inviteManager(form: FormData) {
  const profile = await requireStaff();
  if (profile.role !== "admin") redirect("/employees?error=Admin%20access%20required");
  const email = value(form, "email").toLowerCase();
  const fullName = value(form, "full_name");
  if (!fullName || fullName.length > 120 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) redirect("/employees?error=Enter%20a%20valid%20name%20and%20email");
  let admin;
  try { admin = createAdminClient(); } catch { redirect("/employees?error=Set%20the%20server-only%20SUPABASE_SERVICE_ROLE_KEY%20to%20invite%20staff"); }
  const baseUrl = process.env.NEXT_PUBLIC_SITE_URL ?? "http://localhost:3000";
  const { data, error } = await admin.auth.admin.inviteUserByEmail(email, { data: { full_name: fullName }, redirectTo: `${baseUrl}/auth/callback?next=%2Fsetup-password` });
  if (error || !data.user) redirect(`/employees?error=${encodeURIComponent(error?.message ?? "Could not create staff invitation")}`);
  const { error: profileError } = await admin.from("profiles").insert({ id: data.user.id, full_name: fullName, role: "manager", is_active: true });
  if (profileError) {
    await admin.auth.admin.deleteUser(data.user.id);
    redirect(`/employees?error=${encodeURIComponent(profileError.message)}`);
  }
  revalidatePath("/employees");
  redirect("/employees?saved=Manager%20invitation%20sent");
}

export async function setManagerActive(form: FormData) {
  const profile = await requireStaff();
  if (profile.role !== "admin") redirect("/employees?error=Admin%20access%20required");
  const id = value(form, "profile_id");
  const active = form.get("is_active") === "true";
  const supabase = await createClient();
  const { data: target } = await supabase.from("profiles").select("id,role").eq("id", id).maybeSingle();
  if (!target || target.role !== "manager") redirect("/employees?error=Only%20manager%20accounts%20can%20be%20activated%20or%20deactivated%20here");
  const { error } = await supabase.rpc("set_manager_active", { p_profile_id: id, p_active: active });
  if (error) redirect(`/employees?error=${encodeURIComponent(error.message)}`);
  revalidatePath("/employees");
  redirect(`/employees?saved=Manager%20${active?"activated":"deactivated"}`);
}
