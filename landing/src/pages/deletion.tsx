import Head from 'next/head';
import Header from '../components/Header';
import Footer from '../components/Footer';
import { SITE } from '../config/site';

export default function Deletion() {
  const lastUpdated = 'August 17, 2025';
  return (
    <div>
      <Head>
        <title>Account Deletion Policy — {SITE.name}</title>
        <meta name="robots" content="index,follow" />
        <meta name="description" content={`How to delete your ${SITE.name} account, what is deleted, what we may retain, and timelines.`} />
        <link rel="canonical" href={`${SITE.domain}/deletion`} />

        {/* Open Graph */}
        <meta property="og:type" content="article" />
        <meta property="og:title" content={`Account Deletion Policy — ${SITE.name}`} />
        <meta property="og:description" content={`How to delete your ${SITE.name} account, what is deleted, what we may retain, and timelines.`} />
        <meta property="og:image" content={`${SITE.domain}${SITE.seo.ogImage}`} />
        <meta property="og:url" content={`${SITE.domain}/deletion`} />

        {/* Twitter */}
        <meta name="twitter:card" content="summary_large_image" />
        <meta name="twitter:title" content={`Account Deletion Policy — ${SITE.name}`} />
        <meta name="twitter:description" content={`How to delete your ${SITE.name} account, what is deleted, what we may retain, and timelines.`} />
        <meta name="twitter:image" content={`${SITE.domain}${SITE.seo.ogImage}`} />
      </Head>
      <Header />
      <main className="section">
        <div className="container prose max-w-3xl">
          <h1>Account Deletion Policy</h1>
          <p><em>Last updated: {lastUpdated}</em></p>

          <p>
            You can permanently delete your {SITE.name} account at any time. Deletion is irreversible and removes your
            profile and associated data as described below.
          </p>

          <h2>How to Delete Your Account</h2>
          <ol>
            <li>Open the app → Settings → Account → Delete Account.</li>
            <li>Follow the on‑screen steps to confirm your identity and submit the request.</li>
            <li>
              If you cannot access the app, email <a href={`mailto:${SITE.supportEmail}`}>{SITE.supportEmail}</a> from your
              registered email with the subject “Account Deletion”. We may request additional verification.
            </li>
          </ol>

          <h2>What Will Be Deleted</h2>
          <ul>
            <li>Your profile: name, photos, prompts, interests, and preferences.</li>
            <li>Your social graph: likes, matches, and related metadata.</li>
            <li>Your in‑app content: messages and media you sent, subject to retention exceptions below.</li>
            <li>Device and diagnostic identifiers linked to your account.</li>
          </ul>

          <h2>What We May Retain</h2>
          <p>
            Certain information may be retained as permitted or required by law and for legitimate interests such as
            fraud prevention, safety, dispute resolution, and accounting. Examples include:
          </p>
          <ul>
            <li>Payment records and transaction metadata (handled by our payment partners).</li>
            <li>Security, audit, and abuse‑prevention logs.</li>
            <li>Data necessary to comply with legal obligations or enforce our Terms.</li>
          </ul>

          <h2>Timeline</h2>
          <ul>
            <li>Immediate effect: your profile becomes deactivated and no longer visible.</li>
            <li>Deletion window: account data is scheduled for deletion within 30 days of confirmation.</li>
            <li>Backups: data may persist in encrypted backups for up to 90 days, after which it is purged in the normal cycle.</li>
          </ul>

          <h2>Messages and Other Users’ Data</h2>
          <p>
            When you delete your account, messages you sent may become inaccessible to you. Copies that exist in other
            users’ inboxes or backups may persist as part of their data, consistent with standard messaging behavior.
          </p>

          <h2>Reactivation</h2>
          <p>
            Once deletion is completed, the process cannot be reversed. You may create a new account, but your previous
            data will not be recoverable.
          </p>

          <h2>Contact</h2>
          <p>
            Questions about deletion? Email <a href={`mailto:${SITE.supportEmail}`}>{SITE.supportEmail}</a>.
          </p>
        </div>
      </main>
      <Footer />
    </div>
  );
}
