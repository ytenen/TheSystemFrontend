import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { createHash } from "node:crypto";
import { isMentorId, isMentorChoice, readMentorChoice, saveMentorChoice } from "../src/utils/mentorPreference.ts";
const read = path => readFileSync(new URL("../" + path, import.meta.url));
const source = path => read(path).toString("utf8");

test("mentor choices are validated, and none is distinct from never selected", () => {
    for (const id of ["caesar", "capitano", "cha", "toji"]) assert.equal(isMentorId(id), true);
    assert.equal(isMentorId("none"), false);
    assert.equal(isMentorChoice("none"), true);
    assert.equal(isMentorChoice("unknown"), false);
    assert.equal(isMentorChoice(null), false);
});

test("mentor preference survives reload and stays separate per player", () => {
    const previous = globalThis.localStorage;
    const map = new Map();
    globalThis.localStorage = { getItem: key => map.get(key) ?? null, setItem: (key, value) => map.set(key, value) };
    try {
        assert.equal(readMentorChoice(1), null);
        assert.equal(saveMentorChoice(1, "caesar"), true);
        assert.equal(readMentorChoice(1), "caesar");
        assert.equal(readMentorChoice(2), null);
        assert.equal(saveMentorChoice(2, "none"), true);
        assert.equal(readMentorChoice(2), "none");
        assert.equal(readMentorChoice(1), "caesar");
        assert.equal(saveMentorChoice(1, "cha"), true);
        assert.equal(readMentorChoice(1), "cha");
        assert.equal(saveMentorChoice(1, "toji"), true);
        assert.equal(readMentorChoice(1), "toji");
        assert.equal(readMentorChoice(2), "none");
        assert.equal(saveMentorChoice(1, "bad"), false);
        map.set("theSystem.mentor.v1.1", "invalid");
        assert.equal(readMentorChoice(1), null);
    } finally {
        if (previous === undefined) delete globalThis.localStorage;
        else globalThis.localStorage = previous;
    }
});

test("unavailable local storage does not prevent using the dashboard", () => {
    const previous = globalThis.localStorage;
    globalThis.localStorage = { getItem: () => { throw Error("blocked"); }, setItem: () => { throw Error("blocked"); } };
    try {
        assert.equal(readMentorChoice(1), null);
        assert.equal(saveMentorChoice(1, "capitano"), false);
    } finally {
        if (previous === undefined) delete globalThis.localStorage;
        else globalThis.localStorage = previous;
    }
});

test("source art and animation layers retain exact original bytes", () => {
    const assets = {
        "caesar.webp": "ca00f30703b791fb9f1d4b495134168995b1274a",
        "caesar-blink.png": "86928fed6fd1b7482990cb9d2658cc8baa092c7a",
        "capitano.webp": "2764d1284fc98921a5e03edd1cf3ebdc68f3e707",
        "capitano-wide.webp": "90b252b6d61e60fe6910fff1f7b29c869b538410",
        "capitano-breath.png": "f7601ae2cfc9efbce5b4a2b39c0d26f59f563929",
        "cha.webp": "7482819148948bdf60380e3423a21e9df5021537",
        "cha-blink.webp": "2436d18f99f6adf86a49e2b327796b1d5aacfc26",
        "toji.jpg": "2d1d6a7bee828f186f4e830133ade0169d9f780f",
    };
    const gitBlobHash = bytes => createHash("sha1").update("blob " + bytes.length + "\0").update(bytes).digest("hex");
    for (const [name, expected] of Object.entries(assets)) assert.equal(gitBlobHash(read("public/mentors/" + name)), expected);
    const sprite = Buffer.concat(Array.from({length:5}, (_, i) => read("assets/mentor-source/cha-breathe." + i + ".bin")));
    assert.equal(gitBlobHash(sprite), "dc29cb71e089bbd94a9cddfa4be6c8f6cc83fe60");
});

test("only selected mentors activate paired layout and scoped themes", () => {
    const dashboard = source("src/pages/DashboardPage/DashboardPage.tsx");
    const css = source("src/pages/DashboardPage/DashboardPage.css");
    const themes = source("src/styles/mentorThemes.css");
    assert.match(dashboard, /setMentorPickerOpen\(choice === null\)/);
    assert.match(dashboard, /data-mentor=\{activeMentor \?\? undefined\}/);
    assert.match(dashboard, /activeMentor && activeMentor !== "capitano" && activeMentor !== "toji" && <MentorScene/);
    assert.match(dashboard, /activeMentor === "capitano" && <CapitanoBackground/);
    assert.match(css, /\[data-mentor\] \.hunter-profile__stats \{ grid-template-columns: minmax\(0, 1fr\)/);
    for (const id of ["caesar", "capitano", "cha", "toji"]) assert.ok(themes.includes('data-mentor="' + id + '"'));
    assert.doesNotMatch(themes, /:root/);
});

test("picker uses native modal focus handling and offers explicit no-mentor choice", () => {
    const picker = source("src/components/mentor/MentorPicker.tsx");
    assert.match(picker, /showModal\(\)/);
    assert.match(picker, /onSelect\("none"\)/);
    assert.match(picker, /onCancel=/);
});

test("all mentor animations support reduced motion and no prototype quotes or scripts", () => {
    const scene = source("src/components/mentor/MentorScene.tsx");
    const css = source("src/components/mentor/MentorScene.css");
    for (const name of ["caesar-camera","capitano-exhale","cha-blink","cha-breathe"]) assert.ok(css.includes("@keyframes " + name));
    assert.match(css, /prefers-reduced-motion/);
    assert.doesNotMatch(scene, /dangerouslySetInnerHTML|iframe|<blockquote/i);
    assert.doesNotMatch(css, /base64|https?:\/\//);
    const pkg = JSON.parse(source("package.json"));
    assert.match(pkg.scripts.predev, /prepare-mentor-assets/);
    assert.match(pkg.scripts.prebuild, /prepare-mentor-assets/);
});

test("mentor scenes have no manual pause control and Capitano has an aligned wide background", () => {
    const scene = source("src/components/mentor/MentorScene.tsx");
    const css = source("src/components/mentor/MentorScene.css");
    assert.doesNotMatch(scene, /setPaused|data-paused|mentor\.pause|mentor\.resume|mentor-panel__footer/);
    assert.doesNotMatch(css, /data-paused|mentor-panel__footer/);
    assert.match(css, /\.capitano-mentor__art\s*\{[^}]*object-fit:contain/);
    assert.match(css, /prefers-reduced-motion: reduce/);
    for (const language of ["en", "ru"]) {
        assert.doesNotMatch(source("src/i18n/" + language + ".ts"), /mentor\.(pause|resume)/);
    }
});

test("Capitano wide hall reserves a safe right-side UI and cleans up decorative motion", () => {
    const css = source("src/components/mentor/MentorScene.css");
    const layout = source("src/pages/DashboardPage/DashboardPage.css");
    const component = source("src/components/mentor/CapitanoBackground.tsx");
    const motion = source("src/components/mentor/capitanoEnvironment.ts");
    assert.match(css, /\.capitano-background\s*\{[^}]*position: fixed;[^}]*z-index: -1/);
    assert.match(css, /width: max\(100%, 177\.683vh\)/);
    assert.match(layout, /width: min\(680px, calc\(100vw - max\(52vw, 92\.4vh\) - 24px\)\)/);
    assert.match(css, /left:25\.0%; top:34\.8%; width:6\.8%/);
    assert.match(component, /return startEnvironmentMotion\(image, layer\)/);
    assert.match(component, /capitano-wide\.webp/);
    assert.match(motion, /cancelAnimationFrame\(raf\)/);
    assert.match(motion, /removeEventListener\("change", start\)/);
    assert.match(motion, /prefers-reduced-motion/);
    assert.equal((motion.match(/"kind": "flag"/g) ?? []).length, 6);
    assert.equal((motion.match(/"kind": "fire"/g) ?? []).length, 11);
});

test("Toji uses the original shrine artwork as a background with independently aligned rain", () => {
    const dashboard = source("src/pages/DashboardPage/DashboardPage.tsx");
    const component = source("src/components/mentor/TojiBackground.tsx");
    const css = source("src/components/mentor/TojiBackground.css");
    const layout = source("src/pages/DashboardPage/DashboardPage.css");
    const picker = source("src/components/mentor/MentorPicker.css");
    assert.match(dashboard, /activeMentor === "toji" && <TojiBackground/);
    assert.match(component, /mentorAsset\("toji\.jpg"\)/);
    assert.match(component, /return startRainMotion\(canvas\)/);
    assert.match(css, /aspect-ratio: 1671 \/ 941/);
    assert.match(css, /width: max\(100%, 177\.577vh\)/);
    assert.match(css, /position: fixed;[\s\S]*z-index: -1/);
    assert.match(css, /prefers-reduced-motion: reduce/);
    assert.match(css, /\.toji-background\s*\{[^}]*position: fixed;[^}]*inset: 0;[^}]*z-index: -1;/);
    assert.doesNotMatch(css, /@media\s*\([^)]*min-(?:width|aspect-ratio)/);
    assert.match(layout, /\.dashboard-page\[data-mentor="toji"\] \.dashboard-page__profile-layout\s*\{[^}]*width: min\(100%, clamp\(360px, calc\(100vw - max\(58vw, 103vh\) - 24px\), 640px\)\);[^}]*margin-left: auto;/);
    assert.match(picker, /repeat\(4, minmax\(0, 1fr\)\)/);
    for (const language of ["en", "ru"]) {
        assert.match(source("src/i18n/" + language + ".ts"), /"mentor\.tojiTheme"/);
    }
});

