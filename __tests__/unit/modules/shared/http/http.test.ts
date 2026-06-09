import { describe, expect, it } from "vitest";
import { z } from "zod";
import {
  formatZodError,
  jsonError,
  jsonOk,
  readJsonBody,
  zodErrorResponse,
} from "@/modules/shared/http/http";

describe("Dado o jsonOk", () => {
  it("Deve serializar dados com envelope de sucesso e status padrão", async () => {
    // Act
    const response = jsonOk({ value: 1 });
    const body = await response.json();

    // Assert
    expect(response.status).toBe(200);
    expect(body).toEqual({ success: true, data: { value: 1 } });
  });

  it("Deve respeitar um status customizado", () => {
    // Act & Assert
    expect(jsonOk({}, 201).status).toBe(201);
  });
});

describe("Dado o jsonError", () => {
  it("Deve serializar uma mensagem de erro sem issues", async () => {
    // Act
    const response = jsonError("Boom", 500);
    const body = await response.json();

    // Assert
    expect(response.status).toBe(500);
    expect(body).toEqual({ success: false, error: { message: "Boom" } });
  });

  it("Deve incluir issues quando fornecidas", async () => {
    // Act
    const response = jsonError("Bad", 400, [
      { path: "title", message: "required" },
    ]);
    const body = await response.json();

    // Assert
    expect(body.error.issues).toHaveLength(1);
  });
});

describe("Dado o formatZodError", () => {
  it("Deve mapear issues do zod para o formato do módulo", () => {
    // Arrange
    const error = z.object({ title: z.string() }).safeParse({})
      .error as z.ZodError;

    // Act
    const formatted = formatZodError(error);

    // Assert
    expect(formatted.message).toBe("Validation failed");
    expect(formatted.issues?.[0]?.path).toBe("title");
  });
});

describe("Dado o zodErrorResponse", () => {
  it("Deve responder com status 400", () => {
    // Arrange
    const error = z.string().safeParse(123).error as z.ZodError;

    // Act & Assert
    expect(zodErrorResponse(error).status).toBe(400);
  });
});

describe("Dado o readJsonBody", () => {
  it("Deve retornar ok com o valor quando o corpo é JSON válido", async () => {
    // Arrange
    const request = new Request("http://localhost", {
      method: "POST",
      body: JSON.stringify({ a: 1 }),
    });

    // Act
    const result = await readJsonBody(request);

    // Assert
    expect(result).toEqual({ ok: true, value: { a: 1 } });
  });

  it("Deve sinalizar falha quando o corpo é malformado", async () => {
    // Arrange
    const request = new Request("http://localhost", {
      method: "POST",
      body: "{not json",
    });

    // Act
    const result = await readJsonBody(request);

    // Assert
    expect(result.ok).toBe(false);
  });
});
