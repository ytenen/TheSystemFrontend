/** Compare objective values, never object insertion order. */
export function sameDailyTargets(
    before: Record<string, number>,
    after: Record<string, number>
): boolean {
    const names = Object.keys(before);
    return names.length === Object.keys(after).length &&
        names.every(name => Object.hasOwn(after, name) && before[name] === after[name]);
}

export type DailyEditWarning =
    | "settings.warningClaimed"
    | "settings.warningReset"
    | null;

/** Warnings are only shown if targets really change. */
export function dailyEditWarning(
    before: Record<string, number>,
    after: Record<string, number>,
    rewardClaimed: boolean
): DailyEditWarning {
    if (sameDailyTargets(before, after)) return null;
    return rewardClaimed ? "settings.warningClaimed" : "settings.warningReset";
}
