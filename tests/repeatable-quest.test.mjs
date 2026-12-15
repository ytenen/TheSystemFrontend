import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { stepRepeatableAmount } from "../src/utils/repeatableAmount.ts";
import {
    newRepeatableProgressRequest,
    readPendingRepeatableProgress,
    savePendingRepeatableProgress,
    clearPendingRepeatableProgress,
} from "../src/utils/repeatableProgressRequests.ts";

const read = path => readFileSync(new URL("../" + path, import.meta.url), "utf8");

function withStorage(run) {
    const original = globalThis.localStorage;
    const entries = new Map();
    globalThis.localStorage = {
        getItem: key => entries.get(key) ?? null,
        setItem: (key, value) => entries.set(key, value),
        removeItem: key => entries.delete(key),
    };
    try { run(entries); }
    finally {
        if (original === undefined) delete globalThis.localStorage;
        else globalThis.localStorage = original;
    }
}

test("Repeatable requests validate quest, player and 1..1000 amounts", () => {
    const first = newRepeatableProgressRequest(7, 12, 1);
    const second = newRepeatableProgressRequest(7, 12, 1000);
    assert.match(first.requestId, /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i);
    assert.notEqual(first.requestId, second.requestId);
    assert.equal(first.amount, 1);
    assert.equal(second.amount, 1000);
    for (const amount of [0, -1, 1.5, 1001, Number.MAX_SAFE_INTEGER]) {
        assert.throws(() => newRepeatableProgressRequest(7, 12, amount));
    }
    assert.throws(() => newRepeatableProgressRequest(0, 12, 1));
    assert.throws(() => newRepeatableProgressRequest(7, 0, 1));
});

test("Repeatable pending action survives reload with exact payload and has no age cutoff", () => {
    withStorage(() => {
        const request = newRepeatableProgressRequest(42, 12, 8);
        const oldRequest = { ...request, createdAt: Date.now() - 120 * 24 * 60 * 60 * 1000 };
        savePendingRepeatableProgress(oldRequest);
        const restored = readPendingRepeatableProgress(42);
        assert.deepEqual(restored, oldRequest);
        assert.equal(restored?.requestId, request.requestId);
        assert.equal(restored?.amount, 8);
        assert.equal(readPendingRepeatableProgress(43), null);
    });
});

test("Repeatable storage key is isolated from Daily pending actions", () => {
    withStorage(entries => {
        const request = newRepeatableProgressRequest(7, 12, 25);
        entries.set("theSystem.dailyProgressPending.7", JSON.stringify({
            playerId: 7, action: "pushups", amount: 4, requestId: "daily-request",
        }));
        savePendingRepeatableProgress(request);
        assert.ok(entries.has("theSystem.dailyProgressPending.7"));
        assert.ok(entries.has("theSystem.repeatableProgressPending.7"));
        assert.equal(readPendingRepeatableProgress(7)?.questId, 12);
    });
});

test("clearing an old Repeatable response cannot remove a newer pending request", () => {
    withStorage(() => {
        const first = newRepeatableProgressRequest(7, 12, 5);
        const second = newRepeatableProgressRequest(7, 12, 9);
        savePendingRepeatableProgress(second);
        clearPendingRepeatableProgress(first);
        assert.equal(readPendingRepeatableProgress(7)?.requestId, second.requestId);
        clearPendingRepeatableProgress(second);
        assert.equal(readPendingRepeatableProgress(7), null);
    });
});

test("malformed Repeatable pending records are never replayed", () => {
    withStorage(entries => {
        entries.set("theSystem.repeatableProgressPending.7", JSON.stringify({
            playerId: 7, questId: 12, amount: 1001, requestId: "not-a-uuid", createdAt: Date.now(),
        }));
        assert.equal(readPendingRepeatableProgress(7), null);
    });
});

test("API uses Backend DTOs and shared apiClient without Daily timezone header", () => {
    const api = read("src/api/questApi.ts");
    assert.match(api, /getRepeatableQuests\(\): Promise<RepeatableQuest\[]>[\s\S]*?apiClient\.get<RepeatableQuest\[]>\("\/api\/quests\/repeatable"\)/);
    assert.match(api, /addRepeatableProgress\([\s\S]*?apiClient\.post<RepeatableProgressResponse>\([\s\S]*?\/api\/quests\/repeatable\/\$\{questId\}\/progress/);
    const methods = api.slice(api.indexOf("async getRepeatableQuests"));
    assert.doesNotMatch(methods, /dailyRequestConfig|X-Game-Time-Zone/);
    assert.match(read("src/api/apiClient.ts"), /Accept-Language/);
    const types = read("src/types/quest.ts");
    for (const key of ["totalProgress", "rewardThreshold", "progressInCurrentCycle",
        "remainingToNextReward", "milestonesGranted", "expPerReward", "statXpPerReward",
        "rewardsGranted", "expGranted", "statXpGranted"]) {
        assert.ok(types.includes(key), key);
    }
});

test("Repeatable card displays Backend progress, cycle, remaining count and reward values", () => {
    const card = read("src/components/quest/RepeatableQuestCard/RepeatableQuestCard.tsx");
    for (const field of ["quest.title", "quest.totalProgress", "quest.progressInCurrentCycle",
        "quest.rewardThreshold", "quest.remainingToNextReward", "quest.milestonesGranted",
        "quest.expPerReward", "quest.statXpPerReward"]) {
        assert.ok(card.includes(field), field);
    }
    assert.match(card, /type="number"[\s\S]*?min=\{1\}[\s\S]*?max=\{1000\}[\s\S]*?step=\{1\}/);
    assert.match(card, /Number\.isSafeInteger\(parsedAmount\)[\s\S]*?parsedAmount >= 1 && parsedAmount <= 1000/);
    assert.match(card, /if \(accepted\) setAmount\(""\)/);
});

test("Dashboard loads Daily and Repeatable independently and never retries a new UUID", () => {
    const dashboard = read("src/pages/DashboardPage/DashboardPage.tsx");
    assert.match(dashboard, /refreshDailyQuest\(requestedLanguage\)/);
    assert.match(dashboard, /refreshRepeatableQuests\(requestedLanguage\)/);
    assert.ok(dashboard.includes("const dailyLoadInFlight = useRef"));
    assert.ok(dashboard.includes("const repeatableLoadInFlight = useRef"));
    assert.ok(dashboard.includes("if (existing?.language === requestedLanguage) return existing.promise;"));
    assert.match(dashboard, /questApi\.getRepeatableQuests\(\)/);
    assert.match(dashboard, /questApi\.addRepeatableProgress\(request\.questId, \{[\s\S]*?requestId: request\.requestId/);
    assert.match(dashboard, /savePendingRepeatableProgress\(request\)[\s\S]*?return submitRepeatableProgress\(request\)/);
    assert.match(dashboard, /handleRetryRepeatableProgress\(\)[\s\S]*?submitRepeatableProgress\(pendingRepeatableRetry\)/);
    assert.match(dashboard, /clearPendingRepeatableProgress\(request\)[\s\S]*?setPendingRepeatableRetry\(null\)/);
    assert.match(dashboard, /setRepeatableProgressVersions\(current => \(\{[\s\S]*?request\.questId/);
    assert.match(dashboard, /repeatableProgressVersions\[quest\.id\]/);
    assert.match(dashboard, /status === 400[\s\S]*?status === 404[\s\S]*?status === 409/);
    assert.match(dashboard, /if \(status === 404\)[\s\S]*?setRepeatableRefreshRequired\(true\)/);
    assert.match(dashboard, /repeatable\.progressUncertain/);
    assert.match(dashboard, /repeatable\.discardPendingWarning/);
    assert.match(dashboard, /repeatable\.requestConflict/);
    assert.match(dashboard, /actualGrants\.length > 0[\s\S]*?setRepeatableRewardGrants\(actualGrants\)/);
    assert.match(dashboard, /playerApi\.getCurrentPlayer\(\)/);
    assert.match(dashboard, /RepeatableQuestCard/);
    assert.match(dashboard, /progressBlocked=\{repeatableLoading \|\| repeatableRefreshRequired \|\| pendingRepeatableRetry !== null/);
    assert.match(dashboard, /setRepeatableRefreshRequired\(true\)[\s\S]*?refreshRepeatableQuests\(\)/);
    assert.match(dashboard, /repeatableQuests === null \|\| repeatableRefreshRequired/);
    assert.match(dashboard, /dashboard-page__daily-section[\s\S]*?dashboard-page__repeatable-section/);
});

test("Repeatable rewards show every Backend milestone and reuse the existing reward tags", () => {
    const summary = read("src/components/quest/RepeatableRewardSummary/RepeatableRewardSummary.tsx");
    assert.match(summary, /grants\.map/);
    assert.match(summary, /grant\.milestone/);
    assert.match(summary, /grant\.expGranted/);
    assert.match(summary, /grant\.statXpGranted/);
    assert.match(summary, /<QuestRewardTags/);
    const dashboard = read("src/pages/DashboardPage/DashboardPage.tsx");
    assert.match(dashboard, /open=\{repeatableRewardGrants !== null\}/);
});

test("Repeatable UI is localized in EN/RU and Backend-provided quest copy is not hardcoded", () => {
    const en = read("src/i18n/en.ts");
    const ru = read("src/i18n/ru.ts");
    const keys = ["repeatable.section", "repeatable.type", "repeatable.totalProgress",
        "repeatable.nextReward", "repeatable.remaining", "repeatable.addProgress",
        "repeatable.processing", "repeatable.invalidAmount", "repeatable.progressUncertain",
        "repeatable.retrySameAction", "repeatable.discardPending", "repeatable.rewardReceived",
        "repeatable.milestone", "repeatable.requestConflict"];
    for (const key of keys) {
        assert.ok(en.includes('"' + key + '":'), "EN " + key);
        assert.ok(ru.includes('"' + key + '":'), "RU " + key);
    }
    const card = read("src/components/quest/RepeatableQuestCard/RepeatableQuestCard.tsx");
    assert.match(card, /\{displayTitle \?\? quest\.title\}/);
    assert.match(card, /\{quest\.description\}/);
    assert.doesNotMatch(card, /"Push-ups"|"Отжимания"/);
});


test("Repeatable amount stepper adjusts the draft within 1..1000", () => {
    assert.equal(stepRepeatableAmount("", 1), "1");
    assert.equal(stepRepeatableAmount("5", 1), "6");
    assert.equal(stepRepeatableAmount("5", -1), "4");
    assert.equal(stepRepeatableAmount("1", -1), "1");
    assert.equal(stepRepeatableAmount("1000", 1), "1000");
    assert.equal(stepRepeatableAmount("1001", -1), "1000");
    assert.equal(stepRepeatableAmount("1.5", 1), "2");
});

test("Repeatable uses Daily settings steppers and centers the infinity glyph", () => {
    const card = read("src/components/quest/RepeatableQuestCard/RepeatableQuestCard.tsx");
    const css = read("src/components/quest/RepeatableQuestCard/RepeatableQuestCard.css");
    const dailyCss = read("src/components/quest/DailyQuestSettings/DailyQuestSettings.css");
    assert.ok(card.includes('../DailyQuestSettings/DailyQuestSettings.css'));
    assert.equal(card.split('className="daily-settings__stepper"').length - 1, 2);
    assert.ok(card.includes('className="daily-settings__target-input repeatable-quest__input"'));
    assert.ok(card.includes('stepRepeatableAmount(current, -1)'));
    assert.ok(card.includes('stepRepeatableAmount(current, 1)'));
    assert.ok(card.includes('disabled={busy || amount.trim() === "" || parsedAmount <= 1}'));
    assert.ok(card.includes('disabled={busy || parsedAmount >= 1000}'));
    assert.ok(dailyCss.includes('.daily-settings__target-input::-webkit-inner-spin-button'));
    assert.ok(dailyCss.includes('appearance: textfield'));
    assert.ok(css.includes('transform: translateY(-2px)'));
    for (const locale of ["en", "ru"]) {
        const copy = read("src/i18n/" + locale + ".ts");
        assert.ok(copy.includes('"repeatable.decreaseAmount":'));
        assert.ok(copy.includes('"repeatable.increaseAmount":'));
    }
});
