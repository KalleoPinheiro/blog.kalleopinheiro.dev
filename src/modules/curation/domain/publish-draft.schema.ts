import { z } from "zod";

/** Payload accepted by the `POST /api/routines/publish-draft` endpoint. */
export const publishDraftInputSchema = z.object({
  draftId: z.uuid(),
});
