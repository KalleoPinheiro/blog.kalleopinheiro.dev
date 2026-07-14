import { mkdir, unlink, writeFile } from "node:fs/promises";
import path from "node:path";

/**
 * File storage port for upload collections. The disk adapter writes under
 * `public/<dir>` (served statically by Next); the in-memory adapter backs unit
 * tests. Selected by the same explicit test-mode rule as the DB adapters.
 */
export interface FileStorage {
  save(dir: string, filename: string, buffer: Uint8Array): Promise<void>;
  remove(dir: string, filename: string): Promise<void>;
}

/** In-memory adapter (test mode), keyed by "dir/filename". */
export class InMemoryFileStorage implements FileStorage {
  readonly files = new Map<string, Uint8Array>();

  async save(dir: string, filename: string, buffer: Uint8Array): Promise<void> {
    this.files.set(`${dir}/${filename}`, buffer);
  }

  async remove(dir: string, filename: string): Promise<void> {
    this.files.delete(`${dir}/${filename}`);
  }
}

/** Disk adapter: writes under `public/` so uploads are served statically. */
export class DiskFileStorage implements FileStorage {
  constructor(
    private readonly root: string = path.join(process.cwd(), "public"),
  ) {}

  private resolve(dir: string, filename: string): string {
    const target = path.join(this.root, dir, filename);
    const normalizedRoot = path.resolve(this.root);
    if (!path.resolve(target).startsWith(normalizedRoot + path.sep)) {
      throw new Error("Caminho de upload fora do diretório público");
    }
    return target;
  }

  async save(dir: string, filename: string, buffer: Uint8Array): Promise<void> {
    const target = this.resolve(dir, filename);
    await mkdir(path.dirname(target), { recursive: true });
    await writeFile(target, buffer);
  }

  async remove(dir: string, filename: string): Promise<void> {
    try {
      await unlink(this.resolve(dir, filename));
    } catch (error) {
      if ((error as NodeJS.ErrnoException).code !== "ENOENT") {
        throw error;
      }
    }
  }
}

const STORAGE_KEY = Symbol.for("blog.cmsFileStorage");

type GlobalWithStorage = typeof globalThis & {
  [STORAGE_KEY]?: FileStorage;
};

/** Storage for the active mode (in-memory only in explicit test mode). */
export function getFileStorage(): FileStorage {
  const globalScope = globalThis as GlobalWithStorage;
  if (!globalScope[STORAGE_KEY]) {
    const testMode =
      process.env.NODE_ENV === "test" || process.env.USE_IN_MEMORY === "true";
    globalScope[STORAGE_KEY] = testMode
      ? new InMemoryFileStorage()
      : new DiskFileStorage();
  }
  return globalScope[STORAGE_KEY];
}

/** Normalizes a client filename to a safe basename (no traversal, no spaces). */
export function sanitizeFilename(filename: string): string {
  const base = path.basename(filename).trim();
  const cleaned = base
    .replaceAll(/\s+/g, "-")
    .replaceAll(/[^a-zA-Z0-9._-]/g, "")
    .replaceAll(/^\.+/g, "");
  return cleaned === "" ? "arquivo" : cleaned;
}

/** Appends a short random suffix before the extension (collision handling). */
export function dedupeFilename(filename: string): string {
  const suffix = crypto.randomUUID().slice(0, 8);
  const ext = path.extname(filename);
  const stem = filename.slice(0, filename.length - ext.length);
  return `${stem}-${suffix}${ext}`;
}
