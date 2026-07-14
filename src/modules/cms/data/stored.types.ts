/** Storage-layer shapes of the CMS (what the adapters persist and return). */

import type { DocumentStatus } from "../domain/document.types";

/** A raw stored document: envelope + config-driven JSON payload. */
export interface StoredCmsDocument {
  readonly id: string;
  readonly collection: string;
  readonly data: Readonly<Record<string, unknown>>;
  readonly createdAt: string;
  readonly updatedAt: string;
}

/** A stored version snapshot (or draft) of a document. */
export interface StoredCmsVersion {
  readonly id: string;
  readonly collection: string;
  readonly parentId: string;
  readonly data: Readonly<Record<string, unknown>>;
  readonly status: DocumentStatus;
  readonly createdAt: string;
}

/** A stored global (singleton document), keyed by slug. */
export interface StoredCmsGlobal {
  readonly slug: string;
  readonly data: Readonly<Record<string, unknown>>;
  readonly updatedAt: string;
}
