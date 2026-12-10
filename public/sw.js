const CACHE_NAME = "memoflow-v6";

const APP_SHELL = [
  "/",
  "/manifest.webmanifest",
  "/flexflow.svg",
  "/icon-192.png",
  "/icon-512.png",
  "/icon-512-maskable.png",
  "/apple-touch-icon.png",
  "/favicon.ico",
  "/flexflow.svg?v=flexflow-1",
  "/icon-192.png?v=flexflow-1",
  "/icon-512.png?v=flexflow-1",
  "/icon-512-maskable.png?v=flexflow-1",
  "/apple-touch-icon.png?v=flexflow-1",
];

self.addEventListener("install", (event) => {
  event.waitUntil(
    caches
      .open(CACHE_NAME)
      .then((cache) => cache.addAll(APP_SHELL.map((path) => new Request(path, { cache: "reload" }))))
  );

  self.skipWaiting();
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    Promise.all([
      caches.keys().then((keys) =>
        Promise.all(
          keys
            .filter((key) => /^memoflow-v\d+$/.test(key) && key !== CACHE_NAME)
            .map((key) => caches.delete(key))
        )
      ),
      self.clients.claim(),
    ])
  );
});

self.addEventListener("fetch", (event) => {
  const request = event.request;

  if (request.method !== "GET") {
    return;
  }

  const url = new URL(request.url);

  // 不处理浏览器扩展和第三方网站请求
  if (
    (url.protocol !== "http:" &&
      url.protocol !== "https:") ||
    url.origin !== self.location.origin
  ) {
    return;
  }

  // 页面导航
  if (request.mode === "navigate") {
    event.respondWith(
      fetch(request).catch(async () => {
        const cachedHome = await (await caches.open(CACHE_NAME)).match("/");

        return cachedHome || Response.error();
      })
    );

    return;
  }

  // Only cache public build assets and the application shell.
  if (!APP_SHELL.includes(url.pathname + url.search) && !url.pathname.startsWith("/_next/static/")) return;

  // 普通静态资源
  event.respondWith(
    caches.open(CACHE_NAME).then(async (cache) => {
      const cached = await cache.match(request);
      if (cached) {
        return cached;
      }

      const response = await fetch(request);

      if (response && response.ok) {
        const copy = response.clone();

        await cache.put(request, copy).catch((error) => {
            console.warn(
              "FlexFlow cache put skipped:",
              error
            );
        });
      }

      return response;
    })
  );
});
