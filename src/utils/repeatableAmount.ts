/** Adjust the draft amount only, never send progress from a stepper click. */
export function stepRepeatableAmount(value: string, delta: -1 | 1): string {
    const parsed = Number(value);
    const current = Number.isFinite(parsed) ? Math.trunc(parsed) : 0;
    return String(Math.min(1000, Math.max(1, current + delta)));
}
