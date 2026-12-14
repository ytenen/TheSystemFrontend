export type StatXpRewards = Record<string, number>;

export interface QuestRewardGrant {
    questType: string;
    expReward: number;
    statXpRewards: StatXpRewards;
}

export interface Quest {
    id: number;
    title: string;
    description: string;
    targets: Record<string, number>;
    progress: Record<string, number>;
    expReward: number;
    statXpRewards?: StatXpRewards;
    /** Completion of current objectives, independent from today's reward grant. */
    completed: boolean;
    /** Backend ledger state for the current game period. */
    rewardClaimed: boolean;
    rewardAvailable: boolean;
    /** Authoritative game-day date (YYYY-MM-DD) from Backend. */
    periodKey: string;
}

export interface ProgressRequest {
    action: string;
    amount: number;
    /** Reuse unchanged when explicitly retrying an uncertain request. */
    requestId: string;
}

export interface ProgressResponse {
    progress: Record<string, number>;
    completed: boolean;
    hiddenCompleted: boolean;
    message: string;
    /** Sole source for notifications of actually granted rewards. */
    rewardsGranted: QuestRewardGrant[];
}

export interface UpdateDailySettingsRequest {
    targets: Record<string, number>;
}

export interface RepeatableQuest {
    id: number;
    type: "REPEATABLE";
    title: string;
    description: string;
    action: string;
    totalProgress: number;
    rewardThreshold: number;
    progressInCurrentCycle: number;
    remainingToNextReward: number;
    milestonesGranted: number;
    expPerReward: number;
    statXpPerReward: StatXpRewards;
}

export interface RepeatableProgressRequest {
    amount: number;
    /** Reuse unchanged when explicitly retrying an uncertain request. */
    requestId: string;
}

export interface RepeatableMilestoneReward {
    milestone: number;
    expGranted: number;
    statXpGranted: StatXpRewards;
}

export interface RepeatableProgressResponse {
    questId: number;
    totalProgress: number;
    progressInCurrentCycle: number;
    remainingToNextReward: number;
    rewardsGranted: RepeatableMilestoneReward[];
}
