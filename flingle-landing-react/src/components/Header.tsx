import { Link } from 'react-router-dom';

export default function Header() {
  return (
    <header className="border-b border-gray-100 sticky top-0 z-30 bg-white/80 backdrop-blur supports-[backdrop-filter]:bg-white/60">
      <div className="container flex items-center justify-between h-16">
        <Link to="/" className="flex items-center gap-2 font-extrabold text-xl">
          <img
            src="/flingle-logo.jpeg"        // <- path in public/
            alt="Flingle"
            className="h-8 w-auto"         // adjust size if needed
          />
          Flingle
        </Link>
        <nav className="hidden sm:flex items-center gap-6 text-sm text-gray-700">
          <a href="/#features" className="hover:text-gray-900">Features</a>
          <a href="/#about" className="hover:text-gray-900">About</a>
          <a href="/#support" className="hover:text-gray-900">Support</a>
          <Link to="/privacy" className="hover:text-gray-900">Privacy</Link>
          <Link to="/faq" className="hover:text-gray-900">FAQ</Link>
        </nav>
      </div>
    </header>
  );
}