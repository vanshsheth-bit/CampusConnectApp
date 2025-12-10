import { useState, type ChangeEvent, type FormEvent } from 'react';
import { SITE } from '../config/site';

export default function SupportForm() {
  const [email, setEmail] = useState('');
  const [message, setMessage] = useState('');
  const [submitted, setSubmitted] = useState(false);

  const onSubmit = (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    // Placeholder submit: open email client
    window.location.href = `mailto:${SITE.supportEmail}?subject=Support%20Request&body=${encodeURIComponent(message + '\n\nFrom: ' + email)}`;
    setSubmitted(true);
  };

  return (
    <section id="support" className="section bg-gray-50">
      <div className="container">
        <h2 className="section-title">Customer Support</h2>
        <p className="section-subtitle">Need help? Reach us anytime at <a className="text-brand-700 font-semibold" href={`mailto:${SITE.supportEmail}`}>{SITE.supportEmail}</a>.</p>

        <div className="mt-8 grid lg:grid-cols-2 gap-8">
          <form onSubmit={onSubmit} className="rounded-xl border border-gray-200 bg-white p-6 shadow-sm">
            <label className="block text-sm font-medium text-gray-700">Email</label>
            <input
              type="email"
              value={email}
              onChange={(e: ChangeEvent<HTMLInputElement>) => setEmail(e.target.value)}
              required
              placeholder="you@example.com"
              className="mt-1 w-full rounded-md border-gray-300 focus:border-brand-500 focus:ring-brand-500"
            />

            <label className="block text-sm font-medium text-gray-700 mt-4">Message</label>
            <textarea
              value={message}
              onChange={(e: ChangeEvent<HTMLTextAreaElement>) => setMessage(e.target.value)}
              required
              placeholder="How can we help?"
              rows={5}
              className="mt-1 w-full rounded-md border-gray-300 focus:border-brand-500 focus:ring-brand-500"
            />

            <button className="btn-primary mt-6 w-full sm:w-auto" type="submit">Send</button>
            {submitted && <p className="mt-3 text-sm text-green-700">Thanks! We'll get back to you soon.</p>}
          </form>
          <div className="text-sm text-gray-600">
            <p className="font-semibold text-gray-900">Response time</p>
            <p className="mt-2">We typically respond within 24-48 hours. Please include as much detail as possible so we can help quickly.</p>
            <p className="mt-4 font-semibold text-gray-900">Safety & reporting</p>
            <p className="mt-2">If you feel unsafe, use the in-app report/block tools or email us with screenshots and usernames. For emergencies, contact local authorities.</p>
          </div>
        </div>
      </div>
    </section>
  );
}
