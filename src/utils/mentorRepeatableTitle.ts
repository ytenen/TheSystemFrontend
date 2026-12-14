import type { MentorId } from "./mentorPreference";

const titleKeys = {
    caesar: "mentor.repeatable.caesar",
    capitano: "mentor.repeatable.capitano",
    cha: "mentor.repeatable.cha",
    toji: "mentor.repeatable.toji",
} as const satisfies Record<MentorId, string>;

/** Cosmetic override for the pushups quest only; other quests retain server copy. */
export function mentorRepeatableTitleKey(action: string, mentor: MentorId | null) {
    return action === "pushups" && mentor ? titleKeys[mentor] : null;
}
