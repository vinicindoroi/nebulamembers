import assert from "node:assert/strict";
import { buildMetaStatus, orgsWithIssues, parseMetaStatusFeed, parseMetaStatusOrgs } from "../src/lib/meta-status.ts";

const svc = (name, status, time = null) => ({ id: 1, name, status, time, feature_flags: [] });
const raw = [
  { id: "ads-manager", name: "Facebook Ads Manager", rss_file_paths: ["outage-events-feed-ads-manager.rss"], services: [svc("Ads Delivery", "No known issues"), svc("Ads Reporting", "Resolved", "2026-12-14T06:55:17Z")] },
  { id: "audience-network", name: "Meta Audience Network", rss_file_paths: ["outage-events-feed-audience-network.rss"], services: [svc("Monetization Manager", "High disruptions", "2026-12-14T14:49:14Z"), svc("Revenue Reporting", "Some disruptions", "2026-12-14T12:11:13Z")] },
  { id: "graph-api", name: "Graph API", rss_file_paths: ["../evil.rss"], services: [svc("Core", "Something new")] },
  { id: "bad id!", name: "x", services: [] },
  null,
];
const orgs = parseMetaStatusOrgs(raw);
assert.equal(orgs.length, 3);
assert.deepEqual(orgs[2].rssPaths, []); // unexpected paths are never fetched
assert.deepEqual(orgsWithIssues(orgs).map((o) => o.id), ["audience-network", "graph-api"]);

const feed = parseMetaStatusFeed(`<rss><channel><title>x</title>
<item><title>[High disruptions]: Monetization Manager</title><description>Some users are experiencing timeouts &amp; errors.</description></item>
<item><title>[Resolved]: Monetization Manager</title><description>Old one.</description></item>
</channel></rss>`);
assert.deepEqual(feed[0], { service: "Monetization Manager", description: "Some users are experiencing timeouts & errors." });

// Rule: "tudo ok" only when every service is fine (resolved counts as fine).
const fine = buildMetaStatus(orgs.slice(0, 1), {}, "t");
assert.equal(fine.ok, true);
assert.equal(fine.issues.length, 0);

// Rule: otherwise list which services are not ok and what the problem is.
const res = buildMetaStatus(orgs, { "audience-network": feed }, "t");
assert.equal(res.ok, false);
assert.deepEqual(res.issues.map((i) => i.service), ["Monetization Manager", "Revenue Reporting", "Core"]); // critical first
assert.equal(res.issues[0].product, "Meta Audience Network");
assert.equal(res.issues[0].severity, "critical");
assert.equal(res.issues[0].problem, "Some users are experiencing timeouts & errors.");
assert.equal(res.issues[1].status, "Instabilidade");
assert.equal(res.issues[1].problem, null); // no text published: issue still listed
assert.equal(res.issues[2].status, "Something new"); // unknown status is never treated as ok
assert.equal(res.issues[2].url, "https://metastatus.com/graph-api");
assert.deepEqual(parseMetaStatusOrgs("<html>"), []);
console.log("meta-status: ok");
