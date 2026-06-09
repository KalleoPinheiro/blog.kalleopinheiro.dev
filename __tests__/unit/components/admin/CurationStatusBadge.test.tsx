import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { CurationStatusBadge } from "@/components/admin/CurationStatusBadge";

describe("Dado o CurationStatusBadge", () => {
  it("Deve exibir o rótulo em português para status de proposta", () => {
    render(<CurationStatusBadge status="pending" />);
    expect(screen.getByText("pendente")).toBeInTheDocument();
  });

  it("Deve exibir o rótulo para revision_requested", () => {
    render(<CurationStatusBadge status="revision_requested" />);
    expect(screen.getByText("revisão pedida")).toBeInTheDocument();
  });

  it("Deve exibir o rótulo para status de rascunho (edit_requested)", () => {
    render(<CurationStatusBadge status="edit_requested" />);
    expect(screen.getByText("edição pedida")).toBeInTheDocument();
  });

  it("Deve exibir o rótulo para published", () => {
    render(<CurationStatusBadge status="published" />);
    expect(screen.getByText("publicado")).toBeInTheDocument();
  });
});
