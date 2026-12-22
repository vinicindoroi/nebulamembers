/** URL opt-in only controls the demo UI; it never grants admin access. */
export function canShowDemoMode(hostname: string, dev: unknown, isAdmin: boolean): boolean {
  const production = ["nebulamembers.lovable.app", "nebulamembers.online", "www.nebulamembers.online"].includes(hostname.toLowerCase());
  return isAdmin && (!production || dev === 1 || dev === "1");
}

/** Presentation uses the same demo sales without changing real data or permissions. */
export function shouldUseDemoSales(presentation: boolean, manualDemo: boolean, isAdmin: boolean): boolean {
  return presentation || (manualDemo && isAdmin);
}