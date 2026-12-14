import { createAdminClient } from "@/lib/supabase/admin";
import { DEFAULT_STAGES } from "@/lib/types";

function esc(str: string): string {
  return str
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

export async function GET(
  _request: Request,
  context: { params: Promise<{ trackingId: string }> }
) {
  const { trackingId: raw } = await context.params;
  const trackingId = raw.trim().toLowerCase();
  if (!/^[a-f0-9]{32}$/.test(trackingId)) {
    return new Response("Invalid tracking ID", { status: 400 });
  }

  const admin = createAdminClient();
  const { data, error } = await admin.rpc("public_track_order", { p_tracking_id: trackingId });
  if (error || !data) {
    return new Response("Order not found", { status: 404 });
  }

  const order = data as {
    order_number: string;
    customer_name: string;
    title: string;
    status: string;
    expected_delivery: string | null;
    updated_at: string;
    garments: { name: string; status: string; quantity: number }[];
    shop?: { business_name?: string; shop_tagline?: string; phone?: string; show_expected_delivery_public?: boolean };
  };

  const shopName = esc(order.shop?.business_name || "DESIGNER SHAAD");
  const tagline = esc(order.shop?.shop_tagline || "Bespoke Tailoring & Couture");
  const phone = esc(order.shop?.phone || "");
  const currentIdx = Math.max(
    0,
    DEFAULT_STAGES.findIndex((s) => s.toLowerCase() === order.status.toLowerCase())
  );

  const stageNodes = DEFAULT_STAGES.map((stage, i) => {
    const x = 60 + (i % 5) * 145;
    const y = i < 5 ? 355 : 430;
    const done = i <= currentIdx;
    const active = i === currentIdx;
    const fill = active ? "#c9a24d" : done ? "#702035" : "#e8e0d5";
    const textFill = done ? "#3d121d" : "#8c7f77";
    return `
      <g>
        <circle cx="${x}" cy="${y}" r="${active ? 14 : 11}" fill="${fill}" />
        <text x="${x}" y="${y + 4}" text-anchor="middle" font-size="11" font-weight="700" fill="${done ? "#ffffff" : "#6f625a"}">${i + 1}</text>
        <text x="${x}" y="${y + 30}" text-anchor="middle" font-size="10.5" font-weight="${active ? "700" : "500"}" fill="${textFill}">${esc(stage)}</text>
      </g>`;
  }).join("\n");

  const garmentRows = (order.garments ?? [])
    .slice(0, 4)
    .map(
      (g, idx) => `
      <g transform="translate(48, ${525 + idx * 38})">
        <rect width="704" height="32" rx="8" fill="#fbf8f3" stroke="#eadfd2"/>
        <text x="14" y="21" font-size="13" font-weight="600" fill="#291d20">${esc(g.name)} (x${g.quantity})</text>
        <text x="690" y="21" text-anchor="end" font-size="12" font-weight="700" fill="#702035">${esc(g.status)}</text>
      </g>`
    )
    .join("\n");

  const deliveryText =
    order.shop?.show_expected_delivery_public === false
      ? "Confirmed by Studio"
      : order.expected_delivery
      ? new Date(`${order.expected_delivery}T00:00:00`).toLocaleDateString("en-IN", {
          day: "numeric",
          month: "short",
          year: "numeric",
        })
      : "Will be confirmed soon";

  const updatedText = new Date(order.updated_at).toLocaleString("en-IN", {
    dateStyle: "medium",
    timeStyle: "short",
  });

  const height = 560 + Math.min(4, order.garments?.length ?? 0) * 40 + 70;

  const svg = `<?xml version="1.0" encoding="UTF-8"?>
<svg xmlns="http://www.w3.org/2000/svg" width="800" height="${height}" viewBox="0 0 800 ${height}">
  <defs>
    <linearGradient id="hdr" x1="0" y1="0" x2="1" y2="1">
      <stop offset="0%" stop-color="#59192b"/>
      <stop offset="100%" stop-color="#7c233b"/>
    </linearGradient>
  </defs>
  <rect width="800" height="${height}" fill="#f8f3eb"/>
  <rect x="24" y="24" width="752" height="${height - 48}" rx="24" fill="#ffffff" stroke="#e6dacb" stroke-width="2"/>
  <rect x="24" y="24" width="752" height="128" rx="24" fill="url(#hdr)"/>
  <rect x="24" y="124" width="752" height="28" fill="url(#hdr)"/>

  <text x="56" y="76" font-family="Georgia, serif" font-size="28" font-weight="700" letter-spacing="3" fill="#ffffff">${shopName}</text>
  <text x="56" y="104" font-family="Arial, sans-serif" font-size="13" letter-spacing="1.5" fill="#e8cfa0">${tagline.toUpperCase()}</text>
  <rect x="550" y="54" width="194" height="44" rx="22" fill="#ffffff" fill-opacity="0.14" stroke="#e8cfa0" stroke-opacity="0.5"/>
  <text x="647" y="81" text-anchor="middle" font-family="Arial, sans-serif" font-size="13" font-weight="700" fill="#ffffff">${esc(order.order_number)}</text>

  <text x="56" y="192" font-family="Arial, sans-serif" font-size="12" font-weight="700" fill="#8c7f77">PREPARED FOR</text>
  <text x="56" y="218" font-family="Georgia, serif" font-size="24" font-weight="700" fill="#291d20">${esc(order.customer_name)}</text>
  <text x="56" y="242" font-family="Arial, sans-serif" font-size="14" fill="#5d4f52">${esc(order.title)}</text>

  <rect x="490" y="176" width="254" height="72" rx="14" fill="#fbf5f6" stroke="#ecd9de"/>
  <text x="510" y="200" font-family="Arial, sans-serif" font-size="11" font-weight="700" fill="#702035">CURRENT STAGE</text>
  <text x="510" y="226" font-family="Arial, sans-serif" font-size="18" font-weight="700" fill="#59192b">${esc(order.status)}</text>

  <line x1="56" y1="270" x2="744" y2="270" stroke="#efe6da"/>
  <text x="56" y="298" font-family="Arial, sans-serif" font-size="12" fill="#7d6e66">Last Updated: <tspan font-weight="700" fill="#291d20">${esc(updatedText)}</tspan></text>
  <text x="744" y="298" text-anchor="end" font-family="Arial, sans-serif" font-size="12" fill="#7d6e66">Expected Delivery: <tspan font-weight="700" fill="#291d20">${esc(deliveryText)}</tspan></text>

  <text x="56" y="330" font-family="Arial, sans-serif" font-size="12" font-weight="700" letter-spacing="1" fill="#702035">PRODUCTION TIMELINE</text>
  ${stageNodes}

  <text x="56" y="505" font-family="Arial, sans-serif" font-size="12" font-weight="700" letter-spacing="1" fill="#702035">GARMENT PROGRESS</text>
  ${garmentRows}

  <text x="400" y="${height - 42}" text-anchor="middle" font-family="Arial, sans-serif" font-size="11" fill="#8c7f77">
    ${shopName}${phone ? ` · ${phone}` : ""} · Customer Progress Card
  </text>
</svg>`;

  return new Response(svg, {
    status: 200,
    headers: {
      "Content-Type": "image/svg+xml; charset=utf-8",
      "Content-Disposition": `inline; filename="DesignerShaad-${order.order_number}.svg"`,
      "Cache-Control": "no-store",
    },
  });
}
