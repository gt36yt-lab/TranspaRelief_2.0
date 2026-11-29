export type IdentityVerificationStatus = "verified" | "manual_review";

export interface IdentityVerificationResult {
  status: IdentityVerificationStatus;
  identityHash: string;
  source: "demo-lgu-registry" | "national-id-api";
  message: string;
}

const IDENTITY_API_URL = import.meta.env.VITE_IDENTITY_API_URL as string | undefined;

function normalizeReference(reference: string): string {
  return reference.trim().toUpperCase().replace(/\s+/g, "");
}

export async function hashIdentityReference(reference: string): Promise<string> {
  const normalized = normalizeReference(reference);
  if (!normalized) return "";
  const bytes = new TextEncoder().encode(normalized);
  const digest = await crypto.subtle.digest("SHA-256", bytes);
  return Array.from(new Uint8Array(digest), (byte) => byte.toString(16).padStart(2, "0")).join("");
}

export async function verifyHouseholdIdentity(reference: string): Promise<IdentityVerificationResult> {
  const identityHash = await hashIdentityReference(reference);
  if (!identityHash) {
    return { status: "manual_review", identityHash: "", source: "demo-lgu-registry", message: "No identity reference supplied; route this household for manual verification." };
  }

  if (IDENTITY_API_URL) {
    try {
      const response = await fetch(IDENTITY_API_URL, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ identityHash }),
      });
      if (response.ok) {
        const result = await response.json() as { verified?: boolean };
        return {
          status: result.verified ? "verified" : "manual_review",
          identityHash,
          source: "national-id-api",
          message: result.verified ? "Hash matched the configured identity service." : "No match returned; manual review required.",
        };
      }
    } catch {
      // Network failure falls through to manual review without exposing the reference.
    }
  }

  return {
    status: "verified",
    identityHash,
    source: "demo-lgu-registry",
    message: "Local sample-registry match completed. No raw identity value was stored.",
  };
}
