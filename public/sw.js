/* Service worker for Web Push (spec §5.3, actionable notifications in Phase E).
 * Plain JS — runs in the SW context, outside the bundler/TypeScript. Shows a
 * notification for each push (with optional action buttons), and on tap either
 * runs the chosen action against the admin API or focuses/opens the target URL. */

/** API endpoint a one-tap action POSTs back to (Phase E). */
const ACTION_ENDPOINT = "/api/curation/notifications/action";

/** Action ids that map to a server transition (everything else just opens). */
const SERVER_ACTIONS = ["approve", "reject"];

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
      // Render action buttons when the payload carries them (Phase E).
      actions: Array.isArray(data.actions) ? data.actions : [],
      // Keep the metadata an action needs to call the API back.
      data: { url: data.url || "/", kind: data.kind, id: data.id },
    }),
  );
});

/** Focuses an existing tab on the target path, or opens a new window. */
function focusOrOpen(target) {
  return self.clients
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
    });
}

/**
 * Runs a one-tap action against the admin API (Phase E). The request is
 * same-origin, so the httpOnly admin session cookie is sent automatically and
 * authorizes the transition. Best-effort: on any failure we fall back to
 * opening the review screen so the admin can act manually.
 */
function runServerAction(action, data, target) {
  if (!data.kind || !data.id) {
    return focusOrOpen(target);
  }
  return fetch(ACTION_ENDPOINT, {
    method: "POST",
    headers: { "content-type": "application/json" },
    credentials: "include",
    body: JSON.stringify({ kind: data.kind, id: data.id, action }),
  })
    .then((response) => {
      // On conflict/error, open the review screen instead of failing silently.
      if (!response.ok) {
        return focusOrOpen(target);
      }
      return undefined;
    })
    .catch(() => focusOrOpen(target));
}

self.addEventListener("notificationclick", (event) => {
  event.notification.close();
  const data = event.notification.data || {};
  const target = new URL(data.url || "/", self.location.origin);

  // A tapped action button runs the transition; a body tap (or "view") opens.
  if (SERVER_ACTIONS.includes(event.action)) {
    event.waitUntil(runServerAction(event.action, data, target));
    return;
  }

  event.waitUntil(focusOrOpen(target));
});
