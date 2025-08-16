import DownloadButtons from './DownloadButtons';

export default function Hero() {
  return (
    <section className="section">
      <div className="container grid gap-10 lg:grid-cols-2 items-center">
        <div>
          <h1 className="text-4xl sm:text-5xl font-extrabold tracking-tight text-gray-900">Meet people you actually want to meet.</h1>
          <p className="mt-4 text-lg text-gray-700">CampusConnect helps you discover genuine connections on your campus with privacy-first matchmaking.</p>
          <div className="mt-8"><DownloadButtons /></div>
        </div>
        <div className="grid grid-cols-3 gap-3 sm:gap-4">
          <figure className="text-center">
            <img alt="App screenshot 1" className="rounded-xl border border-gray-200" src="/screenshots/s1.webp" />
            <figcaption className="mt-2 text-xs text-gray-600">Celebrate real matches</figcaption>
          </figure>
          <figure className="text-center">
            <img alt="App screenshot 2" className="rounded-xl border border-gray-200" src="/screenshots/s2.webp" />
            <figcaption className="mt-2 text-xs text-gray-600">See who liked you</figcaption>
          </figure>
          <figure className="text-center">
            <img alt="App screenshot 3" className="rounded-xl border border-gray-200" src="/screenshots/s3.webp" />
            <figcaption className="mt-2 text-xs text-gray-600">Keep chats organized</figcaption>
          </figure>
        </div>
      </div>
    </section>
  );
}
