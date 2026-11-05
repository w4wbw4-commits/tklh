-- Public views missing from the catalog replica; definitions read (read-only) from the live catalog.
CREATE OR REPLACE VIEW public.public_profiles WITH (security_invoker = true) AS
  SELECT id, user_id, display_name, avatar_url FROM public.profiles;
CREATE OR REPLACE VIEW public.platform_settings_public WITH (security_invoker = false) AS
  SELECT vat_percent, currency, vat_number FROM public.platform_settings ORDER BY updated_at DESC LIMIT 1;
CREATE OR REPLACE VIEW public.vendors_public WITH (security_invoker = true) AS
  SELECT id, user_id, business_name, category, bio, bio_en, city, region, region_en, district, district_en,
         portfolio_urls, google_maps_url, daily_capacity, starting_price, weekday_price, weekend_price, min_deposit,
         men_capacity, women_capacity, extra_services, extra_services_en, verified, active, approval_status, hidden,
         hidden_until, created_at, updated_at
    FROM public.vendors
   WHERE active = true AND approval_status = 'approved'::approval_status
     AND (hidden = false OR hidden = true AND hidden_until IS NOT NULL AND hidden_until <= now());
CREATE OR REPLACE VIEW public.vendor_ratings_summary WITH (security_invoker = false) AS
  SELECT v.id AS vendor_id,
         COALESCE(round(avg(r.rating), 2), 0::numeric) AS avg_rating,
         COALESCE(round(avg(r.communication), 2), 0::numeric) AS avg_communication,
         COALESCE(round(avg(r.punctuality), 2), 0::numeric) AS avg_punctuality,
         COALESCE(round(avg(r.quality), 2), 0::numeric) AS avg_quality,
         count(r.id)::integer AS reviews_count,
         count(DISTINCT b.id) FILTER (WHERE b.status = 'completed'::booking_status)::integer AS completed_bookings
    FROM public.vendors v LEFT JOIN public.reviews r ON r.vendor_id = v.id LEFT JOIN public.bookings b ON b.vendor_id = v.id
   GROUP BY v.id;
GRANT SELECT ON public.public_profiles, public.platform_settings_public, public.vendors_public, public.vendor_ratings_summary
  TO anon, authenticated, service_role;
