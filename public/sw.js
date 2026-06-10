/* Service worker for Web Push (spec §5.3). Plain JS — runs in the SW context,
 * outside the bundler/TypeScript. Shows a notification for each push and focuses
 * (or opens) the target URL when the admin taps it. */

self.addEventListener("push", (event) => {
  const data = (() => {
    try {
      return event.data ? event.data.json() : {};
    } catch {
      return {};
    }
  })();

  const title = data.title || "Notificação";
  event.waitUntil(
    self.registration.showNotification(title, {
      body: data.body || "",
      icon: "/icon.svg",
      badge: "/icon.svg",
      data: { url: data.url || "/" },
    }),
  );
});

self.addEventListener("notificationclick", (event) => {
  event.notification.close();
  const target = new URL(
    event.notification.data?.url || "/",
    self.location.origin,
  );

  event.waitUntil(
    self.clients
      .matchAll({ type: "window", includeUncontrolled: true })
      .then((clientList) => {
        for (const client of clientList) {
          // Match an existing tab by path (origin is implied), not a loose
          // substring, so we never focus an unrelated window.
          if (
            new URL(client.url).pathname === target.pathname &&
            "focus" in client
          ) {
            return client.focus();
          }
        }
        return self.clients.openWindow(target.href);
      }),
  );
});
