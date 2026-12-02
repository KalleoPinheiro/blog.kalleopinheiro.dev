/** Statuses that mean the host answered but refused a bot. Not a broken URL. */
export const TOLERATED_SOURCE_STATUSES = new Set([403, 429]);

const TIMEOUT_MS = 8_000;

export interface SourceLinkResult {
  readonly url: string;
  readonly ok: boolean;
  readonly status: number | null;
  readonly detail: string;
}

export function publishedSourceUrls(
  posts: readonly {
    status: string;
    sources?: readonly { url: string }[];
  }[],
): string[] {
  const urls = new Set<string>();
  for (const post of posts) {
    if (post.status !== "published") continue;
    for (const source of post.sources ?? []) urls.add(source.url);
  }
  return [...urls].sort();
}

function accepted(status: number): boolean {
  return (
    (status >= 200 && status < 400) || TOLERATED_SOURCE_STATUSES.has(status)
  );
}

async function request(
  url: string,
  method: "HEAD" | "GET",
  fetchImpl: typeof fetch,
  timeoutMs: number,
): Promise<SourceLinkResult> {
  try {
    const response = await fetchImpl(url, {
      method,
      redirect: "follow",
      signal: AbortSignal.timeout(timeoutMs),
    });
    return {
      url,
      ok: accepted(response.status),
      status: response.status,
      detail: `${method} ${response.status}`,
    };
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    return { url, ok: false, status: null, detail: `${method} ${message}` };
  }
}

/**
 * HEAD first. GET only when HEAD does not already settle the URL.
 * 403 and 429 count as reachable: hosts such as X refuse anonymous clients.
 */
export async function checkSourceUrl(
  url: string,
  fetchImpl: typeof fetch = fetch,
  timeoutMs = TIMEOUT_MS,
): Promise<SourceLinkResult> {
  const head = await request(url, "HEAD", fetchImpl, timeoutMs);
  if (head.ok) return head;
  const get = await request(url, "GET", fetchImpl, timeoutMs);
  if (get.ok) return { ...get, detail: `${head.detail}; ${get.detail}` };
  return {
    url,
    ok: false,
    status: get.status ?? head.status,
    detail: `${head.detail}; ${get.detail}`,
  };
}
