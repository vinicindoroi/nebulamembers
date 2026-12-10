// One header for every member page: icon tile (same icon as the sidebar), a small group label,
// title, subtitle and actions on the right. Keeps all tabs visually consistent with the dashboard.
import type { ReactNode } from "react";
import type { LucideIcon } from "lucide-react";

export function PageHeader({ icon: Icon, eyebrow, title, badge, subtitle, actions, className = "" }: {
  icon: LucideIcon;
  eyebrow?: string;
  title: ReactNode;
  badge?: ReactNode;
  subtitle?: ReactNode;
  actions?: ReactNode;
  className?: string;
}) {
  return (
    <header className={`nb-page-head ${className}`}>
      <div className="flex min-w-0 flex-1 items-center gap-4">
        <span className="nb-page-icon" aria-hidden><Icon className="h-5 w-5" /></span>
        <div className="min-w-0">
          {eyebrow && <p className="nb-eyebrow">{eyebrow}</p>}
          <h1 className="flex flex-wrap items-center gap-2 text-2xl font-semibold leading-tight tracking-tight sm:text-[1.75rem]">
            {title}
            {badge}
          </h1>
          {subtitle && <div className="mt-1 max-w-2xl text-sm text-muted-foreground">{subtitle}</div>}
        </div>
      </div>
      {actions && <div className="flex flex-wrap items-center gap-2">{actions}</div>}
    </header>
  );
}

/** Small "Beta" tag shared by the tools still in beta. */
export function BetaBadge() {
  return <span className="nb-beta">Beta</span>;
}

/** Shared empty state: icon tile, a short title, one line of guidance and an optional action. */
export function EmptyState({ icon: Icon, title, text, action, className = "" }: {
  icon: LucideIcon;
  title: ReactNode;
  text?: ReactNode;
  action?: ReactNode;
  className?: string;
}) {
  return (
    <div className={`nb-empty ${className}`}>
      <span className="nb-page-icon" aria-hidden><Icon className="h-5 w-5" /></span>
      <div className="space-y-1">
        <p className="text-sm font-medium">{title}</p>
        {text && <div className="mx-auto max-w-md text-sm text-muted-foreground">{text}</div>}
      </div>
      {action}
    </div>
  );
}
