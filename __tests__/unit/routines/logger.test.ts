import { describe, expect, it } from "vitest";
import { createRoutineLogging } from "../../../routines/lib/logger";

/** Captures the newline-delimited JSON pino writes, parsed into records. */
function captureLogging(name = "test") {
  const records: Array<Record<string, unknown>> = [];
  const destination = {
    write(line: string) {
      records.push(JSON.parse(line));
    },
  };
  const { logger, log } = createRoutineLogging(name, destination);
  return { logger, log, records };
}

describe("Dado o logging estruturado das rotinas", () => {
  it("Deve emitir JSON com level info e o nome quando log é chamado", () => {
    // Arrange
    const { logger, records } = captureLogging("ideate");

    // Act
    logger.log("começou");

    // Assert: pino info level is 30.
    expect(records).toHaveLength(1);
    expect(records[0]).toMatchObject({
      level: 30,
      msg: "começou",
      name: "ideate",
    });
  });

  it("Deve serializar o erro sob `err` quando error recebe um Error", () => {
    // Arrange
    const { logger, records } = captureLogging();

    // Act
    logger.error("item falhou", new Error("boom"));

    // Assert: pino error level is 50; stdSerializers.err yields type/message.
    expect(records[0]).toMatchObject({ level: 50, msg: "item falhou" });
    expect(records[0].err).toMatchObject({ type: "Error", message: "boom" });
  });

  it("Deve anexar o extra sob `detail` quando recebe um valor não-Error", () => {
    // Arrange
    const { logger, records } = captureLogging();

    // Act
    logger.warn("orçamento", { remaining: 0 });

    // Assert: pino warn level is 40.
    expect(records[0]).toMatchObject({
      level: 40,
      msg: "orçamento",
      detail: { remaining: 0 },
    });
  });

  it("Deve registrar o summary estruturado quando o pino é usado direto", () => {
    // Arrange
    const { log, records } = captureLogging("enrich");

    // Act
    log.info({ summary: { created: 2, failed: 0 } }, "run complete");

    // Assert
    expect(records[0]).toMatchObject({
      msg: "run complete",
      summary: { created: 2, failed: 0 },
    });
  });

  it("Deve coagir a mensagem para string quando o primeiro argumento não é string", () => {
    // Arrange
    const { logger, records } = captureLogging();

    // Act
    logger.log(123);

    // Assert
    expect(records[0]).toMatchObject({ level: 30, msg: "123" });
  });

  it("Deve usar a saída padrão do pino quando nenhum destino é injetado", () => {
    // Arrange / Act: no destination → production stdout stream.
    const logging = createRoutineLogging("ingest");

    // Assert: the pair is wired without throwing.
    expect(typeof logging.logger.log).toBe("function");
    expect(typeof logging.log.info).toBe("function");
  });
});
