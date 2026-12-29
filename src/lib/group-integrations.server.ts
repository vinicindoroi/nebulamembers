import { firstName, sharedOwner } from "./group-integrations";

const TABLES = { stripe: "student_stripe_connections", meta: "student_meta_connections" } as const;
export type IntegrationOwner = { ownerId: string; shared: boolean; ownerName: string | null };

/**
 * Group peers read (never manage) the Stripe/Meta connection of whoever connected it.
 * Call only after the approved-member check; every write keeps using the caller's own id.
 */
export async function integrationOwner(userId: string, kind: keyof typeof TABLES): Promise<IntegrationOwner> {
  const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
  const db = supabaseAdmin as any;
  const fail = () => new Error("Não foi possível consultar as conexões do seu grupo.");
  const self: IntegrationOwner = { ownerId: userId, shared: false, ownerName: null };
  const own = await db.from(TABLES[kind]).select("user_id").eq("user_id", userId).limit(1);
  if (own.error) throw fail();
  if (own.data?.length) return self;
  const groups = await db.from("member_group_members").select("group_id").eq("member_id", userId);
  if (groups.error) throw fail();
  const groupIds = (groups.data ?? []).map((g: { group_id: string }) => g.group_id);
  if (!groupIds.length) return self;
  const peers = await db.from("member_group_members").select("member_id").in("group_id", groupIds).neq("member_id", userId);
  if (peers.error) throw fail();
  const peerIds = [...new Set((peers.data ?? []).map((p: { member_id: string }) => p.member_id))];
  if (!peerIds.length) return self;
  const conns = await db.from(TABLES[kind]).select("user_id, connected_at").in("user_id", peerIds);
  if (conns.error) throw fail();
  const ownerId = sharedOwner(userId, false, (conns.data ?? []).map((c: { user_id: string; connected_at: string }) => ({ userId: c.user_id, connectedAt: c.connected_at })));
  if (ownerId === userId) return self;
  const { data: profile } = await db.from("profiles").select("full_name").eq("id", ownerId).maybeSingle();
  return { ownerId, shared: true, ownerName: firstName(profile?.full_name) };
}
