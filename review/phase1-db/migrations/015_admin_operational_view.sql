-- Phase 1 / 015 — unified operational booking view for admins (depends on 009, 012, 013).
-- READ-ONLY function. Nothing is copied into bookings; revenue/commission stay computed from payments.
-- One row per real item, never per calendar day:
--   platform        : one row per bookings row (any status, cancelled included)
--   manual_booking  : one row per manual hall section / hourly slot / indivisible day the partner booked
--   manual_closure  : one row per section/day the partner closed (never shown as a customer booking)
--   manual_history  : partner activity log entries (creation / cancellation / end-time changes)
-- Customer contact details are returned only to admins (has_role check); the public availability
-- functions are untouched and still return state/reason only.

CREATE OR REPLACE FUNCTION public.admin_operational_bookings(_from date DEFAULT NULL, _to date DEFAULT NULL)
RETURNS TABLE(row_key text, source text, kind text, vendor_id uuid, business_name text, category text,
  package_name text, event_date date, section text, start_time text, end_time text, status text,
  customer_name text, customer_phone text, amount numeric, invoice_number text, booking_id uuid,
  created_at timestamptz, updated_at timestamptz, details jsonb)
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path TO 'public' AS $$
BEGIN
  IF auth.uid() IS NULL OR NOT public.has_role(auth.uid(), 'admin') THEN
    RAISE EXCEPTION 'not_authorized';
  END IF;
  RETURN QUERY
  WITH man AS (
    SELECT va.*, v.business_name AS bname, v.category::text AS cat, public.try_jsonb(va.manual_note) AS meta
      FROM public.vendor_availability va JOIN public.vendors v ON v.id = va.vendor_id
     WHERE va.manual_status IS NOT NULL
       AND (_from IS NULL OR va.date >= _from) AND (_to IS NULL OR va.date <= _to)
  )
  -- platform bookings
  SELECT 'b:' || b.id::text, 'platform'::text, 'customer_booking'::text, b.vendor_id, v.business_name,
         v.category::text, p.name, b.event_date,
         CASE WHEN v.category::text = 'hall' THEN COALESCE(b.booking_section::text, 'both') END,
         to_char(b.start_time, 'HH24:MI'), to_char(b.end_time, 'HH24:MI'), b.status::text,
         pr.display_name, pr.phone, b.total_price, NULL::text, b.id, b.created_at, b.updated_at,
         jsonb_strip_nulls(jsonb_build_object('cancelled_at', b.cancelled_at, 'cancellation_reason', b.cancellation_reason,
           'cancelled_by_role', b.cancelled_by_role, 'replaced_by_booking_id', b.replaced_by_booking_id,
           'paid_amount', b.paid_amount))
    FROM public.bookings b JOIN public.vendors v ON v.id = b.vendor_id
    LEFT JOIN public.packages p ON p.id = b.package_id
    LEFT JOIN public.profiles pr ON pr.user_id = b.customer_id
   WHERE (_from IS NULL OR b.event_date >= _from) AND (_to IS NULL OR b.event_date <= _to)
  UNION ALL
  -- hourly manual slots: one row per slot
  SELECT 'm:' || m.id::text || ':slot:' || (s->>'from'), 'manual', 'manual_booking', m.vendor_id, m.bname, m.cat,
         m.meta->>'package_label', m.date, NULL, s->>'from', s->>'to', m.manual_status::text,
         COALESCE(ms->>'customer_name', m.meta->>'customer_name'), m.meta->>'customer_phone',
         COALESCE(NULLIF(ms->>'amount','')::numeric,
                  CASE WHEN jsonb_array_length(m.manual_slots) = 1 THEN NULLIF(m.meta->>'amount','')::numeric END),
         COALESCE(ms->>'invoice_number', m.meta->>'invoice_number'), NULL::uuid,
         m.created_at, NULL::timestamptz, jsonb_strip_nulls(jsonb_build_object('label', m.meta->>'label'))
    FROM man m CROSS JOIN LATERAL jsonb_array_elements(m.manual_slots) s
    -- manual_slots keeps only from/to; the partner's per-slot details live in the note's slots list
    LEFT JOIN LATERAL (SELECT x FROM jsonb_array_elements(CASE WHEN jsonb_typeof(m.meta->'slots') = 'array' THEN m.meta->'slots' ELSE '[]'::jsonb END) x
                        WHERE ltrim(x->>'from','0') = ltrim(s->>'from','0') LIMIT 1) mx(ms) ON true
   WHERE public.is_hourly_category(m.cat) AND m.manual_status <> 'blocked'
     AND jsonb_typeof(m.manual_slots) = 'array'
  UNION ALL
  -- hall sections held separately: one row per held section
  SELECT 'm:' || m.id::text || ':' || x.sec, 'manual',
         CASE WHEN x.st = 'blocked' THEN 'manual_closure' ELSE 'manual_booking' END,
         m.vendor_id, m.bname, m.cat, m.meta->>'package_label', m.date, x.sec, m.meta->>'event_time', NULL,
         x.st::text,
         CASE WHEN x.st <> 'blocked' THEN m.meta->>'customer_name' END,
         CASE WHEN x.st <> 'blocked' THEN m.meta->>'customer_phone' END,
         CASE WHEN x.st <> 'blocked' THEN NULLIF(m.meta->>'amount','')::numeric END,
         CASE WHEN x.st <> 'blocked' THEN m.meta->>'invoice_number' END, NULL::uuid,
         m.created_at, NULL::timestamptz, jsonb_strip_nulls(jsonb_build_object('label', m.meta->>'label', 'text', m.meta->>'text'))
    FROM man m CROSS JOIN LATERAL (VALUES ('men', m.manual_men_status), ('women', m.manual_women_status)) x(sec, st)
   WHERE NOT public.is_hourly_category(m.cat)
     AND (m.manual_men_status IS NOT NULL OR m.manual_women_status IS NOT NULL) AND x.st IS NOT NULL
  UNION ALL
  -- indivisible day (whole hall, daily service, hourly whole-day closure or slot-less hourly booking)
  SELECT 'm:' || m.id::text || ':day', 'manual',
         CASE WHEN m.manual_status = 'blocked' THEN 'manual_closure' ELSE 'manual_booking' END,
         m.vendor_id, m.bname, m.cat, m.meta->>'package_label', m.date,
         CASE WHEN m.cat = 'hall' THEN 'both' END, m.meta->>'event_time', m.meta->>'end_time', m.manual_status::text,
         CASE WHEN m.manual_status <> 'blocked' THEN m.meta->>'customer_name' END,
         CASE WHEN m.manual_status <> 'blocked' THEN m.meta->>'customer_phone' END,
         CASE WHEN m.manual_status <> 'blocked' THEN NULLIF(m.meta->>'amount','')::numeric END,
         CASE WHEN m.manual_status <> 'blocked' THEN m.meta->>'invoice_number' END, NULL::uuid,
         m.created_at, NULL::timestamptz, jsonb_strip_nulls(jsonb_build_object('label', m.meta->>'label', 'text', m.meta->>'text'))
    FROM man m
   WHERE m.manual_men_status IS NULL AND m.manual_women_status IS NULL
     AND NOT (public.is_hourly_category(m.cat) AND m.manual_status <> 'blocked'
              AND jsonb_typeof(m.manual_slots) = 'array' AND jsonb_array_length(m.manual_slots) > 0)
  UNION ALL
  -- recorded history (creation, cancellation, end-time changes); never counted as a booking
  SELECT 'h:' || l.id::text, 'manual', 'manual_history', l.vendor_id, v.business_name, v.category::text, NULL,
         NULLIF(l.details->>'date','')::date, l.details->>'section', l.details->>'slot_from', NULL, l.action,
         NULL, NULL, NULL, NULL, NULL::uuid, l.created_at, NULL::timestamptz, l.details
    FROM public.partner_activity_log l JOIN public.vendors v ON v.id = l.vendor_id
   WHERE l.action LIKE 'manual_%'
     AND (_from IS NULL OR NULLIF(l.details->>'date','')::date >= _from)
     AND (_to IS NULL OR NULLIF(l.details->>'date','')::date <= _to);
END $$;
REVOKE ALL ON FUNCTION public.admin_operational_bookings(date, date) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.admin_operational_bookings(date, date) TO authenticated, service_role;
