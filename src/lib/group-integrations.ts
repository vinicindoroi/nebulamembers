export type PeerConnection = { userId: string; connectedAt: string };

/**
 * Whose connection a member reads: their own always wins; otherwise the oldest
 * connection among the peers of their group. Falls back to the member (no connection).
 */
export function sharedOwner(userId: string, hasOwn: boolean, peers: PeerConnection[]): string {
  if (hasOwn) return userId;
  const sorted = peers
    .filter((p) => p.userId !== userId)
    .sort((a, b) => Date.parse(a.connectedAt) - Date.parse(b.connectedAt) || a.userId.localeCompare(b.userId));
  return sorted[0]?.userId ?? userId;
}

export function firstName(fullName: string | null | undefined): string | null {
  return fullName?.trim().split(/\s+/)[0] || null;
}
