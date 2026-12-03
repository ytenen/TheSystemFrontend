import { apiClient } from "./apiClient";
import { getGameTimeZone } from "./gameTimeZone";

import type {
    Quest,
    ProgressRequest,
    ProgressResponse,
    UpdateDailySettingsRequest,
} from "../types/quest";

/** Only Daily requests carry the game zone; auth/player requests stay unchanged. */
function dailyRequestConfig() {
    const zone = getGameTimeZone();
    return zone ? { headers: { "X-Game-Time-Zone": zone } } : {};
}

export const questApi = {
    async getDailyQuest(): Promise<Quest> {
        const response = await apiClient.get<Quest>(
            "/api/quests/daily",
            dailyRequestConfig()
        );
        return response.data;
    },

    async updateDailyProgress(data: ProgressRequest): Promise<ProgressResponse> {
        const response = await apiClient.post<ProgressResponse>(
            "/api/quests/daily/progress",
            data,
            dailyRequestConfig()
        );
        return response.data;
    },

    async updateDailySettings(data: UpdateDailySettingsRequest): Promise<void> {
        // Backend returns 204. Do not send NOW/TOMORROW or assume an updated quest body.
        await apiClient.put(
            "/api/quests/daily/settings",
            { targets: data.targets },
            dailyRequestConfig()
        );
    },
};
