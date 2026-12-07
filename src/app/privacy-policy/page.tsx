import type { Metadata } from 'next';
import LegalPage, { type LegalSection } from '@/components/brand/LegalPage';

export const metadata: Metadata = { title: 'Privacy Policy' };

// Client's Privacy Policy (draft of 7 Dec 2026), drafting notes removed.
const sections: LegalSection[] = [
  {
    title: '1. Who we are and what this policy covers',
    blocks: [
      { p: 'This Privacy Policy explains how Retü Foods collects, uses, shares and protects your personal data when you visit www.retufoods.com (the "Site"), buy or subscribe to mi-biotics™, or contact us by email, phone or WhatsApp.' },
      { p: 'Retü Foods is the trading name of **DancingEarth Food Private Limited**, a company incorporated in India with its registered office at 2nd Floor, 235 Binnamangala, 13th Cross Road, Indira Nagar, Bengaluru 560038, Karnataka (GSTIN 29AAJCD2858F1ZE). For the purposes of the Digital Personal Data Protection Act, 2023, we are the **Data Fiduciary**: we decide why and how your personal data is processed. "We", "us" and "our" refer to Retü Foods; "you" refers to anyone whose personal data we process.' },
      { p: 'This policy applies only to digital personal data, and to non-digital personal data that we later digitise. It does not cover third-party websites linked from the Site, or payment pages operated by our payment gateway, which have their own privacy policies.' },
      { p: 'This policy is available in English. On request, we will provide it in any language listed in the Eighth Schedule to the Constitution of India.' },
    ],
  },
  {
    title: '2. Personal data we collect',
    blocks: [
      { p: 'We collect only what we need to sell, deliver and support mi-biotics™, and to keep you informed if you ask us to.' },
      {
        table: {
          head: ['Category', 'Examples', 'How we get it'],
          rows: [
            ['Identity and contact', 'Name, mobile number, email address', 'You, at checkout, sign-up or enquiry; or Google, if you choose to sign in with Google (name, email address, profile picture)'],
            ['Delivery', 'Delivery address, PIN code, landmark, delivery instructions', 'You, at checkout'],
            ['Order and subscription', 'Products, plan (first-time pack, two-week or four-week), order history, renewal dates, cancellations', 'Generated when you order'],
            ['Payment', 'Payment status, transaction ID, payment method type, last four digits of a card or a UPI handle', 'Our payment gateway (Razorpay). We do not see or store full card numbers, CVV, UPI PIN or net-banking credentials'],
            ['Communications', 'Emails, WhatsApp messages, call notes, feedback, complaints, reviews', 'You, when you contact us'],
            ['Business enquiries', 'Company name, role, GSTIN, billing address (B2B customers and distributors)', 'You'],
            ['Device and usage', 'IP address, browser and device type, pages viewed, referring site, approximate location (city level)', 'Cookies and similar technologies (see section 4)'],
            ['Marketing preferences', 'Whether you agreed to receive offers, and through which channel', 'You'],
          ],
        },
      },
      { p: '**We do not ask for health information.** mi-biotics™ is a food product, and buying it does not require you to tell us about your health. Please do not send us medical records or details of medical conditions. If you choose to share health information in a message, we will use it only to respond to that message.' },
      { p: '**Age.** The Site and our products are offered only to people aged 18 or over. We do not knowingly collect personal data from anyone under 18 (see section 7).' },
    ],
  },
  {
    title: '3. Why we use your personal data, and on what basis',
    blocks: [
      { p: 'Under the DPDP Act we process personal data either with your **consent** or for a **legitimate use** the Act permits. When we ask for consent, we will give you a clear notice, in plain language, of what we collect and why, and a way to withdraw that consent as easily as you gave it.' },
      {
        table: {
          head: ['Purpose', 'Data used', 'Basis'],
          rows: [
            ['Process orders and subscriptions, take payment, issue GST invoices', 'Identity, contact, delivery, order, payment', 'Consent you give at checkout'],
            ['Deliver chilled products and contact you about your delivery', 'Contact, delivery, order', 'Consent you give at checkout'],
            ['Send renewal reminders and pre-debit notifications for subscriptions', 'Contact, order, payment', 'Consent you give at checkout; also required by RBI rules on recurring payments'],
            ['Answer enquiries, handle complaints, replacements and refunds', 'Contact, order, communications', 'Consent; or the specified purpose for which you voluntarily gave the data (s.7(a) DPDP Act)'],
            ['Keep tax, accounting and food-safety records; respond to lawful requests from authorities', 'Order, payment, invoices, batch and delivery records', 'Compliance with law (s.7 DPDP Act)'],
            ['Prevent fraud and misuse of the Site and payment systems', 'Device and usage, payment status', 'Compliance with law; consent'],
            ['Send offers, launches and newsletters by email, SMS or WhatsApp', 'Contact, marketing preferences', 'Separate, optional consent. Not a condition of purchase'],
            ['Improve the Site and understand which pages work', 'Device and usage (aggregated where possible)', 'Consent through the cookie banner'],
          ],
        },
      },
      { p: 'We keep a dated record of every consent you give or withdraw, and of the notice version you saw. We do not use your personal data for automated decisions that have legal or similarly significant effects on you, and we do not sell your personal data.' },
    ],
  },
  {
    title: '4. Payments, cookies and analytics',
    blocks: [
      { p: '**Payments.** All payments are processed by Razorpay Software Private Limited, an RBI-authorised payment aggregator. Card, UPI and net-banking details are entered on Razorpay\'s secure pages and are handled under Razorpay\'s own privacy policy and PCI-DSS controls. In line with RBI rules, card details for subscriptions are stored only as tokens by the card network or issuer, never by us. We accept cards issued outside India for orders delivered in India.' },
      { p: '**Cookies.** Cookies are small files placed on your device. We use:' },
      {
        ul: [
          '**Strictly necessary cookies** — to keep your cart, run checkout and keep the Site secure. These are always on.',
          '**Analytics cookies** — we do not currently use analytics cookies or tracking scripts. If we add them, they will load only if you accept them in the cookie banner.',
          '**Marketing cookies** — we do not currently use advertising cookies or pixels. If we add them, they will load only if you accept them.',
        ],
      },
      { p: '**Embedded content and fonts.** Some pages show videos hosted on YouTube (Google). When a video loads, YouTube may collect your IP address and device information and set its own cookies, under Google\'s privacy policy; we use YouTube\'s privacy-enhanced mode. Our fonts are served by Adobe Fonts, which receives your IP address and browser details in order to deliver them, under Adobe\'s privacy policy. If you sign in with Google, Google shares your name, email address and profile picture with us; we do not receive your Google password.' },
      { p: 'You can clear cookies at any time in your browser. Declining non-essential cookies does not affect your ability to buy from us.' },
    ],
  },
  {
    title: '4A. Google user data (Sign in with Google)',
    blocks: [
      { p: 'If you choose "Continue with Google", we ask Google only for your basic profile: your **name**, **email address** and **profile picture** (the openid, email and profile scopes). We do not request access to your Gmail, Google Drive, contacts, calendar or any other Google data, and we never receive your Google password.' },
      {
        ul: [
          '**How we use it:** only to create your Retü account or sign you in to it, to show your name in your account, and to send you order, invoice and account emails at that address.',
          '**Sharing:** we do not sell Google user data, do not use it for advertising, and do not share it with anyone except the service providers that run your account for us (Supabase, which stores it in Mumbai, India, and Vercel, which hosts the Site), under the safeguards in this policy.',
          '**Storage and protection:** it is stored with your Retü account, encrypted in transit, with access limited to staff who need it (section 6).',
          '**Retention and deletion:** we keep it while your account is open and as set out in section 6. You can ask us to delete your account and this data at any time by emailing [privacy@retufoods.com](mailto:privacy@retufoods.com), and you can remove Retü\'s access at any time from your Google Account at [myaccount.google.com/permissions](https://myaccount.google.com/permissions).',
        ],
      },
      { p: 'Our use of information received from Google APIs adheres to the [Google API Services User Data Policy](https://developers.google.com/terms/api-services-user-data-policy), including the Limited Use requirements.' },
    ],
  },
  {
    title: '5. Who we share your personal data with',
    blocks: [
      { p: 'We share personal data only where needed for the purposes in section 3. Service providers act as our **Data Processors** under a written contract: they process data only on our instructions and must protect it.' },
      {
        table: {
          head: ['Recipient', 'Why', 'Data shared'],
          rows: [
            ['Razorpay (payment gateway)', 'Take payments, run subscriptions, process refunds', 'Name, contact, order amount, payment data'],
            ['Warehousing and cold-chain delivery partners', 'Pack, store and deliver chilled orders', 'Name, mobile number, delivery address, order contents'],
            ['Supabase (database, hosted in Mumbai, India) and Vercel (website hosting, run from Mumbai)', 'Run the Site and send order and delivery messages', 'Contact, order, device and usage data'],
            ['WhatsApp Business (Meta) and our WhatsApp service provider', 'Order updates and customer support, if you message us there', 'Mobile number, messages'],
            ['Google (Google Workspace, including Gmail for order and support emails, and Google Sign-In)', 'Send order and support emails, run enquiry forms and internal records, and let you sign in with your Google account', 'Contact, enquiry and usage data'],
            ['Our chartered accountants, auditors and legal advisers', 'Tax, audit and legal compliance', 'Invoices, order and payment records'],
            ['Government, courts and regulators (including FSSAI and tax authorities)', 'Where required by law or lawful order', 'Only what is legally required'],
            ['A buyer or investor in Retü Foods', 'If we merge, are acquired, or sell part of the business, subject to this policy', 'Records relevant to the transaction'],
          ],
        },
      },
      { p: '**Transfers outside India.** Our customer database is stored in India (Mumbai). Some providers (for example website hosting, email and messaging services) may process data on servers outside India. Under the DPDP Act, personal data may be transferred outside India except to any country the Central Government restricts by notification. We will not transfer personal data to a restricted country, and we require providers to protect it to the standard of this policy.' },
    ],
  },
  {
    title: '6. How long we keep data, and how we protect it',
    blocks: [
      { p: 'We keep personal data only as long as the purpose needs it, or as long as the law requires, and then erase it or make it anonymous.' },
      {
        table: {
          head: ['Data', 'Retention period'],
          rows: [
            ['Account, contact and delivery details', 'While you are a customer, and for 3 years after your last order or subscription'],
            ['Invoices, payment and tax records', '8 years from the end of the relevant financial year (Companies Act and GST law)'],
            ['Batch, dispatch and delivery records', "At least the product's shelf life plus 2 years, for food-safety traceability"],
            ['Complaints and correspondence', '3 years after the matter is closed'],
            ['Marketing consent and preferences', 'Until you withdraw consent, plus a record that you withdrew'],
            ['Security and access logs', 'At least 1 year, as required by the DPDP Rules'],
            ['Analytics data', 'Up to 26 months, in aggregated or pseudonymised form where possible'],
          ],
        },
      },
      { p: '**Security.** We use reasonable security safeguards, including encryption of data in transit (HTTPS/TLS), access limited to staff who need it, multi-factor authentication on business systems, logging and monitoring of access, regular backups, retention of system logs in India for at least one year, and contracts that require our processors to apply equivalent safeguards. No system is completely secure, but we work to prevent unauthorised access, loss or misuse.' },
      { p: '**Personal data breaches.** If a breach affects your personal data, we will tell you without delay, in plain language, what happened, the likely consequences, what we are doing about it and what you can do to protect yourself. We will also report the breach to the Data Protection Board of India as the DPDP Act and Rules require.' },
    ],
  },
  {
    title: '7. Your rights',
    blocks: [
      { p: 'As a Data Principal under the DPDP Act, you have the right to:' },
      {
        ul: [
          '**Access** a summary of the personal data we hold about you, what we do with it, and who we have shared it with.',
          '**Correct, complete or update** inaccurate or incomplete data.',
          '**Erase** data we no longer need, unless the law requires us to keep it (for example, tax invoices).',
          '**Withdraw consent** at any time. Withdrawal does not affect processing already done. If you withdraw consent needed to deliver an order or subscription, we may not be able to continue that service.',
          '**Nominate** another person to exercise your rights if you die or become incapable.',
          '**Grievance redressal** through our Grievance Officer (section 8).',
        ],
      },
      { p: 'To exercise any right, email [privacy@retufoods.com](mailto:privacy@retufoods.com). We may ask you to verify your identity first. We will respond within the period set by the DPDP Rules, and in any case within 30 days. To stop marketing messages, you can also use the unsubscribe link in any email or reply STOP on WhatsApp or SMS.' },
      { p: 'You also have duties under the Act: to give accurate information, not to impersonate another person, and not to file false or frivolous complaints.' },
      { p: '**Children.** Our Site and products are for adults. You confirm you are 18 or older when you create an account or order. We do not knowingly process personal data of anyone under 18, and we do not track or target advertising at children. If you believe a child has given us personal data, contact us and we will delete it.' },
    ],
  },
  {
    title: '8. Contact, complaints and changes',
    blocks: [
      { p: '**Grievance Officer (privacy and consumer grievances):** Dr. Ritu Chhatwal, Founder and Director, DancingEarth Food Private Limited (Retü Foods), 2nd Floor, 235 Binnamangala, 13th Cross Road, Indira Nagar, Bengaluru 560038. Email: [privacy@retufoods.com](mailto:privacy@retufoods.com) (privacy requests) · [grievance@retufoods.com](mailto:grievance@retufoods.com) (complaints) · Phone: +91 11 6926 9668.' },
      { p: 'We will acknowledge your complaint within 48 hours and aim to resolve it within 30 days.' },
      { p: '**Consent Managers.** You may give, manage, review or withdraw consent through a Consent Manager registered with the Data Protection Board of India, where we support that Consent Manager.' },
      { p: '**Data Protection Board of India.** If you are not satisfied with our response, you may complain to the Data Protection Board of India once you have used our grievance process.' },
      { p: '**Changes to this policy.** We may update this policy when our practices or the law change. We will post the updated version on this page with a new date and, for material changes, tell you by email or on the Site before they take effect. Where a change needs fresh consent, we will ask for it.' },
    ],
  },
];

export default function PrivacyPolicyPage() {
  return <LegalPage title="Privacy" accent="Policy" sections={sections} />;
}
