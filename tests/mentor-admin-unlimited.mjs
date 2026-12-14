import { PGlite } from "@electric-sql/pglite";
import fs from "node:fs";
import assert from "node:assert/strict";
// Regra: o admin marca quantas calls quiser consigo mesmo; alunos seguem com 1 por semana e 1 ativa por vez.
const db = new PGlite();
const admin = '00000000-0000-0000-0000-000000000001';
const student = '00000000-0000-0000-0000-000000000002';
await db.exec(`CREATE ROLE anon; CREATE ROLE authenticated; CREATE SCHEMA auth;
CREATE FUNCTION auth.uid() RETURNS uuid LANGUAGE sql AS $$ SELECT '${admin}'::uuid $$;
CREATE TYPE app_role AS ENUM ('admin','user');
CREATE TABLE user_roles(user_id uuid, role app_role);
INSERT INTO user_roles VALUES ('${admin}','admin');
CREATE FUNCTION public.has_role(_u uuid, _r app_role) RETURNS boolean LANGUAGE sql STABLE AS $$ SELECT EXISTS (SELECT 1 FROM user_roles WHERE user_id=_u AND role=_r) $$;
CREATE FUNCTION public.can_access_mentor_schedule(uuid) RETURNS boolean LANGUAGE sql AS $$ SELECT true $$;
CREATE TABLE profiles(id uuid PRIMARY KEY);
INSERT INTO profiles VALUES ('${admin}'),('${student}');
CREATE TABLE notifications(title text, content text, audience text, sent_at timestamptz, recipient_id uuid);
CREATE TABLE mentor_schedule_settings(id int, timezone text, slot_minutes int, enabled boolean, min_notice_hours int, max_days_ahead int, blocked_dates date[]);
INSERT INTO mentor_schedule_settings VALUES(1,'America/Sao_Paulo',60,true,0,60,'{}');
CREATE TABLE member_group_members(member_id uuid PRIMARY KEY,group_id uuid);
CREATE TABLE mentor_extra_slots(starts_at timestamptz);
CREATE TABLE mentor_blocked_slots(starts_at timestamptz);
CREATE TABLE mentor_availability(weekday int, start_time time, end_time time);
CREATE TABLE mentor_bookings(id uuid DEFAULT gen_random_uuid() PRIMARY KEY,user_id uuid,starts_at timestamptz,ends_at timestamptz,status text DEFAULT 'booked',notes text,makeup_pending boolean DEFAULT false);
`);
await db.exec(fs.readFileSync('supabase/migrations/20261214163500_admin_unlimited_self_calls.sql','utf8'));
await db.exec(`CREATE TRIGGER mentor_weekly_limit BEFORE INSERT OR UPDATE OF starts_at, user_id, status ON mentor_bookings FOR EACH ROW EXECUTE FUNCTION enforce_mentor_week();`);
const day = (n, h = 15) => { const d = new Date(Date.now() + n * 86400_000); d.setUTCHours(h, 0, 0, 0); return d.toISOString(); };
const add = (uid, at) => db.query("SELECT admin_add_call($1,$2,'booked',NULL)", [uid, at]);

// Admin: várias calls futuras, inclusive na mesma semana e no mesmo dia.
await add(admin, day(1, 15));
await add(admin, day(1, 17));
await add(admin, day(2, 15));
assert.equal((await db.query("SELECT count(*)::int n FROM mentor_bookings WHERE user_id=$1", [admin])).rows[0].n, 3);
// O mesmo horário continua bloqueado.
await assert.rejects(add(admin, day(1, 15)), /Já existe uma call nesse horário/);
// Marcar para si mesmo não gera aviso.
assert.equal((await db.query("SELECT count(*)::int n FROM notifications")).rows[0].n, 0);
// As semanas do admin não aparecem como ocupadas na tela dele.
assert.equal((await db.query("SELECT * FROM mentor_my_booked_weeks()")).rows.length, 0);

// Aluno: continua com uma call ativa por vez e uma por semana.
await add(student, day(3, 15));
await assert.rejects(add(student, day(40, 15)), /já tem uma call marcada/);
await assert.rejects(
  db.query("INSERT INTO mentor_bookings(user_id,starts_at,ends_at,status) VALUES($1,$2,$3,'booked')", [student, day(3, 19), day(3, 20)]),
  /Já existe uma call nesta semana/,
);
assert.equal((await db.query("SELECT count(*)::int n FROM notifications WHERE recipient_id=$1", [student])).rows[0].n, 1);
await db.close();
console.log('Admin self-calls: unlimited per week and at once, slot clash still blocked; students keep both limits.');
