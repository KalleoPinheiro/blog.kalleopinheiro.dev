import { ImageResponse } from "next/og";
import { getPost, getVisiblePosts } from "@/lib/content/load";
import { POST_OG_ID } from "@/lib/content/seo";
import { CATEGORIES } from "@/lib/posts";
import { site } from "@/lib/site";

export const dynamic = "force-static";
export const size = { width: 1200, height: 630 };
export const contentType = "image/png";

export function generateStaticParams(): { slug: string }[] {
  return getVisiblePosts().map((post) => ({ slug: post.slug }));
}

export function generateImageMetadata({
  params,
}: {
  params: { slug: string };
}) {
  const post = getPost(params.slug);
  return [
    {
      id: POST_OG_ID,
      alt: post?.title ?? site.name,
      size,
      contentType,
    },
  ];
}

interface ImageProps {
  params: Promise<{ slug: string }>;
  id: Promise<string>;
}

export default async function PostOpenGraphImage({ params }: ImageProps) {
  const { slug } = await params;
  const post = getPost(slug);
  const title = post?.title ?? site.name;
  const category = post ? CATEGORIES[post.category].label : "";
  const meta = post ? `${post.dateLabel} · ${post.readMin} min` : site.name;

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
      <div style={{ display: "flex", flexDirection: "column" }}>
        <div
          style={{
            display: "flex",
            fontSize: 24,
            color: "#7dcec8",
            marginBottom: 20,
          }}
        >
          {category}
        </div>
        <div
          style={{
            display: "flex",
            fontSize: 60,
            fontWeight: 650,
            lineHeight: 1.12,
            letterSpacing: -1,
          }}
        >
          {title}
        </div>
      </div>
      <div style={{ display: "flex", fontSize: 24, color: "#8B8B96" }}>
        {meta}
      </div>
    </div>,
    { ...size },
  );
}
