import { postCard, postCardClasses } from "@still-void/ui/react";
import Link from "next/link";
import type { Post } from "@/lib/posts";
import { CategoryPill } from "./CategoryPill";

interface PostCardProps {
  post: Post;
}

/**
 * Espelha o `PostCard` do design system, mas com `next/link` no título.
 *
 * O componente React da lib renderiza `<a href>` puro e não expõe `as`/
 * `asChild` — usá-lo direto custaria prefetch e navegação client-side
 * justamente na listagem de posts. Então consumimos as *recipes* (as mesmas
 * classes, zero CSS duplicado) e mantemos o roteamento do Next.
 */
export function PostCard({ post }: PostCardProps) {
  return (
    <article className={postCard()}>
      <div className={postCardClasses.meta}>
        <CategoryPill category={post.category} />
        <span>{post.date}</span>
        <span>{post.readMin} min</span>
      </div>
      <h3 className={postCardClasses.title}>
        <Link href={`/posts/${post.slug}`}>{post.title}</Link>
      </h3>
      <p className={postCardClasses.excerpt}>{post.excerpt}</p>
    </article>
  );
}
