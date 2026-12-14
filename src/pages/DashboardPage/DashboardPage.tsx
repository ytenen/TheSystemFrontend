import { useEffect, useRef, useState } from "react";
import { useI18n, getCurrentLanguage } from "../../i18n/i18n";
import type { TranslationKey } from "../../i18n/i18n";
import { useNavigate } from "react-router-dom";

import { playerApi } from "../../api/playerApi";
import { questApi } from "../../api/questApi";

import type { Player, PlayerStats } from "../../types/player";
import type {
    Quest,
    QuestRewardGrant,
    RepeatableQuest,
    RepeatableMilestoneReward,
} from "../../types/quest";

import { SystemWindow } from "../../components/ui/SystemWindow/SystemWindow";
import { SystemButton } from "../../components/ui/SystemButton/SystemButton";
import { SystemDrawer } from "../../components/ui/SystemDrawer/SystemDrawer";
import { SystemNotification } from "../../components/ui/SystemNotification/SystemNotification";
import { LanguageSwitcher } from "../../components/ui/LanguageSwitcher/LanguageSwitcher";

import { HunterProfile } from "../../components/player/HunterProfile/HunterProfile";
import { DailyQuestCard, knownExercises } from "../../components/quest/DailyQuestCard/DailyQuestCard";
import { DailyQuestSettings } from "../../components/quest/DailyQuestSettings/DailyQuestSettings";
import { RepeatableQuestCard } from "../../components/quest/RepeatableQuestCard/RepeatableQuestCard";
import { RepeatableRewardSummary } from "../../components/quest/RepeatableRewardSummary/RepeatableRewardSummary";
import { QuestRewardSummary } from "../../components/quest/QuestRewardTags/QuestRewardSummary";
import { confirmedStatIncreases, usableRewards } from "../../utils/statExperience";

import { localizedResponse } from "./dashboardLocaleState";
import { sameDailyTargets } from "../../utils/dailyLifecycle";
import {
    newProgressRequest,
    readPendingProgress,
    savePendingProgress,
    clearPendingProgress,
    canRetryPending,
} from "../../utils/dailyProgressRequests";
import type { PendingProgressRequest } from "../../utils/dailyProgressRequests";
import {
    newRepeatableProgressRequest,
    readPendingRepeatableProgress,
    savePendingRepeatableProgress,
    clearPendingRepeatableProgress,
} from "../../utils/repeatableProgressRequests";
import type { PendingRepeatableProgressRequest } from "../../utils/repeatableProgressRequests";

import { MentorPicker } from "../../components/mentor/MentorPicker";
import { MentorScene } from "../../components/mentor/MentorScene";
import { CapitanoBackground } from "../../components/mentor/CapitanoBackground";
import { TojiBackground } from "../../components/mentor/TojiBackground";
import { isMentorId, readMentorChoice, saveMentorChoice } from "../../utils/mentorPreference";
import type { MentorChoice } from "../../utils/mentorPreference";
import "../../styles/mentorThemes.css";
import { mentorRepeatableTitleKey } from "../../utils/mentorRepeatableTitle";
import "./DashboardPage.css";

function responseStatus(error: unknown): number | undefined {
    if (!error || typeof error !== "object") return undefined;
    const response = (error as { response?: unknown }).response;
    if (!response || typeof response !== "object") return undefined;
    const status = (response as { status?: unknown }).status;
    return typeof status === "number" ? status : undefined;
}

function usableRepeatableRewards(
    grants: RepeatableMilestoneReward[] | undefined
): RepeatableMilestoneReward[] {
    if (!Array.isArray(grants)) return [];
    return grants.filter(grant =>
        grant && Number.isSafeInteger(grant.milestone) && grant.milestone > 0 &&
        Number.isFinite(grant.expGranted) && grant.expGranted >= 0 &&
        grant.statXpGranted && typeof grant.statXpGranted === "object" &&
        !Array.isArray(grant.statXpGranted) &&
        Object.values(grant.statXpGranted).every(value => Number.isFinite(value) && value >= 0)
    );
}

export function DashboardPage() {
    const navigate = useNavigate();
    const { language, t } = useI18n();
    const previousLanguage = useRef(language);

    const [player, setPlayer] = useState<Player | null>(null);
    const [dailyQuest, setDailyQuest] = useState<Quest | null>(null);
    const [repeatableQuests, setRepeatableQuests] = useState<RepeatableQuest[] | null>(null);

    const [mentorPreference, setMentorPreference] = useState<{ playerId: number; choice: MentorChoice | null } | null>(null);
    const [mentorPickerOpen, setMentorPickerOpen] = useState(false);
    const mentorChoice = player && mentorPreference?.playerId === player.id ? mentorPreference.choice : null;
    const activeMentor = isMentorId(mentorChoice) ? mentorChoice : null;

    useEffect(() => {
        if (!player?.id) return;
        const choice = readMentorChoice(player.id);
        setMentorPreference({ playerId: player.id, choice });
        setMentorPickerOpen(choice === null);
    }, [player?.id]);

    const [loading, setLoading] = useState(true);
    const [questLoading, setQuestLoading] = useState(false);
    const [repeatableLoading, setRepeatableLoading] = useState(false);

    const [error, setError] = useState<TranslationKey | "">("");
    const [questError, setQuestError] = useState<TranslationKey | "">("");
    const [repeatableError, setRepeatableError] = useState<TranslationKey | "">("");

    const [questsOpen, setQuestsOpen] = useState(false);
    const [editingDaily, setEditingDaily] = useState(false);

    const [updatingAction, setUpdatingAction] =
        useState<string | null>(null);
    const [repeatableUpdatingQuestId, setRepeatableUpdatingQuestId] = useState<number | null>(null);
    const [repeatableProgressVersions, setRepeatableProgressVersions] = useState<Record<number, number>>({});

    const [systemMessage, setSystemMessage] =
        useState<{ key?: TranslationKey; server?: string } | null>(null);

    const [grantedRewards, setGrantedRewards] = useState<QuestRewardGrant[] | null>(null);
    const [confirmedStatLevels, setConfirmedStatLevels] = useState<Partial<PlayerStats>>({});
    const [pendingRetry, setPendingRetry] = useState<PendingProgressRequest | null>(null);
    const [pendingRepeatableRetry, setPendingRepeatableRetry] =
        useState<PendingRepeatableProgressRequest | null>(null);
    const [repeatableConflict, setRepeatableConflict] = useState(false);
    const [repeatableRefreshRequired, setRepeatableRefreshRequired] = useState(false);
    const [repeatableRewardGrants, setRepeatableRewardGrants] =
        useState<RepeatableMilestoneReward[] | null>(null);
    const [repeatableStatIncreases, setRepeatableStatIncreases] = useState<Partial<PlayerStats>>({});
    const progressInFlight = useRef(false);
    const repeatableProgressInFlight = useRef(false);
    const dailyLoadInFlight = useRef<{ language: string; promise: Promise<boolean> } | null>(null);
    const repeatableLoadInFlight = useRef<{ language: string; promise: Promise<boolean> } | null>(null);

    // Keep an uncertain requestId across restarts in both Web and Tauri.
    // Key by authenticated player ID so another account cannot replay it.
    useEffect(() => {
        if (player?.id) {
            setPendingRetry(readPendingProgress(player.id));
            setPendingRepeatableRetry(readPendingRepeatableProgress(player.id));
        }
    }, [player?.id]);

    // Only accept localized GET responses for the language that requested them.
    // Successful responses clear errors from earlier attempts.
    useEffect(() => {
        if (previousLanguage.current === language) return;
        previousLanguage.current = language;
        setSystemMessage(null);

        let cancelled = false;
        const requestedLanguage = language;

        void playerApi.getCurrentPlayer()
            .then(value => {
                if (cancelled) return;
                const response = localizedResponse(requestedLanguage, getCurrentLanguage(), value);
                if (!response) return;
                setPlayer(response.data);
                setError(response.error);
            })
            .catch(() => {
                if (!cancelled && getCurrentLanguage() === requestedLanguage) {
                    setError("dashboard.failedRefreshHunter");
                }
            });

        if (questsOpen) {
            setRepeatableLoading(true);
            setRepeatableError("");
            void refreshDailyQuest(requestedLanguage)
                .catch(() => {
                    if (!cancelled && getCurrentLanguage() === requestedLanguage) {
                        setQuestError("dashboard.questConnection");
                    }
                });

            void refreshRepeatableQuests(requestedLanguage)
                .catch(() => {
                    if (!cancelled && getCurrentLanguage() === requestedLanguage) {
                        setRepeatableError("repeatable.loadFailed");
                    }
                })
                .finally(() => {
                    if (!cancelled) setRepeatableLoading(false);
                });
        }

        return () => { cancelled = true; };
        // Only react to a language change; the drawer is refreshed on opening.
    }, [language]);

    useEffect(() => {
        let cancelled = false;
        const requestedLanguage = getCurrentLanguage();

        void playerApi.getCurrentPlayer()
            .then(value => {
                if (cancelled) return;
                const response = localizedResponse(requestedLanguage, getCurrentLanguage(), value);
                if (!response) return;
                setPlayer(response.data);
                setError(response.error);
            })
            .catch(() => {
                if (!cancelled && getCurrentLanguage() === requestedLanguage) {
                    setError("dashboard.failedHunter");
                }
            })
            .finally(() => {
                if (!cancelled) setLoading(false);
            });

        return () => { cancelled = true; };
    }, []);

    async function refreshPlayer() {
        const requestedLanguage = getCurrentLanguage();
        try {
            const value = await playerApi.getCurrentPlayer();
            const response = localizedResponse(requestedLanguage, getCurrentLanguage(), value);
            if (!response) return;
            setPlayer(response.data);
            setError(response.error);
        } catch {
            if (getCurrentLanguage() === requestedLanguage) {
                setError("dashboard.failedRefreshHunter");
            }
        }
    }

    async function refreshDailyQuest(
        requestedLanguage = getCurrentLanguage()
    ): Promise<boolean> {
        const existing = dailyLoadInFlight.current;
        if (existing?.language === requestedLanguage) return existing.promise;

        const promise = (async () => {
            const value = await questApi.getDailyQuest();
            const response = localizedResponse(requestedLanguage, getCurrentLanguage(), value);
            if (!response) return false;
            setDailyQuest(response.data);
            setQuestError(response.error);
            return true;
        })();
        dailyLoadInFlight.current = { language: requestedLanguage, promise };
        try {
            return await promise;
        } finally {
            if (dailyLoadInFlight.current?.promise === promise) dailyLoadInFlight.current = null;
        }
    }

    async function refreshRepeatableQuests(
        requestedLanguage = getCurrentLanguage()
    ): Promise<boolean> {
        const existing = repeatableLoadInFlight.current;
        if (existing?.language === requestedLanguage) return existing.promise;

        const promise = (async () => {
            const value = await questApi.getRepeatableQuests();
            const response = localizedResponse(requestedLanguage, getCurrentLanguage(), value);
            if (!response) return false;
            setRepeatableQuests(response.data);
            setRepeatableError(response.error);
            setRepeatableRefreshRequired(false);
            return true;
        })();
        repeatableLoadInFlight.current = { language: requestedLanguage, promise };
        try {
            return await promise;
        } finally {
            if (repeatableLoadInFlight.current?.promise === promise) repeatableLoadInFlight.current = null;
        }
    }

    async function handleOpenQuests() {
        const requestedLanguage = getCurrentLanguage();
        setQuestsOpen(true);
        setEditingDaily(false);
        setQuestLoading(true);
        setQuestError("");
        setRepeatableLoading(true);
        setRepeatableError("");

        void refreshRepeatableQuests(requestedLanguage)
            .then(loaded => {
                if (!loaded && getCurrentLanguage() === requestedLanguage) {
                    setRepeatableError("repeatable.loadFailed");
                }
            })
            .catch(() => {
                if (getCurrentLanguage() === requestedLanguage) {
                    setRepeatableError("repeatable.loadFailed");
                }
            })
            .finally(() => setRepeatableLoading(false));

        try {
            await refreshDailyQuest();
        } catch {
            if (getCurrentLanguage() === requestedLanguage) {
                setQuestError("dashboard.questConnection");
            }
        } finally {
            setQuestLoading(false);
        }
    }

    async function submitProgress(request: PendingProgressRequest) {
        if (progressInFlight.current || editingDaily) return;
        progressInFlight.current = true;
        setUpdatingAction(request.action);
        setQuestError("");

        try {
            // The UUID is immutable. Replays use this exact same payload.
            const result = await questApi.updateDailyProgress({
                action: request.action,
                amount: request.amount,
                requestId: request.requestId,
            });

            // Server confirmed the POST. A later GET failure must never
            // turn this into an uncertain POST or trigger a duplicate write.
            clearPendingProgress(request);
            setPendingRetry(null);

            const actualGrants = usableRewards(result.rewardsGranted);
            if (actualGrants.length > 0) {
                setSystemMessage(null);
                setConfirmedStatLevels({});
                setGrantedRewards(actualGrants);
            }

            // Refresh independently from Backend, not from completion flags.
            // Daily may be incomplete while today's reward is already claimed.
            setQuestLoading(true);
            try {
                const loaded = await refreshDailyQuest();
                if (!loaded && !await refreshDailyQuest()) {
                    throw new Error("Quest language changed during refresh");
                }
            } catch {
                setDailyQuest(null);
                setQuestError("dashboard.questConnection");
            } finally {
                setQuestLoading(false);
            }

            if (actualGrants.length > 0) {
                // Use confirmed player values for stat level-up notifications.
                const beforeStats = player?.stats;
                const refreshLanguage = getCurrentLanguage();
                try {
                    const updatedPlayer = await playerApi.getCurrentPlayer();
                    if (refreshLanguage === getCurrentLanguage()) {
                        setPlayer(updatedPlayer);
                        setError("");
                        if (beforeStats) {
                            setConfirmedStatLevels(
                                confirmedStatIncreases(beforeStats, updatedPlayer.stats)
                            );
                        }
                    }
                } catch {
                    if (refreshLanguage === getCurrentLanguage()) {
                        setError("dashboard.failedRefreshHunter");
                    }
                }
            }
        } catch {
            // No confirmed HTTP response: the action may already have committed.
            // Block new actions and offer *explicit* retry of the SAME UUID.
            setPendingRetry(request);
            setQuestError("dashboard.progressUncertain");
        } finally {
            progressInFlight.current = false;
            setUpdatingAction(null);
        }
    }

    function handleQuestProgress(action: string, amount: number) {
        if (!player || !dailyQuest || editingDaily || progressInFlight.current) return;
        const previous = pendingRetry ?? readPendingProgress(player.id);
        if (previous) {
            setPendingRetry(previous);
            setQuestError("dashboard.progressUncertain");
            return;
        }

        try {
            const request = newProgressRequest(player.id, action, amount);
            savePendingProgress(request);
            setPendingRetry(request);
            void submitProgress(request);
        } catch {
            setQuestError("dashboard.progressIdUnavailable");
        }
    }

    function handleRetryProgress() {
        if (pendingRetry && !progressInFlight.current) {
            if (!canRetryPending(pendingRetry)) {
                setQuestError("dashboard.progressRetryExpired");
                return;
            }
            void submitProgress(pendingRetry);
        }
    }

    function handleDiscardPending() {
        if (!pendingRetry || progressInFlight.current) return;
        // An uncertain POST may already be committed. Never silently
        // discard it or reinterpret another click as its retry.
        if (!window.confirm(t("dashboard.discardPendingWarning"))) return;
        clearPendingProgress(pendingRetry);
        setPendingRetry(null);
        setQuestError("");
        setDailyQuest(null);
        void handleOpenQuests(); // Read authoritative progress before new actions.
    }

    async function submitRepeatableProgress(
        request: PendingRepeatableProgressRequest
    ): Promise<boolean> {
        if (repeatableProgressInFlight.current || editingDaily) return false;
        repeatableProgressInFlight.current = true;
        setRepeatableUpdatingQuestId(request.questId);
        setRepeatableError("");

        try {
            const result = await questApi.addRepeatableProgress(request.questId, {
                amount: request.amount,
                requestId: request.requestId,
            });

            // The POST is confirmed. Clear its pending ID before any later GET/profile refresh.
            clearPendingRepeatableProgress(request);
            setPendingRepeatableRetry(null);
            setRepeatableConflict(false);
            setRepeatableProgressVersions(current => ({
                ...current,
                [request.questId]: (current[request.questId] ?? 0) + 1,
            }));

            const actualGrants = usableRepeatableRewards(result.rewardsGranted);
            setRepeatableQuests(current => current?.map(quest => quest.id === request.questId ? {
                ...quest,
                totalProgress: result.totalProgress,
                progressInCurrentCycle: result.progressInCurrentCycle,
                remainingToNextReward: result.remainingToNextReward,
                milestonesGranted: quest.milestonesGranted + actualGrants.length,
            } : quest) ?? null);

            if (actualGrants.length > 0) {
                setRepeatableRewardGrants(actualGrants);
                setRepeatableStatIncreases({});
            }

            // Refresh only after a confirmed POST. Never replay if this GET fails.
            setRepeatableLoading(true);
            try {
                const loaded = await refreshRepeatableQuests();
                if (!loaded) throw new Error("Repeatable quest language changed during refresh");
            } catch {
                setRepeatableError("repeatable.refreshFailed");
            } finally {
                setRepeatableLoading(false);
            }

            if (actualGrants.length > 0) {
                const beforeStats = player?.stats;
                const refreshLanguage = getCurrentLanguage();
                try {
                    const updatedPlayer = await playerApi.getCurrentPlayer();
                    if (refreshLanguage === getCurrentLanguage()) {
                        setPlayer(updatedPlayer);
                        setError("");
                        if (beforeStats) {
                            setRepeatableStatIncreases(
                                confirmedStatIncreases(beforeStats, updatedPlayer.stats)
                            );
                        }
                    }
                } catch {
                    if (refreshLanguage === getCurrentLanguage()) {
                        setRepeatableError("repeatable.profileRefreshFailed");
                    }
                }
            }
            return true;
        } catch (failure) {
            const status = responseStatus(failure);
            if (status === 400) {
                clearPendingRepeatableProgress(request);
                setPendingRepeatableRetry(null);
                setRepeatableConflict(false);
                setRepeatableError("repeatable.invalidAmount");
                return false;
            }
            if (status === 404) {
                clearPendingRepeatableProgress(request);
                setPendingRepeatableRetry(null);
                setRepeatableConflict(false);
                setRepeatableRefreshRequired(true);
                setRepeatableLoading(true);
                try { await refreshRepeatableQuests(); } catch { /* Keep the definitive 404 message. */ }
                finally { setRepeatableLoading(false); }
                setRepeatableError("repeatable.notAvailable");
                return false;
            }
            if (status === 409) {
                // A conflicting requestId cannot be safely replayed with another payload.
                setRepeatableConflict(true);
                setRepeatableLoading(true);
                try { await refreshRepeatableQuests(); } catch { /* Keep the conflict as the primary error. */ }
                finally { setRepeatableLoading(false); }
                setRepeatableError("repeatable.requestConflict");
                return false;
            }

            // Network errors and server failures have an unknown commit outcome.
            setPendingRepeatableRetry(request);
            setRepeatableError("repeatable.progressUncertain");
            return false;
        } finally {
            repeatableProgressInFlight.current = false;
            setRepeatableUpdatingQuestId(null);
        }
    }

    async function handleRepeatableProgress(questId: number, amount: number): Promise<boolean> {
        if (!player || editingDaily || repeatableProgressInFlight.current || pendingRepeatableRetry) {
            return false;
        }
        const previous = readPendingRepeatableProgress(player.id);
        if (previous) {
            setPendingRepeatableRetry(previous);
            setRepeatableError("repeatable.progressUncertain");
            return false;
        }

        let request: PendingRepeatableProgressRequest;
        try {
            request = newRepeatableProgressRequest(player.id, questId, amount);
        } catch {
            setRepeatableError("repeatable.requestIdUnavailable");
            return false;
        }

        try {
            // Persist before POST. If local storage is unavailable, do not send an unrepeatable action.
            savePendingRepeatableProgress(request);
        } catch {
            setRepeatableError("repeatable.storageUnavailable");
            return false;
        }

        setPendingRepeatableRetry(request);
        setRepeatableConflict(false);
        return submitRepeatableProgress(request);
    }

    function handleRetryRepeatableProgress() {
        if (pendingRepeatableRetry && !repeatableProgressInFlight.current && !repeatableConflict) {
            void submitRepeatableProgress(pendingRepeatableRetry);
        }
    }

    function handleDiscardPendingRepeatableProgress() {
        if (!pendingRepeatableRetry || repeatableProgressInFlight.current) return;
        if (!window.confirm(t("repeatable.discardPendingWarning"))) return;
        setRepeatableProgressVersions(current => ({
            ...current,
            [pendingRepeatableRetry.questId]: (current[pendingRepeatableRetry.questId] ?? 0) + 1,
        }));
        clearPendingRepeatableProgress(pendingRepeatableRetry);
        setPendingRepeatableRetry(null);
        setRepeatableConflict(false);
        setRepeatableError("");
        setRepeatableRefreshRequired(true);
        setRepeatableLoading(true);
        void refreshRepeatableQuests()
            .catch(() => setRepeatableError("repeatable.loadFailed"))
            .finally(() => setRepeatableLoading(false));
    }

    function handleRetryRepeatableLoad() {
        const requestedLanguage = getCurrentLanguage();
        setRepeatableLoading(true);
        setRepeatableError("");
        void refreshRepeatableQuests(requestedLanguage)
            .then(loaded => {
                if (!loaded && getCurrentLanguage() === requestedLanguage) {
                    setRepeatableError("repeatable.loadFailed");
                }
            })
            .catch(() => {
                if (getCurrentLanguage() === requestedLanguage) {
                    setRepeatableError("repeatable.loadFailed");
                }
            })
            .finally(() => setRepeatableLoading(false));
    }

    async function handleSaveDailySettings(
        targets: Record<string, number>
    ): Promise<void> {
        if (progressInFlight.current || pendingRetry) {
            throw new Error(t("dashboard.progressUpdating"));
        }

        const unchanged = dailyQuest && sameDailyTargets(dailyQuest.targets, targets);
        setQuestError("");

        // Only targets are sent; successful PUT returns 204 with no body.
        // On PUT failure the editor remains open to show its save error.
        await questApi.updateDailySettings({ targets });

        setEditingDaily(false);
        setQuestLoading(true);
        try {
            const loaded = await refreshDailyQuest();
            if (!loaded && !await refreshDailyQuest()) {
                throw new Error("Quest language changed during refresh");
            }
            setSystemMessage({
                key: unchanged ? "dashboard.settingsUnchanged" : "dashboard.settingsUpdated",
            });
        } catch {
            // PUT already succeeded. Never auto-send it again after GET failure.
            setDailyQuest(null);
            setQuestError("dashboard.settingsRefreshFailed");
        } finally {
            setQuestLoading(false);
        }
    }

    function repeatableTitle(quest: RepeatableQuest | undefined): string {
        if (!quest) return t("repeatable.titleFallback");
        const key = mentorRepeatableTitleKey(quest.action, activeMentor);
        return key ? t(key) : quest.title;
    }

    function handleMentorChoice(choice: MentorChoice) {
        if (!player) return;
        const saved = saveMentorChoice(player.id, choice);
        setMentorPreference({ playerId: player.id, choice });
        setMentorPickerOpen(false);
        if (!saved) setSystemMessage({ key: "mentor.storageUnavailable" });
    }

    function handleLogout() {
        localStorage.removeItem("accessToken");
        navigate("/login");
    }

    if (loading) {
        return (
            <main className="dashboard-page">
                <SystemWindow title={t("app.name")}>
                    <p>{t("dashboard.loadingHunter")}</p>
                </SystemWindow>
            </main>
        );
    }

    if (error || !player) {
        return (
            <main className="dashboard-page">
                <SystemWindow
                    title={t("dashboard.systemError")}
                    variant="notification"
                >
                    <div className="dashboard-page__content">
                        <p>
                            {error ? t(error) : t("dashboard.unavailableHunter")}
                        </p>

                        <div className="dashboard-page__actions">
                            <SystemButton onClick={handleLogout}>
                                {t("dashboard.returnLogin")}
                            </SystemButton>
                        </div>
                    </div>
                </SystemWindow>
            </main>
        );
    }

    return (
        <main className="dashboard-page" data-mentor={activeMentor ?? undefined}>
            {activeMentor === "capitano" && <CapitanoBackground />}
            {activeMentor === "toji" && <TojiBackground />}
            <span className="dashboard-page__system-title">
                {t("app.name")}
            </span>

            {!questsOpen && (
                <div className="dashboard-page__quest-button">
                    <LanguageSwitcher />
                    <SystemButton onClick={handleOpenQuests}>
                        {t("dashboard.quests")}
                    </SystemButton>
                </div>
            )}

            <div className="dashboard-page__profile-layout">
                {activeMentor && activeMentor !== "capitano" && activeMentor !== "toji" && <MentorScene key={activeMentor} id={activeMentor} />}
                <SystemWindow title={t("dashboard.hunterStatus")}>
                    <div className="dashboard-page__content">
                        <HunterProfile player={player} onAvatarChanged={refreshPlayer} onAvatarNotice={(key) => setSystemMessage({ key })} />

                        <div className="dashboard-page__actions dashboard-page__actions--profile">
                            <SystemButton onClick={() => setMentorPickerOpen(true)}>
                                {t("mentor.change")}
                            </SystemButton>
                            <SystemButton onClick={handleLogout}>
                                {t("dashboard.logout")}
                            </SystemButton>
                        </div>
                    </div>
                </SystemWindow>
            </div>

            {mentorPickerOpen && mentorPreference?.playerId === player.id && (
                <MentorPicker choice={mentorChoice} onSelect={handleMentorChoice} onCancel={() => setMentorPickerOpen(false)} />
            )}

            <SystemDrawer
                open={questsOpen}
                title={
                    editingDaily
                        ? t("dashboard.questSettings")
                        : t("dashboard.questLog")
                }
                onClose={() => setQuestsOpen(false)}
            >
                <div className="dashboard-page__quest-content">
                    {editingDaily && dailyQuest ? (
                        <DailyQuestSettings
                            targets={dailyQuest.targets}
                            rewardClaimed={dailyQuest.rewardClaimed}
                            onSave={handleSaveDailySettings}
                            onCancel={() =>
                                setEditingDaily(false)
                            }
                        />
                    ) : (
                        <>
                            <section className="dashboard-page__daily-section" aria-label={t("quest.daily")}>
                            {questLoading && !dailyQuest && (
                                <div className="dashboard-page__quest-state">
                                    <span>{t("app.system")}</span>
                                    <p>{t("dashboard.loadingQuest")}</p>
                                </div>
                            )}

                            {pendingRetry && !updatingAction && (
                                <div className="dashboard-page__quest-state" role="alert">
                                    <span>{t("dashboard.pendingAction")}</span>
                                    <p>{t("dashboard.pendingActionDetails", {
                                        action: knownExercises[pendingRetry.action]
                                            ? t(knownExercises[pendingRetry.action])
                                            : pendingRetry.action,
                                        amount: pendingRetry.amount,
                                    })}</p>
                                    <div className="dashboard-page__actions">
                                        <SystemButton
                                            disabled={questLoading}
                                            onClick={handleRetryProgress}
                                        >
                                            {t("dashboard.retrySameAction")}
                                        </SystemButton>
                                        <SystemButton
                                            disabled={questLoading}
                                            onClick={handleDiscardPending}
                                        >
                                            {t("dashboard.discardPending")}
                                        </SystemButton>
                                    </div>
                                </div>
                            )}

                            {questError && (
                                <div
                                    className="dashboard-page__quest-state"
                                    role="alert"
                                >
                                    <span>{t("dashboard.systemError")}</span>
                                    <p>{t(questError)}</p>
                                </div>
                            )}

                            {dailyQuest && (
                                <DailyQuestCard
                                    quest={dailyQuest}
                                    updatingAction={updatingAction}
                                    progressBlocked={pendingRetry !== null || updatingAction !== null}
                                    onProgress={handleQuestProgress}
                                    onEdit={() => {
                                        setQuestError("");
                                        setEditingDaily(true);
                                    }}
                                />
                            )}

                            {!questLoading && !dailyQuest && (
                                <SystemButton
                                    onClick={handleOpenQuests}
                                >
                                    {t("dashboard.retry")}
                                </SystemButton>
                            )}
                            </section>

                            <section className="dashboard-page__repeatable-section" aria-label={t("repeatable.section")}>
                                <div className="dashboard-page__repeatable-heading">
                                    <span>{t("repeatable.section")}</span>
                                </div>

                                {repeatableLoading && repeatableQuests === null && (
                                    <div className="dashboard-page__quest-state">
                                        <span>{t("app.system")}</span>
                                        <p>{t("repeatable.loading")}</p>
                                    </div>
                                )}

                                {pendingRepeatableRetry && (
                                    <div className="dashboard-page__quest-state" role="alert">
                                        <span>{t("repeatable.pendingAction")}</span>
                                        <p>{t("repeatable.pendingDetails", {
                                            title: repeatableTitle(repeatableQuests?.find(quest => quest.id === pendingRepeatableRetry.questId)),
                                            amount: pendingRepeatableRetry.amount,
                                        })}</p>
                                        <div className="dashboard-page__actions">
                                            <SystemButton
                                                disabled={repeatableLoading || repeatableUpdatingQuestId !== null || repeatableConflict}
                                                onClick={handleRetryRepeatableProgress}
                                            >
                                                {t("repeatable.retrySameAction")}
                                            </SystemButton>
                                            <SystemButton
                                                disabled={repeatableLoading || repeatableUpdatingQuestId !== null}
                                                onClick={handleDiscardPendingRepeatableProgress}
                                            >
                                                {t("repeatable.discardPending")}
                                            </SystemButton>
                                        </div>
                                    </div>
                                )}

                                {repeatableError && (
                                    <div className="dashboard-page__quest-state" role="alert">
                                        <span>{t("dashboard.systemError")}</span>
                                        <p>{t(repeatableError)}</p>
                                    </div>
                                )}

                                {repeatableQuests?.map(quest => (
                                    <RepeatableQuestCard
                                        key={`${quest.id}-${repeatableProgressVersions[quest.id] ?? 0}`}
                                        quest={quest}
                                        displayTitle={repeatableTitle(quest)}
                                        updating={repeatableUpdatingQuestId === quest.id}
                                        progressBlocked={repeatableLoading || repeatableRefreshRequired || pendingRepeatableRetry !== null || repeatableUpdatingQuestId !== null}
                                        onProgress={handleRepeatableProgress}
                                    />
                                ))}

                                {repeatableQuests?.length === 0 && !repeatableLoading && (
                                    <p className="dashboard-page__repeatable-empty">{t("repeatable.noneAvailable")}</p>
                                )}

                                {!repeatableLoading && (repeatableQuests === null || repeatableRefreshRequired) && (
                                    <SystemButton onClick={handleRetryRepeatableLoad}>{t("dashboard.retry")}</SystemButton>
                                )}
                            </section>
                        </>
                    )}
                </div>
            </SystemDrawer>

            <SystemNotification
                open={systemMessage !== null}
                message={systemMessage?.key ? t(systemMessage.key) : systemMessage?.server ?? ""}
                onClose={() => setSystemMessage(null)}
            />

            <SystemNotification
                open={grantedRewards !== null}
                title={t("reward.granted")}
                message={grantedRewards ? (
                    <QuestRewardSummary grants={grantedRewards} statIncreases={confirmedStatLevels} />
                ) : ""}
                onClose={() => {
                    setGrantedRewards(null);
                    setConfirmedStatLevels({});
                }}
            />

            <SystemNotification
                open={repeatableRewardGrants !== null}
                title={t("repeatable.rewardReceived")}
                message={repeatableRewardGrants ? (
                    <RepeatableRewardSummary grants={repeatableRewardGrants} statIncreases={repeatableStatIncreases} />
                ) : ""}
                onClose={() => {
                    setRepeatableRewardGrants(null);
                    setRepeatableStatIncreases({});
                }}
            />

        </main>
    );
}