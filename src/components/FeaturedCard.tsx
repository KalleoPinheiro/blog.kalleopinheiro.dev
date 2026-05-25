import Link from "next/link";
import type { Post } from "@/lib/posts";
import { CategoryPill } from "./CategoryPill";

interface FeaturedCardProps {
  post: Post;
}

export function FeaturedCard({ post }: FeaturedCardProps) {
  return (
    <Link
      href={`/posts/${post.slug}`}
      className="block gradient-border card-hover rounded-xl overflow-hidden group"
      style={{ background: "var(--surface)" }}
    >
      <div className="grid md:grid-cols-[1.1fr_1fr] gap-0">
        <div
          className="relative overflow-hidden"
          style={{ minHeight: 340, background: "var(--bg-elev)" }}
        >
          <svg
            className="absolute inset-0 w-full h-full"
            viewBox="0 0 600 400"
            preserveAspectRatio="xMidYMid slice"
            aria-hidden="true"
          >
            <defs>
              <linearGradient id="featured-g1" x1="0" y1="0" x2="1" y2="1">
                <stop
                  offset="0%"
                  stopColor="var(--accent-cyan)"
                  stopOpacity="0.18"
                />
                <stop
                  offset="100%"
                  stopColor="var(--accent-violet)"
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
                <circle
                  cx="1"
                  cy="1"
                  r="1"
                  fill="var(--text-3)"
                  opacity="0.18"
                />
              </pattern>
            </defs>
            <rect width="600" height="400" fill="url(#featured-g1)" />
            <rect width="600" height="400" fill="url(#featured-dots)" />
            <line
              x1="300"
              y1="40"
              x2="300"
              y2="360"
              stroke="var(--border-strong)"
              strokeDasharray="4 6"
            />
            <rect
              x="60"
              y="120"
              width="160"
              height="60"
              rx="8"
              fill="var(--surface-2)"
              stroke="var(--border-strong)"
            />
            <rect
              x="380"
              y="120"
              width="160"
              height="60"
              rx="8"
              fill="var(--surface-2)"
              stroke="var(--border-strong)"
            />
            <rect
              x="60"
              y="220"
              width="160"
              height="60"
              rx="8"
              fill="var(--surface-2)"
              stroke="var(--border-strong)"
            />
            <rect
              x="380"
              y="220"
              width="160"
              height="60"
              rx="8"
              fill="var(--surface-2)"
              stroke="var(--border-strong)"
            />
            <text
              x="140"
              y="155"
              textAnchor="middle"
              fill="var(--text-2)"
              fontSize="12"
              fontFamily="var(--font-mono)"
            >
              server
            </text>
            <text
              x="460"
              y="155"
              textAnchor="middle"
              fill="var(--text-2)"
              fontSize="12"
              fontFamily="var(--font-mono)"
            >
              client
            </text>
            <text
              x="140"
              y="255"
              textAnchor="middle"
              fill="var(--text-3)"
              fontSize="11"
              fontFamily="var(--font-mono)"
            >
              db / fs
            </text>
            <text
              x="460"
              y="255"
              textAnchor="middle"
              fill="var(--text-3)"
              fontSize="11"
              fontFamily="var(--font-mono)"
            >
              window
            </text>
            <path
              d="M220 150 Q300 100 380 150"
              stroke="var(--accent-cyan)"
              strokeWidth="1.5"
              fill="none"
              opacity="0.6"
            />
            <circle cx="300" cy="124" r="3" fill="var(--accent-cyan)" />
          </svg>
          <div className="absolute top-4 left-4">
            <span
              className="px-2 py-1 rounded-md text-[10px] font-mono uppercase tracking-wider"
              style={{
                background: "var(--bg)",
                color: "var(--text)",
                border: "1px solid var(--border-strong)",
              }}
            >
              ★ Em destaque
            </span>
          </div>
        </div>
        <div className="p-7 md:p-9 flex flex-col justify-between">
          <div>
            <CategoryPill category={post.category} />
            <h2
              className="font-display font-semibold text-[26px] md:text-[30px] leading-[1.15] mt-3"
              style={{ color: "var(--text)", textWrap: "balance" }}
            >
              {post.title}
            </h2>
            <p
              className="mt-4 text-[15px] leading-relaxed"
              style={{ color: "var(--text-2)" }}
            >
              {post.excerpt}
            </p>
          </div>
          <div
            className="mt-8 flex items-center gap-3 font-mono text-[11.5px]"
            style={{ color: "var(--text-3)" }}
          >
            <span>{post.date}</span>
            <span>·</span>
            <span>{post.readMin} min</span>
            <span
              className="ml-auto inline-flex items-center gap-1 group-hover:translate-x-0.5 transition-transform"
              style={{ color: "var(--accent)" }}
            >
              Ler artigo
              <svg
                width="13"
                height="13"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="2"
                aria-hidden="true"
              >
                <path d="M5 12h14M13 5l7 7-7 7" />
              </svg>
            </span>
          </div>
        </div>
      </div>
    </Link>
  );
}
