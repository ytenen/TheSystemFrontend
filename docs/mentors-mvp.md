# Animated mentors MVP

- Selection is a client-side cosmetic preference, per authenticated player ID and local browser/WebView. Explicit `none` retains the default dashboard; missing/invalid selection prompts on entry. "Later" does not persist a choice.
- Caesar: antique gold and marble; Capitano: icy steel; Cha Hae-In: gold and indigo. Themes are scoped to Dashboard, including its drawers and notifications. The existing player and quest API are unchanged.
- Original portraits and animation layers were extracted from the user-provided HTML prototypes. No quotes, prototype HTML, inline scripts or third-party network requests are included. Static selection thumbnails, one animated scene once selected. Animations run automatically; system reduced-motion CSS is retained. Capitano uses a tall, center-cropped desktop frame with proportional animation layers; narrow layouts retain the landscape composition.
- The large Cha breathing sprite is stored in five raw binary parts due to upload transport limitations. `npm run dev` / `npm run build` reconstruct the original WebP with a SHA-256 check. The generated output is ignored by Git.
- Local preference is not synchronized between Web and Tauri or across machines. A backend preference can be added in a later iteration if desired.
- Character/art rights should be reviewed before public distribution.
- Manual acceptance: first login, later vs explicit none, switching all three mentors, account separation, logout, RU/EN, portrait animation alignment, reduced motion, desktop and narrow widths, avatar/crop, Daily progress and rewards, Web/Tauri relaunch. CI does not replace manual visual testing.
