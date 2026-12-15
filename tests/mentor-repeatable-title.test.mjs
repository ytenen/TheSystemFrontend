import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { mentorRepeatableTitleKey } from "../src/utils/mentorRepeatableTitle.ts";
import { MENTOR_IDS } from "../src/utils/mentorPreference.ts";

test("each mentor has a distinct localized pushups title; no mentor and other actions use Backend", () => {
    const names = new Set();
    for (const id of MENTOR_IDS) {
        const key = mentorRepeatableTitleKey("pushups", id);
        assert.equal(key, "mentor.repeatable." + id);
        names.add(key);
        for (const locale of ["en", "ru"]) {
            const copy = readFileSync(new URL("../src/i18n/" + locale + ".ts", import.meta.url), "utf8");
            assert.ok(copy.includes('"' + key + '":'));
        }
        assert.equal(mentorRepeatableTitleKey("squats", id), null);
    }
    assert.equal(names.size, 4);
    assert.equal(mentorRepeatableTitleKey("pushups", null), null);
});

test("dashboard derives the display title without changing quest identity", () => {
    const dashboard = readFileSync(new URL("../src/pages/DashboardPage/DashboardPage.tsx", import.meta.url), "utf8");
    assert.ok(dashboard.includes("mentorRepeatableTitleKey(quest.action, activeMentor)"));
    assert.ok(dashboard.includes("return key ? t(key) : quest.title;"));
    assert.ok(dashboard.includes("displayTitle={repeatableTitle(quest)}"));
    assert.ok(dashboard.includes("quest={quest}"));
});
