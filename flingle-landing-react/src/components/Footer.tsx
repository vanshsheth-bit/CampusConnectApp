import { Link } from 'react-router-dom';
import { SITE } from '../config/site';

export default function Footer() {
  return (
    <footer className="border-t border-gray-100">
      <div className="container py-10 grid gap-8 sm:grid-cols-3">
        <div>
          <div className="flex items-center gap-2 font-extrabold text-lg">
            <img
              src="/flingle-logo.jpeg"   // same path as header
              alt="Flingle"
              className="h-7 w-auto"
            />
            Flingle
          </div>
          <p className="mt-3 text-sm text-gray-600">A safer, smarter way to meet people on your campus.</p>
        </div>
        <div className="text-sm">
          <div className="font-semibold text-gray-900">Company</div>
          <ul className="mt-3 space-y-2">
            <li><Link to="/privacy" className="hover:underline">Privacy Policy</Link></li>
            <li><Link to="/terms" className="hover:underline">Terms & Conditions</Link></li>
            <li><Link to="/deletion" className="hover:underline">Account Deletion Policy</Link></li>
            <li><Link to="/faq" className="hover:underline">FAQ</Link></li>
          </ul>
        </div>
        <div className="text-sm">
          <div className="font-semibold text-gray-900">Follow</div>
          <ul className="mt-3 space-y-2">
            <li><a className="hover:underline" href="#" aria-label="Twitter">Twitter</a></li>
            <li><a className="hover:underline" href="#" aria-label="Instagram">Instagram</a></li>
            <li><a className="hover:underline" href="#" aria-label="LinkedIn">LinkedIn</a></li>
          </ul>
        </div>
      </div>
      <div className="border-t border-gray-100">
        <div className="container py-6 text-xs text-gray-500 flex flex-col sm:flex-row items-center justify-between">
          <p>© {new Date().getFullYear()} Flingle. All rights reserved.</p>
          <p>Support: <a className="hover:underline" href={`mailto:${SITE.supportEmail}`}>{SITE.supportEmail}</a></p>
        </div>
      </div>
    </footer>
  );
}
