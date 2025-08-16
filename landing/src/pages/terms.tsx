import Head from 'next/head';
import Header from '../components/Header';
import Footer from '../components/Footer';
import { SITE } from '../config/site';

export default function Terms() {
  const lastUpdated = 'August 17, 2025';
  return (
    <div>
      <Head>
        <title>Terms & Conditions — {SITE.name}</title>
        <meta name="robots" content="index,follow" />
        <meta name="description" content={`${SITE.name} Terms & Conditions governing eligibility, acceptable use, payments, and more.`} />
        <link rel="canonical" href={`${SITE.domain}/terms`} />

        {/* Open Graph */}
        <meta property="og:type" content="article" />
        <meta property="og:title" content={`Terms & Conditions — ${SITE.name}`} />
        <meta property="og:description" content={`${SITE.name} Terms & Conditions governing eligibility, acceptable use, payments, and more.`} />
        <meta property="og:image" content={`${SITE.domain}${SITE.seo.ogImage}`} />
        <meta property="og:url" content={`${SITE.domain}/terms`} />

        {/* Twitter */}
        <meta name="twitter:card" content="summary_large_image" />
        <meta name="twitter:title" content={`Terms & Conditions — ${SITE.name}`} />
        <meta name="twitter:description" content={`${SITE.name} Terms & Conditions governing eligibility, acceptable use, payments, and more.`} />
        <meta name="twitter:image" content={`${SITE.domain}${SITE.seo.ogImage}`} />
      </Head>
      <Header />
      <main className="section">
        <div className="container prose max-w-3xl">
          <h1>Terms & Conditions</h1>
          <p><em>Last updated: {lastUpdated}</em></p>

          <h2>1. About These Terms</h2>
          <p>These Terms govern your access to and use of {SITE.name}'s mobile application and website at {SITE.domain}. By using the Service, you agree to these Terms.</p>

          <h2>2. Eligibility</h2>
          <p>You must be 18 years of age or older to use {SITE.name}. By using the Service, you represent that you are at least 18.</p>

          <h2>3. Your Account</h2>
          <p>You are responsible for your account credentials and for all activity that occurs under your account. Keep your information accurate and up to date.</p>

          <h2>4. Acceptable Use & Safety</h2>
          <ul>
            <li>Be respectful. Harassment, hate speech, threats, illegal activity, and explicit content are prohibited.</li>
            <li>Do not spam, impersonate others, or attempt to manipulate, scrape, or disrupt the Service.</li>
            <li>Use block and report tools to help maintain community safety. We may take action on reports at our discretion.</li>
          </ul>

          <h2>5. User Content & License</h2>
          <p>You retain ownership of content you submit. You grant {SITE.name} a worldwide, non‑exclusive, royalty‑free license to host, store, display, and share your content solely to operate and improve the Service. You are responsible for ensuring you have rights to the content you post.</p>

          <h2>6. Virtual Items & Payments</h2>
          <p>We may offer optional paid features or virtual items. All purchases are final and non‑refundable except where required by law. Payments are processed by our payment partners; we do not store full payment credentials.</p>

          <h2>7. Suspension & Termination</h2>
          <p>We may suspend or terminate your access for violations of these Terms, risk to safety, suspected fraud, or as required by law. You may stop using the Service at any time and may request account deletion.</p>

          <h2>8. Disclaimers</h2>
          <p>The Service is provided “as is” and “as available” without warranties of any kind, to the fullest extent permitted by law.</p>

          <h2>9. Limitation of Liability</h2>
          <p>To the extent permitted by law, {SITE.name} and its affiliates will not be liable for indirect, incidental, special, consequential, or punitive damages, or for lost profits or revenues.</p>

          <h2>10. Changes to the Service and Terms</h2>
          <p>We may modify the Service and update these Terms from time to time. If changes are material, we will provide notice where appropriate. Continued use constitutes acceptance.</p>

          <h2>11. Governing Law</h2>
          <p>These Terms are governed by applicable laws of your jurisdiction, unless local law requires otherwise.</p>

          <h2>12. Contact</h2>
          <p>Questions? Email <a href={`mailto:${SITE.supportEmail}`}>{SITE.supportEmail}</a>.</p>
        </div>
      </main>
      <Footer />
    </div>
  );
}
