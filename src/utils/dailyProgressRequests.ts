import type { ProgressRequest } from "../types/quest";

export interface PendingProgressRequest extends ProgressRequest {
    playerId: number;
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
    const requestId = globalThis.crypto?.randomUUID?.();
    if (!requestId || !uuidPattern.test(requestId)) {
        throw new Error("Secure UUID generation is unavailable");
    }
    return { playerId, action, amount, requestId };
}

export function readPendingProgress(playerId: number): PendingProgressRequest | null {
    try {
        const raw = sessionStorage.getItem(storageKey(playerId));
        if (!raw) return null;
        const item: unknown = JSON.parse(raw);
        if (!item || typeof item !== "object") return null;
        const entry = item as Partial<PendingProgressRequest>;
        return entry.playerId === playerId &&
            typeof entry.action === "string" && entry.action.trim().length > 0 &&
            Number.isSafeInteger(entry.amount) && (entry.amount ?? 0) > 0 &&
            typeof entry.requestId === "string" && uuidPattern.test(entry.requestId)
            ? entry as PendingProgressRequest
            : null;
    } catch {
        return null;
    }
}

/** Cache before POST: after a network error or reload, retry the same UUID. */
export function savePendingProgress(item: PendingProgressRequest): void {
    try {
        sessionStorage.setItem(storageKey(item.playerId), JSON.stringify(item));
    } catch {
        // In-memory React state still blocks duplicate clicks when storage is disabled.
    }
}

/** Never clear a newer request's record with a late response from an older one. */
export function clearPendingProgress(item: PendingProgressRequest): void {
    try {
        if (readPendingProgress(item.playerId)?.requestId === item.requestId) {
            sessionStorage.removeItem(storageKey(item.playerId));
        }
    } catch {
        // Storage is optional.
    }
}
