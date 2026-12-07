import type { Metadata } from 'next';
import LegalPage, { type LegalSection } from '@/components/brand/LegalPage';

export const metadata: Metadata = { title: 'Terms of Service' };

// Client's Terms of Service (draft of 7 Dec 2026), drafting notes removed.
const sections: LegalSection[] = [
  {
    title: '1. About us and these Terms',
    blocks: [
      { p: 'These Terms of Service ("Terms") govern your use of www.retufoods.com (the "Site") and your purchase of mi-biotics™ and other products from us. Retü Foods is the trading name of **DancingEarth Food Private Limited**, registered office 2nd Floor, 235 Binnamangala, 13th Cross Road, Indira Nagar, Bengaluru 560038, Karnataka (GSTIN 29AAJCD2858F1ZE; FSSAI Licence No. 21226009002086). "We", "us" and "our" mean Retü Foods; "you" means the person using the Site or placing an order.' },
      { p: 'These Terms include, by reference, our [Refund, Return & Cancellation Policy](/refund-policy) and our [Privacy Policy](/privacy-policy). By placing an order or creating an account, you agree to these Terms. If you do not agree, please do not use the Site.' },
      { p: '**Eligibility.** You must be at least 18 years old and able to enter a binding contract under the Indian Contract Act, 1872, and you confirm this when you create an account or place an order. Orders are for personal or household consumption. Business, bulk and distributor orders are handled separately by quotation and invoice.' },
      { p: '**Your account.** If you create an account, keep your login details confidential and tell us promptly about any unauthorised use. You are responsible for activity under your account and for the accuracy of the information you give us, including your delivery address and mobile number.' },
    ],
  },
  {
    title: '2. Our products and health information',
    blocks: [
      { p: 'mi-biotics™ is a 75 ml chilled, live-culture fermented multi-millet probiotic drink. It is a **food product, not a medicine**. It is not intended to diagnose, treat, cure or prevent any disease, and it is not a substitute for a varied, balanced diet or for medical advice.' },
      { p: 'Information on the Site, including articles and research summaries, is for general information only. If you are pregnant or breastfeeding, have a medical condition, are immunocompromised, or take prescription medicines, please speak to your doctor before adding a live-culture product to your diet.' },
      { p: '**Allergens and ingredients.** Ingredients, allergen information, nutrition facts, storage instructions and best-before dates are printed on each pack. The pack label prevails over the Site if they differ. Please read it before consuming.' },
      { p: '**Storage and consumption.** mi-biotics™ contains live cultures and must be kept refrigerated at 2–8°C from the moment you receive it, and consumed before the best-before date. We are not responsible for loss of quality caused by storage outside these conditions after delivery.' },
      { p: '**Product images and descriptions.** We describe and photograph our products as accurately as we can. Colours may vary slightly by screen, and natural ingredients may vary slightly between batches.' },
    ],
  },
  {
    title: '3. Orders, prices and subscriptions',
    blocks: [
      { p: "**How we sell.** mi-biotics™ is sold in six-packs, one six-pack being a week's supply. We offer:" },
      {
        table: {
          head: ['Option', 'What you get', 'Who can buy'],
          rows: [
            ['Introductory six-pack', 'One six-pack, one-time purchase', 'First-time customers only, once per customer and delivery address'],
            ['Two-week subscription', 'Two six-packs delivered together, renewing every two weeks', 'All customers'],
            ['Four-week subscription', 'Four six-packs delivered together, renewing every four weeks', 'All customers'],
          ],
        },
      },
      { p: 'Current prices and flavours are shown on the product page and in your cart before you pay. All prices are in Indian Rupees and include GST and delivery; there is no separate shipping or handling charge. We may change prices or the range from time to time; a change does not affect an order already confirmed, and subscription price changes follow section 4.' },
      { p: '**Forming the contract.** Your order is an offer to buy. A contract is formed when we send an order confirmation by email, SMS or WhatsApp. We may decline or cancel an order, with a full refund, if the product is unavailable, your PIN code is not serviceable, the price or description was clearly wrong, or we suspect fraud or misuse of the introductory offer.' },
      { p: '**Promotions.** Discount codes and offers carry their own conditions, cannot be exchanged for cash, and may be withdrawn at any time without affecting orders already confirmed.' },
    ],
  },
  {
    title: '4. Payment and automatic renewal',
    blocks: [
      { p: '**Payment.** Payments are processed securely by Razorpay. We accept the methods shown at checkout, including UPI, debit and credit cards (including cards issued outside India) and net banking. Orders are delivered only within India.' },
      { p: '**Automatic renewal.** When you start a subscription, you authorise us, through a recurring payment mandate, to charge the subscription price to your chosen payment method at the start of each billing cycle until you cancel. Before each renewal charge, you will receive a pre-debit notification as required by the Reserve Bank of India, stating the amount and date of the charge. You can view or cancel the mandate at any time through your account, through the link in the pre-debit notification, or through your bank or UPI app.' },
      { p: '**Skip, pause or cancel.** You can skip a delivery, pause, change plan or cancel your subscription at any time in your account or by contacting us, as easily as you signed up. Changes made at least 48 hours before the next scheduled dispatch apply to that dispatch; later changes apply from the following cycle. There is no cancellation fee.' },
      { p: '**Price changes.** If the subscription price changes, we will tell you at least 14 days before the change applies to your subscription. You can cancel before then at no cost.' },
      { p: '**Failed payments.** If a renewal payment fails, we may retry it and will tell you. If it still fails, we may pause your subscription until payment is made.' },
    ],
  },
  {
    title: '5. Delivery',
    blocks: [
      { p: '**Where we deliver.** We currently deliver to serviceable PIN codes in Bengaluru. The Site checks your PIN code before you pay, and accepts orders only for serviceable areas. We do not ship outside India.' },
      { p: "**Cold-chain delivery.** Orders are packed and delivered chilled. Each subscription cycle's six-packs arrive together in one shipment. Estimated delivery dates and slots are shown at checkout and in your confirmation; they are estimates, and we will tell you promptly about any delay." },
      { p: '**Receiving your order.** Deliveries are handed over against a signature or one-time password (OTP). Please make sure someone is available to receive the order and refrigerate it straight away. Check at the doorstep that the pack is cold and intact, and refuse it if it is not. What happens if delivery fails, or if you refuse a delivery, is set out in the [Refund, Return & Cancellation Policy](/refund-policy).' },
      { p: '**Risk and ownership.** Risk in the products passes to you on delivery and acceptance. Ownership passes once we have received full payment.' },
    ],
  },
  {
    title: '6. Cancellations, returns and refunds',
    blocks: [
      { p: 'Our [Refund, Return & Cancellation Policy](/refund-policy) forms part of these Terms and governs cancellations, refused and failed deliveries, replacements and refunds. In summary:' },
      {
        ul: [
          'You can cancel an order for a full refund at any time before dispatch. Once dispatched, it cannot be cancelled.',
          'Because mi-biotics™ is a perishable, refrigerated product, we do not accept returns for change of mind.',
          'If a delivery is not chilled, is leaking or is damaged, refuse it at the doorstep for a full replacement or refund.',
          'If, after acceptance, you receive the wrong item, a short quantity, or a product with a latent defect or food-safety issue, we will replace or refund it if you report it within the time and in the way the Policy sets out.',
          'Approved refunds go back to your original payment method.',
        ],
      },
      { p: 'Cancelling a subscription (section 4) stops future renewals; it does not cancel an order already dispatched. If the Policy and these Terms conflict on a refund or cancellation question, the Policy prevails. Nothing in these Terms or the Policy limits your rights under the Consumer Protection Act, 2019.' },
    ],
  },
  {
    title: '7. Intellectual property, acceptable use and reviews',
    blocks: [
      { p: '**Our intellectual property.** Retü® is a registered trade mark. mi-biotics™, our logos, product and pack designs, text, images, videos and research summaries on the Site belong to us or our licensors and are protected by Indian and international law. The fermented multi-millet composition and method are protected by Indian Patent No. 551921. You may view and share Site pages for personal, non-commercial use. You may not copy, reproduce, adapt, or use our names, marks or content commercially without our written permission.' },
      { p: "**Acceptable use.** You agree not to: use the Site for any unlawful purpose; give false information or impersonate anyone; misuse the introductory offer through multiple accounts; resell products bought on the Site without our written agreement; interfere with the Site's security or operation, or scrape it with automated tools; or upload harmful code." },
      { p: '**Reviews and content you submit.** If you post reviews, comments or photos, they must be honest, based on your own experience, and lawful. You give us a non-exclusive, royalty-free licence to display and use them in connection with Retü Foods, with credit where practical. We do not edit reviews to change their meaning, we publish negative as well as positive reviews, and we disclose any incentive given for a review, in line with Indian consumer law. We may remove reviews that are abusive, unlawful, off-topic, or make medical claims.' },
    ],
  },
  {
    title: '8. Liability, indemnity and events beyond our control',
    blocks: [
      { p: '**What we are responsible for.** We are responsible for supplying products that match their description, are of satisfactory quality, and comply with the Food Safety and Standards Act, 2006. Nothing in these Terms excludes or limits our liability for death or personal injury caused by our negligence, for fraud, for a defective or unsafe product, or for anything else that cannot be limited under Indian law, including your rights under the Consumer Protection Act, 2019.' },
      { p: '**Limits.** Subject to the paragraph above, our total liability to you for any order is limited to the amount you paid for that order. We are not liable for losses that were not reasonably foreseeable, for business losses, or for losses caused by storage or use contrary to the pack instructions or section 2.' },
      { p: '**The Site.** We aim to keep the Site available and accurate, but we do not guarantee uninterrupted or error-free access. We may suspend or change the Site for maintenance, security or legal reasons.' },
      { p: '**Indemnity.** You agree to compensate us for losses we suffer as a direct result of your breach of section 7 (acceptable use, reviews or intellectual property) or your misuse of the Site.' },
      { p: '**Events beyond our control.** We are not responsible for delay or failure caused by events outside our reasonable control, such as natural disasters, floods, strikes, epidemics, government action, power or cold-chain failures at third parties, or carrier disruption. If such an event affects your order, we will tell you, and you may cancel for a full refund of any undelivered order.' },
    ],
  },
  {
    title: '9. Complaints, governing law and general terms',
    blocks: [
      { p: '**Customer care and grievances.** For help with an order, contact customer care at [restoreme@retufoods.com](mailto:restoreme@retufoods.com) or +91 11 6926 9668. For a formal complaint, contact our Grievance Officer:' },
      { p: 'Dr. Ritu Chhatwal, Founder and Director, DancingEarth Food Private Limited (Retü Foods), 2nd Floor, 235 Binnamangala, 13th Cross Road, Indira Nagar, Bengaluru 560038. Email: [grievance@retufoods.com](mailto:grievance@retufoods.com) · Phone: +91 11 6926 9668.' },
      { p: 'We will acknowledge your complaint within 48 hours and resolve it within one month of receipt, as the Consumer Protection (E-Commerce) Rules, 2020 require. You may also contact the National Consumer Helpline (1915 or [consumerhelpline.gov.in](https://consumerhelpline.gov.in)).' },
      { p: '**Governing law and disputes.** These Terms are governed by the laws of India. Subject to your right to approach a Consumer Disputes Redressal Commission under the Consumer Protection Act, 2019 (including where you live or work), the courts at Bengaluru, Karnataka have jurisdiction.' },
      { p: "**Changes to these Terms.** We may update these Terms from time to time. The version on the Site when you place an order applies to that order. For subscriptions, we will give you at least 14 days' notice of material changes, and you may cancel before they take effect." },
      { p: '**General.** If any part of these Terms is found invalid, the rest remains in force. A delay in enforcing a right does not waive it. You may not transfer your rights under these Terms without our consent; we may transfer ours to a successor business, without reducing your rights. These Terms, the Refund, Return & Cancellation Policy and the Privacy Policy are the entire agreement between you and us about your use of the Site and your orders.' },
    ],
  },
];

export default function TermsPage() {
  return <LegalPage title="Terms of" accent="Service" sections={sections} />;
}
