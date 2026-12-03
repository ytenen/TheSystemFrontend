import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { sameDailyTargets, dailyEditWarning } from "../src/utils/dailyLifecycle.ts";
import {
    newProgressRequest,
    readPendingProgress,
    savePendingProgress,
    clearPendingProgress,
    canRetryPending,
} from "../src/utils/dailyProgressRequests.ts";
import { getGameTimeZone, validGameTimeZone } from "../src/api/gameTimeZone.ts";

const read = path => readFileSync(new URL("../" + path, import.meta.url), "utf8");

test("same goals in a different field order are a true backend no-op", () => {
    const original = { pushups: 30, squats: 40, plank: 90 };
    assert.equal(sameDailyTargets(original, { plank: 90, pushups: 30, squats: 40 }), true);
    assert.equal(sameDailyTargets(original, { pushups: 30, squats: 41, plank: 90 }), false);
    assert.equal(sameDailyTargets(original, { pushups: 30, squats: 40 }), false);
    assert.equal(sameDailyTargets(original, { ...original, burpees: 1 }), false);
    assert.equal(sameDailyTargets(original, { plank: 90, pushups: 30, squats: 40, extra: 0 }), false);
});

test("no change: no false reset warning, regardless of claimed reward", () => {
    assert.equal(dailyEditWarning({ pushups: 30, plank: 90 }, { plank: 90, pushups: 30 }, true), null);
    assert.equal(dailyEditWarning({ pushups: 30 }, { pushups: 30 }, false), null);
});

test("edited goals after reward claim explain progress reset and no second reward", () => {
    assert.equal(
        dailyEditWarning({ pushups: 30 }, { pushups: 40 }, true),
        "settings.warningClaimed"
    );
    assert.equal(
        dailyEditWarning({ pushups: 30 }, { pushups: 40 }, false),
        "settings.warningReset"
    );
});

test("new user actions create distinct RFC4122 UUIDs", () => {
    const first = newProgressRequest(7, "pushups", 10);
    const second = newProgressRequest(7, "pushups", 10);
    assert.match(first.requestId, /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i);
    assert.notEqual(first.requestId, second.requestId);
    assert.equal(first.amount, 10);
    assert.equal(first.action, "pushups");
    assert.throws(() => newProgressRequest(7, "pushups", 0));
    assert.throws(() => newProgressRequest(7, "pushups", 1.5));
});

test("uncertain POST preserves the original UUID and exact payload until explicit retry even after app restart", () => {
    const entries = new Map();
    const originalStorage = globalThis.localStorage;
    globalThis.localStorage = {
        setItem: (key, value) => entries.set(key, value),
        getItem: key => entries.get(key) ?? null,
        removeItem: key => entries.delete(key),
    };
    try {
        const original = newProgressRequest(42, "squats", 14);
        savePendingProgress(original);
        const retryAfterReload = readPendingProgress(42);
        assert.deepEqual(retryAfterReload, original);
        assert.equal(readPendingProgress(43), null, "pending action belongs to one player");
        clearPendingProgress({ ...original, requestId: newProgressRequest(42, "squats", 14).requestId });
        assert.deepEqual(readPendingProgress(42), original, "late mismatched response must not clear current request");
        clearPendingProgress(original);
        assert.equal(readPendingProgress(42), null);
    } finally {
        if (originalStorage === undefined) delete globalThis.localStorage;
        else globalThis.localStorage = originalStorage;
    }
});

test("an uncertain request older than the server's 90-day retention cannot be replayed", () => {
    const item = newProgressRequest(7, "pushups", 10);
    const now = item.createdAt;
    assert.equal(canRetryPending(item, now), true);
    assert.equal(canRetryPending(item, now + 79 * 24 * 60 * 60 * 1000), true);
    assert.equal(canRetryPending(item, now + 81 * 24 * 60 * 60 * 1000), false);
    assert.equal(canRetryPending(item, now - 1000), false);
    const dashboard = read("src/pages/DashboardPage/DashboardPage.tsx");
    assert.match(dashboard, /!canRetryPending\(pendingRetry\)/);
    assert.match(dashboard, /dashboard\.progressRetryExpired/);
});

test("malformed cached requests cannot be replayed", () => {
    const originalStorage = globalThis.localStorage;
    globalThis.localStorage = {
        getItem: () => JSON.stringify({ playerId: 7, action: "pushups", amount: 10, requestId: "NOT_UUID" }),
        removeItem: () => {},
    };
    try {
        assert.equal(readPendingProgress(7), null);
    } finally {
        if (originalStorage === undefined) delete globalThis.localStorage;
        else globalThis.localStorage = originalStorage;
    }
});

test("IANA zone only; unknown zones are not fabricated", () => {
    assert.equal(validGameTimeZone("Europe/Helsinki"), "Europe/Helsinki");
    assert.equal(validGameTimeZone("UTC"), "UTC");
    assert.equal(validGameTimeZone("Mars/Olympus"), null);
    assert.equal(validGameTimeZone(""), null);
    assert.equal(validGameTimeZone("  Europe/Helsinki"), null);
    assert.equal(validGameTimeZone(undefined), null);
    const zone = getGameTimeZone();
    assert.ok(zone === null || typeof zone === "string");
});

test("Daily GET, PUT, POST each send timezone; auth requests are unaffected", () => {
    const api = read("src/api/questApi.ts");
    assert.match(api, /apiClient\.get<Quest>\([\s\S]*?dailyRequestConfig\(\)/);
    assert.match(api, /apiClient\.post<ProgressResponse>\([\s\S]*?dailyRequestConfig\(\)/);
    assert.match(api, /apiClient\.put\([\s\S]*?dailyRequestConfig\(\)/);
    assert.match(api, /"X-Game-Time-Zone": zone/);
    const auth = read("src/api/authApi.ts");
    assert.doesNotMatch(auth, /X-Game-Time-Zone/);
    assert.doesNotMatch(read("src/api/apiClient.ts"), /X-Game-Time-Zone/);
});

test("settings PUT contains only targets, no mode, and editor has no TOMORROW toggle", () => {
    const types = read("src/types/quest.ts");
    const api = read("src/api/questApi.ts");
    const settings = read("src/components/quest/DailyQuestSettings/DailyQuestSettings.tsx");
    const dashboard = read("src/pages/DashboardPage/DashboardPage.tsx");
    assert.doesNotMatch(types, /DailySettingsMode|TOMORROW|mode:/);
    assert.doesNotMatch(settings, /TOMORROW|UpdateMode|setMode|settings\.now|settings\.tomorrow|type="radio"/);
    assert.doesNotMatch(api, /mode/);
    assert.match(api, /\{ targets: data\.targets \}/);
    assert.match(dashboard, /questApi\.updateDailySettings\(\{ targets \}\)/);
});

test("settings refresh is GET only after successful 204 PUT; failed GET cannot replay PUT", () => {
    const dashboard = read("src/pages/DashboardPage/DashboardPage.tsx");
    const save = dashboard.slice(dashboard.indexOf("async function handleSaveDailySettings("), dashboard.indexOf("function handleLogout()"));
    assert.match(save, /await questApi\.updateDailySettings\(\{ targets \}\);[\s\S]*?await refreshDailyQuest\(\)/);
    assert.match(save, /setDailyQuest\(null\)/);
    assert.match(save, /dashboard\.settingsRefreshFailed/);
    assert.equal((save.match(/updateDailySettings\(/g) ?? []).length, 1);
});

test("completion and today's reward are independent, including incomplete but claimed", () => {
    const quest = read("src/types/quest.ts");
    const card = read("src/components/quest/DailyQuestCard/DailyQuestCard.tsx");
    assert.match(quest, /completed: boolean/);
    assert.match(quest, /rewardClaimed: boolean/);
    assert.match(quest, /rewardAvailable: boolean/);
    assert.match(quest, /periodKey: string/);
    assert.match(card, /quest\.rewardClaimed && !quest\.completed/);
    assert.match(card, /quest\.rewardAvailable/);
    assert.match(card, /quest\.noSecondReward/);
    assert.match(card, /quest\.periodKey/);
});

test("only Backend granted rewards cause notifications, including Hidden", () => {
    const dashboard = read("src/pages/DashboardPage/DashboardPage.tsx");
    const rewardView = read("src/components/quest/QuestRewardTags/QuestRewardSummary.tsx");
    assert.match(dashboard, /usableRewards\(result\.rewardsGranted\)/);
    assert.match(dashboard, /if \(actualGrants\.length > 0\)/);
    assert.doesNotMatch(dashboard, /setHiddenCompleted|completionNotice/);
    assert.match(rewardView, /grants\.map/);
    assert.doesNotMatch(dashboard, /\/api\/quests\/hidden/);
});

test("ambiguous request cannot be retried invisibly with a second UUID", () => {
    const dashboard = read("src/pages/DashboardPage/DashboardPage.tsx");
    assert.match(dashboard, /savePendingProgress\(request\)/);
    assert.match(dashboard, /setPendingRetry\(request\)/);
    assert.match(dashboard, /questApi\.updateDailyProgress\(\{[\s\S]*?requestId: request\.requestId/);
    assert.match(dashboard, /handleRetryProgress\(\)[\s\S]*?submitProgress\(pendingRetry\)/);
    assert.match(dashboard, /progressBlocked=\{pendingRetry !== null \|\| updatingAction !== null\}/);
    assert.match(dashboard, /window\.confirm\(t\("dashboard\.discardPendingWarning"\)\)/);
});

test("EN/RU translations cover warnings and claimed rewards without TOMORROW", () => {
    const en = read("src/i18n/en.ts");
    const ru = read("src/i18n/ru.ts");
    for (const locale of [en, ru]) {
        for (const key of ["settings.immediate", "settings.warningClaimed", "settings.warningReset",
            "quest.rewardClaimed", "quest.rewardAvailable", "quest.noSecondReward",
            "dashboard.progressUncertain", "dashboard.retrySameAction"]) {
            assert.ok(locale.includes('"' + key + '":'), key);
        }
        assert.doesNotMatch(locale, /"settings\.tomorrow":|"settings\.now":|"dashboard\.settingsScheduled":/);
    }
});

test("same Daily lifecycle code is used for Web BrowserRouter and Tauri HashRouter", () => {
    const main = read("src/main.tsx");
    assert.match(main, /isTauri\(\) \? HashRouter : BrowserRouter/);
    const dashboard = read("src/pages/DashboardPage/DashboardPage.tsx");
    assert.match(dashboard, /questApi\.updateDailyProgress/);
});
