import Link from 'next/link';

export default function Header() {
  return (
    <header className="border-b border-gray-100 sticky top-0 z-30 bg-white/80 backdrop-blur supports-[backdrop-filter]:bg-white/60">
      <div className="container flex items-center justify-between h-16">
        <Link href="/" className="flex items-center gap-2 font-extrabold text-xl">
          <span className="h-8 w-8 rounded bg-brand-600 inline-block" aria-hidden></span>
          CampusConnect
        </Link>
        <nav className="hidden sm:flex items-center gap-6 text-sm text-gray-700">
          <Link href="#features" className="hover:text-gray-900">Features</Link>
          <Link href="#about" className="hover:text-gray-900">About</Link>
          <Link href="#support" className="hover:text-gray-900">Support</Link>
          <Link href="/privacy" className="hover:text-gray-900">Privacy</Link>
          <Link href="/faq" className="hover:text-gray-900">FAQ</Link>
        </nav>
      </div>
    </header>
  );
}
