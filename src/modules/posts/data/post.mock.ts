import { faker } from "@faker-js/faker";
import { categoryKeySchema } from "../domain/post.schema";
import type { Post } from "../domain/post.types";

const CATEGORY_KEYS = categoryKeySchema.options;

/**
 * Builds a single, schema-valid mock Post. Any field can be overridden to
 * craft deterministic fixtures in tests.
 */
export function createMockPost(overrides: Partial<Post> = {}): Post {
  const createdAt = faker.date.past();
  const updatedAt = faker.date.between({ from: createdAt, to: new Date() });

  return {
    id: faker.string.uuid(),
    slug: faker.lorem.slug(faker.number.int({ min: 2, max: 5 })),
    category: faker.helpers.arrayElement(CATEGORY_KEYS),
    title: faker.lorem.sentence({ min: 4, max: 9 }),
    excerpt: faker.lorem.paragraph(),
    date: createdAt.toLocaleDateString("pt-BR"),
    readMin: faker.number.int({ min: 3, max: 20 }),
    author: faker.person.fullName(),
    featured: faker.datatype.boolean(),
    tags: faker.helpers.arrayElements(
      ["React", "Next.js", "TypeScript", "LLM", "RAG", "CSS", "Backend"],
      { min: 1, max: 3 },
    ),
    linkedinCrossPostedAt: null,
    createdAt: createdAt.toISOString(),
    updatedAt: updatedAt.toISOString(),
    ...overrides,
  };
}

/**
 * Generates a deterministic list of mock Posts. Seeding keeps repository
 * contents stable across module reloads within a single process.
 */
export function seedPosts(count: number, seed = 42): Post[] {
  faker.seed(seed);
  const posts = Array.from({ length: count }, () => createMockPost());
  faker.seed();
  return posts;
}
