/**
 * Process-wide CMS instance over `cmsConfig`. Stored on `globalThis` (like the
 * in-memory database) so route handlers and server components in different
 * module registries share the same object.
 */

import { cmsConfig } from "./cms.config";
import { getCmsDocumentRepository } from "./data/document.repository";
import {
  type CmsAuthService,
  createCmsAuthServiceFromRepository,
} from "./services/auth.service";
import { type Cms, createCms } from "./services/cms";

export interface CmsInstance {
  readonly cms: Cms;
  readonly auth: CmsAuthService;
}

const INSTANCE_KEY = Symbol.for("blog.cmsInstance");

type GlobalWithCms = typeof globalThis & {
  [INSTANCE_KEY]?: CmsInstance;
};

export function getCmsInstance(): CmsInstance {
  const globalScope = globalThis as GlobalWithCms;
  if (!globalScope[INSTANCE_KEY]) {
    const documents = getCmsDocumentRepository();
    const cms = createCms(cmsConfig, { documents });
    const auth = createCmsAuthServiceFromRepository(cms, documents);
    globalScope[INSTANCE_KEY] = { cms, auth };
  }
  return globalScope[INSTANCE_KEY];
}
