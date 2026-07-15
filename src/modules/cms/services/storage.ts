import { mkdir, unlink, writeFile } from "node:fs/promises";
import path from "node:path";

/**
 * File storage port for upload collections. The disk adapter writes under
 * `public/<dir>` (served statically by Next) for local dev; the Supabase
 * adapter is the production backend. Selected by `getFileStorage()` from env
 * (no in-memory fallback — the CMS runs on Postgres + real storage end to
 * end, docs/cms.md §storage).
 */
export interface FileStorage {
  save(dir: string, filename: string, buffer: Uint8Array): Promise<void>;
  remove(dir: string, filename: string): Promise<void>;
  /** The public URL a stored file is served from. */
  publicUrl(dir: string, filename: string): string;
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

  publicUrl(dir: string, filename: string): string {
    return `/${dir}/${filename}`;
  }
}

export interface SupabaseFileStorageOptions {
  /** Project URL, e.g. `https://xyzcompany.supabase.co`. */
  readonly baseUrl: string;
  /** `service_role` key — server-side only, bypasses storage RLS policies. */
  readonly serviceRoleKey: string;
  readonly bucket: string;
}

/**
 * Supabase Storage adapter (production): plain `fetch` against the Storage
 * REST API — no client SDK dependency, matching the rest of the module's
 * "no new dependency" persistence style (see `getDb()` for the equivalent
 * decision on the DB side).
 */
export class SupabaseFileStorage implements FileStorage {
  constructor(private readonly options: SupabaseFileStorageOptions) {}

  private objectUrl(dir: string, filename: string): string {
    const { baseUrl, bucket } = this.options;
    return `${baseUrl}/storage/v1/object/${bucket}/${dir}/${filename}`;
  }

  async save(dir: string, filename: string, buffer: Uint8Array): Promise<void> {
    const response = await fetch(this.objectUrl(dir, filename), {
      method: "POST",
      headers: {
        Authorization: `Bearer ${this.options.serviceRoleKey}`,
        "x-upsert": "true",
        "content-type": "application/octet-stream",
      },
      // `.slice()` re-anchors the view on a fresh ArrayBuffer — the DOM
      // BodyInit type rejects views over ArrayBufferLike (SharedArrayBuffer).
      body: buffer.slice().buffer,
    });
    if (!response.ok) {
      const body = await response.text();
      throw new Error(
        `Falha ao gravar no Supabase Storage (${response.status}): ${body}`,
      );
    }
  }

  async remove(dir: string, filename: string): Promise<void> {
    const response = await fetch(this.objectUrl(dir, filename), {
      method: "DELETE",
      headers: { Authorization: `Bearer ${this.options.serviceRoleKey}` },
    });
    // 404 is tolerated: `delete` is idempotent (mirrors DiskFileStorage#remove
    // swallowing ENOENT) — a file already gone is not a failure.
    if (!response.ok && response.status !== 404) {
      const body = await response.text();
      throw new Error(
        `Falha ao remover do Supabase Storage (${response.status}): ${body}`,
      );
    }
  }

  publicUrl(dir: string, filename: string): string {
    const { baseUrl, bucket } = this.options;
    return `${baseUrl}/storage/v1/object/public/${bucket}/${dir}/${filename}`;
  }
}

const STORAGE_KEY = Symbol.for("blog.cmsFileStorage");

type GlobalWithStorage = typeof globalThis & {
  [STORAGE_KEY]?: FileStorage;
};

/**
 * Storage for the active mode: Supabase when its three env vars are set,
 * Disk otherwise (local dev). No in-memory fallback — tests inject a
 * `DiskFileStorage` pointed at a temp dir, or exercise `SupabaseFileStorage`
 * directly with `fetch` mocked.
 */
export function getFileStorage(): FileStorage {
  const globalScope = globalThis as GlobalWithStorage;
  if (!globalScope[STORAGE_KEY]) {
    const baseUrl = process.env.SUPABASE_URL;
    const serviceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
    const bucket = process.env.CMS_STORAGE_BUCKET;
    globalScope[STORAGE_KEY] =
      baseUrl && serviceRoleKey && bucket
        ? new SupabaseFileStorage({ baseUrl, serviceRoleKey, bucket })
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
