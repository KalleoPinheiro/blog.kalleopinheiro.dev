import { z } from "zod";

/** The three scheduled routines that report their run health (Phase F). */
export const routineNameSchema = z.enum(["ingest", "ideate", "enrich"]);
export type RoutineName = z.infer<typeof routineNameSchema>;

/** Outcome a routine reports for a single run. */
export const routineRunStatusSchema = z.enum(["ok", "failed"]);
export type RoutineRunStatus = z.infer<typeof routineRunStatusSchema>;

/** Payload accepted by `POST /api/routines/runs` (run health report). */
export const reportRoutineRunSchema = z.object({
  routine: routineNameSchema,
  status: routineRunStatusSchema,
});
export type ReportRoutineRunInput = z.infer<typeof reportRoutineRunSchema>;
