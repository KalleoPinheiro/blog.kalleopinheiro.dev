import {
  featuredPostCard,
  featuredPostCardClasses,
  postCardClasses,
} from "@still-void/ui/react";
import Link from "next/link";
import type { Post } from "@/lib/posts";
import { CategoryPill } from "./CategoryPill";

interface FeaturedCardProps {
  post: Post;
}

/** Arte decorativa do card em destaque — não faz parte do design system. */
function FeaturedVisual() {
  return (
    <svg
      className="w-full h-full"
      viewBox="0 0 600 400"
      preserveAspectRatio="xMidYMid slice"
      aria-hidden="true"
    >
      <defs>
        <linearGradient id="featured-g1" x1="0" y1="0" x2="1" y2="1">
          <stop
            offset="0%"
            stopColor="var(--sv-accent-cyan)"
            stopOpacity="0.18"
          />
          <stop
            offset="100%"
            stopColor="var(--sv-accent-violet)"
            stopOpacity="0.06"
          />
        </linearGradient>
        <pattern
          id="featured-dots"
          x="0"
          y="0"
          width="22"
          height="22"
          patternUnits="userSpaceOnUse"
        >
          <circle cx="1" cy="1" r="1" fill="var(--sv-text-3)" opacity="0.18" />
        </pattern>
      </defs>
      <rect width="600" height="400" fill="url(#featured-g1)" />
      <rect width="600" height="400" fill="url(#featured-dots)" />
      <line
        x1="300"
        y1="40"
        x2="300"
        y2="360"
        stroke="var(--sv-border-strong)"
        strokeDasharray="4 6"
      />
      {[
        { x: 60, y: 120 },
        { x: 380, y: 120 },
        { x: 60, y: 220 },
        { x: 380, y: 220 },
      ].map((box) => (
        <rect
          key={`${box.x}-${box.y}`}
          x={box.x}
          y={box.y}
          width="160"
          height="60"
          rx="8"
          fill="var(--sv-surface-2)"
          stroke="var(--sv-border-strong)"
        />
      ))}
      <text
        x="140"
        y="155"
        textAnchor="middle"
        fill="var(--sv-text-2)"
        fontSize="12"
        fontFamily="var(--sv-font-mono)"
      >
        server
      </text>
      <text
        x="460"
        y="155"
        textAnchor="middle"
        fill="var(--sv-text-2)"
        fontSize="12"
        fontFamily="var(--sv-font-mono)"
      >
        client
      </text>
      <text
        x="140"
        y="255"
        textAnchor="middle"
        fill="var(--sv-text-3)"
        fontSize="11"
        fontFamily="var(--sv-font-mono)"
      >
        db / fs
      </text>
      <text
        x="460"
        y="255"
        textAnchor="middle"
        fill="var(--sv-text-3)"
        fontSize="11"
        fontFamily="var(--sv-font-mono)"
      >
        window
      </text>
      <path
        d="M220 150 Q300 100 380 150"
        stroke="var(--sv-accent-cyan)"
        strokeWidth="1.5"
        fill="none"
        opacity="0.6"
      />
      <circle cx="300" cy="124" r="3" fill="var(--sv-accent-cyan)" />
    </svg>
  );
}

/**
 * Recipes do `FeaturedPostCard` do design system + `next/link` no título (o
 * componente da lib renderiza `<a>` puro). A arte vai no slot visual.
 */
export function FeaturedCard({ post }: FeaturedCardProps) {
  return (
    <article className={featuredPostCard()}>
      <div className={featuredPostCardClasses.body}>
        {/* Em fluxo, não absoluto: posicionar contra o card dependeria de
            `.sv-gradient-border` declarar `position: relative`, que é um
            detalhe interno da lib e pode mudar sem aviso. */}
        <span
          className="self-start px-2 py-1 rounded-md text-[10px] font-mono uppercase tracking-wider"
          style={{
            background: "var(--sv-bg)",
            color: "var(--sv-text)",
            border: "1px solid var(--sv-border-strong)",
          }}
        >
          ★ Em destaque
        </span>
        <div className={postCardClasses.meta}>
          <CategoryPill category={post.category} />
          <span>{post.date}</span>
          <span>{post.readMin} min</span>
        </div>
        <h2 className={featuredPostCardClasses.title}>
          <Link href={`/posts/${post.slug}`}>{post.title}</Link>
        </h2>
        <p className={postCardClasses.excerpt}>{post.excerpt}</p>
      </div>
      <div className={featuredPostCardClasses.visual}>
        <FeaturedVisual />
      </div>
    </article>
  );
}
