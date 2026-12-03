import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const source = readFileSync(new URL("../src/components/quest/DailyQuestCard/DailyQuestCard.tsx", import.meta.url), "utf8");
const styles = readFileSync(new URL("../src/components/quest/DailyQuestCard/DailyQuestCard.css", import.meta.url), "utf8");

test("Daily Quest reward tags are visible outside the collapsible body", () => {
    const reward = source.indexOf('<QuestRewardTags expReward={quest.expReward} statXpRewards={quest.statXpRewards} />');
    const toggleEnd = source.indexOf('</button>', source.indexOf('className="daily-quest__toggle"'));
    const bodyStart = source.indexOf('className={`daily-quest__body');
    assert.ok(toggleEnd > 0 && reward > toggleEnd && reward < bodyStart,
        "Reward tags must be a sibling between the toggle and the collapsible body");
    assert.equal(source.match(/<QuestRewardTags\b/g)?.length, 1,
        "Reward tags should not be duplicated inside expanded content");
});

test("reward summary has mobile-safe spacing and wrapping", () => {
    assert.match(source, /className="daily-quest__reward-summary"/);
    assert.match(styles, /\.daily-quest__reward-summary\s*\{/);
    assert.match(styles, /\.daily-quest__reward-summary \.quest-reward-tags\s*\{\s*flex-wrap:\s*wrap/);
    assert.match(styles, /@media \(max-width:\s*520px\)/);
});

test("reward badges have breathing room below the header on desktop and mobile", () => {
    assert.match(styles, /\\.daily-quest__reward-summary\\s*\\{\\s*padding:\\s*var\\(--space-sm\\) var\\(--space-lg\\) var\\(--space-md\\)/);
    assert.match(styles, /@media \\(max-width:\\s*520px\\)[\\s\\S]*?\\.daily-quest__reward-summary\\s*\\{\\s*padding:\\s*var\\(--space-sm\\) var\\(--space-md\\) var\\(--space-md\\)/);
});

test("refreshing Daily progress preserves the mounted expanded card", () => {
    const dashboard = readFileSync(new URL("../src/pages/DashboardPage/DashboardPage.tsx", import.meta.url), "utf8");

    // The card's expanded state is local: hiding it during a GET resets that state.
    assert.match(source, /const \\[expanded, setExpanded\\] = useState\\(false\\)/);
    assert.match(dashboard, /\\{dailyQuest && \\(\\s*<DailyQuestCard/);
    assert.doesNotMatch(dashboard, /\\{!questLoading && dailyQuest && \\(/);

    // A loading label should appear only when there is no quest to keep visible.
    assert.match(dashboard, /\\{questLoading && !dailyQuest && \\(/);

    // Still refetch authoritative state from Backend after a confirmed POST.
    const progressFlow = dashboard.slice(
        dashboard.indexOf("async function submitProgress("),
        dashboard.indexOf("function handleQuestProgress(")
    );
    assert.match(progressFlow, /await questApi\\.updateDailyProgress/);
    assert.match(progressFlow, /await refreshDailyQuest\\(\\)/);
});
