import { PostForm } from "@/components/admin/PostForm";

export default function NewPostPage() {
  return (
    <section>
      <h1
        className="font-display font-semibold text-[22px] mb-6"
        style={{ color: "var(--text)" }}
      >
        Novo post
      </h1>
      <PostForm />
    </section>
  );
}
