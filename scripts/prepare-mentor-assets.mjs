import { createHash } from "node:crypto";
import { existsSync, readFileSync, writeFileSync } from "node:fs";

// Store the original large sprite as 5 binary parts due to transport limitations.
const expected = "23408e3c63c0b8fc957b78e26069ea9278b7a29bff13fe6d7788dbe97ae62804";
const output = new URL("../public/mentors/cha-breathe.webp", import.meta.url);
const bytes = Buffer.concat(Array.from({ length: 5 }, (_, index) =>
    readFileSync(new URL("../assets/mentor-source/cha-breathe." + index + ".bin", import.meta.url))
));
const digest = buffer => createHash("sha256").update(buffer).digest("hex");
if (digest(bytes) !== expected) throw new Error("Mentor sprite integrity check failed");
if (!existsSync(output) || digest(readFileSync(output)) !== expected) writeFileSync(output, bytes);
