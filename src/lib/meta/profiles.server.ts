import { z } from "zod";
import { accountSchema } from "./core";

type MetaAccountRow = z.infer<typeof accountSchema> & { enabled: boolean };
const cachedAccountsSchema = z.object({ rows: z.array(accountSchema), partial: z.boolean() });

export async function loadProfiles(userId: string) {
  const storage = await import("./storage.server");
  const { metaConfig, metaGraphVersion, createMetaReader, MetaError } = await import("./api.server");
  const { decryptMetaToken } = await import("./crypto.server");
  const nebulaLogin = !!metaConfig();
  const version = metaGraphVersion();
  const rows = await storage.metaConnections(userId);
  const settings = await storage.metaAccountSettings(userId);
  const profiles = await Promise.all(rows.map(async (row) => {
    // A connection made with the member's own app carries its own secret and never depends on the Nebula app.
    const ownApp = !!row.app_secret_ciphertext;
    const base = { id: row.id, name: row.facebook_name, expiresAt: row.expires_at, ownApp, appId: row.app_id, canManage: row.can_manage };
    const none = { ...base, reconnect: true, partial: false, error: null as string | null, accounts: [] as Array<MetaAccountRow>, token: null as string | null, secret: null as string | null };
    // One broken connection (Meta down, timeout, unreadable ciphertext) must not take the member's other connections down.
    try {
      const token = ownApp || nebulaLogin ? await storage.metaTokenFor(row, userId) : null;
      if (!token) return none;
      const secret = row.app_secret_ciphertext ? await decryptMetaToken(row.app_secret_ciphertext, userId, "app-secret") : null;
      // Own app = Business system user: only the accounts assigned to it (see createMetaReader().accounts).
      const key = `accounts:${ownApp ? "me" : "bm"}:${version}:${row.id}`;
      const cached = await storage.cachedMeta(userId, key);
      const list = cached ? cachedAccountsSchema.parse(cached) : await createMetaReader(token, secret).accounts({ businessEdges: !ownApp });
      if (!cached) await storage.saveMetaCache(userId, key, { rows: list.rows.map((a) => ({ ...a })), partial: list.partial }, "retryAt" in list && typeof list.retryAt === "string" ? list.retryAt : null);
      return { ...base, reconnect: false, partial: list.partial, error: null, token, secret, accounts: list.rows.map((a) => ({ ...a, enabled: settings.get(a.id) ?? true })) };
    } catch (error) {
      if (error instanceof MetaError && error.reconnect) return none;
      console.error("meta profile", row.id, error instanceof MetaError ? `code ${error.code}` : error instanceof Error ? error.name : "unknown");
      return { ...none, reconnect: false, partial: true, error: error instanceof MetaError ? error.message : "Não foi possível carregar esta conexão agora. Tente sincronizar em alguns minutos." };
    }
  }));
  // Profiles that can edit come first, so de-duplicated accounts (Dashboard, Campanhas, regras) use a connection allowed to change them.
  profiles.sort((a, b) => Number(b.canManage) - Number(a.canManage));
  return { configured: !!process.env["META_TOKENS_SECRET"], nebulaLogin, version, profiles };
}
