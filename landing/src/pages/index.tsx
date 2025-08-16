import Head from 'next/head';
import Header from '../components/Header';
import Footer from '../components/Footer';
import Hero from '../components/Hero';
import Features from '../components/Features';
import Trust from '../components/Trust';
import About from '../components/About';
import SupportForm from '../components/SupportForm';
import { SITE } from '../config/site';

export default function Home() {
  return (
    <div>
      <Head>
        <title>{SITE.seo.title}</title>
        <meta name="description" content={SITE.seo.description} />
        <link rel="canonical" href={`${SITE.domain}/`} />

        {/* Open Graph */}
        <meta property="og:type" content="website" />
        <meta property="og:title" content={SITE.seo.title} />
        <meta property="og:description" content={SITE.seo.description} />
        <meta property="og:image" content={`${SITE.domain}${SITE.seo.ogImage}`} />
        <meta property="og:url" content={`${SITE.domain}/`} />

        {/* Twitter */}
        <meta name="twitter:card" content="summary_large_image" />
        <meta name="twitter:title" content={SITE.seo.title} />
        <meta name="twitter:description" content={SITE.seo.description} />
        <meta name="twitter:image" content={`${SITE.domain}${SITE.seo.ogImage}`} />

        {/* JSON-LD Structured Data */}
        <script
          type="application/ld+json"
          dangerouslySetInnerHTML={{
            __html: JSON.stringify({
              '@context': 'https://schema.org',
              '@type': 'WebSite',
              name: SITE.name,
              url: SITE.domain,
              potentialAction: {
                '@type': 'SearchAction',
                target: `${SITE.domain}/?q={search_term_string}`,
                'query-input': 'required name=search_term_string',
              },
            }),
          }}
        />
      </Head>
      <Header />
      <main>
        <Hero />
        <Features />
        <Trust />
        <About />
        <SupportForm />
      </main>
      <Footer />
    </div>
  );
}
