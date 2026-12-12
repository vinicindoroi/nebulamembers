# Funnel Tracker

- Funnel Tracker windows and their comparison window come only from src/lib/funnel-tracker/period.ts (tests/funnel-tracker-period.mjs); an incomplete or inverted custom range queries nothing and shows "—" instead of numbers, and `deltaTone` colors deltas (refusals are lower-is-better). Counts render without decimals.
- Funnel Tracker picks the approved-payment and generated-payment steps only through src/lib/funnel-tracker/conversion-steps.ts (tests/funnel-tracker-conversion.mjs): free-form step names are matched by words, falling back to the last step, so custom names never zero the paid count.
