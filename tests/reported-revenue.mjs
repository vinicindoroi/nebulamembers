import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { PGlite } from "@electric-sql/pglite";

const db = new PGlite();
const owner = "2be34cbd-88f6-4a35-88df-ccf15f2060fb";
const other = "11111111-1111-4111-8111-111111111111";
await db.exec(`
  CREATE ROLE authenticated;
  CREATE ROLE service_role;
  CREATE SCHEMA auth;
  CREATE FUNCTION auth.uid() RETURNS uuid LANGUAGE sql AS $$ SELECT current_setting('test.uid', true)::uuid $$;
  CREATE FUNCTION public.is_member_approved() RETURNS boolean LANGUAGE sql AS $$ SELECT current_setting('test.approved', true) = 'true' $$;
  GRANT USAGE ON SCHEMA auth TO authenticated;
  CREATE TABLE public.profiles (id uuid PRIMARY KEY);
  INSERT INTO public.profiles VALUES ('${owner}'), ('${other}');
`);
await db.exec(readFileSync(new URL("../drizzle/migrations/0043_member_reported_revenue.sql", import.meta.url), "utf8"));
await db.exec(`SET ROLE authenticated; SET test.uid = '${owner}'; SET test.approved = 'true';`);
assert.deepEqual((await db.query("SELECT amount_brl FROM public.member_reported_revenue")).rows, [{ amount_brl: "12567128.00" }]);
await assert.rejects(db.exec("UPDATE public.member_reported_revenue SET amount_brl = 0"), /permission denied/);
await db.exec(`SET test.uid = '${other}';`);
assert.equal((await db.query("SELECT * FROM public.member_reported_revenue")).rows.length, 0);
await db.exec(`SET test.uid = '${owner}'; SET test.approved = 'false';`);
assert.equal((await db.query("SELECT * FROM public.member_reported_revenue")).rows.length, 0);
await db.close();
console.log("reported-revenue: exact owner total, isolation, approval and service-only writes OK");