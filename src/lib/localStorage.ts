const SAFE_STORAGE_BUDGET_BYTES = 3.5 * 1024 * 1024;

function storedBytes(excludeKey?: string): number {
  if (typeof window === "undefined") return 0;
  let bytes = 0;
  for (let index = 0; index < window.localStorage.length; index += 1) {
    const key = window.localStorage.key(index);
    if (!key || key === excludeKey) continue;
    bytes += (key.length + (window.localStorage.getItem(key)?.length ?? 0)) * 2;
  }
  return bytes;
}

export function ensureStorageCapacity(key: string, value: string): void {
  const projectedBytes = storedBytes(key) + (key.length + value.length) * 2;
  if (projectedBytes > SAFE_STORAGE_BUDGET_BYTES) {
    throw new Error("Browser storage is nearly full. Remove old records or use a smaller evidence image.");
  }
}

export function writeLocalStorageJson(key: string, value: unknown): void {
  if (typeof window === "undefined") throw new Error("Browser storage is unavailable.");
  const serialized = JSON.stringify(value);
  ensureStorageCapacity(key, serialized);
  try {
    window.localStorage.setItem(key, serialized);
  } catch {
    throw new Error("Could not save this record in browser storage. Remove older records and try again.");
  }
}
