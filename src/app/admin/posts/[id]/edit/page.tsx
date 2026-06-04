import { notFound } from "next/navigation";
import { PostForm } from "@/components/admin/PostForm";
import { getPost } from "@/modules/posts/api/post.controller";
import { getPostRepository } from "@/modules/posts/data/post.repository";

export const dynamic = "force-dynamic";

export default async function EditPostPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  const post = await getPost(getPostRepository(), id);
  if (!post) {
    notFound();
  }

  return (
    <section>
      <h1
        className="font-display font-semibold text-[22px] mb-6"
        style={{ color: "var(--text)" }}
      >
        Editar post
      </h1>
      <PostForm postId={post.id} initial={post} />
    </section>
  );
}
