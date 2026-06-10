import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { TransitionResult } from "@/modules/curation/api/curation.controller";
import { runRoutineTransition } from "@/modules/routines/api/routine-transition";

const KEY = "a-very-long-random-routines-key-0123456789";
const VALID_ID = "11111111-1111-4111-8111-111111111111";

function request(auth?: string): Request {
  return new Request("https://blog.dev/api/routines/proposals/x/resubmit", {
    method: "PATCH",
    headers: auth ? { authorization: auth } : {},
  });
}

function contextFor(id: string) {
  return { params: Promise.resolve({ id }) };
}

const okTransition = async (): Promise<TransitionResult<{ id: string }>> => ({
  ok: true,
  entity: { id: VALID_ID },
});
const conflictTransition = async (): Promise<
  TransitionResult<{ id: string }>
> => ({ ok: false, reason: "conflict" });

describe("Dado o runRoutineTransition", () => {
  beforeEach(() => {
    vi.stubEnv("ROUTINES_API_KEY", KEY);
  });

  afterEach(() => {
    vi.unstubAllEnvs();
  });

  it("Deve responder 401 quando o Bearer token é inválido", async () => {
    const response = await runRoutineTransition(
      request("Bearer wrong"),
      contextFor(VALID_ID),
      okTransition,
    );
    expect(response.status).toBe(401);
  });

  it("Deve responder 400 quando o id não é um UUID", async () => {
    const response = await runRoutineTransition(
      request(`Bearer ${KEY}`),
      contextFor("not-a-uuid"),
      okTransition,
    );
    expect(response.status).toBe(400);
  });

  it("Deve responder 200 com a entidade quando a transição casa", async () => {
    const response = await runRoutineTransition(
      request(`Bearer ${KEY}`),
      contextFor(VALID_ID),
      okTransition,
    );
    const json = await response.json();
    expect(response.status).toBe(200);
    expect(json).toEqual({ success: true, data: { id: VALID_ID } });
  });

  it("Deve responder 409 quando a transição não casa (estado errado / inexistente)", async () => {
    const response = await runRoutineTransition(
      request(`Bearer ${KEY}`),
      contextFor(VALID_ID),
      conflictTransition,
    );
    expect(response.status).toBe(409);
  });
});
