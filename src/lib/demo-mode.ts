/** URL opt-in only controls the demo UI; it never grants admin access. */
export function canShowDemoMode(hostname: string, dev: unknown, isAdmin: boolean): boolean {
  const production = ["nebulamembers.lovable.app", "nebulamembers.online", "www.nebulamembers.online"].includes(hostname.toLowerCase());
  return isAdmin && (!production || dev === 1 || dev === "1");
}