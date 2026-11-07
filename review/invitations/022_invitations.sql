-- STAGED ONLY — not applied anywhere. Requires explicit approval + backup gate.
-- Invitations ("إنشاء دعوة") + guest replies with server-side seat cap.

CREATE TABLE public.invitations (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  customer_id uuid NOT NULL,
  event_id uuid REFERENCES public.events(id) ON DELETE SET NULL,
  template_id text NOT NULL,
  slug text NOT NULL UNIQUE,
  content jsonb NOT NULL DEFAULT '{}'::jsonb,  -- names, hosts, date, venue, sections…
  event_date date,
  rsvp_enabled boolean NOT NULL DEFAULT true,
  max_guests integer CHECK (max_guests IS NULL OR max_guests BETWEEN 1 AND 5000),
  is_active boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.invitations TO authenticated;
GRANT ALL ON public.invitations TO service_role;
ALTER TABLE public.invitations ENABLE ROW LEVEL SECURITY;
CREATE POLICY "owner manages invitations" ON public.invitations FOR ALL TO authenticated
  USING (customer_id = (SELECT auth.uid())) WITH CHECK (customer_id = (SELECT auth.uid()));

CREATE TABLE public.invitation_rsvps (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  invitation_id uuid NOT NULL REFERENCES public.invitations(id) ON DELETE CASCADE,
  guest_name text NOT NULL CHECK (length(guest_name) BETWEEN 1 AND 80),
  phone text,
  status text NOT NULL CHECK (status IN ('confirmed','declined')),
  seats integer NOT NULL DEFAULT 0 CHECK (seats BETWEEN 0 AND 20),
  note text CHECK (note IS NULL OR length(note) <= 300),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE UNIQUE INDEX invitation_rsvps_phone_uq ON public.invitation_rsvps(invitation_id, phone) WHERE phone IS NOT NULL;
GRANT SELECT, DELETE ON public.invitation_rsvps TO authenticated;
GRANT ALL ON public.invitation_rsvps TO service_role;
ALTER TABLE public.invitation_rsvps ENABLE ROW LEVEL SECURITY;
CREATE POLICY "owner reads replies" ON public.invitation_rsvps FOR SELECT TO authenticated
  USING (EXISTS (SELECT 1 FROM public.invitations i WHERE i.id = invitation_id AND i.customer_id = (SELECT auth.uid())));

-- Guests never read tables directly: one public read + one reply function.
CREATE FUNCTION public.get_public_invitation(_slug text) RETURNS jsonb
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT jsonb_build_object('id', i.id, 'template_id', i.template_id, 'content', i.content,
    'rsvp_enabled', i.rsvp_enabled, 'max_guests', i.max_guests,
    'confirmed', COALESCE((SELECT sum(seats) FROM invitation_rsvps r WHERE r.invitation_id = i.id AND r.status = 'confirmed'), 0))
  FROM invitations i WHERE i.slug = _slug AND i.is_active;
$$;

CREATE FUNCTION public.submit_invitation_rsvp(_slug text, _name text, _phone text, _status text, _seats int, _note text, _seat_limit int DEFAULT NULL)
RETURNS text LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE inv invitations; taken int; s int := CASE WHEN _status = 'declined' THEN 0 ELSE _seats END;
BEGIN
  SELECT * INTO inv FROM invitations WHERE slug = _slug AND is_active FOR UPDATE;  -- serialises concurrent replies
  IF NOT FOUND OR NOT inv.rsvp_enabled THEN RETURN 'closed'; END IF;
  IF _seat_limit IS NOT NULL AND s > _seat_limit THEN RETURN 'seat_limit'; END IF;
  SELECT COALESCE(sum(seats), 0) INTO taken FROM invitation_rsvps
    WHERE invitation_id = inv.id AND status = 'confirmed' AND (phone IS DISTINCT FROM NULLIF(_phone, ''));
  IF _status = 'confirmed' AND inv.max_guests IS NOT NULL AND taken + s > inv.max_guests THEN RETURN 'full'; END IF;
  INSERT INTO invitation_rsvps(invitation_id, guest_name, phone, status, seats, note)
    VALUES (inv.id, _name, NULLIF(_phone, ''), _status, s, _note)
  ON CONFLICT (invitation_id, phone) WHERE phone IS NOT NULL
    DO UPDATE SET guest_name = EXCLUDED.guest_name, status = EXCLUDED.status, seats = EXCLUDED.seats, note = EXCLUDED.note, updated_at = now();
  RETURN 'ok';
END $$;
GRANT EXECUTE ON FUNCTION public.get_public_invitation(text), public.submit_invitation_rsvp(text,text,text,text,int,text,int) TO anon, authenticated;
-- NOTE: the seat limit for named links must be signed server-side before launch
-- (today ?seats= is a convenience, not a guarantee). Add guest rate limiting too.
