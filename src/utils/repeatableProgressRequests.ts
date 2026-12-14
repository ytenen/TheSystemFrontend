import type { RepeatableProgressRequest } from "../types/quest";

export interface PendingRepeatableProgressRequest extends RepeatableProgressRequest {
    playerId: number;
    questId: number;
    /** Client-side creation time; never sent to Backend. */
    createdAt: number;
}

const STORAGE_PREFIX = "theSystem.repeatableProgressPending.";

const uuidPattern = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

function storageKey(playerId: number): string {
    return STORAGE_PREFIX + playerId;
}

function validPlayerAndQuest(playerId: number, questId: number): boolean {
    return Number.isSafeInteger(playerId) && playerId > 0 &&
        Number.isSafeInteger(questId) && questId > 0;
}

/** A secure UUID is generated exactly once, for a new user action. */
export function newRepeatableProgressRequest(
    playerId: number,
    questId: number,
    amount: number
): PendingRepeatableProgressRequest {
    if (!validPlayerAndQuest(playerId, questId) ||
        !Number.isSafeInteger(amount) || amount < 1 || amount > 1000) {
        throw new Error("Invalid Repeatable progress action");
    }

    const cryptoApi = globalThis.crypto;
    let requestId: string | undefined;
    try {
        requestId = cryptoApi?.randomUUID?.();
    } catch {
        // Fall through to the cryptographically secure getRandomValues fallback.
    }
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

    return { playerId, questId, amount, requestId, createdAt: Date.now() };
}

/** Pending Repeatable requests intentionally have no age limit: Backend retains them permanently. */
export function readPendingRepeatableProgress(
    playerId: number
): PendingRepeatableProgressRequest | null {
    if (!Number.isSafeInteger(playerId) || playerId <= 0) return null;
    try {
        const raw = localStorage.getItem(storageKey(playerId));
        if (!raw) return null;
        const item: unknown = JSON.parse(raw);
        if (!item || typeof item !== "object") return null;
        const entry = item as Partial<PendingRepeatableProgressRequest>;
        return entry.playerId === playerId &&
            Number.isSafeInteger(entry.questId) && (entry.questId ?? 0) > 0 &&
            Number.isSafeInteger(entry.amount) && (entry.amount ?? 0) >= 1 && (entry.amount ?? 0) <= 1000 &&
            Number.isSafeInteger(entry.createdAt) && (entry.createdAt ?? 0) > 0 &&
            typeof entry.requestId === "string" && uuidPattern.test(entry.requestId)
            ? entry as PendingRepeatableProgressRequest
            : null;
    } catch {
        return null;
    }
}

/** Persist the exact payload before POST. Failure prevents the request from being sent. */
export function savePendingRepeatableProgress(item: PendingRepeatableProgressRequest): void {
    if (!validPlayerAndQuest(item.playerId, item.questId) ||
        !Number.isSafeInteger(item.amount) || item.amount < 1 || item.amount > 1000 ||
        !uuidPattern.test(item.requestId) || !Number.isSafeInteger(item.createdAt) || item.createdAt <= 0) {
        throw new Error("Invalid pending Repeatable request");
    }
    try {
        localStorage.setItem(storageKey(item.playerId), JSON.stringify(item));
        const stored = readPendingRepeatableProgress(item.playerId);
        if (stored?.requestId !== item.requestId) {
            throw new Error("Repeatable request persistence could not be verified");
        }
    } catch {
        throw new Error("Repeatable request could not be saved locally");
    }
}

/** A late response cannot clear a newer request for the same player. */
export function clearPendingRepeatableProgress(item: PendingRepeatableProgressRequest): void {
    try {
        if (readPendingRepeatableProgress(item.playerId)?.requestId === item.requestId) {
            localStorage.removeItem(storageKey(item.playerId));
        }
    } catch {
        // Storage is optional for clearing after a confirmed response.
    }
}
