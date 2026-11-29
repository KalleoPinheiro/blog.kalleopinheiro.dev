import { ImageResponse } from "next/og";
import { site } from "@/lib/site";

export const runtime = "nodejs";
export const alt = site.description;
export const size = { width: 1200, height: 630 };
export const contentType = "image/png";

export default function OpenGraphImage() {
  return new ImageResponse(
    <div
      style={{
        width: "100%",
        height: "100%",
        display: "flex",
        flexDirection: "column",
        justifyContent: "space-between",
        background: "#0A0A0C",
        color: "#EDEDF0",
        padding: "72px",
      }}
    >
      <div
        style={{
          display: "flex",
          fontSize: 22,
          letterSpacing: 4,
          color: "#8B8B96",
        }}
      >
        {site.name.toUpperCase()}
      </div>
      <div
        style={{
          display: "flex",
          fontSize: 64,
          fontWeight: 650,
          lineHeight: 1.12,
          letterSpacing: -1,
        }}
      >
        Notas sobre engenharia, IA e os atalhos que quase funcionam.
      </div>
      <div style={{ display: "flex", fontSize: 24, color: "#8B8B96" }}>
        {site.author} · {site.location}
      </div>
    </div>,
    { ...size },
  );
}
