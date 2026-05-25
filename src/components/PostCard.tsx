import Link from "next/link";
import type { Post } from "@/lib/posts";
import { CategoryPill } from "./CategoryPill";

interface PostCardProps {
  post: Post;
}

export function PostCard({ post }: PostCardProps) {
  return (
    <Link
      href={`/posts/${post.slug}`}
      className="block gradient-border card-hover rounded-xl group p-6"
      style={{ background: "var(--surface)" }}
    >
      <div className="flex items-center justify-between">
        <CategoryPill category={post.category} />
        <span
          className="font-mono text-[11px]"
          style={{ color: "var(--text-3)" }}
        >
          {post.readMin} min
        </span>
      </div>
      <h3
        className="font-display font-semibold mt-3 leading-snug text-[19px]"
        style={{ color: "var(--text)", textWrap: "balance" }}
      >
        {post.title}
      </h3>
      <p
        className="mt-2 leading-relaxed text-[14px]"
        style={{ color: "var(--text-2)" }}
      >
        {post.excerpt}
      </p>
      <div
        className="mt-5 pt-4 flex items-center justify-between font-mono text-[11px]"
        style={{
          color: "var(--text-3)",
          borderTop: "1px dashed var(--border)",
        }}
      >
        <span>{post.date}</span>
        <span className="inline-flex items-center gap-1 group-hover:opacity-100 opacity-60 transition-opacity">
          <span style={{ color: "var(--accent)" }}>→</span>
        </span>
      </div>
    </Link>
  );
}
