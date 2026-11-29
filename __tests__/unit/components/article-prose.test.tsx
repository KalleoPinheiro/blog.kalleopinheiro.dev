import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { H2, InlineCode, Lead, P } from "@/components/article-prose";

describe("Dado a prosa do artigo", () => {
  it("Deve ancorar o H2 e manter o link permanente", () => {
    render(<H2 id="sec-intro">Por que outro post</H2>);

    expect(screen.getByRole("heading", { level: 2 })).toHaveAttribute(
      "id",
      "sec-intro",
    );
    expect(
      screen.getByRole("link", { name: "Link permanente para esta seção" }),
    ).toHaveAttribute("href", "#sec-intro");
  });

  it("Deve renderizar parágrafo, lead e código inline", () => {
    render(
      <>
        <P>um parágrafo</P>
        <Lead>um lead</Lead>
        <InlineCode>cache()</InlineCode>
      </>,
    );

    expect(screen.getByText("um parágrafo").tagName).toBe("P");
    expect(screen.getByText("um lead")).toBeInTheDocument();
    expect(screen.getByText("cache()").tagName).toBe("CODE");
  });
});
