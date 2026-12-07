import type { Metadata } from 'next';
import LegalPage, { type LegalSection } from '@/components/brand/LegalPage';

export const metadata: Metadata = { title: 'Refund, Return & Cancellation Policy' };

// Client's Refund, Return & Cancellation Policy (7 Dec 2026).
const sections: LegalSection[] = [
  {
    title: 'A perishable product',
    blocks: [
      { p: 'mi-biotics™ is a fresh, refrigerated, live-culture food product with a limited shelf life. For food-safety and hygiene reasons it cannot be returned, resold or restocked once accepted at delivery. We do not offer returns or refunds for change of mind, incorrect ordering, or a change in your requirements after dispatch.' },
    ],
  },
  {
    title: 'Check at the point of delivery',
    blocks: [
      { p: 'Every order is handed over against a signature and/or a one-time password (OTP). Before accepting, please check that the pack is cold to the touch and intact. If it is not chilled, is leaking or is damaged, refuse the delivery at handover — do not sign or share the OTP — and it will be returned to us for a full replacement or refund.' },
      { p: 'Once you sign or share the OTP, the order is deemed to have been received in good external condition (cold and intact). Latent issues that were not reasonably visible at handover, and any food-safety concern, remain covered under the next section.' },
    ],
  },
  {
    title: 'Replacement or refund after acceptance',
    blocks: [
      { p: 'After acceptance, we will replace or refund your order where it is the wrong flavour or item, is short in quantity, or has a latent defect or food-safety issue that was not reasonably visible at delivery.' },
      { p: 'Please write to us at [restoreme@retufoods.com](mailto:restoreme@retufoods.com) **within 24 hours of delivery**, with your order number, the batch code and best-before date shown on the pack, and a clear photograph of the issue. Routine chilling and external condition are checked and settled at the doorstep and are not claimable after acceptance.' },
    ],
  },
  {
    title: 'Cancellations',
    blocks: [
      { p: 'You may cancel your order for a full refund any time before dispatch. Once an order has been dispatched it cannot be cancelled, as the cold chain has begun. If we cancel your order — for example, for stock, cold-chain or serviceability reasons — you receive a full refund.' },
      { p: 'For subscriptions, you can skip, pause or cancel future deliveries in your account up to 48 hours before the next scheduled dispatch, at no charge. Cancelling a subscription stops future renewals; it does not cancel an order already dispatched.' },
    ],
  },
  {
    title: 'Failed, missed or refused delivery',
    blocks: [
      { p: 'If you refuse delivery because the product is not chilled or is damaged, you receive a full replacement or refund.' },
      { p: 'If a delivery cannot be completed for reasons attributable to you — no one available to receive it, an incorrect address, or refusal without valid reason — the product perishes in transit and is not eligible for refund or redelivery. Please ensure someone is available to receive and refrigerate your order.' },
    ],
  },
  {
    title: 'How refunds are made',
    blocks: [
      { p: 'All our prices include GST and delivery, so an approved refund returns the full amount you paid for the affected items. Refunds are processed to your original payment method within 7–10 business days of approval, or sooner if required by law. Replacements are sent on the next available dispatch.' },
    ],
  },
  {
    title: 'Grievance redressal',
    blocks: [
      { p: 'If you have any complaint or concern, please contact our Grievance Officer, Dr. Ritu Chhatwal, Founder and Director, at [grievance@retufoods.com](mailto:grievance@retufoods.com) or +91 11 6926 9668. We will acknowledge your complaint within 48 hours of receipt and resolve it within one month, in line with the Consumer Protection (E-Commerce) Rules, 2020.' },
    ],
  },
  {
    title: 'Your statutory rights',
    blocks: [
      { p: 'Nothing in this policy limits your rights under the Consumer Protection Act, 2019 or any other applicable law. This policy forms part of our [Terms of Service](/terms).' },
    ],
  },
  {
    title: 'Marketplace orders',
    blocks: [
      { p: "Purchases made through a third-party marketplace or quick-commerce platform are governed by that platform's return and refund policy." },
    ],
  },
  {
    title: 'Seller details',
    blocks: [
      { p: 'Sold by: DancingEarth Food Private Limited (Retü Foods). Registered office: 2nd Floor, 235 Binnamangala, 13th Cross Road, Indira Nagar, Bengaluru 560038, Karnataka. GSTIN: 29AAJCD2858F1ZE. FSSAI Licence No.: 21226009002086. Customer care: [restoreme@retufoods.com](mailto:restoreme@retufoods.com) · +91 11 6926 9668.' },
    ],
  },
];

export default function RefundPolicyPage() {
  return <LegalPage title="Refund, Return &" accent="Cancellation Policy" sections={sections} />;
}
