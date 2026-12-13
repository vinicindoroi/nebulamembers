import { Skeleton } from "@/components/ui/skeleton";

/**
 * Full-page loading skeleton — use while a page's data is in flight.
 * `variant` picks a pre-built layout so the skeleton roughly matches
 * what the real page looks like.
 */
export function PageSkeleton({ variant = "default" }: { variant?: "default" | "dashboard" | "form" | "cards" }) {
  return (
    <div className="space-y-6 w-full animate-in fade-in duration-300">
      {/* Header skeleton */}
      <div className="space-y-2">
        <Skeleton className="h-3 w-20 rounded-full" />
        <Skeleton className="h-7 w-48 rounded-lg" />
        <Skeleton className="h-4 w-72 rounded-full" />
      </div>

      {variant === "dashboard" && (
        <>
          {/* KPI row */}
          <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
            {Array.from({ length: 4 }).map((_, i) => (
              <Skeleton key={i} className="h-24 rounded-2xl" />
            ))}
          </div>
          {/* Main content */}
          <Skeleton className="h-80 rounded-2xl" />
        </>
      )}

      {variant === "form" && (
        <div className="grid lg:grid-cols-3 gap-5">
          <div className="lg:col-span-2 space-y-4">
            <Skeleton className="h-64 rounded-2xl" />
          </div>
          <Skeleton className="h-64 rounded-2xl" />
        </div>
      )}

      {variant === "cards" && (
        <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-4">
          {Array.from({ length: 6 }).map((_, i) => (
            <Skeleton key={i} className="h-40 rounded-2xl" />
          ))}
        </div>
      )}

      {variant === "default" && (
        <>
          <Skeleton className="h-48 rounded-2xl" />
          <div className="grid sm:grid-cols-2 gap-4">
            <Skeleton className="h-32 rounded-2xl" />
            <Skeleton className="h-32 rounded-2xl" />
          </div>
        </>
      )}
    </div>
  );
}
