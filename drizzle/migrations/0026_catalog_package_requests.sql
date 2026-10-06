CREATE TABLE public.package_requests (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
 ticket text NOT NULL UNIQUE CHECK (ticket ~ '^TK-[0-9]{2}-[A-Z0-9]{4}$'),
 name text NOT NULL CHECK (char_length(trim(name)) BETWEEN 2 AND 120),
 phone text NOT NULL CHECK (phone ~ '^05[0-9]{8}$'),
 tier text NOT NULL CHECK (tier IN ('basic','tklh','premium')),
 event_date date NOT NULL,
 men integer NOT NULL CHECK (men BETWEEN 0 AND 10000),
 women integer NOT NULL CHECK (women BETWEEN 0 AND 10000),
 selections jsonb NOT NULL CHECK (jsonb_typeof(selections) = 'object'),
 total numeric(12,2) NOT NULL CHECK (total > 0),
 created_at timestamptz NOT NULL DEFAULT now(),
 CHECK (men + women > 0)
);
GRANT INSERT ON public.package_requests TO anon, authenticated;
GRANT SELECT ON public.package_requests TO authenticated;
GRANT ALL ON public.package_requests TO service_role;
ALTER TABLE public.package_requests ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Anyone can submit a package request" ON public.package_requests FOR INSERT TO anon, authenticated WITH CHECK (true);
CREATE POLICY "Only administrators can read package requests" ON public.package_requests FOR SELECT TO authenticated USING (public.has_role(auth.uid(), 'admin'));
CREATE INDEX package_requests_created_at_idx ON public.package_requests(created_at DESC);
COMMENT ON TABLE public.package_requests IS 'Preliminary catalog requests only; prices and availability require coordinator confirmation before contract or payment.';