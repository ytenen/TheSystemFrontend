export const MENTOR_IDS = ["caesar", "capitano", "cha", "toji"] as const;
export type MentorId = typeof MENTOR_IDS[number];
export type MentorChoice = MentorId | "none";

export function isMentorId(value: unknown): value is MentorId {
    return MENTOR_IDS.some(id => id === value);
}
export function isMentorChoice(value: unknown): value is MentorChoice {
    return value === "none" || isMentorId(value);
}
function storageKey(playerId: number): string {
    return "theSystem.mentor.v1." + playerId;
}
/** null = not decided; "none" = explicitly retain original dashboard. */
export function readMentorChoice(playerId: number): MentorChoice | null {
    try {
        const value = localStorage.getItem(storageKey(playerId));
        return isMentorChoice(value) ? value : null;
    } catch {
        return null;
    }
}
export function saveMentorChoice(playerId: number, choice: MentorChoice): boolean {
    if (!isMentorChoice(choice)) return false;
    try {
        localStorage.setItem(storageKey(playerId), choice);
        return true;
    } catch {
        return false;
    }
}
