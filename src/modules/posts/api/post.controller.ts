import type { PostRepository } from "../data/post.repository";
import type {
  CreatePostInput,
  ListPostsQuery,
  Post,
  UpdatePostInput,
} from "../domain/post.types";

function matchesCategory(
  post: Post,
  category: ListPostsQuery["category"],
): boolean {
  return category === undefined || post.category === category;
}

function matchesTag(post: Post, tag: ListPostsQuery["tag"]): boolean {
  return tag === undefined || post.tags.includes(tag);
}

function matchesSearch(post: Post, q: ListPostsQuery["q"]): boolean {
  if (q === undefined) {
    return true;
  }
  const needle = q.toLowerCase();
  return (
    post.title.toLowerCase().includes(needle) ||
    post.excerpt.toLowerCase().includes(needle)
  );
}

function paginate(posts: Post[], query: ListPostsQuery): Post[] {
  const start = query.offset ?? 0;
  const end = query.limit === undefined ? undefined : start + query.limit;
  return posts.slice(start, end);
}

/** Returns posts filtered by the supplied query and paginated. */
export async function listPosts(
  repository: PostRepository,
  query: ListPostsQuery,
): Promise<Post[]> {
  const all = await repository.findAll();
  const filtered = all.filter(
    (post) =>
      matchesCategory(post, query.category) &&
      matchesTag(post, query.tag) &&
      matchesSearch(post, query.q),
  );
  return paginate(filtered, query);
}

export async function getPost(
  repository: PostRepository,
  id: string,
): Promise<Post | undefined> {
  return repository.findById(id);
}

export async function getPostBySlug(
  repository: PostRepository,
  slug: string,
): Promise<Post | undefined> {
  return repository.findBySlug(slug);
}

export async function createPost(
  repository: PostRepository,
  input: CreatePostInput,
): Promise<Post> {
  return repository.create(input);
}

export async function updatePost(
  repository: PostRepository,
  id: string,
  patch: UpdatePostInput,
): Promise<Post | undefined> {
  return repository.update(id, patch);
}

export async function removePost(
  repository: PostRepository,
  id: string,
): Promise<boolean> {
  return repository.remove(id);
}
