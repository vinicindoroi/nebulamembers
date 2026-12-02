<!-- LOVABLE:BEGIN -->
> [!IMPORTANT]
> This project is connected to [Lovable](https://lovable.dev). Avoid rewriting
> published git history — force pushing, or rebasing/amending/squashing commits
> that are already pushed — as it rewrites history on Lovable's side and the
> user will likely lose their project history.
>
> Commits you push to the connected branch sync back to Lovable and show up in
> the editor, so keep the branch in a working state.
<!-- LOVABLE:END -->
- Mount the shared edge shader only after hydration in the member shell; read its palette from semantic CSS tokens, cap rendering at 30fps, and pause hidden/reduced-motion animation to keep every tab consistent and lightweight.

- Scope funnel-editor visual rules under `.funnel-studio`, but inherit the platform's semantic colors and Plus Jakarta Sans typography so the workspace stays visually consistent.
- Route funnel connections between perpendicular anchors with corner-aware cubic curves so branches bend concavely toward their destination.
- Keep existing funnel connection anchors fixed when nodes move; users reposition anchors manually.
- Store member classification tags and assignments in separate admin-only RLS tables; tags must never grant access or become editable through student profiles.
- Use the shared member-groups hook and grouping helpers in administrative screens; one persisted group catalog and membership mapping prevents divergent assignments between Members and Scheduling.
- Enforce group weekly booking limits through a database trigger shared by reservations and admin rescheduling; group peers see each other's upcoming calls and Meet link only via SECURITY DEFINER `my_group_bookings`/`my_call_link` (first name only), while group catalog and membership tables stay admin-only.
- Persist course banner order and timing in app_settings, store images in the private course-banners bucket with signed URLs, and share the query between admin and catalog so changes remain synchronized.
- Derive per-member and per-group lesson counts from lesson_progress through one shared hook and pure helper, so every admin screen reports identical numbers and duplicate progress rows never double-count.
- Funnel Tracker (ported from TRACKLY) uses tracker_* tables scoped by workspace_id = owner user id; public ingestion via /api/public/tracker-event/$userId and /funnel-tracker.js, kept separate from the funnel-builder 'funnels' tables.
- Send mentor-flow notifications (waitlist openings, call notes, lesson-question answers, call ratings) from database triggers into `notifications`, so every write path notifies consistently without client code.
- Gurufucker (ported from project "gm") keeps per-user config, jobs and logs in gurufucker_* tables; Utmify sends run server-side (fireGuruNow and the per-minute /api/public/jobs/gurufucker cron) so automatic sends continue with the page closed, and funnel/currency/payload rules live in the pure src/lib/gurufucker/core.ts covered by tests/gurufucker.mjs.
- Gate every member route in `_app.tsx` on approval (`isAwaitingApproval` in src/lib/approval.ts, covered by tests/approval.mjs): non-admin accounts with a pending plan see only the waiting screen, so new signups never reach platform content before an admin assigns a level.
- Enforce that same gate in the database through `public.is_member_approved()` (SECURITY DEFINER, reads only `auth.uid()`, never a passed-in user id): catalog, community, forum, notification, lesson-interaction and mentor-slot policies plus the `lesson_content`, `lessons_public` and `public_profiles` views all require it, so a pending account reads nothing even when it skips the UI and calls the API directly. Keep the predicate self-scoped, and cover it with tests/approval-db.mjs.
- Per-plan tab access lives in `plans_config` features.tabs (legacy *_access keys kept in sync) and is resolved only by src/lib/plan-access.ts (tests/plan-access.mjs); schedule access stays in mentor_schedule_settings.allowed_plans, and duplicating a plan calls `admin_copy_plan_access` so content plan lists include the copy.
- Installment payment reminders live in admin-managed `payment_reminders` rows (members only read their own, gated by `is_member_approved()`); status, monthly schedule and visibility windows come only from src/lib/payment-reminders.ts (tests/payment-reminders.mjs) so admin and student screens agree.
- Students connect their own Stripe with a restricted read-only key (`rk_*`) stored AES-GCM-encrypted (STRIPE_KEYS_SECRET) in `student_stripe_connections`, readable only by server functions after `is_member_approved()`; sales totals, top countries/campaigns, the history date-range validation and daily series come only from src/lib/stripe-sales.ts (tests/stripe-sales.mjs), and the WebGL globe is lazy-loaded behind ClientOnly so SSR never imports it.

- Instantiate Stripe request queues inside each server-function invocation, sharing only within that invocation; Worker requests cannot safely await another request’s queued I/O.
- Keep login constellation motion in a decorative client-mounted canvas using semantic palette tokens, capped at 24fps and paused offscreen/hidden, with a static reduced-motion state, so visual effects never interfere with signing in.
- Keep Dashboard motion as abstract decorative contours separate from sales data, with semantic colors, a 24fps cap, offscreen/hidden pause and static reduced-motion rendering, so decoration never implies fabricated metrics.
- Render funnel folders through FunnelGlassFolder using existing folder assignments and real node previews; keep all items available in an expandable list so decorative fan previews never limit access.
- Enhance canvas toolbars through the shared CanvasDock wrapper without duplicating action handlers; fixed control slots and pointer-only transforms keep magnification lightweight and avoid layout shifts.
- Meta uses custom per-user Facebook Login for Business with caller-bound, single-use OAuth states and AES-GCM tokens bound to the user ID in server-only tables; approved-member checks precede access, and caches are keyed by user/account/dates/version to prevent cross-user data exposure.
- Keep the member loading screen decorative and independent of auth timing; its client-mounted canvas uses semantic tokens, a 24fps cap, hidden/offscreen pause, and static reduced-motion rendering without fake percentages or minimum wait times.
- Keep offer recreation guidance client-side in OfferCloneGuide, sourcing references only from the member's accessible offers; copying a prompt never implies an AI call or GitHub deployment.
- Stripe Health reuses the student's encrypted restricted key via getStripeHealth; metrics/status/simulator math live only in src/lib/stripe-health.ts (tests/stripe-health.mjs), and sections the key can't read (403) are reported as missing instead of failing the page.
- Stripe monitoring uses server-only restricted-key probes and owner-readable alert rows; new alert episodes notify through a database trigger, missing Account permission is explicit, and transport/auth failures never imply account suspension.
- Revenue goals use a separately cached member-scoped lifetime query and pure major-unit helper; paginate all charges with bounded-memory currency totals so date filters and period page caps cannot alter milestones or mix currencies. Persist the walked total per user in `stripe_lifetime_totals` (owner-read RLS, service-role writes) and serve it immediately, refreshing in the background only past its freshness window, so opening the Dashboard never waits on a full Stripe re-read.
- Convert milestone totals through the pure BRL helper and an authenticated exchange-rate function; cache only settled public quotes, expose their date/source, and show unavailable conversion rather than invent a rate.
- Keep member-reported historical BRL totals in `member_reported_revenue` with approved owner-read RLS and service-only writes; lifetime milestones may use this explicitly labelled total without altering Stripe sales or its refreshable cache.
- Globe country popups reuse period-filtered sales totals and the pure COBE-matched projection helper; hidden back-face markers cannot expose a popup.
- Hourly sales use the shared pure hourlySeries helper and the same fetched sales as daily history; aggregate 24 local-hour buckets within the selected range without extra Stripe calls or mixed currencies.
- Campaigns tab (ported from TRACKLY UI) reads Meta live per enabled ad account via src/lib/meta-campaigns.functions.ts with 15-min per-account cache (`rows:*` keys); sales/revenue come from Meta Pixel purchase actions (pure src/lib/meta/campaign-rows.ts, tests/meta-campaign-rows.mjs), and writes verify the node belongs to an enabled account of the caller before calling Meta.
- Multiple Facebook profiles per member live in student_meta_connections (unique user_id+facebook_user_id); per-account on/off in student_meta_account_settings; profile loading is shared in src/lib/meta/profiles.server.ts.
