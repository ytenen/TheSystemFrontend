import type { MentorId } from "../../utils/mentorPreference";
import type { TranslationKey } from "../../i18n/i18n";

interface MentorDefinition {
    name: TranslationKey;
    theme: TranslationKey;
    image: string;
}
export function mentorAsset(file: string): string {
    return import.meta.env.BASE_URL + "mentors/" + file;
}
export const MENTORS: Record<MentorId, MentorDefinition> = {
    caesar: { name: "mentor.caesar", theme: "mentor.caesarTheme", image: "caesar.webp" },
    capitano: { name: "mentor.capitano", theme: "mentor.capitanoTheme", image: "capitano.webp" },
    cha: { name: "mentor.cha", theme: "mentor.chaTheme", image: "cha.webp" },
    toji: { name: "mentor.toji", theme: "mentor.tojiTheme", image: "toji.jpg" },
};
