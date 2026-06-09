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

  it("Deve exibir o rótulo para approved", () => {
    render(<CurationStatusBadge status="approved" />);
    expect(screen.getByText("aprovado")).toBeInTheDocument();
  });

  it("Deve exibir o rótulo para rejected", () => {
    render(<CurationStatusBadge status="rejected" />);
    expect(screen.getByText("rejeitado")).toBeInTheDocument();
  });

  it("Deve exibir o rótulo para drafted", () => {
    render(<CurationStatusBadge status="drafted" />);
    expect(screen.getByText("rascunhado")).toBeInTheDocument();
  });
});
