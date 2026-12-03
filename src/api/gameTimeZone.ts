/** Send only a validated IANA timezone; Backend uses its pinned zone otherwise. */
export function getGameTimeZone(): string | null {
    try {
        const zone = Intl.DateTimeFormat().resolvedOptions().timeZone;
        if (typeof zone !== "string" || !zone || zone !== zone.trim()) {
            return null;
        }
        // Throws for unrecognized names, including arbitrary local abbreviations.
        new Intl.DateTimeFormat("en-US", { timeZone: zone });
        return zone;
    } catch {
        return null;
    }
}
