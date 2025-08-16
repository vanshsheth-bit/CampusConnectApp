export default function ScreenshotCarousel() {
  return (
    <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
      <img alt="App screenshot 1" className="rounded-xl border border-gray-200" src="/screenshots/s1.webp" />
      <img alt="App screenshot 2" className="rounded-xl border border-gray-200" src="/screenshots/s2.webp" />
      <img alt="App screenshot 3" className="rounded-xl border border-gray-200" src="/screenshots/s3.webp" />
    </div>
  );
}
