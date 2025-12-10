import { SITE } from '../config/site';

export default function DownloadButtons() {
  return (
    <div className="flex flex-col sm:flex-row gap-3">
      <a
        href={SITE.stores.googlePlay}
        target="_blank"
        rel="noopener noreferrer"
        className="btn-primary"
        aria-label="Get it on Google Play"
      >
        <svg width="20" height="20" viewBox="0 0 24 24" fill="currentColor" aria-hidden><path d="M3.6 1.8a1.5 1.5 0 0 0-1.1 2.6l8.6 8.6-8.6 8.6a1.5 1.5 0 0 0 1.1 2.6c.3 0 .6-.1.8-.3l14.3-8.9c.9-.6.9-1.9 0-2.5L4.4 2.1c-.2-.2-.5-.3-.8-.3z"/></svg>
        Google Play
      </a>
      <a
        href={SITE.stores.appStore}
        target="_blank"
        rel="noopener noreferrer"
        className="btn-secondary"
        aria-label="Download on the App Store"
      >
        <svg width="20" height="20" viewBox="0 0 24 24" fill="currentColor" aria-hidden><path d="M16.4 1.8c-1 .6-2.2 1.8-2.5 3.1-.9 0-2.1-.6-3.2-.6-2.3 0-4.3 1.3-5.5 3.3-2.4 4 .6 9.9 3.5 9.9 1.4 0 2-.8 3.5-.8s1.9.8 3.4.8c1.4 0 2.3-.7 3.1-1.7-2-.9-3.1-2.9-3.1-5 .1-2.5 1.7-4.6 4-5.4-.8-1.7-2.1-2.9-3.2-3.6z"/></svg>
        App Store
      </a>
    </div>
  );
}
