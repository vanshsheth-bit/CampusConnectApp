import Head from 'next/head';
import Header from '../components/Header';
import Footer from '../components/Footer';
import Link from 'next/link';
import { SITE } from '../config/site';

export default function Privacy() {
  const lastUpdated = 'August 17, 2025';
  return (
    <div>
      <Head>
        <title>Privacy Policy — {SITE.name}</title>
        <meta name="robots" content="index,follow" />
        <meta name="description" content={`${SITE.name} privacy policy covering data collection, usage, and your rights.`} />
        <link rel="canonical" href={`${SITE.domain}/privacy`} />

        {/* Open Graph */}
        <meta property="og:type" content="article" />
        <meta property="og:title" content={`Privacy Policy — ${SITE.name}`} />
        <meta property="og:description" content={`${SITE.name} privacy policy covering data collection, usage, and your rights.`} />
        <meta property="og:image" content={`${SITE.domain}${SITE.seo.ogImage}`} />
        <meta property="og:url" content={`${SITE.domain}/privacy`} />

        {/* Twitter */}
        <meta name="twitter:card" content="summary_large_image" />
        <meta name="twitter:title" content={`Privacy Policy — ${SITE.name}`} />
        <meta name="twitter:description" content={`${SITE.name} privacy policy covering data collection, usage, and your rights.`} />
        <meta name="twitter:image" content={`${SITE.domain}${SITE.seo.ogImage}`} />
      </Head>
      <Header />
      <main className="section">
        <div className="container prose max-w-3xl">
          <h1>Privacy Policy</h1>
          <p><em>Last updated: {lastUpdated}</em></p>

          <p>
            This Privacy Policy explains how {SITE.name} ("we", "us") collects, uses, and protects your
            information when you use our mobile application and website at {SITE.domain} (collectively, the
            "Service"). We built {SITE.name} for college students and take privacy and safety seriously.
          </p>

          <h2>1. Information We Collect</h2>
          <ul>
            <li><strong>Account data</strong>: phone/email, name, age (18+), college, and authentication identifiers.</li>
            <li><strong>Profile data</strong>: photos, prompts, interests, preferences, and optional verification data (e.g., college email).</li>
            <li><strong>Usage data</strong>: app interactions, matches, likes, messages metadata, device info, and crash logs.</li>
            <li><strong>Device & logs</strong>: IP address, device model/OS, app version, timestamps, and diagnostic logs.</li>
            <li><strong>Communications</strong>: support emails and in‑app reports sent to us.</li>
            <li><strong>Payments</strong>: if you purchase features, we receive transaction metadata from our payment partner; card/UPI details are handled by the processor.</li>
          </ul>

          <h2>2. How We Use Your Information</h2>
          <ul>
            <li>Provide core features: discovery, likes/matches, chat, and safety tooling.</li>
            <li>Protect users and enforce our guidelines; detect spam, fraud, or abuse.</li>
            <li>Improve the Service via diagnostic and crash logs.</li>
            <li>Communicate with you about updates, support, and security notices.</li>
            <li>Process payments for optional premium features.</li>
            <li>Comply with legal obligations and resolve disputes.</li>
          </ul>

          <h2>3. Legal Bases (EEA/UK)</h2>
          <p>We process data under one or more of: performance of a contract, legitimate interests (e.g., safety, improvement), consent (e.g., notifications, location), and legal obligation.</p>

          <h2>4. Sharing & Third Parties</h2>
          <ul>
            <li><strong>Service providers</strong>: hosting, analytics, content delivery, moderation, customer support, notifications.</li>
            <li><strong>Payments</strong>: payment processors handle financial data and share transaction status and fraud signals with us.</li>
            <li><strong>Safety & legal</strong>: we may disclose information to comply with law, enforce terms, or protect users.</li>
            <li><strong>Business transfers</strong>: in a merger or acquisition, data may be transferred subject to this Policy.</li>
          </ul>

          <h2>5. Data Retention</h2>
          <p>We retain data for as long as needed to provide the Service and for legitimate purposes (e.g., safety, legal). You may request deletion at any time from in‑app settings or via email.</p>

          <h2>6. Security</h2>
          <p>We use industry‑standard safeguards, including encrypted transport (HTTPS), access controls, and regular monitoring. No method is 100% secure, but we work to protect your data.</p>

          <h2>7. Your Rights & Controls</h2>
          <ul>
            <li>Access, update, or delete your data in the app.</li>
            <li>Export your data on request.</li>
            <li>Withdraw consent for optional features (e.g., notifications, location) at any time.</li>
            <li>Object to or restrict certain processing where applicable by law.</li>
          </ul>
          <p>See our <Link href="/deletion">Account Deletion Policy</Link> for details.</p>

          <h2>8. Children & Age Requirements</h2>
          <p>{SITE.name} is for users aged 18+. We do not knowingly collect data from minors. If you believe a minor has provided data, contact us and we will take appropriate action.</p>

          <h2>9. International Transfers</h2>
          <p>Your data may be processed and stored in countries other than your own. Where required, we use appropriate safeguards for cross‑border transfers.</p>

          <h2>10. App Permissions Summary</h2>
          <ul>
            <li><strong>Camera & Photos</strong>: to add or update profile photos.</li>
            <li><strong>Notifications</strong>: to alert you about matches, messages, and account activity.</li>
          </ul>

          <h2>11. Cookies & Similar Technologies</h2>
          <p>We may use cookies and similar technologies on our website for essential functionality and basic diagnostics. You can control cookies via your browser settings.</p>

          <h2>12. Changes to This Policy</h2>
          <p>We may update this Policy from time to time. We will revise the “Last updated” date and, when appropriate, notify you in the app.</p>

          <h2>13. Contact Us</h2>
          <p>
            Questions or requests? Email <a href={`mailto:${SITE.supportEmail}`}>{SITE.supportEmail}</a>.
          </p>
        </div>
      </main>
      <Footer />
    </div>
  );
}
