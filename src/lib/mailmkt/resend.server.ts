const RESEND_API_URL = "https://api.resend.com";

function getSecret(): string | null {
  return (
    process.env["MAILMKT_KEYS_SECRET"] ||
    process.env["STRIPE_KEYS_SECRET"] ||
    process.env["META_TOKENS_SECRET"] ||
    null
  );
}

async function aesKey(secret: string): Promise<CryptoKey> {
  const raw = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(secret));
  return crypto.subtle.importKey("raw", raw, "AES-GCM", false, ["encrypt", "decrypt"]);
}

const toB64 = (bytes: Uint8Array) => {
  let s = "";
  for (const b of bytes) s += String.fromCharCode(b);
  return btoa(s);
};

const fromB64 = (b64: string) => Uint8Array.from(atob(b64), (c) => c.charCodeAt(0));

export async function encryptResendKey(plain: string, userId: string): Promise<string> {
  const clean = plain.trim();
  if (!clean) return "";
  const secret = getSecret();
  if (!secret) return clean;

  const iv = crypto.getRandomValues(new Uint8Array(12));
  const ct = new Uint8Array(
    await crypto.subtle.encrypt(
      { name: "AES-GCM", iv, additionalData: new TextEncoder().encode(userId) },
      await aesKey(secret),
      new TextEncoder().encode(clean),
    ),
  );
  const packed = new Uint8Array(iv.length + ct.length);
  packed.set(iv, 0);
  packed.set(ct, iv.length);
  return `enc1:${toB64(packed)}`;
}

export async function decryptResendKey(stored: string, userId: string): Promise<string> {
  if (!stored) return "";
  if (!stored.startsWith("enc1:")) return stored;
  const secret = getSecret();
  if (!secret) {
    throw new Error("Chave de criptografia do servidor ausente para descriptografar a API key do Resend.");
  }
  const buf = fromB64(stored.slice(5));
  const pt = await crypto.subtle.decrypt(
    { name: "AES-GCM", iv: buf.subarray(0, 12), additionalData: new TextEncoder().encode(userId) },
    await aesKey(secret),
    buf.subarray(12),
  );
  return new TextDecoder().decode(pt);
}

export function maskApiKey(plainOrMasked: string): string {
  const clean = plainOrMasked.trim();
  if (!clean) return "";
  if (clean.length <= 8) return "••••••••";
  return `${clean.slice(0, 5)}••••••••${clean.slice(-4)}`;
}

export function generateWebhookSecret(): string {
  const bytes = crypto.getRandomValues(new Uint8Array(20));
  const hex = Array.from(bytes, (b) => b.toString(16).padStart(2, "0")).join("");
  return `mmkt_${hex}`;
}

export interface ResendDomain {
  id: string;
  name: string;
  status: string;
  region?: string;
}

export async function verifyResendConnection(apiKey: string): Promise<{
  ok: boolean;
  sendingOnly?: boolean;
  domains: ResendDomain[];
  error?: string;
}> {
  const clean = apiKey.trim();
  if (!clean) return { ok: false, domains: [], error: "Informe a API Key do Resend." };

  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), 12000);
  try {
    const res = await fetch(`${RESEND_API_URL}/domains`, {
      method: "GET",
      headers: { Authorization: `Bearer ${clean}` },
      signal: ctrl.signal,
    });
    const data = await res.json().catch(() => null) as { data?: ResendDomain[]; message?: string; name?: string } | null;

    if (res.ok) {
      return { ok: true, domains: Array.isArray(data?.data) ? data.data : [] };
    }

    // Resend restricted "Sending access" keys return 401/403 on /domains with restricted_api_key
    if (res.status === 401 && data?.name === "restricted_api_key") {
      return {
        ok: true,
        sendingOnly: true,
        domains: [],
      };
    }

    return {
      ok: false,
      domains: [],
      error: data?.message || `Resend respondeu HTTP ${res.status}`,
    };
  } catch (e) {
    return {
      ok: false,
      domains: [],
      error: e instanceof Error ? e.message : "Erro de rede ao conectar no Resend.",
    };
  } finally {
    clearTimeout(timer);
  }
}

export async function sendResendEmail(params: {
  apiKey: string;
  from: string;
  to: string | string[];
  subject: string;
  html: string;
  text?: string;
  replyTo?: string;
}): Promise<{ ok: boolean; id?: string; statusCode: number; error?: string }> {
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), 15000);

  try {
    const body: Record<string, unknown> = {
      from: params.from,
      to: Array.isArray(params.to) ? params.to : [params.to],
      subject: params.subject,
      html: params.html,
    };
    if (params.text?.trim()) body.text = params.text;
    if (params.replyTo?.trim()) body.reply_to = params.replyTo.trim();

    const res = await fetch(`${RESEND_API_URL}/emails`, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${params.apiKey.trim()}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify(body),
      signal: ctrl.signal,
    });

    const data = await res.json().catch(() => null) as { id?: string; message?: string } | null;
    if (!res.ok) {
      return {
        ok: false,
        statusCode: res.status,
        error: data?.message || `Resend erro HTTP ${res.status}`,
      };
    }

    return {
      ok: true,
      id: data?.id,
      statusCode: res.status,
    };
  } catch (e) {
    return {
      ok: false,
      statusCode: 0,
      error: e instanceof Error ? e.message : "Falha de rede ao chamar Resend",
    };
  } finally {
    clearTimeout(timer);
  }
}
