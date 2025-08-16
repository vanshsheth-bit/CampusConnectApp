export default function Trust() {
  const items = [
    { title: 'Privacy-first profiles', desc: 'Only share what you want. Control visibility, and delete your data anytime.' },
    { title: 'Block & report', desc: 'One-tap block and report with moderation to keep the community safe.' },
    { title: '16+ only', desc: 'Age-gated experience designed for adult students. Respectful community guidelines.' },
    { title: 'Verified students', desc: 'Optional college email verification to reduce spam and fake profiles.' },
  ];
  return (
    <section className="section" aria-labelledby="trust-title">
      <div className="container">
        <h2 id="trust-title" className="section-title">Trust & Safety</h2>
        <p className="section-subtitle">Built with student safety and privacy at the core.</p>
        <div className="mt-8 grid sm:grid-cols-2 lg:grid-cols-4 gap-6">
          {items.map((f) => (
            <div key={f.title} className="rounded-xl border border-gray-200 p-5 bg-white">
              <div className="h-9 w-9 rounded bg-emerald-100 text-emerald-700 flex items-center justify-center font-bold">✓</div>
              <div className="mt-3 font-semibold text-gray-900">{f.title}</div>
              <p className="mt-1 text-sm text-gray-600">{f.desc}</p>
            </div>
          ))}
        </div>
      </div>
    </section>
  );
}
