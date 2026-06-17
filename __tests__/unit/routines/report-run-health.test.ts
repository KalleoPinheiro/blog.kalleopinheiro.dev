import { describe, expect, it, vi } from "vitest";
import { reportRunHealth } from "../../../routines/lib/report-run-health";

describe("Dado o reportRunHealth", () => {
  it("Deve reportar 'ok' quando o run não falhou", async () => {
    // Arrange
    const client = { reportRun: vi.fn().mockResolvedValue(undefined) };
    const log = { warn: vi.fn() };

    // Act
    await reportRunHealth(client, "ingest", false, log);

    // Assert
    expect(client.reportRun).toHaveBeenCalledWith("ingest", "ok");
    expect(log.warn).not.toHaveBeenCalled();
  });

  it("Deve reportar 'failed' quando o run falhou", async () => {
    // Arrange
    const client = { reportRun: vi.fn().mockResolvedValue(undefined) };
    const log = { warn: vi.fn() };

    // Act
    await reportRunHealth(client, "enrich", true, log);

    // Assert
    expect(client.reportRun).toHaveBeenCalledWith("enrich", "failed");
  });

  it("Deve engolir o erro e logar quando o report falha (best-effort)", async () => {
    // Arrange: reporting rejects (e.g. the app is unreachable)
    const client = {
      reportRun: vi.fn().mockRejectedValue(new Error("network down")),
    };
    const log = { warn: vi.fn() };

    // Act + Assert: never rejects — a report failure must not crash the routine
    await expect(
      reportRunHealth(client, "ideate", true, log),
    ).resolves.toBeUndefined();
    expect(log.warn).toHaveBeenCalledTimes(1);
  });
});
