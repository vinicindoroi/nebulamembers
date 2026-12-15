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
- Stripe monitoring: server-only restricted-key probes, owner-readable alert rows notified by trigger; missing permission is explicit, transport/auth failures never imply suspension.
- Revenue goals: separately cached lifetime walk (bounded-memory, per-currency) persisted in `stripe_lifetime_totals` (owner-read, service writes), served immediately and refreshed in background past freshness, so date filters never alter milestones.
- Milestones convert via the pure BRL helper with settled public quotes (date/source shown), never invented.
- Member-reported historical BRL totals live in `member_reported_revenue` (approved owner-read, service writes), labelled, never mixed into Stripe sales or cache.
- Hourly sales: pure hourlySeries over the daily-history sales, 24 local-hour buckets, no extra calls.
- Campaigns/automation share scoped live Meta reads (15-min cache); Stripe sales match Meta IDs in UTMs before names; rows convert to Stripe currency, edits use native values; per-user student_meta_automation_* rules are simulation-first with 15-min cron, limits and history; writes verify ownership.
- Multi-profile Meta: student_meta_connections unique (user_id, facebook_user_id), per-account toggles in student_meta_account_settings, shared loader src/lib/meta/profiles.server.ts.
- Beta tabs (PRIVATE_BY_DEFAULT_TABS: /campaigns,/automation) stay admin-only until app_settings "tab_visibility" marks them public; enforced in AppShell and server functions.
- Dashboard/history/campaigns reuse the server-only Stripe range snapshot for five minutes, scoped by approved owner and connection version; reject incomplete coverage and slice ranges to avoid extra provider reads.

- Sales globe: keep COBE `mapSamples` at 30k or below (higher values silently corrupt southern-hemisphere land); framing (scale/offset) must go through `globeFrame`/`projectGlobePoint` so hover, radar ping and CSS limb stay aligned. The connected sales layout lives in the presentational SalesCommandView (props only, no fetching); visual effects never add arcs or lights that are not real sales/visits.
- Globe relief: countries with sales in the selected window are drawn as raised COBE markers on the exact land dots listed in the generated src/lib/country-dots.ts (scripts/gen-country-dots.mjs, tests/country-relief.mjs); regenerate it if GLOBE_MAP_SAMPLES changes. COBE lifts markers radially, which on screen drifts them away from the sphere centre; every marker sent with a non-zero `markerElevation` goes through `liftedLocation` (src/lib/globe-projection.ts, tests/globe-projection.mjs) with that same elevation, so raised dots sit exactly on their land dot, and hover/ping project at elevation 0. Relief still fades towards the limb; reduced motion keeps markers flat (they are not re-aimed there).
- Dashboard sections share one look: wrap each in `nb-panel`, head it with `SectionHead`, use `PeriodPill` for period switches and `nb-tile` for metric tiles (src/components/dashboard/DashUI.tsx); campaign rankings live only in the sales history, the globe panel owns countries. The dashboard greeting is passed to StripeSalesPanel: merged into the sales block (`intro`) while loading/connected, rendered as its own hero (`introStandalone`) when there are no sales to show.

- Member pages open with the shared `PageHeader` (sidebar icon, group eyebrow, title, subtitle, actions) and use `EmptyState` for empty lists (src/components/members/PageHeader.tsx); cards drawn as `border + bg-card` inside `.member-main` automatically get the dashboard glass, except form controls and the funnel/email editors.

- Tab changes: the route slot (`route-focus-enter`, keyed by path) fades in from a light blur and staggers the page root's children (`.dash` keeps its own choreography); the sidebar's active highlight is one `NavPill` that slides to `aria-current` links; `.route-progress` shows while the router loads. All of it is CSS and stops under reduced motion.

- Organização (/organizer) is split into src/components/organizer/* with rules in the pure src/lib/organizer.ts (tests/organizer.mjs: due dates, drop position, Eisenhower quadrants, filters, stats). Board data stays in the same per-project localStorage keys, read only after mount by `useOrganizer` (SSR renders a skeleton); array order is the card order inside each column, so drops go through `placeTask`. The team list is local labels for assigning tasks, never invitations.

- Course progress, next lesson, watch order (modules by position, then lessons) and catalog sorting come only from src/lib/course-progress.ts (tests/course-progress.mjs), used by `useCourses` and the course page; "Continuar" links open `/courses/$courseId?aula=<next lesson id>`, applied once on load. The catalog is streaming-style (src/components/courses/CatalogUI.tsx): a rotating Billboard of in-progress/new courses (only when there are no admin banners; pauses on hover/focus and under reduced motion) plus horizontal rows (continue, new, tags with 3+ courses, everything else, finished); searching swaps the rows for a results grid. The course page keeps the same look: a hero (art covers with a hidden title show whole, text below), module cards and an episode list; opening a lesson writes `?aula=` (replace) and shows the player in a full-width dark stage sized to the viewport (`.cd-stage`), with previous/next, "Concluir e avançar" and the collapsible lesson list (watch order) below it. `courses.banner_url` (optional wide image) feeds the Billboard and course hero, falling back to `cover_url`; the admin form only sends it when changed. While `?aula=` is open the member sidebar auto-collapses (like /funnels) and restores on leave without persisting the temporary state.

- An empty funnel canvas shows FunnelStarter: templates from the pure src/lib/funnel-templates.ts (tests/funnel-templates.mjs) become regular `funnel` nodes joined right-source → left-target, saved by the normal autosave. Student scheduling helpers (countdown, .ics export, next open days) live in src/lib/schedule-ui.ts (tests/schedule-ui.mjs); the .ics file is built in the browser and never syncs anything by itself.


- Uptime display helpers (relative time, interval label, site state/ordering with down first, summary tiles) live in src/lib/uptime-ui.ts (tests/uptime-ui.mjs); removing a monitored site always asks first. Stripe Health shows a status-tinted hero with a next step per HealthStatus and filters occurrences by kind client-side.

- MailMKT: see src/components/mailmkt/AGENTS.md.

- Funnel Tracker rules: see src/lib/funnel-tracker/AGENTS.md.
