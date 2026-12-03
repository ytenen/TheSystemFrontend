import type { ProgressRequest } from "../types/quest";

export interface PendingProgressRequest extends ProgressRequest {
    playerId: number;
    /** Client-side creation time; never sent to Backend. */
    createdAt: number;
}

const MAX_SAFE_RETRY_AGE_MS = 80 * 24 * 60 * 60 * 1000;

/** Server retains idempotency records for 90 days; stop retrying earlier. */
export function canRetryPending(request: PendingProgressRequest, now = Date.now()): boolean {
    const age = now - request.createdAt;
    return Number.isFinite(age) && age >= 0 && age < MAX_SAFE_RETRY_AGE_MS;
}

const STORAGE_PREFIX = "theSystem.dailyProgressPending.";

function storageKey(playerId: number): string {
    return STORAGE_PREFIX + playerId;
}

const uuidPattern = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

/** A UUID is generated exactly once, at the beginning of a new user action. */
export function newProgressRequest(
    playerId: number, action: string, amount: number
): PendingProgressRequest {
    if (!Number.isSafeInteger(playerId) || playerId <= 0 ||
        !action.trim() || !Number.isSafeInteger(amount) || amount <= 0) {
        throw new Error("Invalid progress action");
    }
    // getRandomValues is available in WebViews even when randomUUID is
    // restricted to secure contexts. Never use Math.random for request IDs.
    const cryptoApi = globalThis.crypto;
    let requestId: string | undefined = cryptoApi?.randomUUID?.();
    if (!requestId && cryptoApi?.getRandomValues) {
        const bytes = cryptoApi.getRandomValues(new Uint8Array(16));
        bytes[6] = (bytes[6] & 0x0f) | 0x40;
        bytes[8] = (bytes[8] & 0x3f) | 0x80;
        const hex = Array.from(bytes, byte => byte.toString(16).padStart(2, "0")).join("");
        requestId = [
            hex.slice(0, 8), hex.slice(8, 12), hex.slice(12, 16),
            hex.slice(16, 20), hex.slice(20),
        ].join("-");
    }
    if (!requestId || !uuidPattern.test(requestId)) {
        throw new Error("Secure UUID generation is unavailable");
    }
    return { playerId, action, amount, requestId, createdAt: Date.now() };
}

export function readPendingProgress(playerId: number): PendingProgressRequest | null {
    try {
        const raw = localStorage.getItem(storageKey(playerId));
        if (!raw) return null;
        const item: unknown = JSON.parse(raw);
        if (!item || typeof item !== "object") return null;
        const entry = item as Partial<PendingProgressRequest>;
        return entry.playerId === playerId &&
            typeof entry.action === "string" && entry.action.trim().length > 0 &&
            Number.isSafeInteger(entry.amount) && (entry.amount ?? 0) > 0 &&
            Number.isSafeInteger(entry.createdAt) && (entry.createdAt ?? 0) > 0 &&
            typeof entry.requestId === "string" && uuidPattern.test(entry.requestId)
            ? entry as PendingProgressRequest
            : null;
    } catch {
        return null;
    }
}

/** Cache before POST: after a network error, reload or desktop restart, retry the same UUID. */
export function savePendingProgress(item: PendingProgressRequest): void {
    try {
        localStorage.setItem(storageKey(item.playerId), JSON.stringify(item));
    } catch {
        // In-memory React state still blocks duplicate clicks when storage is disabled.
    }
}

/** Never clear a newer request's record with a late response from an older one. */
export function clearPendingProgress(item: PendingProgressRequest): void {
    try {
        if (readPendingProgress(item.playerId)?.requestId === item.requestId) {
            localStorage.removeItem(storageKey(item.playerId));
        }
    } catch {
        // Storage is optional.
    }
}
