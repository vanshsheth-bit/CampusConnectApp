export default function Features() {
  const items = [
    { title: 'On-campus matching', desc: 'Meet people from your campus first. Real students, relevant connections.' },
    { title: 'Verified with email', desc: 'Optional college email verification reduces spam and fake profiles.' },
    { title: 'Smart prompts', desc: 'Profiles with interests and prompts make it easy to start real conversations.' },
    { title: 'Safety first', desc: 'Block and report controls, community guidelines, and proactive moderation.' },
    { title: 'Privacy built‑in', desc: 'Minimal data collection and clear controls for visibility and deletion.' },
    { title: 'Respectful chat', desc: 'Clean, simple chat that helps you focus on people who matter.' },
  ];
  return (
    <section id="features" className="section bg-gray-50">
      <div className="container">
        <h2 className="section-title">Features</h2>
        <p className="section-subtitle">Designed for students. Built for genuine connections.</p>
        <div className="mt-10 grid sm:grid-cols-2 lg:grid-cols-3 gap-6">
          {items.map((f) => (
            <div key={f.title} className="rounded-xl border border-gray-200 p-6 bg-white shadow-sm">
              <div className="h-10 w-10 rounded bg-brand-100 text-brand-700 flex items-center justify-center font-bold">✓</div>
              <div className="mt-4 font-semibold text-gray-900">{f.title}</div>
              <p className="mt-2 text-sm text-gray-600">{f.desc}</p>
            </div>
          ))}
        </div>
      </div>
    </section>
  );
}
