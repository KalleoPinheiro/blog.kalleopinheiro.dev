/**
 * Per-run cost guardrails for the LLM routines (gaps-and-roadmap Phase F).
 * Tracks how many tokens a run has spent and enforces a ceiling, so a daily
 * cron that calls Claude can't run away with cost. Pure and injectable — the
 * orchestrators ({@link runIdeate}/{@link runEnrich}) feed it the usage each
 * model call reports and stop early once it is exhausted.
 */

/** Token usage reported by one model call (mirrors the SDK's `usage`). */
export interface TokenUsage {
  readonly inputTokens: number;
  readonly outputTokens: number;
}

/** A model output paired with the tokens its call consumed. */
export interface Generated<T> {
  readonly value: T;
  readonly usage: TokenUsage;
}

/** Running token tally + ceiling enforcement for one routine run. */
export interface TokenBudget {
  /** Records the usage of one model call. */
  add(usage: TokenUsage): void;
  /** Total tokens (input + output) consumed so far. */
  totalTokens(): number;
  /** True once the ceiling is reached, signalling the caller to stop. */
  isExhausted(): boolean;
  /** Cumulative input/output tokens, for the run summary. */
  usage(): TokenUsage;
}

/** A no-op usage (e.g. when a call reports nothing). */
export const ZERO_USAGE: TokenUsage = { inputTokens: 0, outputTokens: 0 };

/**
 * Creates a per-run token budget. `maxTokens <= 0` means **no ceiling** — the
 * budget still tallies usage but never reports exhaustion. Tokens beyond the
 * ceiling are still recorded (the in-flight call already happened);
 * {@link TokenBudget.isExhausted} only tells the caller to stop before the next.
 */
export function createTokenBudget(maxTokens: number): TokenBudget {
  let inputTokens = 0;
  let outputTokens = 0;

  return {
    add(usage) {
      inputTokens += usage.inputTokens;
      outputTokens += usage.outputTokens;
    },
    totalTokens() {
      return inputTokens + outputTokens;
    },
    isExhausted() {
      return maxTokens > 0 && inputTokens + outputTokens >= maxTokens;
    },
    usage() {
      return { inputTokens, outputTokens };
    },
  };
}
