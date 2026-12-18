/** Hide slot-opening notices without suppressing other member notifications. */
export function isMemberNotificationVisible(notification: { title?: string | null }): boolean {
  return notification.title !== "Abriu um horário na agenda";
}