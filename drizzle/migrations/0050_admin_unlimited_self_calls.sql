-- Admins (o mentor) podem ter quantas calls quiserem em seu próprio nome: sem limite semanal e sem "uma call por vez".
-- O bloqueio de dois agendamentos no mesmo horário continua valendo para todos.
CREATE OR REPLACE FUNCTION public.enforce_mentor_week()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $fn$
DECLARE gid uuid; tz text;
BEGIN
  IF NEW.status <> 'booked' THEN RETURN NEW; END IF;
  IF public.has_role(NEW.user_id, 'admin') THEN RETURN NEW; END IF;
  IF TG_OP = 'UPDATE' THEN
    IF NEW.starts_at IS NOT DISTINCT FROM OLD.starts_at AND NEW.user_id IS NOT DISTINCT FROM OLD.user_id AND OLD.status = 'booked' THEN RETURN NEW; END IF;
  END IF;
  PERFORM pg_advisory_xact_lock(hashtext('mentor_booking'));
  SELECT group_id INTO gid FROM public.member_group_members WHERE member_id = NEW.user_id LIMIT 1;
  SELECT timezone INTO tz FROM public.mentor_schedule_settings WHERE id = 1;
  tz := coalesce(tz, 'America/Sao_Paulo');
  IF EXISTS (
    SELECT 1 FROM public.mentor_bookings b
    WHERE b.id IS DISTINCT FROM NEW.id AND b.status IN ('booked','done')
      AND date_trunc('week', b.starts_at AT TIME ZONE tz) = date_trunc('week', NEW.starts_at AT TIME ZONE tz)
      AND (b.user_id = NEW.user_id OR (gid IS NOT NULL AND b.user_id IN (SELECT member_id FROM public.member_group_members WHERE group_id = gid)))
  ) THEN
    RAISE EXCEPTION 'Já existe uma call nesta semana. Escolha um dia da próxima semana.';
  END IF;
  RETURN NEW;
END $fn$;

CREATE OR REPLACE FUNCTION public.mentor_my_booked_weeks()
 RETURNS TABLE(week_start date)
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $fn$
  SELECT DISTINCT date_trunc('week', b.starts_at AT TIME ZONE coalesce((SELECT timezone FROM public.mentor_schedule_settings WHERE id = 1), 'America/Sao_Paulo'))::date
  FROM public.mentor_bookings b
  WHERE b.status IN ('booked','done')
    AND NOT public.has_role(auth.uid(), 'admin')
    AND (b.user_id = auth.uid() OR b.user_id IN (
      SELECT peer.member_id FROM public.member_group_members me
      JOIN public.member_group_members peer ON peer.group_id = me.group_id
      WHERE me.member_id = auth.uid()));
$fn$;

CREATE OR REPLACE FUNCTION public.admin_add_call(_user_id uuid, _starts_at timestamptz, _status text DEFAULT 'done', _notes text DEFAULT NULL)
RETURNS uuid
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $fn$
DECLARE
  s public.mentor_schedule_settings;
  ends timestamptz;
  new_id uuid;
BEGIN
  IF NOT public.has_role(auth.uid(), 'admin') THEN RAISE EXCEPTION 'Sem permissão.'; END IF;
  IF _status NOT IN ('done','booked') THEN RAISE EXCEPTION 'Status inválido.'; END IF;
  IF NOT EXISTS (SELECT 1 FROM public.profiles WHERE id = _user_id) THEN RAISE EXCEPTION 'Aluno não encontrado.'; END IF;
  SELECT * INTO s FROM public.mentor_schedule_settings WHERE id = 1;
  ends := _starts_at + make_interval(mins => coalesce(s.slot_minutes, 60));
  PERFORM pg_advisory_xact_lock(hashtext('mentor_booking'));
  IF _status = 'booked' THEN
    IF ends <= now() THEN RAISE EXCEPTION 'Esse horário já passou. Registre como realizada.'; END IF;
    IF NOT public.has_role(_user_id, 'admin') AND EXISTS (SELECT 1 FROM public.mentor_bookings b WHERE b.user_id = _user_id AND b.status = 'booked' AND b.ends_at > now()) THEN
      RAISE EXCEPTION 'Esse aluno já tem uma call marcada.';
    END IF;
    IF EXISTS (SELECT 1 FROM public.mentor_bookings b WHERE b.status = 'booked' AND b.starts_at < ends AND b.ends_at > _starts_at) THEN
      RAISE EXCEPTION 'Já existe uma call nesse horário.';
    END IF;
  END IF;
  INSERT INTO public.mentor_bookings (user_id, starts_at, ends_at, status, notes)
  VALUES (_user_id, _starts_at, ends, _status, nullif(left(trim(coalesce(_notes,'')),1000),''))
  RETURNING id INTO new_id;
  UPDATE public.mentor_bookings SET makeup_pending = false WHERE user_id = _user_id AND makeup_pending;
  IF _status = 'booked' AND _user_id IS DISTINCT FROM auth.uid() THEN
    INSERT INTO public.notifications(title, content, audience, sent_at, recipient_id)
    VALUES ('Call marcada pelo mentor',
      'Sua call foi marcada para ' || to_char(_starts_at AT TIME ZONE coalesce(s.timezone,'America/Sao_Paulo'), 'DD/MM "às" HH24:MI') || '.',
      'user', now(), _user_id);
  END IF;
  RETURN new_id;
END $fn$;

CREATE OR REPLACE FUNCTION public.book_mentor_call(_starts_at timestamp with time zone, _notes text DEFAULT NULL::text)
 RETURNS uuid
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $fn$
DECLARE
  s public.mentor_schedule_settings;
  uid uuid := auth.uid();
  local_ts timestamp;
  ends timestamptz;
  ok boolean;
  extra boolean;
  makeup boolean;
  new_id uuid;
BEGIN
  IF uid IS NULL THEN RAISE EXCEPTION 'Faça login para agendar.'; END IF;
  SELECT * INTO s FROM public.mentor_schedule_settings WHERE id = 1;
  IF s IS NULL OR NOT s.enabled THEN RAISE EXCEPTION 'Agendamentos estão fechados no momento.'; END IF;
  IF NOT public.can_access_mentor_schedule(uid) THEN
    RAISE EXCEPTION 'Seu plano não inclui agendamento de calls.';
  END IF;
  ends := _starts_at + make_interval(mins => s.slot_minutes);
  SELECT EXISTS (SELECT 1 FROM public.mentor_extra_slots e WHERE e.starts_at = _starts_at) INTO extra;
  SELECT EXISTS (SELECT 1 FROM public.mentor_bookings m WHERE m.user_id = uid AND m.status = 'cancelled' AND m.makeup_pending) INTO makeup;
  IF _starts_at < now() THEN RAISE EXCEPTION 'Esse horário já passou.'; END IF;
  IF (_starts_at AT TIME ZONE coalesce(s.timezone, 'America/Sao_Paulo'))::date <= (now() AT TIME ZONE coalesce(s.timezone, 'America/Sao_Paulo'))::date THEN
    RAISE EXCEPTION 'Não é possível marcar call para o mesmo dia. Escolha a partir de amanhã.';
  END IF;
  IF NOT extra THEN
    IF NOT makeup AND _starts_at < now() + make_interval(hours => s.min_notice_hours) THEN
      RAISE EXCEPTION 'Esse horário exige pelo menos % horas de antecedência.', s.min_notice_hours;
    END IF;
    IF _starts_at > now() + make_interval(days => s.max_days_ahead) THEN
      RAISE EXCEPTION 'Esse horário está fora do período disponível.';
    END IF;
    local_ts := _starts_at AT TIME ZONE s.timezone;
    IF local_ts::date = ANY (s.blocked_dates) THEN RAISE EXCEPTION 'Esse dia não está disponível.'; END IF;
    IF EXISTS (SELECT 1 FROM public.mentor_blocked_slots x WHERE x.starts_at = _starts_at) THEN
      RAISE EXCEPTION 'Esse horário não está disponível.';
    END IF;
    SELECT EXISTS (
      SELECT 1 FROM public.mentor_availability a
      WHERE a.weekday = extract(dow FROM local_ts)::int
        AND local_ts::time >= a.start_time
        AND local_ts::time + make_interval(mins => s.slot_minutes) <= a.end_time
        AND local_ts::time + make_interval(mins => s.slot_minutes) > local_ts::time
        AND (extract(epoch FROM (local_ts::time - a.start_time))::int % (s.slot_minutes * 60)) = 0
    ) INTO ok;
    IF NOT ok THEN RAISE EXCEPTION 'Esse horário não está disponível.'; END IF;
  END IF;

  PERFORM pg_advisory_xact_lock(hashtext('mentor_booking'));
  IF NOT public.has_role(uid, 'admin') AND EXISTS (SELECT 1 FROM public.mentor_bookings b WHERE b.user_id = uid AND b.status = 'booked' AND b.ends_at > now()) THEN
    RAISE EXCEPTION 'Você já tem uma call marcada. Cancele-a para marcar outra.';
  END IF;
  IF EXISTS (SELECT 1 FROM public.mentor_bookings b WHERE b.status = 'booked' AND b.starts_at < ends AND b.ends_at > _starts_at) THEN
    RAISE EXCEPTION 'Esse horário acabou de ser reservado. Escolha outro.';
  END IF;
  INSERT INTO public.mentor_bookings (user_id, starts_at, ends_at, notes)
  VALUES (uid, _starts_at, ends, nullif(left(trim(coalesce(_notes, '')), 1000), ''))
  RETURNING id INTO new_id;
  UPDATE public.mentor_bookings SET makeup_pending = false WHERE user_id = uid AND makeup_pending;
  RETURN new_id;
END;
$fn$;
