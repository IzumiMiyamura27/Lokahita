import { fuzzyNameScore } from "./fuzzy";

export interface DarpanKycResult {
  configured: boolean;
  provider: string;
  verified: boolean;
  active: boolean;
  officialName: string | null;
  nameMatchScore: number | null;
  message: string;
}

/**
 * Option 1: Pluggable Live KYC Darpan Registry Verification Adapter.
 * Supports Surepass, Sandbox.co.in, or Setu when DARPAN_API_KEY is configured in .env.local.
 * When unconfigured, returns { configured: false } cleanly so OCR + Admin review handle it.
 */
export async function verifyDarpanWithKycProvider(
  darpanId: string,
  expectedName: string,
): Promise<DarpanKycResult> {
  const apiKey = process.env.DARPAN_API_KEY?.trim();
  const provider = (process.env.DARPAN_KYC_PROVIDER ?? "surepass").trim().toLowerCase();

  if (!apiKey) {
    return {
      configured: false,
      provider,
      verified: false,
      active: false,
      officialName: null,
      nameMatchScore: null,
      message: "Live Darpan KYC API not configured (set DARPAN_API_KEY to enable auto-registry lookup)",
    };
  }

  try {
    let endpoint = "https://kyc-api.surepass.io/api/v1/corporate/ngo-darpan";
    const headers: Record<string, string> = {
      "Content-Type": "application/json",
      Authorization: `Bearer ${apiKey}`,
    };
    let payload: Record<string, string> = { id_number: darpanId };

    if (provider === "sandbox") {
      endpoint = "https://api.sandbox.co.in/kyc/ngo-darpan/verify";
      headers["x-api-key"] = apiKey;
      headers["x-api-version"] = "1.0";
      if (process.env.DARPAN_API_SECRET) headers["Authorization"] = process.env.DARPAN_API_SECRET;
      payload = { darpan_id: darpanId };
    } else if (provider === "setu") {
      endpoint = "https://dg-sandbox.setu.co/api/verify/darpan";
      headers["x-client-id"] = process.env.DARPAN_CLIENT_ID ?? "";
      headers["x-client-secret"] = apiKey;
      payload = { darpanId };
    }

    const res = await fetch(endpoint, {
      method: "POST",
      headers,
      body: JSON.stringify(payload),
      signal: AbortSignal.timeout(7000),
    });

    const data = (await res.json().catch(() => ({}))) as {
      success?: boolean;
      data?: {
        ngo_name?: string;
        name?: string;
        registered_name?: string;
        status?: string;
        active?: boolean;
      };
      message?: string;
    };

    if (!res.ok || data.success === false) {
      return {
        configured: true,
        provider,
        verified: false,
        active: false,
        officialName: null,
        nameMatchScore: 0,
        message: data.message || `Darpan ID ${darpanId} could not be verified with ${provider}`,
      };
    }

    const officialName = data.data?.ngo_name || data.data?.registered_name || data.data?.name || null;
    const active = data.data?.active ?? (data.data?.status ? /active|verified/i.test(data.data.status) : true);
    const nameMatchScore = officialName ? Math.round(fuzzyNameScore(expectedName, officialName) * 10) / 10 : null;
    const verified = Boolean(active && (nameMatchScore === null || nameMatchScore >= 70));

    return {
      configured: true,
      provider,
      verified,
      active,
      officialName,
      nameMatchScore,
      message: verified
        ? `Verified via ${provider}: ${officialName ?? darpanId}`
        : `Registry mismatch via ${provider}: official name "${officialName ?? "unknown"}"`,
    };
  } catch (err) {
    return {
      configured: true,
      provider,
      verified: false,
      active: false,
      officialName: null,
      nameMatchScore: null,
      message: `KYC lookup unavailable: ${err instanceof Error ? err.message : "network error"}`,
    };
  }
}
