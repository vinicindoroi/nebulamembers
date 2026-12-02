import { z } from "zod";
import { accountSchema } from "./core";

type MetaAccountRow = z.infer<typeof accountSchema> & { enabled: boolean };
const cachedAccountsSchema = z.object({ rows: z.array(accountSchema), partial: z.boolean() });

export async function loadProfiles(userId: string) {
  const storage = await import("./storage.server");
  const { metaConfig, createMetaReader, MetaError } = await import("./api.server");
  const config = metaConfig();
  const rows = await storage.metaConnections(userId);
  const settings = await storage.metaAccountSettings(userId);
  const profiles = await Promise.all(rows.map(async (row) => {
    const base = { id: row.id, name: row.facebook_name, expiresAt: row.expires_at };
    const token = config ? await storage.metaTokenFor(row, userId) : null;
    if (!token || !config) return { ...base, reconnect: true, partial: false, accounts: [] as Array<MetaAccountRow>, token: null as string | null };
    try {
      const key = `accounts:bm:${config.version}:${row.id}`;
      const cached = await storage.cachedMeta(userId, key);
      const list = cached ? cachedAccountsSchema.parse(cached) : await createMetaReader(token).accounts();
      if (!cached) await storage.saveMetaCache(userId, key, { rows: list.rows.map((a) => ({ ...a })), partial: list.partial }, "retryAt" in list && typeof list.retryAt === "string" ? list.retryAt : null);
      return { ...base, reconnect: false, partial: list.partial, token, accounts: list.rows.map((a) => ({ ...a, enabled: settings.get(a.id) ?? true })) };
    } catch (error) {
      if (error instanceof MetaError && error.reconnect) return { ...base, reconnect: true, partial: false, accounts: [] as Array<MetaAccountRow>, token: null as string | null };
      throw error;
    }
  }));
  return { configured: !!config, config, profiles };
}

