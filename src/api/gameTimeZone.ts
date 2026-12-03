/** Validate an IANA timezone; unsupported local abbreviations are omitted. */
export function validGameTimeZone(value: unknown): string | null {
    if (typeof value !== "string" || !value || value !== value.trim()) return null;
    try {
        new Intl.DateTimeFormat("en-US", { timeZone: value });
        return value;
    } catch {
        return null;
    }
}

export function getGameTimeZone(): string | null {
    try {
        return validGameTimeZone(Intl.DateTimeFormat().resolvedOptions().timeZone);
    } catch {
        return null;
    }
}
