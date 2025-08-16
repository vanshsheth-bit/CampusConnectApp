import Head from 'next/head';
import Header from '../components/Header';
import Footer from '../components/Footer';
import { SITE } from '../config/site';

export default function FAQ() {
  const faqs = [
    {
      q: 'Is CampusConnect only for students?',
      a: 'Yes. CampusConnect is designed for college students. Some features may require optional college email verification to reduce spam and fake profiles.'
    },
    {
      q: 'How do you protect my privacy?',
      a: 'We collect minimal data, use encrypted transport, and provide clear controls to manage your visibility and delete your data. See our Privacy Policy for full details.'
    },
    {
      q: 'How do I report or block someone?',
      a: 'Use the in-app block and report options on profiles or chats. Our team reviews reports and may take action based on our community guidelines.'
    },
    {
      q: 'How do I delete my account?',
      a: 'Go to Settings in the app and choose Delete Account. You can also review our Account Deletion Policy for more details.'
    },
    {
      q: 'Is the app free?',
      a: 'CampusConnect is free to start. We may offer optional premium features to enhance your experience.'
    },
  ];

  return (
    <div>
      <Head>
        <title>FAQ — {SITE.name}</title>
        <meta name="description" content={`Frequently asked questions about ${SITE.name}: privacy, safety, and how it works.`} />
        <link rel="canonical" href={`${SITE.domain}/faq`} />

        {/* Open Graph */}
        <meta property="og:type" content="website" />
        <meta property="og:title" content={`FAQ — ${SITE.name}`} />
        <meta property="og:description" content={`Frequently asked questions about ${SITE.name}: privacy, safety, and how it works.`} />
        <meta property="og:image" content={`${SITE.domain}${SITE.seo.ogImage}`} />
        <meta property="og:url" content={`${SITE.domain}/faq`} />

        {/* Twitter */}
        <meta name="twitter:card" content="summary_large_image" />
        <meta name="twitter:title" content={`FAQ — ${SITE.name}`} />
        <meta name="twitter:description" content={`Frequently asked questions about ${SITE.name}: privacy, safety, and how it works.`} />
        <meta name="twitter:image" content={`${SITE.domain}${SITE.seo.ogImage}`} />
      </Head>
      <Header />
      <main>
        <section className="section">
          <div className="container max-w-3xl">
            <h1 className="section-title">Frequently Asked Questions</h1>
            <p className="section-subtitle">Answers to common questions about safety, privacy, and how CampusConnect works.</p>
            <div className="mt-8 divide-y divide-gray-200 border border-gray-200 rounded-xl bg-white">
              {faqs.map((f) => (
                <details key={f.q} className="p-5">
                  <summary className="font-semibold text-gray-900 cursor-pointer list-none">
                    {f.q}
                  </summary>
                  <p className="mt-2 text-sm text-gray-700">{f.a}</p>
                </details>
              ))}
            </div>
          </div>
        </section>
      </main>
      <Footer />
    </div>
  );
}
