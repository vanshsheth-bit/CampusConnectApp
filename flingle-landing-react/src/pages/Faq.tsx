export default function FAQ() {
  const faqs = [
    {
      q: 'Is Flingle only for students?',
      a: 'Yes. Flingle is designed for college students. Some features may require optional college email verification to reduce spam and fake profiles.'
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
      a: 'Flingle is free to start. We may offer optional premium features to enhance your experience.'
    },
  ];

  return (
    <main>
      <section className="section">
        <div className="container max-w-3xl">
            <h1 className="section-title">Frequently Asked Questions</h1>
            <p className="section-subtitle">Answers to common questions about safety, privacy, and how Flingle works.</p>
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
  );
}
