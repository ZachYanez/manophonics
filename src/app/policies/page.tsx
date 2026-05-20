import Link from "next/link";

const disputeReasons = [
  "The item was not delivered.",
  "The item arrived damaged in transit.",
  "The item arrived completely non-working or unusable in a way not disclosed in the listing.",
  "The item is materially different from the listing description, photos, materials, condition, or included accessories.",
  "The wrong item was shipped.",
  "The listing or transaction involved fraud, prohibited materials, or a serious policy violation.",
];

export default function PoliciesPage() {
  return (
    <section className="page-section policy-page">
      <header className="country-header">
        <p className="eyebrow">MARKETPLACE POLICIES</p>
        <h1>Buyer, seller, and shipping standards</h1>
        <p>
          SoundSource is built for unique handmade, small-batch, restored, customized, and
          workshop-made instruments. These policies keep the marketplace practical without treating
          every instrument like a mass-produced item.
        </p>
      </header>

      <div className="policy-section-grid">
        <article className="policy-card">
          <h2>Final sale policy</h2>
          <p>
            Sales are final once payment is captured, except where required by law or where a
            qualifying SoundSource dispute is opened and approved.
          </p>
          <p>
            Final sale does not cover buyer remorse, preference changes, normal handmade variation,
            disclosed wear, expected patina, natural material variation, tone preference, fit
            preference, or cosmetic details that were shown or described in the listing.
          </p>
        </article>

        <article className="policy-card">
          <h2>Qualifying disputes</h2>
          <ul>
            {disputeReasons.map((reason) => (
              <li key={reason}>{reason}</li>
            ))}
          </ul>
        </article>

        <article className="policy-card">
          <h2>Damage and dead-on-arrival</h2>
          <p>
            Buyers must report shipping damage or a completely non-working delivery within 7
            calendar days of delivery. The buyer must preserve all packaging, padding, labels, and
            inserts, and should not modify, repair, disassemble, refinish, or otherwise alter the
            item before review.
          </p>
          <p>
            SoundSource may request photos, video, a seller response, carrier documentation, or a
            repair estimate before deciding whether the appropriate resolution is denial, seller
            troubleshooting, repair contribution, partial refund, return for refund, or carrier claim
            handling.
          </p>
        </article>

        <article className="policy-card">
          <h2>Shipping protection</h2>
          <ul>
            <li>All orders require tracking.</li>
            <li>Orders at $500 or more should use insurance or declared-value protection.</li>
            <li>Orders at $750 or more require signature delivery.</li>
            <li>
              Orders at $1,500 or more require insurance, declared-value protection, or an approved
              equivalent.
            </li>
            <li>
              International orders at $2,500 or more require manual review before shipment.
            </li>
          </ul>
        </article>

        <article className="policy-card">
          <h2>Cancellations and failed fulfillment</h2>
          <p>
            If an order has not shipped and the seller cannot fulfill it, the buyer receives a
            refund. Failed fulfillment includes unavailable items, inability to ship to the buyer
            destination, missing customs or shipping documentation, non-response, or changing the
            item, price, or terms after purchase.
          </p>
        </article>

        <article className="policy-card">
          <h2>Customs and restricted materials</h2>
          <p>
            International buyers are responsible for duties, import taxes, brokerage fees, carrier
            clearance fees, and local import requirements unless checkout explicitly states
            otherwise.
          </p>
          <p>
            Listings may not contain ivory, real tortoiseshell, undocumented Brazilian rosewood,
            endangered animal skins, protected coral, endangered woods, or other prohibited CITES or
            endangered materials. Sellers must disclose animal products, exotic woods, shells, skins,
            bone, horn, antique components, and materials that may require paperwork.
          </p>
        </article>

        <article className="policy-card">
          <h2>Seller payout timing</h2>
          <p>
            SoundSource&apos;s launch seller fee is 7.5% of the item subtotal, inclusive of
            standard payment processing. New vendors receive a 5% all-in seller fee for their
            first 30 calendar days after approval or activation.
          </p>
          <p>
            Sellers with completed Stripe Connect onboarding are paid automatically after valid
            tracking marks every shipment for that vendor as delivered, provided there is no open
            dispute, carrier claim, chargeback, customs issue, fraud review, or material policy
            review. Orders that do not meet those conditions move to manual review.
          </p>
          <p>
            High-value, international, first-time-seller, or custom orders may require additional
            review time. SoundSource may deduct refunds, chargebacks, carrier claim shortfalls,
            seller fees, shipping label costs, or agreed repair contributions before payout.
          </p>
        </article>

        <article className="policy-card">
          <h2>Support path</h2>
          <p>
            Buyers and sellers may coordinate ordinary questions directly, but payment,
            non-delivery, shipping damage, non-working delivery, not-as-described, and restricted
            material disputes should go through SoundSource so evidence stays attached to the order.
          </p>
          <Link href="/account" className="text-link">
            Open account and order history
          </Link>
        </article>
      </div>
    </section>
  );
}
