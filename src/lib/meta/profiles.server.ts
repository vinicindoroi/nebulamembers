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
    const none = { ...base, reconnect: true, partial: false, accounts: [] as Array<MetaAccountRow>, token: null as string | null, secret: null as string | null };
    const token = ownApp || nebulaLogin ? await storage.metaTokenFor(row, userId) : null;
    if (!token) return none;
    const secret = row.app_secret_ciphertext ? await decryptMetaToken(row.app_secret_ciphertext, userId) : null;
    try {
      const key = `accounts:bm:${version}:${row.id}`;
      const cached = await storage.cachedMeta(userId, key);
      const list = cached ? cachedAccountsSchema.parse(cached) : await createMetaReader(token, secret).accounts();
      if (!cached) await storage.saveMetaCache(userId, key, { rows: list.rows.map((a) => ({ ...a })), partial: list.partial }, "retryAt" in list && typeof list.retryAt === "string" ? list.retryAt : null);
      return { ...base, reconnect: false, partial: list.partial, token, secret, accounts: list.rows.map((a) => ({ ...a, enabled: settings.get(a.id) ?? true })) };
    } catch (error) {
      if (error instanceof MetaError && error.reconnect) return none;
      throw error;
    }
  }));
  return { configured: !!process.env["META_TOKENS_SECRET"], nebulaLogin, version, profiles };
}
