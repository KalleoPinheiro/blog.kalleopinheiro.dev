"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { readSession } from "@/modules/auth/services/session";
import {
  approveDraft,
  approveProposal,
  rejectProposal,
  requestDraftEdit,
  requestProposalRevision,
  type TransitionResult,
} from "../api/curation.controller";
import { getDraftRepository } from "../data/draft.repository";
import { getProposalRepository } from "../data/proposal.repository";

export type AdminActionResult =
  | { success: true }
  | { success: false; error: string };

const UNAUTHORIZED: AdminActionResult = {
  success: false,
  error: "Não autorizado",
};

/** Review notes must be non-empty (revision/edit requests carry a reason). */
const notesSchema = z.string().trim().min(1);

async function isAdmin(): Promise<boolean> {
  const session = await readSession();
  return session?.role === "admin";
}

/** Maps a controller TransitionResult to an action result, revalidating on success. */
function toActionResult(result: TransitionResult<unknown>): AdminActionResult {
  if (!result.ok) {
    return {
      success: false,
      error: "Conflito: o item não está no estado esperado",
    };
  }
  revalidatePath("/admin/curation");
  return { success: true };
}

export async function approveProposalAction(
  id: string,
): Promise<AdminActionResult> {
  if (!(await isAdmin())) {
    return UNAUTHORIZED;
  }
  return toActionResult(await approveProposal(getProposalRepository(), id));
}

export async function rejectProposalAction(
  id: string,
): Promise<AdminActionResult> {
  if (!(await isAdmin())) {
    return UNAUTHORIZED;
  }
  return toActionResult(await rejectProposal(getProposalRepository(), id));
}

export async function requestProposalRevisionAction(
  id: string,
  notes: unknown,
): Promise<AdminActionResult> {
  if (!(await isAdmin())) {
    return UNAUTHORIZED;
  }
  const parsed = notesSchema.safeParse(notes);
  if (!parsed.success) {
    return { success: false, error: "Informe as notas da revisão" };
  }
  return toActionResult(
    await requestProposalRevision(getProposalRepository(), id, parsed.data),
  );
}

export async function approveDraftAction(
  id: string,
): Promise<AdminActionResult> {
  if (!(await isAdmin())) {
    return UNAUTHORIZED;
  }
  return toActionResult(await approveDraft(getDraftRepository(), id));
}

export async function requestDraftEditAction(
  id: string,
  notes: unknown,
): Promise<AdminActionResult> {
  if (!(await isAdmin())) {
    return UNAUTHORIZED;
  }
  const parsed = notesSchema.safeParse(notes);
  if (!parsed.success) {
    return { success: false, error: "Informe as notas da edição" };
  }
  return toActionResult(
    await requestDraftEdit(getDraftRepository(), id, parsed.data),
  );
}
