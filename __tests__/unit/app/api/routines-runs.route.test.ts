import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { POST } from "@/app/api/routines/runs/route";
import { getDatabase } from "@/modules/shared/database/in-memory-database";

const KEY = "a-very-long-random-routines-key-0123456789";

function makeRequest(opts: {
  auth?: string;
  idempotencyKey?: string;
  body?: unknown;
  rawBody?: string;
}): Request {
  const headers: Record<string, string> = {};
  if (opts.auth !== undefined) {
    headers.authorization = opts.auth;
  }
  if (opts.idempotencyKey !== undefined) {
    headers["idempotency-key"] = opts.idempotencyKey;
  }
  const init: RequestInit = { method: "POST", headers };
  if (opts.rawBody !== undefined) {
    init.body = opts.rawBody;
  } else if (opts.body !== undefined) {
    init.body = JSON.stringify(opts.body);
  }
  return new Request("https://blog.dev/api/routines/runs", init);
}

let keyCounter = 0;
function authed(overrides: Partial<Parameters<typeof makeRequest>[0]> = {}) {
  keyCounter += 1;
  return makeRequest({
    auth: `Bearer ${KEY}`,
    idempotencyKey: `00000000-0000-4000-8000-${String(keyCounter).padStart(12, "0")}`,
    body: { routine: "ingest", status: "failed" },
    ...overrides,
  });
}

describe("Dado o POST /api/routines/runs", () => {
  beforeEach(() => {
    vi.stubEnv("ROUTINES_API_KEY", KEY);
    // Shorten the threshold so the alert crossing is reachable in two reports.
    vi.stubEnv("ROUTINE_FAILURE_ALERT_THRESHOLD", "2");
    const db = getDatabase();
    db.routineHealth.clear();
    db.idempotencyKeys.clear();
  });

  afterEach(() => {
    vi.unstubAllEnvs();
  });

  it("Deve responder 401 quando o Bearer token é inválido", async () => {
    const response = await POST(authed({ auth: "Bearer wrong" }));
    expect(response.status).toBe(401);
  });

  it("Deve responder 400 quando falta o header Idempotency-Key", async () => {
    const response = await POST(authed({ idempotencyKey: undefined }));
    expect(response.status).toBe(400);
  });

  it("Deve responder 400 quando o corpo é JSON malformado", async () => {
    const response = await POST(authed({ rawBody: "{not json" }));
    expect(response.status).toBe(400);
  });

  it("Deve responder 400 quando a rotina é inválida", async () => {
    const response = await POST(
      authed({ body: { routine: "unknown", status: "failed" } }),
    );
    expect(response.status).toBe(400);
  });

  it("Deve zerar a streak e responder alerted=false quando o run é 'ok'", async () => {
    // Arrange: uma falha registrada
    await POST(authed({ body: { routine: "ideate", status: "failed" } }));

    // Act
    const response = await POST(
      authed({ body: { routine: "ideate", status: "ok" } }),
    );
    const json = await response.json();

    // Assert
    expect(response.status).toBe(200);
    expect(json.data).toEqual({ consecutiveFailures: 0, alerted: false });
    expect(getDatabase().routineHealth.get("ideate")).toBe(0);
  });

  it("Deve incrementar e alertar exatamente ao cruzar o limite", async () => {
    // Act: primeira falha → 1, sem alerta
    const first = await (
      await POST(authed({ body: { routine: "enrich", status: "failed" } }))
    ).json();
    // segunda falha → 2 (= limite), alerta
    const second = await (
      await POST(authed({ body: { routine: "enrich", status: "failed" } }))
    ).json();

    // Assert
    expect(first.data).toEqual({ consecutiveFailures: 1, alerted: false });
    expect(second.data).toEqual({ consecutiveFailures: 2, alerted: true });
  });
});
