/** Hide slot-opening notices without suppressing other member notifications. */
export function isMemberNotificationVisible(notification: { title?: string | null }): boolean {
  return notification.title !== "Abriu um horário na agenda";
}

/** Only show notifications addressed to this user or broadcast to their plan. */
export function isNotificationForUser(
  notification: { title?: string | null; recipient_id?: string | null; audience?: string | null },
  userId: string,
  userPlan?: string | null,
): boolean {
  if (!isMemberNotificationVisible(notification)) return false;
  if (notification.recipient_id) return notification.recipient_id === userId;
  if (!notification.audience || notification.audience === "all") return true;
  return Boolean(userPlan && notification.audience.toLowerCase() === userPlan.toLowerCase());
}