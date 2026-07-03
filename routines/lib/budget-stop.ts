import type { TokenBudget } from "./budget";
import type { RoutineLogger } from "./run-ingest";

/** Injected collaborators for {@link createBudgetStop}. */
export interface BudgetStopDeps {
  readonly budget: Pick<TokenBudget, "isExhausted"> | undefined;
  readonly logger: RoutineLogger;
  /** Runner name used in the log prefix, e.g. `"enrich"` or `"ideate"`. */
  readonly label: string;
  /** Noun for the processed count, e.g. `"proposal(s)"` or `"item(s)"`. */
  readonly unit: string;
  /** Reads the current processed count at the moment of the check. */
  readonly getProcessed: () => number;
}

/** A `shouldStop` predicate plus a way to read whether it ever fired. */
export interface BudgetStop {
  readonly shouldStop: () => boolean;
  /** True once the budget has been observed as exhausted at least once. */
  readonly wasExhausted: () => boolean;
}

/**
 * Builds a `shouldStop` predicate for {@link mapWithConcurrency}, checked by
 * every worker before it pulls the next item (never mid-item). `run-enrich`
 * and `run-ideate` shared this logic almost verbatim (only the label/unit
 * differed) — extracted so the budget-exhaustion bookkeeping and
 * log-once behavior live in one place.
 */
export function createBudgetStop(deps: BudgetStopDeps): BudgetStop {
  let exhausted = false;
  let loggedExhausted = false;

  return {
    shouldStop(): boolean {
      if (!deps.budget?.isExhausted()) {
        return false;
      }
      exhausted = true;
      if (!loggedExhausted) {
        loggedExhausted = true;
        deps.logger.warn(
          `[${deps.label}] token budget exhausted after ${deps.getProcessed()} ${deps.unit}; stopping`,
        );
      }
      return true;
    },
    wasExhausted: () => exhausted,
  };
}
