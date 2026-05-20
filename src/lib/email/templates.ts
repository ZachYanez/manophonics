type OrderEmailLine = {
  title: string;
  instrumentType: string;
  quantity: number;
  unitPriceUsd: number;
  vendorSlug: string;
};

export type OrderConfirmationEmailInput = {
  orderId: string;
  buyerName: string;
  totalUsd: number;
  shippingUsd: number;
  importCostUsd: number;
  lines: OrderEmailLine[];
  siteUrl: string;
};

export type VendorOrderEmailInput = {
  orderId: string;
  vendorSlug: string;
  destinationSummary: string;
  lines: OrderEmailLine[];
  siteUrl: string;
};

export type ShipmentEmailInput = {
  orderId: string;
  shipmentId: string;
  buyerName: string;
  listingTitle: string;
  carrier?: string | null;
  service?: string | null;
  trackingNumber?: string | null;
  trackingUrl?: string | null;
  siteUrl: string;
};

export type TrackingEmailInput = ShipmentEmailInput & {
  status: string;
  statusDetail?: string | null;
};

export type EmailTemplate = {
  subject: string;
  preview: string;
  text: string;
  html: string;
};

function money(value: number | null | undefined): string {
  return `$${Number(value ?? 0).toFixed(2)}`;
}

function escapeHtml(value: string): string {
  return value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

function orderUrl(siteUrl: string, orderId: string): string {
  return `${siteUrl.replace(/\/+$/g, "")}/account?order=${encodeURIComponent(orderId)}`;
}

function shell(title: string, preview: string, body: string, cta?: { label: string; href: string }): string {
  return `<!doctype html>
<html>
  <body style="margin:0;background:#f7f4ed;color:#12100d;font-family:Georgia,'Times New Roman',serif;">
    <div style="display:none;max-height:0;overflow:hidden;">${escapeHtml(preview)}</div>
    <main style="max-width:680px;margin:0 auto;padding:32px 18px;">
      <section style="border:1px solid #d8c7a3;background:#fffdf8;padding:28px;">
        <p style="margin:0 0 12px;font:700 11px Arial,sans-serif;letter-spacing:.16em;text-transform:uppercase;color:#8b6f35;">SoundSource</p>
        <h1 style="margin:0 0 20px;font-size:34px;line-height:1.05;font-weight:400;">${escapeHtml(title)}</h1>
        ${body}
        ${
          cta
            ? `<p style="margin:26px 0 0;"><a href="${escapeHtml(cta.href)}" style="display:inline-block;background:#5a1f2b;color:#fff;text-decoration:none;padding:12px 18px;border-radius:999px;font:700 13px Arial,sans-serif;">${escapeHtml(cta.label)}</a></p>`
            : ""
        }
      </section>
      <p style="margin:16px 0 0;color:#6f685e;font:13px Arial,sans-serif;line-height:1.5;">Need help? Reply to this email or contact support@soundsource.store.</p>
    </main>
  </body>
</html>`;
}

function lineList(lines: OrderEmailLine[]): string {
  return lines
    .map(
      (line) =>
        `- ${line.quantity} x ${line.title} (${line.instrumentType}) from ${line.vendorSlug}: ${money(line.unitPriceUsd)} each`,
    )
    .join("\n");
}

function lineListHtml(lines: OrderEmailLine[]): string {
  return `<ul style="padding-left:18px;margin:14px 0;font:15px Arial,sans-serif;line-height:1.55;">${lines
    .map(
      (line) =>
        `<li><strong>${escapeHtml(String(line.quantity))} x ${escapeHtml(line.title)}</strong><br><span style="color:#5d574f;">${escapeHtml(line.instrumentType)} · ${escapeHtml(line.vendorSlug)} · ${money(line.unitPriceUsd)} each</span></li>`,
    )
    .join("")}</ul>`;
}

export function orderConfirmationEmail(input: OrderConfirmationEmailInput): EmailTemplate {
  const subject = `Your SoundSource order is confirmed`;
  const preview = `Order ${input.orderId.slice(0, 8)} is paid and ready for vendor fulfillment.`;
  const text = [
    `Hi ${input.buyerName},`,
    "",
    "Your SoundSource order is confirmed. The maker will prepare your instrument for fulfillment.",
    "",
    lineList(input.lines),
    "",
    `Shipping: ${money(input.shippingUsd)}`,
    `Import estimate: ${money(input.importCostUsd)}`,
    `Total: ${money(input.totalUsd)}`,
    "",
    `View order: ${orderUrl(input.siteUrl, input.orderId)}`,
  ].join("\n");
  const html = shell(
    "Your piece is confirmed.",
    preview,
    `<p style="font:16px Arial,sans-serif;line-height:1.65;margin:0 0 14px;">Hi ${escapeHtml(input.buyerName)}, your SoundSource order is paid and ready for the maker to prepare.</p>
${lineListHtml(input.lines)}
<div style="border-top:1px solid #e5d8bd;margin-top:18px;padding-top:14px;font:15px Arial,sans-serif;line-height:1.6;">
  <div>Shipping: <strong>${money(input.shippingUsd)}</strong></div>
  <div>Import estimate: <strong>${money(input.importCostUsd)}</strong></div>
  <div>Total: <strong>${money(input.totalUsd)}</strong></div>
</div>`,
    { label: "View order", href: orderUrl(input.siteUrl, input.orderId) },
  );

  return { subject, preview, text, html };
}

export function vendorOrderEmail(input: VendorOrderEmailInput): EmailTemplate {
  const subject = `Paid SoundSource order ready to fulfill`;
  const preview = `Order ${input.orderId.slice(0, 8)} has paid items for ${input.vendorSlug}.`;
  const text = [
    `A paid SoundSource order is ready for ${input.vendorSlug}.`,
    "",
    lineList(input.lines),
    "",
    `Destination: ${input.destinationSummary}`,
    "",
    `Open vendor hub: ${input.siteUrl.replace(/\/+$/g, "")}/vendor/portal`,
  ].join("\n");
  const html = shell(
    "A paid order is ready.",
    preview,
    `<p style="font:16px Arial,sans-serif;line-height:1.65;margin:0 0 14px;">A paid order is ready for <strong>${escapeHtml(input.vendorSlug)}</strong>.</p>
${lineListHtml(input.lines)}
<p style="font:15px Arial,sans-serif;line-height:1.6;margin:14px 0 0;">Destination: ${escapeHtml(input.destinationSummary)}</p>`,
    { label: "Open vendor hub", href: `${input.siteUrl.replace(/\/+$/g, "")}/vendor/portal` },
  );

  return { subject, preview, text, html };
}

export function shipmentConfirmationEmail(input: ShipmentEmailInput): EmailTemplate {
  const subject = `Tracking is live for your SoundSource order`;
  const preview = `${input.listingTitle} is now marked shipped${input.trackingNumber ? ` with tracking ${input.trackingNumber}` : ""}.`;
  const carrierLine = [input.carrier, input.service].filter(Boolean).join(" / ") || "Carrier service";
  const text = [
    `Hi ${input.buyerName},`,
    "",
    `${input.listingTitle} is now marked shipped.`,
    `Service: ${carrierLine}`,
    input.trackingNumber ? `Tracking: ${input.trackingNumber}` : "",
    input.trackingUrl ? `Track package: ${input.trackingUrl}` : "",
  ].filter(Boolean).join("\n");
  const html = shell(
    "Your instrument is on its way.",
    preview,
    `<p style="font:16px Arial,sans-serif;line-height:1.65;margin:0 0 14px;">Hi ${escapeHtml(input.buyerName)}, <strong>${escapeHtml(input.listingTitle)}</strong> is now marked shipped.</p>
<p style="font:15px Arial,sans-serif;line-height:1.6;margin:0;">Service: <strong>${escapeHtml(carrierLine)}</strong></p>
${input.trackingNumber ? `<p style="font:15px Arial,sans-serif;line-height:1.6;margin:8px 0 0;">Tracking: <strong>${escapeHtml(input.trackingNumber)}</strong></p>` : ""}`,
    input.trackingUrl ? { label: "Track package", href: input.trackingUrl } : undefined,
  );

  return { subject, preview, text, html };
}

export function trackingUpdateEmail(input: TrackingEmailInput): EmailTemplate {
  const normalizedStatus = input.status.replace(/_/g, " ").toLowerCase();
  const subject = `Shipping update: ${normalizedStatus}`;
  const preview = input.statusDetail || `${input.listingTitle} has a new tracking update.`;
  const text = [
    `Hi ${input.buyerName},`,
    "",
    `${input.listingTitle} has a new tracking update: ${normalizedStatus}.`,
    input.statusDetail ?? "",
    input.trackingUrl ? `Track package: ${input.trackingUrl}` : "",
  ].filter(Boolean).join("\n");
  const html = shell(
    "Shipping update.",
    preview,
    `<p style="font:16px Arial,sans-serif;line-height:1.65;margin:0 0 14px;">Hi ${escapeHtml(input.buyerName)}, <strong>${escapeHtml(input.listingTitle)}</strong> has a new tracking update.</p>
<p style="font:15px Arial,sans-serif;line-height:1.6;margin:0;">Status: <strong>${escapeHtml(normalizedStatus)}</strong></p>
${input.statusDetail ? `<p style="font:15px Arial,sans-serif;line-height:1.6;margin:8px 0 0;">${escapeHtml(input.statusDetail)}</p>` : ""}`,
    input.trackingUrl ? { label: "Track package", href: input.trackingUrl } : undefined,
  );

  return { subject, preview, text, html };
}
