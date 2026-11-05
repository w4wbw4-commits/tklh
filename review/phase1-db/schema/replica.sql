
-- ISOLATED REPLICA (catalog-derived). Never point at production.
CREATE EXTENSION IF NOT EXISTS pgcrypto;
DO $$BEGIN CREATE ROLE anon NOLOGIN; EXCEPTION WHEN duplicate_object THEN NULL; END$$;
DO $$BEGIN CREATE ROLE authenticated NOLOGIN; EXCEPTION WHEN duplicate_object THEN NULL; END$$;
DO $$BEGIN CREATE ROLE service_role NOLOGIN BYPASSRLS; EXCEPTION WHEN duplicate_object THEN NULL; END$$;
CREATE SCHEMA IF NOT EXISTS auth;
CREATE TABLE auth.users (id uuid PRIMARY KEY DEFAULT gen_random_uuid(), email text, raw_user_meta_data jsonb DEFAULT '{}'::jsonb);
CREATE OR REPLACE FUNCTION auth.uid() RETURNS uuid LANGUAGE sql STABLE AS
$f$ SELECT nullif(current_setting('request.jwt.claim.sub', true),'')::uuid $f$;
GRANT USAGE ON SCHEMA auth, public TO anon, authenticated, service_role;
GRANT EXECUTE ON FUNCTION auth.uid() TO anon, authenticated, service_role;

CREATE TYPE public.app_role AS ENUM ('customer','vendor','admin');
CREATE TYPE public.applicant_entity_type AS ENUM ('company','individual');
CREATE TYPE public.approval_status AS ENUM ('pending_approval','approved','rejected');
CREATE TYPE public.availability_status AS ENUM ('blocked','booked','pending');
CREATE TYPE public.booking_section AS ENUM ('men','women','both');
CREATE TYPE public.booking_status AS ENUM ('pending','confirmed','rejected','completed','cancelled');
CREATE TYPE public.checklist_category AS ENUM ('catering','decoration','staff','logistics','other');
CREATE TYPE public.emergency_kind AS ENUM ('delay','cancellation','no_show','other');
CREATE TYPE public.emergency_status AS ENUM ('open','in_progress','resolved');
CREATE TYPE public.incident_kind AS ENUM ('quality','no_show','late','damage','safety','other');
CREATE TYPE public.incident_status AS ENUM ('open','in_review','resolved','dismissed');
CREATE TYPE public.lead_status AS ENUM ('verified','planned','booked','completed','lost');
CREATE TYPE public.milestone_status AS ENUM ('pending','in_progress','done');
CREATE TYPE public.notification_type AS ENUM ('booking_request','booking_confirmed','payment_confirmed','event_reminder','general');
CREATE TYPE public.package_tier AS ENUM ('basic','premium','royal');
CREATE TYPE public.payment_method AS ENUM ('mada','apple_pay','stc_pay','credit_card','tamara','tabby','mock');
CREATE TYPE public.payment_status AS ENUM ('held','released','refunded','failed');
CREATE TYPE public.payout_status AS ENUM ('requested','approved','paid','rejected');
CREATE TYPE public.planner_interest_status AS ENUM ('new','contacted','awaiting_reply','converted','lost');
CREATE TYPE public.portfolio_media_type AS ENUM ('image','video');
CREATE TYPE public.pricing_rule_type AS ENUM ('weekend','weekday','seasonal');
CREATE TYPE public.report_reason AS ENUM ('inappropriate','spam','harassment','other');
CREATE TYPE public.report_status AS ENUM ('pending','approved','removed');
CREATE TYPE public.report_target AS ENUM ('review','reply');
CREATE TYPE public.rsvp_status AS ENUM ('pending','confirmed','declined');
CREATE TYPE public.terms_scope AS ENUM ('booking','vendor_onboarding');
CREATE TYPE public.vendor_application_status AS ENUM ('new','contacted','approved','rejected');
CREATE TYPE public.vendor_category AS ENUM ('hall','catering','photography','dj','decor','cars','beauty','other');
CREATE SEQUENCE public.vendor_invoice_seq;
CREATE TABLE public.booking_checklists (
  "id" uuid DEFAULT gen_random_uuid() NOT NULL,
  "booking_id" uuid NOT NULL,
  "vendor_id" uuid NOT NULL,
  "category" checklist_category DEFAULT 'other'::checklist_category NOT NULL,
  "title" text NOT NULL,
  "done" boolean DEFAULT false NOT NULL,
  "sort_order" integer DEFAULT 0 NOT NULL,
  "created_at" timestamp with time zone DEFAULT now() NOT NULL,
  "updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
CREATE TABLE public.bookings (
  "id" uuid DEFAULT gen_random_uuid() NOT NULL,
  "customer_id" uuid NOT NULL,
  "vendor_id" uuid NOT NULL,
  "package_id" uuid,
  "event_date" date NOT NULL,
  "guest_count" integer,
  "total_price" numeric(12,2),
  "status" booking_status DEFAULT 'pending'::booking_status NOT NULL,
  "notes" text,
  "created_at" timestamp with time zone DEFAULT now() NOT NULL,
  "updated_at" timestamp with time zone DEFAULT now() NOT NULL,
  "event_id" uuid,
  "paid_amount" numeric DEFAULT 0 NOT NULL,
  "attendance_confirmed_at" timestamp with time zone,
  "attendance_confirmed_by" uuid,
  "platform_package_id" uuid,
  "booking_section" booking_section DEFAULT 'both'::booking_section,
  "cancelled_at" timestamp with time zone,
  "cancellation_reason" text,
  "cancelled_by" uuid,
  "cancelled_by_role" text,
  "replaced_by_booking_id" uuid,
  "start_time" time without time zone,
  "end_time" time without time zone
);
CREATE TABLE public.content_reports (
  "id" uuid DEFAULT gen_random_uuid() NOT NULL,
  "target_type" report_target NOT NULL,
  "target_id" uuid NOT NULL,
  "reporter_id" uuid NOT NULL,
  "reason" report_reason NOT NULL,
  "details" text,
  "status" report_status DEFAULT 'pending'::report_status NOT NULL,
  "resolved_by" uuid,
  "resolved_at" timestamp with time zone,
  "created_at" timestamp with time zone DEFAULT now() NOT NULL,
  "updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
CREATE TABLE public.customer_leads (
  "id" uuid DEFAULT gen_random_uuid() NOT NULL,
  "user_id" uuid,
  "phone" text NOT NULL,
  "display_name" text,
  "status" lead_status DEFAULT 'verified'::lead_status NOT NULL,
  "source" text DEFAULT 'phone_otp'::text NOT NULL,
  "event_id" uuid,
  "booking_id" uuid,
  "notes" text,
  "last_contacted_at" timestamp with time zone,
  "created_at" timestamp with time zone DEFAULT now() NOT NULL,
  "updated_at" timestamp with time zone DEFAULT now() NOT NULL,
  "contact_email" text
);
CREATE TABLE public.decor_call_requests (
  "id" uuid DEFAULT gen_random_uuid() NOT NULL,
  "slot" text NOT NULL,
  "phone" text NOT NULL,
  "package_request_id" uuid,
  "link_token" uuid NOT NULL,
  "created_at" timestamp with time zone DEFAULT now() NOT NULL
);
CREATE TABLE public.emergency_requests (
  "id" uuid DEFAULT gen_random_uuid() NOT NULL,
  "customer_id" uuid NOT NULL,
  "booking_id" uuid NOT NULL,
  "vendor_id" uuid NOT NULL,
  "event_id" uuid,
  "kind" emergency_kind DEFAULT 'delay'::emergency_kind NOT NULL,
  "details" text,
  "needs_replacement" boolean DEFAULT false NOT NULL,
  "status" emergency_status DEFAULT 'open'::emergency_status NOT NULL,
  "resolved_at" timestamp with time zone,
  "resolved_by" uuid,
  "resolution_notes" text,
  "created_at" timestamp with time zone DEFAULT now() NOT NULL,
  "updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
CREATE TABLE public.event_schedule_items (
  "id" uuid DEFAULT gen_random_uuid() NOT NULL,
  "event_id" uuid NOT NULL,
  "booking_id" uuid,
  "vendor_id" uuid,
  "title" text NOT NULL,
  "start_time" time without time zone NOT NULL,
  "end_time" time without time zone,
  "notes" text,
  "created_by" uuid DEFAULT auth.uid(),
  "created_at" timestamp with time zone DEFAULT now() NOT NULL,
  "updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
CREATE TABLE public.events (
  "id" uuid DEFAULT gen_random_uuid() NOT NULL,
  "customer_id" uuid NOT NULL,
  "title" text DEFAULT 'مناسبتي'::text NOT NULL,
  "event_date" date NOT NULL,
  "city" text,
  "guest_count" integer DEFAULT 0,
  "total_budget" numeric DEFAULT 0,
  "theme" text,
  "notes" text,
  "created_at" timestamp with time zone DEFAULT now() NOT NULL,
  "updated_at" timestamp with time zone DEFAULT now() NOT NULL,
  "platform_package_id" uuid,
  "event_days" integer
);
CREATE TABLE public.guests (
  "id" uuid DEFAULT gen_random_uuid() NOT NULL,
  "event_id" uuid NOT NULL,
  "customer_id" uuid NOT NULL,
  "name" text NOT NULL,
  "phone" text,
  "rsvp_status" rsvp_status DEFAULT 'pending'::rsvp_status NOT NULL,
  "seats" integer DEFAULT 1 NOT NULL,
  "notes" text,
  "created_at" timestamp with time zone DEFAULT now() NOT NULL,
  "updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
CREATE TABLE public.incident_reports (
  "id" uuid DEFAULT gen_random_uuid() NOT NULL,
  "customer_id" uuid NOT NULL,
  "vendor_id" uuid NOT NULL,
  "booking_id" uuid NOT NULL,
  "kind" incident_kind DEFAULT 'quality'::incident_kind NOT NULL,
  "description" text NOT NULL,
  "attachments" text[] DEFAULT '{}'::text[] NOT NULL,
  "status" incident_status DEFAULT 'open'::incident_status NOT NULL,
  "admin_notes" text,
  "resolved_at" timestamp with time zone,
  "resolved_by" uuid,
  "created_at" timestamp with time zone DEFAULT now() NOT NULL,
  "updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
CREATE TABLE public.matching_gateway_guard (
  "id" text NOT NULL,
  "blocked_status" integer,
  "blocked_message" text,
  "calls" integer DEFAULT 0 NOT NULL,
  "window_start" timestamp with time zone DEFAULT now() NOT NULL
);
CREATE TABLE public.notifications (
  "id" uuid DEFAULT gen_random_uuid() NOT NULL,
  "user_id" uuid NOT NULL,
  "type" notification_type DEFAULT 'general'::notification_type NOT NULL,
  "title" text NOT NULL,
  "body" text,
  "read" boolean DEFAULT false NOT NULL,
  "created_at" timestamp with time zone DEFAULT now() NOT NULL
);
CREATE TABLE public.package_requests (
  "id" uuid DEFAULT gen_random_uuid() NOT NULL,
  "ticket" text NOT NULL,
  "name" text NOT NULL,
  "phone" text NOT NULL,
  "tier" text NOT NULL,
  "event_date" date NOT NULL,
  "men" integer NOT NULL,
  "women" integer NOT NULL,
  "selections" jsonb NOT NULL,
  "total" numeric(12,2) NOT NULL,
  "created_at" timestamp with time zone DEFAULT now() NOT NULL
);
CREATE TABLE public.packages (
  "id" uuid DEFAULT gen_random_uuid() NOT NULL,
  "vendor_id" uuid NOT NULL,
  "name" text NOT NULL,
  "tier" package_tier DEFAULT 'basic'::package_tier NOT NULL,
  "price" numeric(12,2) NOT NULL,
  "description" text,
  "includes" text[] DEFAULT '{}'::text[] NOT NULL,
  "active" boolean DEFAULT true NOT NULL,
  "created_at" timestamp with time zone DEFAULT now() NOT NULL,
  "updated_at" timestamp with time zone DEFAULT now() NOT NULL,
  "approval_status" approval_status DEFAULT 'pending_approval'::approval_status NOT NULL,
  "rejection_reason" text,
  "reviewed_at" timestamp with time zone,
  "reviewed_by" uuid,
  "name_en" text,
  "description_en" text,
  "includes_en" text[] DEFAULT '{}'::text[] NOT NULL,
  "sort_order" integer DEFAULT 0 NOT NULL,
  "section" booking_section DEFAULT 'both'::booking_section NOT NULL,
  "duration_hours" numeric,
  "cancellation_policy" text,
  "available_days" text[] DEFAULT '{}'::text[] NOT NULL,
  "image_url" text,
  "archived" boolean DEFAULT false NOT NULL
);
CREATE TABLE public.partner_activity_log (
  "id" uuid DEFAULT gen_random_uuid() NOT NULL,
  "vendor_id" uuid NOT NULL,
  "actor_id" uuid,
  "action" text NOT NULL,
  "details" jsonb DEFAULT '{}'::jsonb NOT NULL,
  "created_at" timestamp with time zone DEFAULT now() NOT NULL
);
CREATE TABLE public.payments (
  "id" uuid DEFAULT gen_random_uuid() NOT NULL,
  "booking_id" uuid NOT NULL,
  "customer_id" uuid NOT NULL,
  "vendor_id" uuid NOT NULL,
  "amount" numeric NOT NULL,
  "vat_amount" numeric DEFAULT 0 NOT NULL,
  "platform_fee" numeric DEFAULT 0 NOT NULL,
  "vendor_net" numeric DEFAULT 0 NOT NULL,
  "total_charged" numeric DEFAULT 0 NOT NULL,
  "method" payment_method DEFAULT 'mock'::payment_method NOT NULL,
  "status" payment_status DEFAULT 'held'::payment_status NOT NULL,
  "reference" text,
  "released_at" timestamp with time zone,
  "released_by" uuid,
  "refunded_at" timestamp with time zone,
  "refund_reason" text,
  "created_at" timestamp with time zone DEFAULT now() NOT NULL,
  "updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
CREATE TABLE public.payout_requests (
  "id" uuid DEFAULT gen_random_uuid() NOT NULL,
  "vendor_id" uuid NOT NULL,
  "amount" numeric NOT NULL,
  "status" payout_status DEFAULT 'requested'::payout_status NOT NULL,
  "bank_info" text,
  "notes" text,
  "approved_by" uuid,
  "approved_at" timestamp with time zone,
  "paid_at" timestamp with time zone,
  "created_at" timestamp with time zone DEFAULT now() NOT NULL,
  "updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
CREATE TABLE public.phone_otp_challenges (
  "id" uuid DEFAULT gen_random_uuid() NOT NULL,
  "phone" text NOT NULL,
  "code_hash" text NOT NULL,
  "attempts" integer DEFAULT 0 NOT NULL,
  "expires_at" timestamp with time zone NOT NULL,
  "consumed_at" timestamp with time zone,
  "created_at" timestamp with time zone DEFAULT now() NOT NULL
);
CREATE TABLE public.planner_interest (
  "id" uuid DEFAULT gen_random_uuid() NOT NULL,
  "full_name" text NOT NULL,
  "phone" text NOT NULL,
  "details" jsonb DEFAULT '{}'::jsonb NOT NULL,
  "created_at" timestamp with time zone DEFAULT now() NOT NULL,
  "status" planner_interest_status DEFAULT 'new'::planner_interest_status NOT NULL,
  "admin_notes" text,
  "contacted_at" timestamp with time zone,
  "updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
CREATE TABLE public.platform_packages (
  "id" uuid DEFAULT gen_random_uuid() NOT NULL,
  "name" text NOT NULL,
  "description" text,
  "price" numeric DEFAULT 0 NOT NULL,
  "includes" text[] DEFAULT '{}'::text[] NOT NULL,
  "media" jsonb DEFAULT '[]'::jsonb NOT NULL,
  "thumbnail_url" text,
  "published" boolean DEFAULT false NOT NULL,
  "sort_order" integer DEFAULT 0 NOT NULL,
  "created_by" uuid,
  "created_at" timestamp with time zone DEFAULT now() NOT NULL,
  "updated_at" timestamp with time zone DEFAULT now() NOT NULL,
  "slots" jsonb DEFAULT '[]'::jsonb NOT NULL,
  "eligible_vendor_ids" uuid[] DEFAULT '{}'::uuid[] NOT NULL,
  "name_en" text,
  "description_en" text,
  "includes_en" text[] DEFAULT '{}'::text[] NOT NULL
);
CREATE TABLE public.platform_settings (
  "id" uuid DEFAULT gen_random_uuid() NOT NULL,
  "commission_percent" numeric DEFAULT 12 NOT NULL,
  "vat_percent" numeric DEFAULT 15 NOT NULL,
  "auto_release_days" integer DEFAULT 0 NOT NULL,
  "currency" text DEFAULT 'SAR'::text NOT NULL,
  "updated_at" timestamp with time zone DEFAULT now() NOT NULL,
  "updated_by" uuid,
  "vat_number" text
);
CREATE TABLE public.profiles (
  "id" uuid DEFAULT gen_random_uuid() NOT NULL,
  "user_id" uuid NOT NULL,
  "display_name" text,
  "phone" text,
  "avatar_url" text,
  "created_at" timestamp with time zone DEFAULT now() NOT NULL,
  "updated_at" timestamp with time zone DEFAULT now() NOT NULL,
  "contact_email" text
);
CREATE TABLE public.review_replies (
  "id" uuid DEFAULT gen_random_uuid() NOT NULL,
  "review_id" uuid NOT NULL,
  "vendor_id" uuid NOT NULL,
  "vendor_user_id" uuid NOT NULL,
  "body" text NOT NULL,
  "created_at" timestamp with time zone DEFAULT now() NOT NULL,
  "updated_at" timestamp with time zone DEFAULT now() NOT NULL,
  "flagged" boolean DEFAULT false NOT NULL
);
CREATE TABLE public.reviews (
  "id" uuid DEFAULT gen_random_uuid() NOT NULL,
  "booking_id" uuid NOT NULL,
  "vendor_id" uuid NOT NULL,
  "customer_id" uuid NOT NULL,
  "rating" smallint NOT NULL,
  "communication" smallint NOT NULL,
  "punctuality" smallint NOT NULL,
  "quality" smallint NOT NULL,
  "comment" text,
  "created_at" timestamp with time zone DEFAULT now() NOT NULL,
  "updated_at" timestamp with time zone DEFAULT now() NOT NULL,
  "flagged" boolean DEFAULT false NOT NULL
);
CREATE TABLE public.terms_acceptances (
  "id" uuid DEFAULT gen_random_uuid() NOT NULL,
  "user_id" uuid NOT NULL,
  "scope" terms_scope NOT NULL,
  "version" text DEFAULT '1.0'::text NOT NULL,
  "related_id" uuid,
  "ip_address" text,
  "user_agent" text,
  "accepted_at" timestamp with time zone DEFAULT now() NOT NULL,
  "created_at" timestamp with time zone DEFAULT now() NOT NULL
);
CREATE TABLE public.timeline_milestones (
  "id" uuid DEFAULT gen_random_uuid() NOT NULL,
  "event_id" uuid NOT NULL,
  "customer_id" uuid NOT NULL,
  "title" text NOT NULL,
  "description" text,
  "due_date" date NOT NULL,
  "status" milestone_status DEFAULT 'pending'::milestone_status NOT NULL,
  "sort_order" integer DEFAULT 0 NOT NULL,
  "created_at" timestamp with time zone DEFAULT now() NOT NULL,
  "updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
CREATE TABLE public.user_roles (
  "id" uuid DEFAULT gen_random_uuid() NOT NULL,
  "user_id" uuid NOT NULL,
  "role" app_role NOT NULL,
  "created_at" timestamp with time zone DEFAULT now() NOT NULL
);
CREATE TABLE public.vendor_applications (
  "id" uuid DEFAULT gen_random_uuid() NOT NULL,
  "full_name" text NOT NULL,
  "phone" text NOT NULL,
  "email" text NOT NULL,
  "entity_type" applicant_entity_type NOT NULL,
  "service_type" vendor_category NOT NULL,
  "city" text,
  "notes" text,
  "status" vendor_application_status DEFAULT 'new'::vendor_application_status NOT NULL,
  "review_notes" text,
  "reviewed_by" uuid,
  "reviewed_at" timestamp with time zone,
  "created_at" timestamp with time zone DEFAULT now() NOT NULL,
  "updated_at" timestamp with time zone DEFAULT now() NOT NULL,
  "user_id" uuid,
  "business_name" text,
  "address" text,
  "description" text,
  "region" text,
  "commercial_register_url" text,
  "identity_document_url" text,
  "vat_number" text,
  "contact_whatsapp" text,
  "social_links" jsonb DEFAULT '{}'::jsonb NOT NULL,
  "gallery_urls" text[] DEFAULT '{}'::text[] NOT NULL,
  "portfolio_urls" text[] DEFAULT '{}'::text[] NOT NULL,
  "services" text[] DEFAULT '{}'::text[] NOT NULL,
  "service_areas" text[] DEFAULT '{}'::text[] NOT NULL,
  "starting_price" numeric,
  "supports_men" boolean DEFAULT false NOT NULL,
  "supports_women" boolean DEFAULT false NOT NULL,
  "sections_independent" boolean DEFAULT false NOT NULL,
  "vendor_id" uuid
);
CREATE TABLE public.vendor_availability (
  "id" uuid DEFAULT gen_random_uuid() NOT NULL,
  "vendor_id" uuid NOT NULL,
  "date" date NOT NULL,
  "status" availability_status NOT NULL,
  "note" text,
  "booking_id" uuid,
  "created_at" timestamp with time zone DEFAULT now() NOT NULL,
  "men_status" availability_status,
  "women_status" availability_status
);
CREATE TABLE public.vendor_expenses (
  "id" uuid DEFAULT gen_random_uuid() NOT NULL,
  "vendor_id" uuid NOT NULL,
  "month" date NOT NULL,
  "kind" text DEFAULT 'operating'::text NOT NULL,
  "label" text NOT NULL,
  "amount" numeric DEFAULT 0 NOT NULL,
  "notes" text,
  "created_at" timestamp with time zone DEFAULT now() NOT NULL,
  "updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
CREATE TABLE public.vendor_invoices (
  "id" uuid DEFAULT gen_random_uuid() NOT NULL,
  "vendor_id" uuid NOT NULL,
  "booking_id" uuid,
  "invoice_number" text NOT NULL,
  "customer_name" text,
  "customer_phone" text,
  "customer_vat_number" text,
  "issue_date" date DEFAULT CURRENT_DATE NOT NULL,
  "subtotal" numeric DEFAULT 0 NOT NULL,
  "vat_amount" numeric DEFAULT 0 NOT NULL,
  "total" numeric DEFAULT 0 NOT NULL,
  "status" text DEFAULT 'issued'::text NOT NULL,
  "source" text DEFAULT 'manual'::text NOT NULL,
  "notes" text,
  "created_at" timestamp with time zone DEFAULT now() NOT NULL,
  "updated_at" timestamp with time zone DEFAULT now() NOT NULL,
  "vendor_vat_number" text,
  "paid_amount" numeric DEFAULT 0 NOT NULL,
  "final_payment_due_date" date,
  "paid_in_full_at" timestamp with time zone,
  "availability_id" uuid
);
CREATE TABLE public.vendor_portfolio_items (
  "id" uuid DEFAULT gen_random_uuid() NOT NULL,
  "vendor_id" uuid NOT NULL,
  "media_type" portfolio_media_type DEFAULT 'image'::portfolio_media_type NOT NULL,
  "url" text NOT NULL,
  "caption" text,
  "duration_seconds" numeric,
  "sort_order" integer DEFAULT 0 NOT NULL,
  "created_at" timestamp with time zone DEFAULT now() NOT NULL,
  "updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
CREATE TABLE public.vendor_pricing_rules (
  "id" uuid DEFAULT gen_random_uuid() NOT NULL,
  "vendor_id" uuid NOT NULL,
  "rule_type" pricing_rule_type NOT NULL,
  "label" text,
  "adjustment_percent" numeric DEFAULT 0 NOT NULL,
  "start_date" date,
  "end_date" date,
  "active" boolean DEFAULT true NOT NULL,
  "created_at" timestamp with time zone DEFAULT now() NOT NULL,
  "updated_at" timestamp with time zone DEFAULT now() NOT NULL,
  "old_price" numeric,
  "offer_price" numeric,
  "terms" text,
  "section" booking_section DEFAULT 'both'::booking_section NOT NULL,
  "available_days" text[] DEFAULT '{}'::text[] NOT NULL,
  "image_url" text
);
CREATE TABLE public.vendors (
  "id" uuid DEFAULT gen_random_uuid() NOT NULL,
  "user_id" uuid NOT NULL,
  "business_name" text NOT NULL,
  "category" vendor_category NOT NULL,
  "bio" text,
  "city" text,
  "phone" text,
  "portfolio_urls" text[] DEFAULT '{}'::text[] NOT NULL,
  "commercial_register_url" text,
  "daily_capacity" integer DEFAULT 1 NOT NULL,
  "starting_price" numeric(12,2) DEFAULT 0 NOT NULL,
  "verified" boolean DEFAULT false NOT NULL,
  "active" boolean DEFAULT true NOT NULL,
  "created_at" timestamp with time zone DEFAULT now() NOT NULL,
  "updated_at" timestamp with time zone DEFAULT now() NOT NULL,
  "iban" text,
  "iban_certificate_url" text,
  "google_maps_url" text,
  "approval_status" approval_status DEFAULT 'pending_approval'::approval_status NOT NULL,
  "rejection_reason" text,
  "reviewed_at" timestamp with time zone,
  "reviewed_by" uuid,
  "weekday_price" numeric DEFAULT 0 NOT NULL,
  "weekend_price" numeric DEFAULT 0 NOT NULL,
  "min_deposit" numeric DEFAULT 0 NOT NULL,
  "men_capacity" integer,
  "women_capacity" integer,
  "hidden" boolean DEFAULT false NOT NULL,
  "hidden_until" timestamp with time zone,
  "region" text,
  "district" text,
  "extra_services" text[] DEFAULT '{}'::text[] NOT NULL,
  "region_en" text,
  "district_en" text,
  "extra_services_en" text[] DEFAULT '{}'::text[] NOT NULL,
  "bio_en" text,
  "vat_number" text,
  "men_weekday_price" numeric,
  "men_weekend_price" numeric,
  "women_weekday_price" numeric,
  "women_weekend_price" numeric,
  "logo_url" text,
  "payment_methods" text[] DEFAULT '{}'::text[] NOT NULL,
  "cancellation_policy" text,
  "cancellation_policy_status" approval_status,
  "cancellation_policy_notes" text,
  "cancellation_policy_submitted_at" timestamp with time zone,
  "cancellation_policy_reviewed_at" timestamp with time zone,
  "cancellation_policy_reviewed_by" uuid,
  "team_gender" booking_section
);
ALTER TABLE public.profiles ADD CONSTRAINT "profiles_pkey" PRIMARY KEY (id);
ALTER TABLE public.platform_packages ADD CONSTRAINT "platform_packages_pkey" PRIMARY KEY (id);
ALTER TABLE public.decor_call_requests ADD CONSTRAINT "decor_call_requests_pkey" PRIMARY KEY (id);
ALTER TABLE public.phone_otp_challenges ADD CONSTRAINT "phone_otp_challenges_pkey" PRIMARY KEY (id);
ALTER TABLE public.vendors ADD CONSTRAINT "vendors_pkey" PRIMARY KEY (id);
ALTER TABLE public.planner_interest ADD CONSTRAINT "planner_interest_pkey" PRIMARY KEY (id);
ALTER TABLE public.partner_activity_log ADD CONSTRAINT "partner_activity_log_pkey" PRIMARY KEY (id);
ALTER TABLE public.vendor_expenses ADD CONSTRAINT "vendor_expenses_pkey" PRIMARY KEY (id);
ALTER TABLE public.events ADD CONSTRAINT "events_pkey" PRIMARY KEY (id);
ALTER TABLE public.guests ADD CONSTRAINT "guests_pkey" PRIMARY KEY (id);
ALTER TABLE public.timeline_milestones ADD CONSTRAINT "timeline_milestones_pkey" PRIMARY KEY (id);
ALTER TABLE public.packages ADD CONSTRAINT "packages_pkey" PRIMARY KEY (id);
ALTER TABLE public.platform_settings ADD CONSTRAINT "platform_settings_pkey" PRIMARY KEY (id);
ALTER TABLE public.payments ADD CONSTRAINT "payments_pkey" PRIMARY KEY (id);
ALTER TABLE public.payout_requests ADD CONSTRAINT "payout_requests_pkey" PRIMARY KEY (id);
ALTER TABLE public.reviews ADD CONSTRAINT "reviews_pkey" PRIMARY KEY (id);
ALTER TABLE public.review_replies ADD CONSTRAINT "review_replies_pkey" PRIMARY KEY (id);
ALTER TABLE public.vendor_applications ADD CONSTRAINT "vendor_applications_pkey" PRIMARY KEY (id);
ALTER TABLE public.content_reports ADD CONSTRAINT "content_reports_pkey" PRIMARY KEY (id);
ALTER TABLE public.terms_acceptances ADD CONSTRAINT "terms_acceptances_pkey" PRIMARY KEY (id);
ALTER TABLE public.customer_leads ADD CONSTRAINT "customer_leads_pkey" PRIMARY KEY (id);
ALTER TABLE public.vendor_availability ADD CONSTRAINT "vendor_availability_pkey" PRIMARY KEY (id);
ALTER TABLE public.user_roles ADD CONSTRAINT "user_roles_pkey" PRIMARY KEY (id);
ALTER TABLE public.event_schedule_items ADD CONSTRAINT "event_schedule_items_pkey" PRIMARY KEY (id);
ALTER TABLE public.vendor_portfolio_items ADD CONSTRAINT "vendor_portfolio_items_pkey" PRIMARY KEY (id);
ALTER TABLE public.emergency_requests ADD CONSTRAINT "emergency_requests_pkey" PRIMARY KEY (id);
ALTER TABLE public.incident_reports ADD CONSTRAINT "incident_reports_pkey" PRIMARY KEY (id);
ALTER TABLE public.bookings ADD CONSTRAINT "bookings_pkey" PRIMARY KEY (id);
ALTER TABLE public.notifications ADD CONSTRAINT "notifications_pkey" PRIMARY KEY (id);
ALTER TABLE public.vendor_invoices ADD CONSTRAINT "vendor_invoices_pkey" PRIMARY KEY (id);
ALTER TABLE public.vendor_pricing_rules ADD CONSTRAINT "vendor_pricing_rules_pkey" PRIMARY KEY (id);
ALTER TABLE public.booking_checklists ADD CONSTRAINT "booking_checklists_pkey" PRIMARY KEY (id);
ALTER TABLE public.matching_gateway_guard ADD CONSTRAINT "matching_gateway_guard_pkey" PRIMARY KEY (id);
ALTER TABLE public.package_requests ADD CONSTRAINT "package_requests_pkey" PRIMARY KEY (id);
ALTER TABLE public.profiles ADD CONSTRAINT "profiles_user_id_key" UNIQUE (user_id);
ALTER TABLE public.reviews ADD CONSTRAINT "reviews_booking_id_key" UNIQUE (booking_id);
ALTER TABLE public.user_roles ADD CONSTRAINT "user_roles_user_id_role_key" UNIQUE (user_id, role);
ALTER TABLE public.package_requests ADD CONSTRAINT "package_requests_ticket_key" UNIQUE (ticket);
ALTER TABLE public.vendor_availability ADD CONSTRAINT "vendor_availability_vendor_id_date_key" UNIQUE (vendor_id, date);
ALTER TABLE public.review_replies ADD CONSTRAINT "review_replies_review_id_key" UNIQUE (review_id);
ALTER TABLE public.vendor_invoices ADD CONSTRAINT "vendor_invoices_invoice_number_key" UNIQUE (invoice_number);
ALTER TABLE public.package_requests ADD CONSTRAINT "package_requests_phone_check" CHECK ((phone ~ '^05[0-9]{8}$'::text));
ALTER TABLE public.package_requests ADD CONSTRAINT "package_requests_tier_check" CHECK ((tier = ANY (ARRAY['basic'::text, 'tklh'::text, 'premium'::text])));
ALTER TABLE public.package_requests ADD CONSTRAINT "package_requests_men_check" CHECK (((men >= 0) AND (men <= 10000)));
ALTER TABLE public.package_requests ADD CONSTRAINT "package_requests_women_check" CHECK (((women >= 0) AND (women <= 10000)));
ALTER TABLE public.package_requests ADD CONSTRAINT "package_requests_selections_check" CHECK ((jsonb_typeof(selections) = 'object'::text));
ALTER TABLE public.package_requests ADD CONSTRAINT "package_requests_total_check" CHECK ((total > (0)::numeric));
ALTER TABLE public.package_requests ADD CONSTRAINT "package_requests_check" CHECK (((men + women) > 0));
ALTER TABLE public.decor_call_requests ADD CONSTRAINT "decor_call_requests_slot_check" CHECK ((slot = ANY (ARRAY['اليوم بعد العصر'::text, 'اليوم بعد المغرب'::text, 'بكرة الصبح'::text, 'بكرة بعد المغرب'::text])));
ALTER TABLE public.decor_call_requests ADD CONSTRAINT "decor_call_requests_phone_check" CHECK ((phone ~ '^05[0-9]{8}$'::text));
ALTER TABLE public.review_replies ADD CONSTRAINT "review_replies_body_check" CHECK (((char_length(body) >= 1) AND (char_length(body) <= 1000)));
ALTER TABLE public.vendors ADD CONSTRAINT "vendors_starting_price_check" CHECK ((starting_price >= (0)::numeric));
ALTER TABLE public.vendors ADD CONSTRAINT "vendors_daily_capacity_check" CHECK ((daily_capacity > 0));
ALTER TABLE public.reviews ADD CONSTRAINT "reviews_rating_check" CHECK (((rating >= 1) AND (rating <= 5)));
ALTER TABLE public.reviews ADD CONSTRAINT "reviews_communication_check" CHECK (((communication >= 1) AND (communication <= 5)));
ALTER TABLE public.reviews ADD CONSTRAINT "reviews_punctuality_check" CHECK (((punctuality >= 1) AND (punctuality <= 5)));
ALTER TABLE public.reviews ADD CONSTRAINT "reviews_quality_check" CHECK (((quality >= 1) AND (quality <= 5)));
ALTER TABLE public.packages ADD CONSTRAINT "packages_price_check" CHECK ((price >= (0)::numeric));
ALTER TABLE public.package_requests ADD CONSTRAINT "package_requests_ticket_check" CHECK ((ticket ~ '^TK-[0-9]{2}-[A-Z0-9]{4}$'::text));
ALTER TABLE public.package_requests ADD CONSTRAINT "package_requests_name_check" CHECK (((char_length(TRIM(BOTH FROM name)) >= 2) AND (char_length(TRIM(BOTH FROM name)) <= 120)));
ALTER TABLE public.decor_call_requests ADD CONSTRAINT "decor_call_requests_package_request_id_fkey" FOREIGN KEY (package_request_id) REFERENCES package_requests(id) DEFERRABLE INITIALLY DEFERRED;
ALTER TABLE public.profiles ADD CONSTRAINT "profiles_user_id_fkey" FOREIGN KEY (user_id) REFERENCES auth.users(id) ON DELETE CASCADE;
ALTER TABLE public.user_roles ADD CONSTRAINT "user_roles_user_id_fkey" FOREIGN KEY (user_id) REFERENCES auth.users(id) ON DELETE CASCADE;
ALTER TABLE public.vendors ADD CONSTRAINT "vendors_user_id_fkey" FOREIGN KEY (user_id) REFERENCES auth.users(id) ON DELETE CASCADE;
ALTER TABLE public.packages ADD CONSTRAINT "packages_vendor_id_fkey" FOREIGN KEY (vendor_id) REFERENCES vendors(id) ON DELETE CASCADE;
ALTER TABLE public.vendor_availability ADD CONSTRAINT "vendor_availability_vendor_id_fkey" FOREIGN KEY (vendor_id) REFERENCES vendors(id) ON DELETE CASCADE;
ALTER TABLE public.bookings ADD CONSTRAINT "bookings_customer_id_fkey" FOREIGN KEY (customer_id) REFERENCES auth.users(id) ON DELETE CASCADE;
ALTER TABLE public.bookings ADD CONSTRAINT "bookings_vendor_id_fkey" FOREIGN KEY (vendor_id) REFERENCES vendors(id) ON DELETE CASCADE;
ALTER TABLE public.bookings ADD CONSTRAINT "bookings_package_id_fkey" FOREIGN KEY (package_id) REFERENCES packages(id) ON DELETE SET NULL;
ALTER TABLE public.notifications ADD CONSTRAINT "notifications_user_id_fkey" FOREIGN KEY (user_id) REFERENCES auth.users(id) ON DELETE CASCADE;
ALTER TABLE public.vendor_expenses ADD CONSTRAINT "vendor_expenses_vendor_id_fkey" FOREIGN KEY (vendor_id) REFERENCES vendors(id) ON DELETE CASCADE;
ALTER TABLE public.partner_activity_log ADD CONSTRAINT "partner_activity_log_vendor_id_fkey" FOREIGN KEY (vendor_id) REFERENCES vendors(id) ON DELETE CASCADE;
ALTER TABLE public.guests ADD CONSTRAINT "guests_event_id_fkey" FOREIGN KEY (event_id) REFERENCES events(id) ON DELETE CASCADE;
ALTER TABLE public.bookings ADD CONSTRAINT "bookings_event_id_fkey" FOREIGN KEY (event_id) REFERENCES events(id) ON DELETE SET NULL;
ALTER TABLE public.timeline_milestones ADD CONSTRAINT "timeline_milestones_event_id_fkey" FOREIGN KEY (event_id) REFERENCES events(id) ON DELETE CASCADE;
ALTER TABLE public.review_replies ADD CONSTRAINT "review_replies_review_id_fkey" FOREIGN KEY (review_id) REFERENCES reviews(id) ON DELETE CASCADE;
ALTER TABLE public.customer_leads ADD CONSTRAINT "customer_leads_event_id_fkey" FOREIGN KEY (event_id) REFERENCES events(id) ON DELETE SET NULL;
ALTER TABLE public.customer_leads ADD CONSTRAINT "customer_leads_booking_id_fkey" FOREIGN KEY (booking_id) REFERENCES bookings(id) ON DELETE SET NULL;
ALTER TABLE public.bookings ADD CONSTRAINT "bookings_replaced_by_booking_id_fkey" FOREIGN KEY (replaced_by_booking_id) REFERENCES bookings(id) ON DELETE SET NULL;
ALTER TABLE public.event_schedule_items ADD CONSTRAINT "event_schedule_items_event_id_fkey" FOREIGN KEY (event_id) REFERENCES events(id) ON DELETE CASCADE;
ALTER TABLE public.event_schedule_items ADD CONSTRAINT "event_schedule_items_booking_id_fkey" FOREIGN KEY (booking_id) REFERENCES bookings(id) ON DELETE CASCADE;
ALTER TABLE public.event_schedule_items ADD CONSTRAINT "event_schedule_items_vendor_id_fkey" FOREIGN KEY (vendor_id) REFERENCES vendors(id) ON DELETE CASCADE;
ALTER TABLE public.events ADD CONSTRAINT "events_platform_package_id_fkey" FOREIGN KEY (platform_package_id) REFERENCES platform_packages(id) ON DELETE SET NULL;
ALTER TABLE public.bookings ADD CONSTRAINT "bookings_platform_package_id_fkey" FOREIGN KEY (platform_package_id) REFERENCES platform_packages(id) ON DELETE SET NULL;
CREATE INDEX phone_otp_challenges_phone_created_idx ON public.phone_otp_challenges USING btree (phone, created_at DESC);
CREATE INDEX idx_incident_reports_status ON public.incident_reports USING btree (status);
CREATE INDEX idx_incident_reports_vendor ON public.incident_reports USING btree (vendor_id);
CREATE INDEX idx_incident_reports_customer ON public.incident_reports USING btree (customer_id);
CREATE INDEX idx_review_replies_review ON public.review_replies USING btree (review_id);
CREATE INDEX idx_review_replies_vendor ON public.review_replies USING btree (vendor_id);
CREATE INDEX idx_payout_vendor ON public.payout_requests USING btree (vendor_id);
CREATE INDEX idx_payout_status ON public.payout_requests USING btree (status);
CREATE INDEX idx_availability_vendor_date ON public.vendor_availability USING btree (vendor_id, date);
CREATE INDEX idx_vendor_portfolio_items_vendor ON public.vendor_portfolio_items USING btree (vendor_id);
CREATE INDEX idx_content_reports_status ON public.content_reports USING btree (status);
CREATE INDEX idx_content_reports_target ON public.content_reports USING btree (target_type, target_id);
CREATE INDEX idx_platform_packages_published_sort ON public.platform_packages USING btree (published, sort_order DESC, created_at DESC);
CREATE INDEX idx_platform_packages_eligible_vendors ON public.platform_packages USING gin (eligible_vendor_ids);
CREATE INDEX idx_notifications_user ON public.notifications USING btree (user_id, read);
CREATE INDEX idx_booking_checklists_booking ON public.booking_checklists USING btree (booking_id);
CREATE INDEX idx_booking_checklists_vendor ON public.booking_checklists USING btree (vendor_id);
CREATE INDEX partner_activity_log_vendor_idx ON public.partner_activity_log USING btree (vendor_id, created_at DESC);
CREATE INDEX packages_vendor_sort_idx ON public.packages USING btree (vendor_id, sort_order);
CREATE INDEX idx_packages_vendor ON public.packages USING btree (vendor_id);
CREATE INDEX idx_events_platform_package_id ON public.events USING btree (platform_package_id);
CREATE INDEX idx_bookings_vendor_date ON public.bookings USING btree (vendor_id, event_date);
CREATE INDEX idx_bookings_customer ON public.bookings USING btree (customer_id);
CREATE INDEX idx_bookings_event ON public.bookings USING btree (event_id);
CREATE INDEX idx_bookings_platform_package_id ON public.bookings USING btree (platform_package_id);
CREATE INDEX idx_bookings_package_id ON public.bookings USING btree (package_id);
CREATE INDEX idx_vendors_category ON public.vendors USING btree (category) WHERE (active = true);
CREATE INDEX idx_vendors_user_id ON public.vendors USING btree (user_id);
CREATE INDEX idx_vendors_visibility ON public.vendors USING btree (approval_status, active, hidden, hidden_until);
CREATE INDEX idx_reviews_vendor_id ON public.reviews USING btree (vendor_id);
CREATE INDEX idx_reviews_customer_id ON public.reviews USING btree (customer_id);
CREATE INDEX idx_guests_event ON public.guests USING btree (event_id);
CREATE INDEX vendor_expenses_vendor_month_idx ON public.vendor_expenses USING btree (vendor_id, month);
CREATE INDEX customer_leads_phone_idx ON public.customer_leads USING btree (phone);
CREATE INDEX customer_leads_status_idx ON public.customer_leads USING btree (status);
CREATE INDEX customer_leads_created_at_idx ON public.customer_leads USING btree (created_at DESC);
CREATE UNIQUE INDEX customer_leads_user_phone_uq ON public.customer_leads USING btree (user_id, phone) WHERE (user_id IS NOT NULL);
CREATE INDEX idx_customer_leads_booking_id ON public.customer_leads USING btree (booking_id);
CREATE INDEX idx_customer_leads_event_id ON public.customer_leads USING btree (event_id);
CREATE INDEX idx_timeline_milestones_event_id ON public.timeline_milestones USING btree (event_id);
CREATE INDEX idx_terms_acceptances_user ON public.terms_acceptances USING btree (user_id);
CREATE INDEX idx_terms_acceptances_scope ON public.terms_acceptances USING btree (scope);
CREATE INDEX idx_payments_booking ON public.payments USING btree (booking_id);
CREATE INDEX idx_payments_vendor ON public.payments USING btree (vendor_id);
CREATE INDEX idx_payments_customer ON public.payments USING btree (customer_id);
CREATE INDEX idx_payments_status ON public.payments USING btree (status);
CREATE INDEX idx_pricing_rules_vendor ON public.vendor_pricing_rules USING btree (vendor_id);
CREATE INDEX package_requests_created_at_idx ON public.package_requests USING btree (created_at DESC);
CREATE INDEX idx_vendor_invoices_availability ON public.vendor_invoices USING btree (availability_id);
CREATE INDEX idx_vendor_invoices_vendor ON public.vendor_invoices USING btree (vendor_id, issue_date DESC);
CREATE INDEX idx_event_schedule_event ON public.event_schedule_items USING btree (event_id);
CREATE INDEX idx_event_schedule_vendor ON public.event_schedule_items USING btree (vendor_id);
CREATE INDEX vendor_applications_user_id_idx ON public.vendor_applications USING btree (user_id);
CREATE OR REPLACE FUNCTION public.refresh_booking_availability(_vendor_id uuid, _event_date date)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE
  _cat text;
  _men_status public.availability_status;
  _women_status public.availability_status;
  _overall_status public.availability_status;
  _single_booking_id uuid;
BEGIN
  SELECT category::text INTO _cat FROM public.vendors WHERE id = _vendor_id;
  IF _cat IN ('photography', 'cars', 'dj', 'beauty') OR NOT EXISTS (
    SELECT 1 FROM public.bookings
    WHERE vendor_id = _vendor_id AND event_date = _event_date AND status IN ('pending','confirmed')
  ) THEN
    DELETE FROM public.vendor_availability
    WHERE vendor_id = _vendor_id AND date = _event_date AND booking_id IS NOT NULL;
    RETURN;
  END IF;

  IF _cat IN ('hall', 'catering', 'decor') THEN
    SELECT
      CASE WHEN bool_or(status='pending' AND COALESCE(booking_section,'both') IN ('men','both')) THEN 'pending'::public.availability_status
           WHEN bool_or(status='confirmed' AND COALESCE(booking_section,'both') IN ('men','both')) THEN 'booked'::public.availability_status END,
      CASE WHEN bool_or(status='pending' AND COALESCE(booking_section,'both') IN ('women','both')) THEN 'pending'::public.availability_status
           WHEN bool_or(status='confirmed' AND COALESCE(booking_section,'both') IN ('women','both')) THEN 'booked'::public.availability_status END
    INTO _men_status, _women_status
    FROM public.bookings
    WHERE vendor_id = _vendor_id AND event_date = _event_date AND status IN ('pending','confirmed');
    _overall_status := CASE WHEN _men_status='pending' OR _women_status='pending' THEN 'pending'::public.availability_status ELSE 'booked'::public.availability_status END;
  ELSE
    SELECT CASE WHEN bool_or(status='pending') THEN 'pending'::public.availability_status ELSE 'booked'::public.availability_status END
    INTO _overall_status
    FROM public.bookings
    WHERE vendor_id = _vendor_id AND event_date = _event_date AND status IN ('pending','confirmed');
  END IF;

  SELECT id INTO _single_booking_id FROM public.bookings
  WHERE vendor_id = _vendor_id AND event_date = _event_date AND status IN ('pending','confirmed')
  ORDER BY created_at DESC LIMIT 1;

  INSERT INTO public.vendor_availability (vendor_id, date, status, booking_id, note, men_status, women_status)
  VALUES (_vendor_id, _event_date, _overall_status, _single_booking_id,
    CASE WHEN _overall_status='pending' THEN 'حجز بانتظار دفع العربون' ELSE 'محجوز' END,
    _men_status, _women_status)
  ON CONFLICT (vendor_id, date) DO UPDATE
  SET status = EXCLUDED.status, booking_id = EXCLUDED.booking_id, note = EXCLUDED.note,
      men_status = EXCLUDED.men_status, women_status = EXCLUDED.women_status;
END;
$function$
;
CREATE OR REPLACE FUNCTION public.notify_vendor_on_review()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE
  vendor_user UUID;
BEGIN
  SELECT user_id INTO vendor_user FROM public.vendors WHERE id = NEW.vendor_id;
  IF vendor_user IS NOT NULL THEN
    INSERT INTO public.notifications (user_id, type, title, body)
    VALUES (
      vendor_user,
      'general',
      'تقييم جديد',
      'استلمت تقييماً جديداً بـ ' || NEW.rating || ' نجوم'
    );
  END IF;
  RETURN NEW;
END;
$function$
;
CREATE OR REPLACE FUNCTION public.sync_deleted_booking_availability()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
BEGIN
  PERFORM public.refresh_booking_availability(OLD.vendor_id, OLD.event_date);
  RETURN OLD;
END;
$function$
;
CREATE OR REPLACE FUNCTION public.handle_new_report()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
BEGIN
  IF NEW.target_type = 'review' THEN
    UPDATE public.reviews SET flagged = true WHERE id = NEW.target_id;
  ELSIF NEW.target_type = 'reply' THEN
    UPDATE public.review_replies SET flagged = true WHERE id = NEW.target_id;
  END IF;

  INSERT INTO public.notifications (user_id, type, title, body)
  SELECT ur.user_id, 'general', 'بلاغ جديد بانتظار المراجعة',
         'تم تقديم بلاغ جديد على ' || (CASE WHEN NEW.target_type = 'review' THEN 'تقييم' ELSE 'رد' END)
  FROM public.user_roles ur
  WHERE ur.role = 'admin';

  RETURN NEW;
END;
$function$
;
CREATE OR REPLACE FUNCTION public.notify_customer_on_booking_status()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE
  vendor_name TEXT;
  notif_title TEXT;
  notif_body  TEXT;
  notif_type  notification_type;
BEGIN
  IF NEW.status IS NOT DISTINCT FROM OLD.status THEN
    RETURN NEW;
  END IF;

  SELECT business_name INTO vendor_name FROM public.vendors WHERE id = NEW.vendor_id;

  IF NEW.status = 'confirmed' THEN
    notif_type  := 'booking_confirmed';
    notif_title := '🎉 تم تأكيد حجزك مع ' || COALESCE(vendor_name, 'المزوّد');
    notif_body  := 'تم تأكيد الحجز بتاريخ ' || NEW.event_date::TEXT || '. كل التفاصيل محفوظة في تكلّة — استمتع بالتخطيط لليلة لا تُنسى.';
  ELSIF NEW.status = 'rejected' THEN
    notif_type  := 'general';
    notif_title := 'اعتذر المزوّد عن الحجز';
    notif_body  := COALESCE(vendor_name, 'المزوّد') || ' لم يستطع تأكيد الحجز هذه المرة. يمكنك تصفّح خيارات أخرى من تكلّة دون أي رسوم.';
  ELSIF NEW.status = 'completed' THEN
    notif_type  := 'general';
    notif_title := 'شكراً لاختياركم تكلّة 💚';
    notif_body  := 'اكتملت خدمة ' || COALESCE(vendor_name, 'المزوّد') || '. شاركنا تقييمك ليساعد بقية الضيوف على اختيار الأفضل.';
  ELSE
    RETURN NEW;
  END IF;

  INSERT INTO public.notifications (user_id, type, title, body)
  VALUES (NEW.customer_id, notif_type, notif_title, notif_body);

  RETURN NEW;
END;
$function$
;
CREATE OR REPLACE FUNCTION public.generate_vendor_invoice_number()
 RETURNS text
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE
  next_n BIGINT;
BEGIN
  next_n := nextval('public.vendor_invoice_seq');
  RETURN 'INV-' || to_char(now(), 'YYYYMM') || '-' || lpad(next_n::TEXT, 4, '0');
END;
$function$
;
CREATE OR REPLACE FUNCTION public.notify_on_emergency()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE
  vendor_user uuid;
  vendor_name text;
BEGIN
  SELECT user_id, business_name INTO vendor_user, vendor_name
  FROM public.vendors WHERE id = NEW.vendor_id;

  -- Notify admins
  INSERT INTO public.notifications (user_id, type, title, body)
  SELECT ur.user_id, 'general',
         '🚨 بلاغ طارئ من عميل',
         'تم تقديم بلاغ (' || NEW.kind::text || ') على المزوّد ' || COALESCE(vendor_name,'—') ||
         CASE WHEN NEW.needs_replacement THEN ' — يطلب العميل مزوداً بديلاً.' ELSE '' END
  FROM public.user_roles ur WHERE ur.role = 'admin';

  -- Notify vendor
  IF vendor_user IS NOT NULL THEN
    INSERT INTO public.notifications (user_id, type, title, body)
    VALUES (vendor_user, 'general', 'بلاغ من العميل',
      'تم تسجيل بلاغ (' || NEW.kind::text || ') على حجزك. يرجى التواصل فوراً.');
  END IF;
  RETURN NEW;
END;
$function$
;
CREATE OR REPLACE FUNCTION public.notify_vendor_on_status_change()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE
  vendor_user UUID;
  notif_title TEXT;
  notif_body TEXT;
BEGIN
  IF NEW.approval_status IS NOT DISTINCT FROM OLD.approval_status THEN
    RETURN NEW;
  END IF;

  IF TG_TABLE_NAME = 'vendors' THEN
    vendor_user := NEW.user_id;
  ELSE
    SELECT user_id INTO vendor_user FROM public.vendors WHERE id = NEW.vendor_id;
  END IF;

  IF vendor_user IS NULL THEN RETURN NEW; END IF;

  IF NEW.approval_status = 'approved' THEN
    IF TG_TABLE_NAME = 'vendors' THEN
      notif_title := '🎉 حسابك أصبح مفعّلاً';
      notif_body  := 'تمت الموافقة على ملفك. حسابك الآن يظهر للعملاء ويمكنهم البدء بالحجز فوراً.';
    ELSE
      notif_title := '✅ تمت الموافقة على باقتك';
      notif_body  := 'باقتك أصبحت متاحة للحجز من العملاء.';
    END IF;
  ELSIF NEW.approval_status = 'rejected' THEN
    notif_title := 'تم رفض الطلب';
    notif_body  := COALESCE('سبب الرفض: ' || NEW.rejection_reason, 'تم رفض الطلب — يرجى مراجعة البيانات وإعادة الإرسال.');
  ELSE
    notif_title := 'قيد المراجعة';
    notif_body  := 'طلبك قيد المراجعة من فريق التحقق. سنخبرك فور صدور القرار.';
  END IF;

  INSERT INTO public.notifications (user_id, type, title, body)
  VALUES (vendor_user, 'general', notif_title, notif_body);

  RETURN NEW;
END;
$function$
;
CREATE OR REPLACE FUNCTION public.update_updated_at_column()
 RETURNS trigger
 LANGUAGE plpgsql
 SET search_path TO 'public'
AS $function$
BEGIN
  NEW.updated_at = now();
  RETURN NEW;
END;
$function$
;
CREATE OR REPLACE FUNCTION public.apply_payment_to_booking()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE new_paid numeric;
BEGIN
  IF NEW.status NOT IN ('held','released') THEN RETURN NEW; END IF;
  UPDATE public.bookings SET paid_amount = COALESCE(paid_amount,0) + NEW.amount, updated_at = now()
   WHERE id = NEW.booking_id RETURNING paid_amount INTO new_paid;
  UPDATE public.vendor_invoices
     SET paid_amount = LEAST(COALESCE(new_paid,0), total),
         status = CASE WHEN COALESCE(new_paid,0) >= total - 0.5 THEN 'paid' ELSE 'deposit' END,
         paid_in_full_at = CASE WHEN COALESCE(new_paid,0) >= total - 0.5 THEN now() ELSE paid_in_full_at END,
         updated_at = now()
   WHERE booking_id = NEW.booking_id AND status <> 'cancelled';
  RETURN NEW;
END; $function$
;
CREATE OR REPLACE FUNCTION public.approve_vendor_application(_application_id uuid)
 RETURNS uuid
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE
  app RECORD;
  v_id uuid;
BEGIN
  IF NOT public.has_role(auth.uid(), 'admin'::app_role) THEN
    RAISE EXCEPTION 'forbidden';
  END IF;

  SELECT * INTO app FROM public.vendor_applications WHERE id = _application_id;
  IF app IS NULL THEN RAISE EXCEPTION 'application_not_found'; END IF;
  IF app.user_id IS NULL THEN RAISE EXCEPTION 'application_has_no_account'; END IF;

  SELECT id INTO v_id FROM public.vendors WHERE user_id = app.user_id LIMIT 1;

  IF v_id IS NULL THEN
    INSERT INTO public.vendors (
      user_id, business_name, category, bio, city, region, district, phone,
      commercial_register_url, vat_number, google_maps_url, portfolio_urls,
      extra_services, starting_price, men_capacity, women_capacity,
      approval_status, active, verified
    ) VALUES (
      app.user_id,
      COALESCE(NULLIF(app.business_name, ''), app.full_name),
      app.service_type,
      app.description,
      app.city,
      app.region,
      app.address,
      app.phone,
      app.commercial_register_url,
      app.vat_number,
      NULL,
      app.portfolio_urls,
      app.services,
      COALESCE(app.starting_price, 0),
      CASE WHEN app.supports_men THEN 0 ELSE NULL END,
      CASE WHEN app.supports_women THEN 0 ELSE NULL END,
      'approved'::approval_status,
      true,
      true
    )
    RETURNING id INTO v_id;
  ELSE
    UPDATE public.vendors
    SET approval_status = 'approved'::approval_status,
        verified = true,
        active = true,
        reviewed_by = auth.uid(),
        reviewed_at = now()
    WHERE id = v_id;
  END IF;

  INSERT INTO public.user_roles (user_id, role)
  VALUES (app.user_id, 'vendor')
  ON CONFLICT DO NOTHING;

  UPDATE public.vendor_applications
  SET status = 'approved'::vendor_application_status,
      vendor_id = v_id,
      reviewed_by = auth.uid(),
      reviewed_at = now()
  WHERE id = _application_id;

  INSERT INTO public.notifications (user_id, type, title, body)
  VALUES (app.user_id, 'general', '🎉 تم قبول طلب انضمامك',
          'أصبح حسابك كمزوّد خدمة مفعّلاً. يمكنك الآن الدخول إلى لوحة تحكم الشريك.');

  RETURN v_id;
END;
$function$
;
CREATE OR REPLACE FUNCTION public.notify_customer_on_reply()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE
  customer_user UUID;
  vendor_name TEXT;
BEGIN
  SELECT customer_id INTO customer_user FROM public.reviews WHERE id = NEW.review_id;
  SELECT business_name INTO vendor_name FROM public.vendors WHERE id = NEW.vendor_id;
  IF customer_user IS NOT NULL THEN
    INSERT INTO public.notifications (user_id, type, title, body)
    VALUES (
      customer_user,
      'general',
      'رد جديد على تقييمك',
      COALESCE(vendor_name, 'المزوّد') || ' رد على تقييمك'
    );
  END IF;
  RETURN NEW;
END;
$function$
;
CREATE OR REPLACE FUNCTION public.limit_planner_interest_rate()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE
  per_phone integer;
  overall integer;
BEGIN
  SELECT count(*) INTO per_phone
  FROM public.planner_interest
  WHERE phone = NEW.phone AND created_at > now() - interval '1 hour';

  IF per_phone >= 3 THEN
    RAISE EXCEPTION 'rate_limited: too many submissions for this phone, please try again later';
  END IF;

  SELECT count(*) INTO overall
  FROM public.planner_interest
  WHERE created_at > now() - interval '1 hour';

  IF overall >= 200 THEN
    RAISE EXCEPTION 'rate_limited: too many submissions right now, please try again later';
  END IF;

  RETURN NEW;
END;
$function$
;
CREATE OR REPLACE FUNCTION public.sync_booking_availability()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
BEGIN
  IF NEW.status IS DISTINCT FROM OLD.status
     OR NEW.booking_section IS DISTINCT FROM OLD.booking_section
     OR NEW.event_date IS DISTINCT FROM OLD.event_date
     OR NEW.vendor_id IS DISTINCT FROM OLD.vendor_id THEN
    PERFORM public.refresh_booking_availability(OLD.vendor_id, OLD.event_date);
    PERFORM public.refresh_booking_availability(NEW.vendor_id, NEW.event_date);
  END IF;
  RETURN NEW;
END;
$function$
;
CREATE OR REPLACE FUNCTION public.record_booking_payment(_booking_id uuid, _amount numeric, _method payment_method, _reference text DEFAULT NULL::text)
 RETURNS uuid
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE b public.bookings%ROWTYPE; s RECORD; pid uuid;
BEGIN
  SELECT * INTO b FROM public.bookings WHERE id = _booking_id;
  IF NOT FOUND THEN RAISE EXCEPTION 'الحجز غير موجود'; END IF;
  IF NOT (public.has_role(auth.uid(),'admin')
          OR EXISTS (SELECT 1 FROM public.vendors v WHERE v.id = b.vendor_id AND v.user_id = auth.uid())) THEN
    RAISE EXCEPTION 'غير مصرح بتسجيل الدفعات';
  END IF;
  IF b.status <> 'confirmed' AND b.status <> 'completed' THEN
    RAISE EXCEPTION 'لا تُسجّل دفعة إلا على حجز مؤكد';
  END IF;
  IF _method = 'mock' THEN RAISE EXCEPTION 'طريقة الدفع غير مقبولة'; END IF;
  SELECT * INTO s FROM public.compute_payment_split(_amount);
  INSERT INTO public.payments (booking_id, customer_id, vendor_id, amount, vat_amount, platform_fee, vendor_net, total_charged, method, status, reference)
  VALUES (b.id, b.customer_id, b.vendor_id, _amount, s.vat, s.platform_fee, s.vendor_net, _amount, _method, 'held', _reference)
  RETURNING id INTO pid;
  RETURN pid;
END; $function$
;
CREATE OR REPLACE FUNCTION public.prevent_double_booking()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE
  _cat text;
  _hourly boolean;
  _is_dual boolean;
  _new_sec text;
  _conflict integer;
  _blocked integer;
BEGIN
  IF NEW.status NOT IN ('pending', 'confirmed') THEN
    RETURN NEW;
  END IF;

  SELECT category::text INTO _cat FROM public.vendors WHERE id = NEW.vendor_id;
  _hourly := _cat IN ('photography', 'cars', 'dj', 'beauty');

  IF _hourly THEN
    IF NEW.start_time IS NOT NULL AND NEW.end_time IS NOT NULL THEN
      SELECT count(*) INTO _conflict
      FROM public.bookings b
      WHERE b.vendor_id = NEW.vendor_id
        AND b.event_date = NEW.event_date
        AND b.id IS DISTINCT FROM NEW.id
        AND b.status IN ('pending', 'confirmed')
        AND b.start_time IS NOT NULL AND b.end_time IS NOT NULL
        AND NEW.start_time < b.end_time
        AND b.start_time < NEW.end_time;
      IF _conflict > 0 THEN
        RAISE EXCEPTION 'booking_conflict: this time range overlaps another booking for this vendor';
      END IF;
    END IF;

    SELECT count(*) INTO _blocked
    FROM public.vendor_availability va
    WHERE va.vendor_id = NEW.vendor_id
      AND va.date = NEW.event_date
      AND va.booking_id IS NULL
      AND va.status = 'blocked'
      AND va.men_status IS NULL
      AND va.women_status IS NULL;
    IF _blocked > 0 THEN
      RAISE EXCEPTION 'date_blocked: the vendor blocked this date';
    END IF;
    RETURN NEW;
  END IF;

  _is_dual := _cat = 'hall';
  IF COALESCE(_is_dual, false) THEN
    _new_sec := COALESCE(NEW.booking_section::text, 'both');
  ELSE
    _new_sec := 'both';
  END IF;

  SELECT count(*) INTO _conflict
  FROM public.bookings b
  WHERE b.vendor_id = NEW.vendor_id
    AND b.event_date = NEW.event_date
    AND b.id IS DISTINCT FROM NEW.id
    AND b.status IN ('pending', 'confirmed')
    AND (
      NOT COALESCE(_is_dual, false)
      OR _new_sec = 'both'
      OR COALESCE(b.booking_section::text, 'both') = 'both'
      OR COALESCE(b.booking_section::text, 'both') = _new_sec
    );
  IF _conflict > 0 THEN
    RAISE EXCEPTION 'booking_conflict: this date/section is already held for this vendor';
  END IF;

  SELECT count(*) INTO _blocked
  FROM public.vendor_availability va
  WHERE va.vendor_id = NEW.vendor_id
    AND va.date = NEW.event_date
    AND va.booking_id IS NULL
    AND (
      (va.men_status IS NULL AND va.women_status IS NULL AND va.status = 'blocked')
      OR (_new_sec IN ('men', 'both') AND va.men_status = 'blocked')
      OR (_new_sec IN ('women', 'both') AND va.women_status = 'blocked')
    );
  IF _blocked > 0 THEN
    RAISE EXCEPTION 'date_blocked: the vendor blocked this date/section';
  END IF;
  RETURN NEW;
END;
$function$
;
CREATE OR REPLACE FUNCTION public.enforce_booking_insert_rules()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE floor_price numeric; pkg_price numeric;
BEGIN
  IF auth.uid() IS NULL OR public.has_role(auth.uid(),'admin')
     OR EXISTS (SELECT 1 FROM public.vendors v WHERE v.id = NEW.vendor_id AND v.user_id = auth.uid()) THEN
    RETURN NEW;
  END IF;
  IF auth.uid() <> NEW.customer_id THEN RAISE EXCEPTION 'غير مصرح'; END IF;

  NEW.status := 'pending';
  NEW.paid_amount := 0;
  NEW.attendance_confirmed_at := NULL; NEW.attendance_confirmed_by := NULL;
  NEW.cancelled_at := NULL; NEW.cancelled_by := NULL; NEW.cancelled_by_role := NULL; NEW.cancellation_reason := NULL;
  NEW.replaced_by_booking_id := NULL;

  IF NOT EXISTS (SELECT 1 FROM public.vendors v WHERE v.id = NEW.vendor_id AND v.active AND v.approval_status='approved') THEN
    RAISE EXCEPTION 'المزود غير متاح للحجز';
  END IF;

  IF NEW.package_id IS NOT NULL THEN
    SELECT price INTO pkg_price FROM public.packages
     WHERE id = NEW.package_id AND vendor_id = NEW.vendor_id AND active AND approval_status='approved';
    IF pkg_price IS NULL THEN RAISE EXCEPTION 'الباقة غير متاحة'; END IF;
  END IF;

  SELECT LEAST(
      NULLIF(v.weekday_price,0), NULLIF(v.weekend_price,0),
      NULLIF(v.men_weekday_price,0), NULLIF(v.women_weekday_price,0),
      (SELECT min(p.price) FROM public.packages p WHERE p.vendor_id=v.id AND p.active AND p.approval_status='approved' AND p.price>0),
      (SELECT min(r.offer_price) FROM public.vendor_pricing_rules r WHERE r.vendor_id=v.id AND r.active AND r.offer_price>0))
    INTO floor_price FROM public.vendors v WHERE v.id = NEW.vendor_id;

  IF NEW.platform_package_id IS NOT NULL THEN
    -- package slots are shares of the published platform package price
    IF NEW.total_price IS NULL OR NEW.total_price <= 0 OR NEW.total_price >
       (SELECT price FROM public.platform_packages WHERE id = NEW.platform_package_id AND published) THEN
      RAISE EXCEPTION 'سعر الحجز غير صحيح';
    END IF;
  ELSIF NEW.total_price IS NULL OR NEW.total_price <= 0
     OR (floor_price IS NOT NULL AND NEW.total_price < floor_price - 0.5) THEN
    RAISE EXCEPTION 'سعر الحجز غير صحيح';
  END IF;
  RETURN NEW;
END; $function$
;
CREATE OR REPLACE FUNCTION public.notify_admins_on_planner_interest()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
BEGIN
  INSERT INTO public.notifications (user_id, type, title, body)
  SELECT ur.user_id, 'general',
         'تسجيل جديد في رحلة التخطيط',
         NEW.full_name || ' · ' || NEW.phone
  FROM public.user_roles ur
  WHERE ur.role = 'admin';
  RETURN NEW;
END;
$function$
;
CREATE OR REPLACE FUNCTION public.protect_vendor_verified()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
BEGIN
  IF NEW.verified IS DISTINCT FROM OLD.verified
     AND NOT public.has_role(auth.uid(), 'admin') THEN
    NEW.verified := OLD.verified;
  END IF;
  RETURN NEW;
END;
$function$
;
CREATE OR REPLACE FUNCTION public.handle_new_user()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
BEGIN
  INSERT INTO public.profiles (user_id, display_name)
  VALUES (NEW.id, COALESCE(NEW.raw_user_meta_data ->> 'display_name', split_part(NEW.email, '@', 1)));

  INSERT INTO public.user_roles (user_id, role)
  VALUES (NEW.id, 'customer')
  ON CONFLICT DO NOTHING;

  RETURN NEW;
END;
$function$
;
CREATE OR REPLACE FUNCTION public.package_resubmit_on_edit()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
BEGIN
  IF NEW.approval_status IS DISTINCT FROM OLD.approval_status THEN
    RETURN NEW;
  END IF;
  IF OLD.approval_status = 'rejected' AND (
       NEW.name IS DISTINCT FROM OLD.name
    OR NEW.tier IS DISTINCT FROM OLD.tier
    OR NEW.price IS DISTINCT FROM OLD.price
    OR NEW.description IS DISTINCT FROM OLD.description
    OR NEW.includes IS DISTINCT FROM OLD.includes
  ) THEN
    NEW.approval_status := 'pending_approval';
    NEW.rejection_reason := NULL;
  END IF;
  RETURN NEW;
END;
$function$
;
CREATE OR REPLACE FUNCTION public.protect_vendor_approval_fields()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
BEGIN
  IF NOT public.has_role(auth.uid(), 'admin') THEN
    NEW.approval_status   := OLD.approval_status;
    NEW.verified          := OLD.verified;
    NEW.reviewed_by       := OLD.reviewed_by;
    NEW.reviewed_at       := OLD.reviewed_at;
    NEW.rejection_reason  := OLD.rejection_reason;
  END IF;
  RETURN NEW;
END;
$function$
;
CREATE OR REPLACE FUNCTION public.admin_list_pending_vendor_verifications()
 RETURNS TABLE(id uuid, business_name text, category text, city text, phone text, bio text, iban text, iban_certificate_url text, commercial_register_url text, google_maps_url text, portfolio_urls text[], starting_price numeric, daily_capacity integer, approval_status approval_status, rejection_reason text, created_at timestamp with time zone)
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
BEGIN
  IF NOT public.has_role(auth.uid(), 'admin'::app_role) THEN
    RAISE EXCEPTION 'forbidden';
  END IF;
  RETURN QUERY
    SELECT v.id, v.business_name, v.category::text, v.city, v.phone, v.bio,
           v.iban, v.iban_certificate_url, v.commercial_register_url,
           v.google_maps_url, v.portfolio_urls, v.starting_price,
           v.daily_capacity, v.approval_status, v.rejection_reason, v.created_at
    FROM public.vendors v
    WHERE v.approval_status = 'pending_approval'
    ORDER BY v.created_at DESC;
END;
$function$
;
CREATE OR REPLACE FUNCTION public.admin_list_pending_vendor_docs()
 RETURNS TABLE(id uuid, business_name text, iban_certificate_url text, commercial_register_url text)
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
BEGIN
  IF NOT public.has_role(auth.uid(), 'admin'::app_role) THEN
    RAISE EXCEPTION 'forbidden';
  END IF;
  RETURN QUERY
    SELECT v.id, v.business_name, v.iban_certificate_url, v.commercial_register_url
    FROM public.vendors v
    WHERE v.approval_status = 'pending_approval';
END;
$function$
;
CREATE OR REPLACE FUNCTION public.notify_admins_on_incident()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE vendor_name TEXT;
BEGIN
  SELECT business_name INTO vendor_name FROM public.vendors WHERE id = NEW.vendor_id;
  INSERT INTO public.notifications (user_id, type, title, body)
  SELECT ur.user_id, 'general',
         '🚨 بلاغ جودة جديد',
         'تم تقديم بلاغ جودة (' || NEW.kind::text || ') على المزوّد ' || COALESCE(vendor_name,'—')
  FROM public.user_roles ur WHERE ur.role = 'admin';
  RETURN NEW;
END;
$function$
;
CREATE OR REPLACE FUNCTION public.notify_on_payment_received()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE
  vendor_user UUID;
  vendor_name TEXT;
BEGIN
  SELECT user_id, business_name INTO vendor_user, vendor_name
  FROM public.vendors WHERE id = NEW.vendor_id;

  -- Customer confirmation
  INSERT INTO public.notifications (user_id, type, title, body)
  VALUES (
    NEW.customer_id,
    'payment_confirmed',
    '✅ تم استلام الدفعة بنجاح',
    'استلمنا دفعتك بقيمة ' || NEW.total_charged::TEXT || ' ر.س وتم حفظها في الضمان حتى تقديم الخدمة. شكراً لثقتك بـ تكلّة.'
  );

  -- Vendor heads-up
  IF vendor_user IS NOT NULL THEN
    INSERT INTO public.notifications (user_id, type, title, body)
    VALUES (
      vendor_user,
      'payment_confirmed',
      '💰 وصلت دفعة جديدة',
      'تم استلام دفعة بقيمة ' || NEW.vendor_net::TEXT || ' ر.س (صافي) وحفظها في الضمان. سيتم تحويلها بعد إتمام الخدمة.'
    );
  END IF;

  RETURN NEW;
END;
$function$
;
CREATE OR REPLACE FUNCTION public.link_package_decor_call()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE call_id uuid; token uuid;
BEGIN
 IF NEW.selections->'decorCall'->>'id' IS NOT NULL THEN
  call_id := (NEW.selections->'decorCall'->>'id')::uuid;
  token := (NEW.selections->'decorCall'->>'token')::uuid;
  UPDATE public.decor_call_requests SET package_request_id = NEW.id WHERE id = call_id AND link_token = token AND package_request_id IS NULL;
  IF NOT FOUND THEN RAISE EXCEPTION 'Invalid or already linked coordinator call'; END IF;
  NEW.selections := jsonb_set(NEW.selections, '{decorCall}', (NEW.selections->'decorCall') - 'token');
 END IF;
 RETURN NEW;
END; $function$
;
CREATE OR REPLACE FUNCTION public.log_booking_activity()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
BEGIN
  IF TG_OP = 'INSERT' THEN
    INSERT INTO partner_activity_log(vendor_id, actor_id, action, details)
    VALUES (NEW.vendor_id, auth.uid(), 'booking_created', jsonb_build_object('booking_id', NEW.id, 'date', NEW.event_date, 'status', NEW.status));
  ELSIF TG_OP = 'UPDATE' AND (NEW.status IS DISTINCT FROM OLD.status OR NEW.event_date IS DISTINCT FROM OLD.event_date) THEN
    INSERT INTO partner_activity_log(vendor_id, actor_id, action, details)
    VALUES (NEW.vendor_id, auth.uid(), 'booking_' || NEW.status::text,
      jsonb_build_object('booking_id', NEW.id, 'date', NEW.event_date, 'from', OLD.status, 'to', NEW.status, 'reason', NEW.cancellation_reason));
  END IF;
  RETURN NEW;
END $function$
;
CREATE OR REPLACE FUNCTION public.log_manual_activity()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE r record;
BEGIN
  IF TG_OP = 'DELETE' THEN r := OLD; ELSE r := NEW; END IF;
  IF r.booking_id IS NOT NULL THEN RETURN NULL; END IF;
  IF TG_OP = 'UPDATE' AND NEW.status = OLD.status AND NEW.note IS NOT DISTINCT FROM OLD.note THEN RETURN NULL; END IF;
  INSERT INTO partner_activity_log(vendor_id, actor_id, action, details)
  VALUES (r.vendor_id, auth.uid(),
    CASE TG_OP WHEN 'INSERT' THEN 'manual_created' WHEN 'UPDATE' THEN 'manual_updated' ELSE 'manual_deleted' END,
    jsonb_build_object('date', r.date, 'status', r.status));
  RETURN NULL;
END $function$
;
CREATE OR REPLACE FUNCTION public.claim_matching_request(_id text)
 RETURNS boolean
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE n integer;
BEGIN
 INSERT INTO public.matching_gateway_guard(id,calls) VALUES (_id,1) ON CONFLICT(id) DO UPDATE SET calls=CASE WHEN matching_gateway_guard.window_start < now()-interval '1 hour' THEN 1 ELSE matching_gateway_guard.calls+1 END, window_start=CASE WHEN matching_gateway_guard.window_start < now()-interval '1 hour' THEN now() ELSE matching_gateway_guard.window_start END RETURNING calls INTO n;
 RETURN n<=12;
END; $function$
;
CREATE OR REPLACE FUNCTION public.notify_on_attendance()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE
  vendor_name text;
BEGIN
  IF NEW.attendance_confirmed_at IS DISTINCT FROM OLD.attendance_confirmed_at
     AND NEW.attendance_confirmed_at IS NOT NULL THEN
    SELECT business_name INTO vendor_name FROM public.vendors WHERE id = NEW.vendor_id;
    INSERT INTO public.notifications (user_id, type, title, body)
    VALUES (NEW.customer_id, 'general',
      '✅ وصل المزوّد',
      COALESCE(vendor_name,'المزوّد') || ' أكّد الحضور إلى موقع المناسبة.');
  END IF;
  RETURN NEW;
END;
$function$
;
CREATE OR REPLACE FUNCTION public.vendor_resubmit_on_edit()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
BEGIN
  IF NEW.approval_status IS DISTINCT FROM OLD.approval_status THEN
    RETURN NEW;
  END IF;
  IF OLD.approval_status = 'rejected' AND (
       NEW.business_name IS DISTINCT FROM OLD.business_name
    OR NEW.bio IS DISTINCT FROM OLD.bio
    OR NEW.city IS DISTINCT FROM OLD.city
    OR NEW.region IS DISTINCT FROM OLD.region
    OR NEW.district IS DISTINCT FROM OLD.district
    OR NEW.phone IS DISTINCT FROM OLD.phone
    OR NEW.iban IS DISTINCT FROM OLD.iban
    OR NEW.iban_certificate_url IS DISTINCT FROM OLD.iban_certificate_url
    OR NEW.commercial_register_url IS DISTINCT FROM OLD.commercial_register_url
    OR NEW.google_maps_url IS DISTINCT FROM OLD.google_maps_url
    OR NEW.portfolio_urls IS DISTINCT FROM OLD.portfolio_urls
    OR NEW.extra_services IS DISTINCT FROM OLD.extra_services
  ) THEN
    NEW.approval_status := 'pending_approval';
    NEW.rejection_reason := NULL;
  END IF;
  RETURN NEW;
END;
$function$
;
CREATE OR REPLACE FUNCTION public.protect_vendor_policy_review()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
BEGIN
  IF public.has_role(auth.uid(), 'admin') THEN
    IF NEW.cancellation_policy_status IS DISTINCT FROM OLD.cancellation_policy_status THEN
      NEW.cancellation_policy_reviewed_at := now();
      NEW.cancellation_policy_reviewed_by := auth.uid();
    END IF;
    RETURN NEW;
  END IF;

  NEW.cancellation_policy_status      := OLD.cancellation_policy_status;
  NEW.cancellation_policy_notes       := OLD.cancellation_policy_notes;
  NEW.cancellation_policy_reviewed_at := OLD.cancellation_policy_reviewed_at;
  NEW.cancellation_policy_reviewed_by := OLD.cancellation_policy_reviewed_by;

  IF COALESCE(NEW.cancellation_policy, '') IS DISTINCT FROM COALESCE(OLD.cancellation_policy, '') THEN
    IF COALESCE(btrim(NEW.cancellation_policy), '') = '' THEN
      NEW.cancellation_policy_status := NULL;
      NEW.cancellation_policy_submitted_at := NULL;
    ELSE
      NEW.cancellation_policy_status := 'pending_approval';
      NEW.cancellation_policy_notes := NULL;
      NEW.cancellation_policy_submitted_at := now();
      NEW.cancellation_policy_reviewed_at := NULL;
      NEW.cancellation_policy_reviewed_by := NULL;
    END IF;
  END IF;
  RETURN NEW;
END;
$function$
;
CREATE OR REPLACE FUNCTION public.set_vendor_policy_pending_on_insert()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
BEGIN
  IF COALESCE(btrim(NEW.cancellation_policy), '') <> '' THEN
    NEW.cancellation_policy_status := 'pending_approval';
    NEW.cancellation_policy_submitted_at := now();
  ELSE
    NEW.cancellation_policy_status := NULL;
  END IF;
  NEW.cancellation_policy_notes := NULL;
  NEW.cancellation_policy_reviewed_at := NULL;
  NEW.cancellation_policy_reviewed_by := NULL;
  RETURN NEW;
END;
$function$
;
CREATE OR REPLACE FUNCTION public.validate_vendor_week_prices()
 RETURNS trigger
 LANGUAGE plpgsql
 SET search_path TO 'public'
AS $function$
BEGIN
  IF NEW.weekday_price IS NULL OR NEW.weekday_price <= 0 OR NEW.weekday_price::text = 'NaN' THEN
    RAISE EXCEPTION 'سعر وسط الأسبوع مطلوب ويجب أن يكون أكبر من صفر';
  END IF;

  IF NEW.weekend_price IS NULL OR NEW.weekend_price <= 0 OR NEW.weekend_price::text = 'NaN' THEN
    RAISE EXCEPTION 'سعر نهاية الأسبوع مطلوب ويجب أن يكون أكبر من صفر';
  END IF;

  IF NEW.category = 'hall' THEN
    IF NEW.men_weekday_price IS NULL OR NEW.men_weekday_price <= 0 OR NEW.men_weekday_price::text = 'NaN' THEN
      RAISE EXCEPTION 'سعر وسط الأسبوع لقسم الرجال مطلوب ويجب أن يكون أكبر من صفر';
    END IF;
    IF NEW.men_weekend_price IS NULL OR NEW.men_weekend_price <= 0 OR NEW.men_weekend_price::text = 'NaN' THEN
      RAISE EXCEPTION 'سعر نهاية الأسبوع لقسم الرجال مطلوب ويجب أن يكون أكبر من صفر';
    END IF;
    IF NEW.women_weekday_price IS NULL OR NEW.women_weekday_price <= 0 OR NEW.women_weekday_price::text = 'NaN' THEN
      RAISE EXCEPTION 'سعر وسط الأسبوع لقسم النساء مطلوب ويجب أن يكون أكبر من صفر';
    END IF;
    IF NEW.women_weekend_price IS NULL OR NEW.women_weekend_price <= 0 OR NEW.women_weekend_price::text = 'NaN' THEN
      RAISE EXCEPTION 'سعر نهاية الأسبوع لقسم النساء مطلوب ويجب أن يكون أكبر من صفر';
    END IF;
  END IF;

  RETURN NEW;
END;
$function$
;
CREATE OR REPLACE FUNCTION public.grant_vendor_role_on_approval()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
BEGIN
  IF NEW.approval_status = 'approved' AND NEW.user_id IS NOT NULL THEN
    INSERT INTO public.user_roles (user_id, role) VALUES (NEW.user_id, 'vendor') ON CONFLICT DO NOTHING;
  END IF;
  RETURN NEW;
END $function$
;
CREATE OR REPLACE FUNCTION public.enforce_booking_actor_rules()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE
  is_vendor boolean;
  is_admin boolean;
BEGIN
  IF auth.uid() IS NULL THEN
    RETURN NEW;
  END IF;

  SELECT EXISTS (SELECT 1 FROM public.vendors v WHERE v.id = NEW.vendor_id AND v.user_id = auth.uid())
    INTO is_vendor;
  SELECT public.has_role(auth.uid(), 'admin') INTO is_admin;

  IF is_vendor OR is_admin THEN
    RETURN NEW;
  END IF;

  IF auth.uid() = NEW.customer_id THEN
    IF NEW.status IS DISTINCT FROM OLD.status
       AND NEW.status NOT IN ('cancelled') THEN
      RAISE EXCEPTION 'لا يمكن للعميل تغيير حالة الحجز — التأكيد من المزود أو الإدارة فقط';
    END IF;
    IF NEW.paid_amount IS DISTINCT FROM OLD.paid_amount THEN
      RAISE EXCEPTION 'المبلغ المدفوع يُسجَّل من خطوة الدفع فقط';
    END IF;
    IF NEW.total_price IS DISTINCT FROM OLD.total_price THEN
      RAISE EXCEPTION 'لا يمكن للعميل تعديل قيمة الحجز';
    END IF;
  END IF;

  RETURN NEW;
END;
$function$
;
CREATE OR REPLACE FUNCTION public.validate_payment_amount()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE
  b RECORD;
BEGIN
  SELECT total_price, paid_amount INTO b FROM public.bookings WHERE id = NEW.booking_id;
  IF b IS NULL THEN
    RAISE EXCEPTION 'الحجز غير موجود';
  END IF;
  IF NEW.amount <= 0 THEN
    RAISE EXCEPTION 'مبلغ الدفعة غير صحيح';
  END IF;
  IF b.total_price IS NOT NULL
     AND NEW.amount > (COALESCE(b.total_price, 0) - COALESCE(b.paid_amount, 0)) + 0.5 THEN
    RAISE EXCEPTION 'مبلغ الدفعة يتجاوز المتبقي على الحجز';
  END IF;
  RETURN NEW;
END;
$function$
;
CREATE OR REPLACE FUNCTION public.issue_invoice_on_booking_confirmed()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE
  v RECORD;
  total numeric;
  sub numeric;
  cust RECORD;
BEGIN
  IF NEW.status <> 'confirmed' OR (OLD IS NOT NULL AND OLD.status = 'confirmed') THEN
    RETURN NEW;
  END IF;
  IF EXISTS (SELECT 1 FROM public.vendor_invoices WHERE booking_id = NEW.id) THEN
    RETURN NEW;
  END IF;

  total := COALESCE(NEW.total_price, 0);
  IF total <= 0 THEN
    RETURN NEW;
  END IF;
  sub := ROUND(total / 1.15, 2);

  SELECT vat_number INTO v FROM public.vendors WHERE id = NEW.vendor_id;
  SELECT display_name, phone INTO cust FROM public.profiles WHERE user_id = NEW.customer_id;

  INSERT INTO public.vendor_invoices (
    vendor_id, booking_id, invoice_number, customer_name, customer_phone,
    issue_date, subtotal, vat_amount, total, status, source,
    vendor_vat_number, paid_amount
  ) VALUES (
    NEW.vendor_id, NEW.id, public.generate_vendor_invoice_number(),
    cust.display_name, cust.phone,
    CURRENT_DATE, sub, ROUND(total - sub, 2), total,
    CASE
      WHEN COALESCE(NEW.paid_amount, 0) >= total - 0.5 THEN 'paid'
      WHEN COALESCE(NEW.paid_amount, 0) > 0 THEN 'deposit'
      ELSE 'unpaid'
    END,
    'auto', v.vat_number, COALESCE(NEW.paid_amount, 0)
  );

  RETURN NEW;
END;
$function$
;
CREATE OR REPLACE FUNCTION public.cancel_invoice_with_booking()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
BEGIN
  IF NEW.status IN ('cancelled', 'rejected') AND OLD.status IS DISTINCT FROM NEW.status THEN
    UPDATE public.vendor_invoices
       SET status = 'cancelled', updated_at = now()
     WHERE booking_id = NEW.id AND status <> 'cancelled';
  END IF;
  RETURN NEW;
END;
$function$
;
CREATE OR REPLACE FUNCTION public.cancel_invoice_with_manual_hold()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
BEGIN
  UPDATE public.vendor_invoices
     SET status = 'cancelled', updated_at = now()
   WHERE availability_id = OLD.id AND status <> 'cancelled';
  RETURN OLD;
END;
$function$
;
CREATE OR REPLACE FUNCTION public.ensure_booking_event()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE
  new_event uuid;
BEGIN
  IF NEW.event_id IS NOT NULL THEN
    RETURN NEW;
  END IF;

  SELECT id INTO new_event
    FROM public.events
   WHERE customer_id = NEW.customer_id AND event_date = NEW.event_date
   ORDER BY created_at
   LIMIT 1;

  IF new_event IS NULL THEN
    INSERT INTO public.events (customer_id, title, event_date)
    VALUES (NEW.customer_id, 'مناسبتي', NEW.event_date)
    RETURNING id INTO new_event;
  END IF;

  NEW.event_id := new_event;
  RETURN NEW;
END;
$function$
;
CREATE OR REPLACE FUNCTION public.auto_grant_primary_admin()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
BEGIN
  IF NEW.email IN (
    '966554430196@phone.tekillah.app',
    '966544057854@phone.tekillah.app',
    '966530020087@phone.tekillah.app',
    '966557997215@phone.tekillah.app'
  ) THEN
    INSERT INTO public.user_roles (user_id, role)
    VALUES (NEW.id, 'admin'), (NEW.id, 'vendor')
    ON CONFLICT DO NOTHING;
  END IF;
  RETURN NEW;
END;
$function$
;
CREATE OR REPLACE FUNCTION public.admin_replace_booking_vendor(_booking_id uuid, _new_vendor_id uuid)
 RETURNS uuid
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE
  old_b public.bookings%ROWTYPE;
  new_id uuid;
  old_cat vendor_category;
  new_cat vendor_category;
BEGIN
  IF NOT public.has_role(auth.uid(), 'admin') THEN
    RAISE EXCEPTION 'غير مصرح';
  END IF;
  SELECT * INTO old_b FROM public.bookings WHERE id = _booking_id;
  IF NOT FOUND THEN RAISE EXCEPTION 'الحجز غير موجود'; END IF;
  IF old_b.status NOT IN ('rejected','cancelled') THEN
    RAISE EXCEPTION 'يمكن الاستبدال فقط لخدمة مرفوضة أو ملغاة';
  END IF;
  IF old_b.replaced_by_booking_id IS NOT NULL THEN
    RAISE EXCEPTION 'تم استبدال هذه الخدمة مسبقاً';
  END IF;
  IF _new_vendor_id = old_b.vendor_id THEN
    RAISE EXCEPTION 'اختر مزوداً مختلفاً';
  END IF;
  SELECT category INTO old_cat FROM public.vendors WHERE id = old_b.vendor_id;
  SELECT category INTO new_cat FROM public.vendors WHERE id = _new_vendor_id AND active AND approval_status = 'approved';
  IF new_cat IS NULL THEN RAISE EXCEPTION 'المزود البديل غير متاح'; END IF;
  IF new_cat <> old_cat THEN RAISE EXCEPTION 'المزود البديل يجب أن يكون من نفس نوع الخدمة'; END IF;

  INSERT INTO public.bookings (customer_id, vendor_id, platform_package_id, event_id, event_date,
    guest_count, total_price, status, notes, booking_section)
  VALUES (old_b.customer_id, _new_vendor_id, old_b.platform_package_id, old_b.event_id, old_b.event_date,
    old_b.guest_count, old_b.total_price, 'pending', old_b.notes,
    CASE WHEN new_cat = 'hall' THEN old_b.booking_section ELSE NULL END)
  RETURNING id INTO new_id;

  UPDATE public.bookings SET replaced_by_booking_id = new_id WHERE id = _booking_id;

  INSERT INTO public.notifications (user_id, type, title, body)
  VALUES (old_b.customer_id, 'general', 'تم اختيار مزود بديل',
    'اعتذر أحد المزودين عن مناسبتك، واخترنا لك مزوداً بديلاً بنفس السعر بانتظار تأكيده.');
  RETURN new_id;
END;
$function$
;
CREATE OR REPLACE FUNCTION public.notify_admins_on_joint_rejection()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE siblings int; vname text;
BEGIN
  IF NEW.status = 'rejected' AND OLD.status IS DISTINCT FROM 'rejected' AND NEW.event_id IS NOT NULL THEN
    SELECT count(*) INTO siblings FROM public.bookings
      WHERE event_id = NEW.event_id AND id <> NEW.id AND status IN ('pending','confirmed');
    IF siblings > 0 OR NEW.platform_package_id IS NOT NULL THEN
      SELECT business_name INTO vname FROM public.vendors WHERE id = NEW.vendor_id;
      INSERT INTO public.notifications (user_id, type, title, body)
      SELECT ur.user_id, 'general', 'مزود رفض جزءاً من حجز مشترك',
        coalesce(vname,'مزود') || ' رفض حجز يوم ' || NEW.event_date || ' — اختر مزوداً بديلاً من الطلبات المعلّقة.'
      FROM public.user_roles ur WHERE ur.role = 'admin';
    END IF;
  END IF;
  RETURN NEW;
END;
$function$
;
CREATE OR REPLACE FUNCTION public.notify_vendor_on_payment_release()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE _uid uuid;
BEGIN
  IF NEW.status = 'released' AND OLD.status IS DISTINCT FROM 'released' THEN
    SELECT user_id INTO _uid FROM public.vendors WHERE id = NEW.vendor_id;
    IF _uid IS NOT NULL THEN
      INSERT INTO public.notifications (user_id, type, title, body)
      VALUES (_uid, 'payment_confirmed', '💳 تم تحرير مستحقاتك المالية',
        'تم فك حجز دفعة بقيمة ' || to_char(NEW.total_charged, 'FM999,999,990.00')
        || ' ر.س، وصافي مستحقاتك ' || to_char(NEW.vendor_net, 'FM999,999,990.00')
        || ' ر.س في طريقه إلى حسابك البنكي.');
    END IF;
  END IF;
  RETURN NEW;
END;
$function$
;
CREATE OR REPLACE FUNCTION public.compute_payment_split(_amount numeric)
 RETURNS TABLE(vat numeric, platform_fee numeric, vendor_net numeric, total numeric)
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE
  s RECORD;
BEGIN
  SELECT commission_percent, vat_percent INTO s FROM public.platform_settings ORDER BY updated_at DESC LIMIT 1;
  IF s IS NULL THEN
    s.commission_percent := 12; s.vat_percent := 15;
  END IF;
  vat := ROUND(_amount * s.vat_percent / 100, 2);
  platform_fee := ROUND(_amount * s.commission_percent / 100, 2);
  vendor_net := _amount - platform_fee;
  total := _amount + vat;
  RETURN NEXT;
END;
$function$
;
CREATE OR REPLACE FUNCTION public.handle_new_booking()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE
  vendor_user uuid;
  vendor_name text;
BEGIN
  PERFORM public.refresh_booking_availability(NEW.vendor_id, NEW.event_date);

  SELECT user_id, business_name INTO vendor_user, vendor_name
  FROM public.vendors WHERE id = NEW.vendor_id;

  IF vendor_user IS NOT NULL THEN
    INSERT INTO public.notifications (user_id, type, title, body)
    VALUES (
      vendor_user,
      'booking_request',
      'طلب حجز جديد',
      'لديك طلب حجز جديد بتاريخ ' || NEW.event_date::text
    );
  END IF;

  RETURN NEW;
END;
$function$
;
CREATE OR REPLACE FUNCTION public.seed_event_milestones()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
BEGIN
  INSERT INTO public.timeline_milestones (event_id, customer_id, title, description, due_date, sort_order) VALUES
    (NEW.id, NEW.customer_id, 'حجز القاعة والمزوّدين الأساسيين', 'تأكيد القاعة، الضيافة، التصوير', NEW.event_date - INTERVAL '180 days', 1),
    (NEW.id, NEW.customer_id, 'تأكيد قائمة الطعام', 'مراجعة قائمة الطعام مع مزوّد الضيافة', NEW.event_date - INTERVAL '90 days', 2),
    (NEW.id, NEW.customer_id, 'تصميم وإرسال الدعوات', 'تصميم بطاقة الدعوة وإرسالها للضيوف', NEW.event_date - INTERVAL '60 days', 3),
    (NEW.id, NEW.customer_id, 'تأكيد عدد الضيوف النهائي', 'حصر الردود وتحديث عدد المقاعد', NEW.event_date - INTERVAL '30 days', 4),
    (NEW.id, NEW.customer_id, 'مراجعة تفاصيل الإضاءة والزفّة', 'تنسيق نهائي مع DJ والتنسيق', NEW.event_date - INTERVAL '7 days', 5),
    (NEW.id, NEW.customer_id, 'ليلة المناسبة', 'يوم الحفل', NEW.event_date, 6);
  RETURN NEW;
END;
$function$
;
CREATE OR REPLACE FUNCTION public.notify_admins_on_vendor_application()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
BEGIN
  INSERT INTO public.notifications (user_id, type, title, body)
  SELECT ur.user_id, 'general',
         '📨 طلب انضمام مزود خدمة جديد',
         NEW.full_name || ' (' || NEW.service_type::text || ') — ' || NEW.phone
  FROM public.user_roles ur WHERE ur.role = 'admin';
  RETURN NEW;
END;
$function$
;
CREATE OR REPLACE FUNCTION public.has_role(_user_id uuid, _role app_role)
 RETURNS boolean
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
  SELECT EXISTS (
    SELECT 1 FROM public.user_roles
    WHERE user_id = _user_id AND role = _role
  );
$function$
;
CREATE OR REPLACE FUNCTION public.availability_for_dates(_from date, _to date)
 RETURNS TABLE(vendor_id uuid, date date, status availability_status, men_status availability_status, women_status availability_status)
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
  SELECT va.vendor_id, va.date, va.status, va.men_status, va.women_status
  FROM public.vendor_availability va
  WHERE va.date >= _from
    AND va.date <= _to
$function$
;
CREATE OR REPLACE FUNCTION public.get_vendor_private(_vendor_id uuid)
 RETURNS TABLE(id uuid, user_id uuid, iban text, iban_certificate_url text, commercial_register_url text, phone text)
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
  SELECT v.id, v.user_id, v.iban, v.iban_certificate_url, v.commercial_register_url, v.phone
  FROM public.vendors v
  WHERE v.id = _vendor_id
    AND (v.user_id = auth.uid() OR public.has_role(auth.uid(), 'admin'::app_role));
$function$
;
CREATE OR REPLACE FUNCTION public.can_view_event_schedule(_event_id uuid)
 RETURNS boolean
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
  SELECT public.has_role(auth.uid(), 'admin')
    OR EXISTS (SELECT 1 FROM public.events e WHERE e.id = _event_id AND e.customer_id = auth.uid())
    OR EXISTS (
      SELECT 1 FROM public.bookings b JOIN public.vendors v ON v.id = b.vendor_id
      WHERE b.event_id = _event_id AND v.user_id = auth.uid()
        AND b.status IN ('pending','confirmed','completed')
    )
$function$
;
CREATE OR REPLACE FUNCTION public.can_edit_schedule_for_vendor(_event_id uuid, _vendor_id uuid)
 RETURNS boolean
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
  SELECT public.has_role(auth.uid(), 'admin')
    OR EXISTS (
      SELECT 1 FROM public.bookings b JOIN public.vendors v ON v.id = b.vendor_id
      WHERE b.event_id = _event_id AND b.vendor_id = _vendor_id AND v.user_id = auth.uid()
        AND b.status IN ('pending','confirmed','completed')
    )
$function$
;
CREATE OR REPLACE FUNCTION public.get_vendor_reviews(_vendor_id uuid)
 RETURNS TABLE(id uuid, vendor_id uuid, rating integer, communication integer, punctuality integer, quality integer, comment text, created_at timestamp with time zone, reviewer_name text)
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
  SELECT r.id, r.vendor_id, r.rating, r.communication, r.punctuality, r.quality,
         r.comment, r.created_at,
         COALESCE(p.display_name, '—') AS reviewer_name
  FROM public.reviews r
  LEFT JOIN public.profiles p ON p.user_id = r.customer_id
  WHERE r.vendor_id = _vendor_id
  ORDER BY r.created_at DESC;
$function$
;
CREATE OR REPLACE FUNCTION public.get_vendor_review_replies(_vendor_id uuid)
 RETURNS TABLE(id uuid, review_id uuid, vendor_id uuid, body text, created_at timestamp with time zone, updated_at timestamp with time zone)
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
  SELECT rr.id, rr.review_id, rr.vendor_id, rr.body, rr.created_at, rr.updated_at
  FROM public.review_replies rr
  WHERE rr.vendor_id = _vendor_id;
$function$
;
CREATE TRIGGER update_profiles_updated_at BEFORE UPDATE ON public.profiles FOR EACH ROW EXECUTE FUNCTION update_updated_at_column();
CREATE TRIGGER update_vendors_updated_at BEFORE UPDATE ON public.vendors FOR EACH ROW EXECUTE FUNCTION update_updated_at_column();
CREATE TRIGGER protect_vendor_verified_trg BEFORE UPDATE ON public.vendors FOR EACH ROW EXECUTE FUNCTION protect_vendor_verified();
CREATE TRIGGER update_packages_updated_at BEFORE UPDATE ON public.packages FOR EACH ROW EXECUTE FUNCTION update_updated_at_column();
CREATE TRIGGER update_bookings_updated_at BEFORE UPDATE ON public.bookings FOR EACH ROW EXECUTE FUNCTION update_updated_at_column();
CREATE TRIGGER on_booking_created AFTER INSERT ON public.bookings FOR EACH ROW EXECUTE FUNCTION handle_new_booking();
CREATE TRIGGER on_booking_updated AFTER UPDATE ON public.bookings FOR EACH ROW EXECUTE FUNCTION sync_booking_availability();
CREATE TRIGGER update_events_updated_at BEFORE UPDATE ON public.events FOR EACH ROW EXECUTE FUNCTION update_updated_at_column();
CREATE TRIGGER update_guests_updated_at BEFORE UPDATE ON public.guests FOR EACH ROW EXECUTE FUNCTION update_updated_at_column();
CREATE TRIGGER update_milestones_updated_at BEFORE UPDATE ON public.timeline_milestones FOR EACH ROW EXECUTE FUNCTION update_updated_at_column();
CREATE TRIGGER seed_milestones_on_event AFTER INSERT ON public.events FOR EACH ROW EXECUTE FUNCTION seed_event_milestones();
CREATE TRIGGER update_payments_updated_at BEFORE UPDATE ON public.payments FOR EACH ROW EXECUTE FUNCTION update_updated_at_column();
CREATE TRIGGER update_payout_requests_updated_at BEFORE UPDATE ON public.payout_requests FOR EACH ROW EXECUTE FUNCTION update_updated_at_column();
CREATE TRIGGER update_reviews_updated_at BEFORE UPDATE ON public.reviews FOR EACH ROW EXECUTE FUNCTION update_updated_at_column();
CREATE TRIGGER on_review_created AFTER INSERT ON public.reviews FOR EACH ROW EXECUTE FUNCTION notify_vendor_on_review();
CREATE TRIGGER trg_review_replies_updated_at BEFORE UPDATE ON public.review_replies FOR EACH ROW EXECUTE FUNCTION update_updated_at_column();
CREATE TRIGGER trg_notify_customer_on_reply AFTER INSERT ON public.review_replies FOR EACH ROW EXECUTE FUNCTION notify_customer_on_reply();
CREATE TRIGGER trg_content_reports_updated_at BEFORE UPDATE ON public.content_reports FOR EACH ROW EXECUTE FUNCTION update_updated_at_column();
CREATE TRIGGER trg_handle_new_report AFTER INSERT ON public.content_reports FOR EACH ROW EXECUTE FUNCTION handle_new_report();
CREATE TRIGGER trg_vendor_resubmit_on_edit BEFORE UPDATE ON public.vendors FOR EACH ROW EXECUTE FUNCTION vendor_resubmit_on_edit();
CREATE TRIGGER trg_package_resubmit_on_edit BEFORE UPDATE ON public.packages FOR EACH ROW EXECUTE FUNCTION package_resubmit_on_edit();
CREATE TRIGGER trg_notify_vendor_status_change AFTER UPDATE ON public.vendors FOR EACH ROW EXECUTE FUNCTION notify_vendor_on_status_change();
CREATE TRIGGER trg_notify_vendor_pkg_status_change AFTER UPDATE ON public.packages FOR EACH ROW EXECUTE FUNCTION notify_vendor_on_status_change();
CREATE TRIGGER notify_customer_on_booking_status_trg AFTER UPDATE ON public.bookings FOR EACH ROW EXECUTE FUNCTION notify_customer_on_booking_status();
CREATE TRIGGER notify_on_payment_received_trg AFTER INSERT ON public.payments FOR EACH ROW EXECUTE FUNCTION notify_on_payment_received();
CREATE TRIGGER set_customer_leads_updated_at BEFORE UPDATE ON public.customer_leads FOR EACH ROW EXECUTE FUNCTION update_updated_at_column();
CREATE TRIGGER update_vendor_portfolio_items_updated_at BEFORE UPDATE ON public.vendor_portfolio_items FOR EACH ROW EXECUTE FUNCTION update_updated_at_column();
CREATE TRIGGER emergency_requests_set_updated BEFORE UPDATE ON public.emergency_requests FOR EACH ROW EXECUTE FUNCTION update_updated_at_column();
CREATE TRIGGER trg_notify_on_emergency AFTER INSERT ON public.emergency_requests FOR EACH ROW EXECUTE FUNCTION notify_on_emergency();
CREATE TRIGGER trg_notify_on_attendance AFTER UPDATE OF attendance_confirmed_at ON public.bookings FOR EACH ROW EXECUTE FUNCTION notify_on_attendance();
CREATE TRIGGER incident_reports_updated_at BEFORE UPDATE ON public.incident_reports FOR EACH ROW EXECUTE FUNCTION update_updated_at_column();
CREATE TRIGGER trg_notify_admins_on_incident AFTER INSERT ON public.incident_reports FOR EACH ROW EXECUTE FUNCTION notify_admins_on_incident();
CREATE TRIGGER update_platform_packages_updated_at BEFORE UPDATE ON public.platform_packages FOR EACH ROW EXECUTE FUNCTION update_updated_at_column();
CREATE TRIGGER trg_protect_vendor_approval_fields BEFORE UPDATE ON public.vendors FOR EACH ROW EXECUTE FUNCTION protect_vendor_approval_fields();
CREATE TRIGGER trg_vendor_invoices_updated BEFORE UPDATE ON public.vendor_invoices FOR EACH ROW EXECUTE FUNCTION update_updated_at_column();
CREATE TRIGGER trg_vendor_pricing_updated BEFORE UPDATE ON public.vendor_pricing_rules FOR EACH ROW EXECUTE FUNCTION update_updated_at_column();
CREATE TRIGGER trg_booking_checklists_updated BEFORE UPDATE ON public.booking_checklists FOR EACH ROW EXECUTE FUNCTION update_updated_at_column();
CREATE TRIGGER trg_vendor_applications_updated BEFORE UPDATE ON public.vendor_applications FOR EACH ROW EXECUTE FUNCTION update_updated_at_column();
CREATE TRIGGER trg_notify_admins_on_vendor_application AFTER INSERT ON public.vendor_applications FOR EACH ROW EXECUTE FUNCTION notify_admins_on_vendor_application();
CREATE TRIGGER trg_limit_planner_interest_rate BEFORE INSERT ON public.planner_interest FOR EACH ROW EXECUTE FUNCTION limit_planner_interest_rate();
CREATE TRIGGER trg_planner_interest_updated_at BEFORE UPDATE ON public.planner_interest FOR EACH ROW EXECUTE FUNCTION update_updated_at_column();
CREATE TRIGGER trg_notify_admins_on_planner_interest AFTER INSERT ON public.planner_interest FOR EACH ROW EXECUTE FUNCTION notify_admins_on_planner_interest();
CREATE TRIGGER on_booking_deleted AFTER DELETE ON public.bookings FOR EACH ROW EXECUTE FUNCTION sync_deleted_booking_availability();
CREATE TRIGGER vendor_expenses_updated_at BEFORE UPDATE ON public.vendor_expenses FOR EACH ROW EXECUTE FUNCTION update_updated_at_column();
CREATE TRIGGER trg_log_booking_activity AFTER INSERT OR UPDATE ON public.bookings FOR EACH ROW EXECUTE FUNCTION log_booking_activity();
CREATE TRIGGER trg_log_manual_activity AFTER INSERT OR DELETE OR UPDATE ON public.vendor_availability FOR EACH ROW EXECUTE FUNCTION log_manual_activity();
CREATE TRIGGER protect_vendor_policy_review BEFORE UPDATE ON public.vendors FOR EACH ROW EXECUTE FUNCTION protect_vendor_policy_review();
CREATE TRIGGER set_vendor_policy_pending_on_insert BEFORE INSERT ON public.vendors FOR EACH ROW EXECUTE FUNCTION set_vendor_policy_pending_on_insert();
CREATE TRIGGER validate_vendor_week_prices_trigger BEFORE INSERT OR UPDATE ON public.vendors FOR EACH ROW EXECUTE FUNCTION validate_vendor_week_prices();
CREATE TRIGGER trg_grant_vendor_role_on_approval AFTER INSERT OR UPDATE OF approval_status ON public.vendors FOR EACH ROW EXECUTE FUNCTION grant_vendor_role_on_approval();
CREATE TRIGGER trg_enforce_booking_actor_rules BEFORE UPDATE ON public.bookings FOR EACH ROW EXECUTE FUNCTION enforce_booking_actor_rules();
CREATE TRIGGER trg_validate_payment_amount BEFORE INSERT ON public.payments FOR EACH ROW EXECUTE FUNCTION validate_payment_amount();
CREATE TRIGGER trg_apply_payment_to_booking AFTER INSERT ON public.payments FOR EACH ROW EXECUTE FUNCTION apply_payment_to_booking();
CREATE TRIGGER trg_issue_invoice_on_booking_confirmed AFTER UPDATE OF status ON public.bookings FOR EACH ROW EXECUTE FUNCTION issue_invoice_on_booking_confirmed();
CREATE TRIGGER trg_cancel_invoice_with_booking AFTER UPDATE OF status ON public.bookings FOR EACH ROW EXECUTE FUNCTION cancel_invoice_with_booking();
CREATE TRIGGER trg_cancel_invoice_with_manual_hold AFTER DELETE ON public.vendor_availability FOR EACH ROW EXECUTE FUNCTION cancel_invoice_with_manual_hold();
CREATE TRIGGER trg_ensure_booking_event BEFORE INSERT ON public.bookings FOR EACH ROW EXECUTE FUNCTION ensure_booking_event();
CREATE TRIGGER trg_event_schedule_updated_at BEFORE UPDATE ON public.event_schedule_items FOR EACH ROW EXECUTE FUNCTION update_updated_at_column();
CREATE TRIGGER trg_notify_admins_on_joint_rejection AFTER UPDATE OF status ON public.bookings FOR EACH ROW EXECUTE FUNCTION notify_admins_on_joint_rejection();
CREATE TRIGGER trg_notify_vendor_on_payment_release AFTER UPDATE OF status ON public.payments FOR EACH ROW EXECUTE FUNCTION notify_vendor_on_payment_release();
CREATE TRIGGER trg_prevent_double_booking BEFORE INSERT OR UPDATE OF vendor_id, event_date, booking_section, status, start_time, end_time ON public.bookings FOR EACH ROW EXECUTE FUNCTION prevent_double_booking();
CREATE TRIGGER link_package_decor_call BEFORE INSERT ON public.package_requests FOR EACH ROW EXECUTE FUNCTION link_package_decor_call();
CREATE TRIGGER trg_enforce_booking_insert_rules BEFORE INSERT ON public.bookings FOR EACH ROW EXECUTE FUNCTION enforce_booking_insert_rules();
ALTER TABLE public.booking_checklists ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.bookings ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.content_reports ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.customer_leads ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.decor_call_requests ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.emergency_requests ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.event_schedule_items ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.events ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.guests ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.incident_reports ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.matching_gateway_guard ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.notifications ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.package_requests ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.packages ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.partner_activity_log ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.payments ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.payout_requests ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.phone_otp_challenges ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.planner_interest ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.platform_packages ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.platform_settings ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.profiles ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.review_replies ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.reviews ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.terms_acceptances ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.timeline_milestones ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.user_roles ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.vendor_applications ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.vendor_availability ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.vendor_expenses ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.vendor_invoices ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.vendor_portfolio_items ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.vendor_pricing_rules ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.vendors ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Users can insert own profile" ON public.profiles AS PERMISSIVE FOR INSERT TO public WITH CHECK ((auth.uid() = user_id));
CREATE POLICY "Users can view their own roles" ON public.user_roles AS PERMISSIVE FOR SELECT TO public USING (((auth.uid() = user_id) OR has_role(auth.uid(), 'admin'::app_role)));
CREATE POLICY "Admins can manage roles" ON public.user_roles AS PERMISSIVE FOR ALL TO public USING (has_role(auth.uid(), 'admin'::app_role)) WITH CHECK (has_role(auth.uid(), 'admin'::app_role));
CREATE POLICY "Vendor can insert own profile" ON public.vendors AS PERMISSIVE FOR INSERT TO public WITH CHECK ((auth.uid() = user_id));
CREATE POLICY "Vendor can delete own profile" ON public.vendors AS PERMISSIVE FOR DELETE TO public USING ((auth.uid() = user_id));
CREATE POLICY "Admins can manage vendors" ON public.vendors AS PERMISSIVE FOR ALL TO public USING (has_role(auth.uid(), 'admin'::app_role)) WITH CHECK (has_role(auth.uid(), 'admin'::app_role));
CREATE POLICY "Vendor manages own packages" ON public.packages AS PERMISSIVE FOR ALL TO public USING ((EXISTS ( SELECT 1
   FROM vendors v
  WHERE ((v.id = packages.vendor_id) AND (v.user_id = auth.uid()))))) WITH CHECK ((EXISTS ( SELECT 1
   FROM vendors v
  WHERE ((v.id = packages.vendor_id) AND (v.user_id = auth.uid())))));
CREATE POLICY "Vendor manages own availability" ON public.vendor_availability AS PERMISSIVE FOR ALL TO public USING ((EXISTS ( SELECT 1
   FROM vendors v
  WHERE ((v.id = vendor_availability.vendor_id) AND (v.user_id = auth.uid()))))) WITH CHECK ((EXISTS ( SELECT 1
   FROM vendors v
  WHERE ((v.id = vendor_availability.vendor_id) AND (v.user_id = auth.uid())))));
CREATE POLICY "Customer can view own bookings" ON public.bookings AS PERMISSIVE FOR SELECT TO public USING (((auth.uid() = customer_id) OR (EXISTS ( SELECT 1
   FROM vendors v
  WHERE ((v.id = bookings.vendor_id) AND (v.user_id = auth.uid())))) OR has_role(auth.uid(), 'admin'::app_role)));
CREATE POLICY "Authenticated customers can create bookings" ON public.bookings AS PERMISSIVE FOR INSERT TO public WITH CHECK ((auth.uid() = customer_id));
CREATE POLICY "Users see own notifications" ON public.notifications AS PERMISSIVE FOR SELECT TO public USING ((auth.uid() = user_id));
CREATE POLICY "Users update own notifications" ON public.notifications AS PERMISSIVE FOR UPDATE TO public USING ((auth.uid() = user_id));
CREATE POLICY "Only admins can update settings" ON public.platform_settings AS PERMISSIVE FOR UPDATE TO public USING (has_role(auth.uid(), 'admin'::app_role));
CREATE POLICY "Admins can insert notifications" ON public.notifications AS PERMISSIVE FOR INSERT TO public WITH CHECK (has_role(auth.uid(), 'admin'::app_role));
CREATE POLICY "Customers manage own events" ON public.events AS PERMISSIVE FOR ALL TO public USING ((auth.uid() = customer_id)) WITH CHECK ((auth.uid() = customer_id));
CREATE POLICY "Admins view all events" ON public.events AS PERMISSIVE FOR SELECT TO public USING (has_role(auth.uid(), 'admin'::app_role));
CREATE POLICY "Customers manage own guests" ON public.guests AS PERMISSIVE FOR ALL TO public USING ((auth.uid() = customer_id)) WITH CHECK ((auth.uid() = customer_id));
CREATE POLICY "Customers manage own milestones" ON public.timeline_milestones AS PERMISSIVE FOR ALL TO public USING ((auth.uid() = customer_id)) WITH CHECK ((auth.uid() = customer_id));
CREATE POLICY "Only admins can insert settings" ON public.platform_settings AS PERMISSIVE FOR INSERT TO public WITH CHECK (has_role(auth.uid(), 'admin'::app_role));
CREATE POLICY "Customers see own payments" ON public.payments AS PERMISSIVE FOR SELECT TO public USING (((auth.uid() = customer_id) OR (EXISTS ( SELECT 1
   FROM vendors v
  WHERE ((v.id = payments.vendor_id) AND (v.user_id = auth.uid())))) OR has_role(auth.uid(), 'admin'::app_role)));
CREATE POLICY "Admins can update payments" ON public.payments AS PERMISSIVE FOR UPDATE TO public USING (has_role(auth.uid(), 'admin'::app_role));
CREATE POLICY "Vendors see own payouts" ON public.payout_requests AS PERMISSIVE FOR SELECT TO public USING (((EXISTS ( SELECT 1
   FROM vendors v
  WHERE ((v.id = payout_requests.vendor_id) AND (v.user_id = auth.uid())))) OR has_role(auth.uid(), 'admin'::app_role)));
CREATE POLICY "Vendors can create own payouts" ON public.payout_requests AS PERMISSIVE FOR INSERT TO public WITH CHECK ((EXISTS ( SELECT 1
   FROM vendors v
  WHERE ((v.id = payout_requests.vendor_id) AND (v.user_id = auth.uid())))));
CREATE POLICY "Admins can update payouts" ON public.payout_requests AS PERMISSIVE FOR UPDATE TO public USING (has_role(auth.uid(), 'admin'::app_role));
CREATE POLICY "Admins can update any booking" ON public.bookings AS PERMISSIVE FOR UPDATE TO public USING (has_role(auth.uid(), 'admin'::app_role));
CREATE POLICY "Admins can delete bookings" ON public.bookings AS PERMISSIVE FOR DELETE TO public USING (has_role(auth.uid(), 'admin'::app_role));
CREATE POLICY "Admins can view all roles" ON public.user_roles AS PERMISSIVE FOR SELECT TO public USING (has_role(auth.uid(), 'admin'::app_role));
CREATE POLICY "Customer can review own completed bookings" ON public.reviews AS PERMISSIVE FOR INSERT TO public WITH CHECK (((auth.uid() = customer_id) AND (EXISTS ( SELECT 1
   FROM bookings b
  WHERE ((b.id = reviews.booking_id) AND (b.customer_id = auth.uid()) AND (b.vendor_id = reviews.vendor_id) AND (b.status = 'completed'::booking_status))))));
CREATE POLICY "Customer or admin can delete review" ON public.reviews AS PERMISSIVE FOR DELETE TO public USING (((auth.uid() = customer_id) OR has_role(auth.uid(), 'admin'::app_role)));
CREATE POLICY "Vendor can reply to own reviews" ON public.review_replies AS PERMISSIVE FOR INSERT TO public WITH CHECK (((auth.uid() = vendor_user_id) AND (EXISTS ( SELECT 1
   FROM vendors v
  WHERE ((v.id = review_replies.vendor_id) AND (v.user_id = auth.uid())))) AND (EXISTS ( SELECT 1
   FROM reviews r
  WHERE ((r.id = review_replies.review_id) AND (r.vendor_id = review_replies.vendor_id))))));
CREATE POLICY "Vendor or admin can delete reply" ON public.review_replies AS PERMISSIVE FOR DELETE TO public USING (((auth.uid() = vendor_user_id) OR has_role(auth.uid(), 'admin'::app_role)));
CREATE POLICY "Users see own lead" ON public.customer_leads AS PERMISSIVE FOR SELECT TO public USING ((auth.uid() = user_id));
CREATE POLICY "Reporter sees own reports" ON public.content_reports AS PERMISSIVE FOR SELECT TO public USING (((auth.uid() = reporter_id) OR has_role(auth.uid(), 'admin'::app_role)));
CREATE POLICY "Authenticated users can file reports" ON public.content_reports AS PERMISSIVE FOR INSERT TO public WITH CHECK ((auth.uid() = reporter_id));
CREATE POLICY "Admins can update reports" ON public.content_reports AS PERMISSIVE FOR UPDATE TO public USING (has_role(auth.uid(), 'admin'::app_role));
CREATE POLICY "Admins can delete reports" ON public.content_reports AS PERMISSIVE FOR DELETE TO public USING (has_role(auth.uid(), 'admin'::app_role));
CREATE POLICY "Packages viewable by everyone" ON public.packages AS PERMISSIVE FOR SELECT TO public USING (((approval_status = 'approved'::approval_status) OR (EXISTS ( SELECT 1
   FROM vendors v
  WHERE ((v.id = packages.vendor_id) AND (v.user_id = auth.uid())))) OR has_role(auth.uid(), 'admin'::app_role)));
CREATE POLICY "Users insert own acceptance" ON public.terms_acceptances AS PERMISSIVE FOR INSERT TO authenticated WITH CHECK ((auth.uid() = user_id));
CREATE POLICY "Users view own acceptance" ON public.terms_acceptances AS PERMISSIVE FOR SELECT TO public USING (((auth.uid() = user_id) OR has_role(auth.uid(), 'admin'::app_role)));
CREATE POLICY "Admins manage all leads" ON public.customer_leads AS PERMISSIVE FOR ALL TO public USING (has_role(auth.uid(), 'admin'::app_role)) WITH CHECK (has_role(auth.uid(), 'admin'::app_role));
CREATE POLICY "Users insert own lead" ON public.customer_leads AS PERMISSIVE FOR INSERT TO public WITH CHECK (((auth.uid() = user_id) AND (phone ~ '^\+966[0-9]{8,12}$'::text)));
CREATE POLICY "Portfolio viewable by everyone for active vendors" ON public.vendor_portfolio_items AS PERMISSIVE FOR SELECT TO public USING ((EXISTS ( SELECT 1
   FROM vendors v
  WHERE ((v.id = vendor_portfolio_items.vendor_id) AND (((v.active = true) AND (v.approval_status = 'approved'::approval_status)) OR (v.user_id = auth.uid()) OR has_role(auth.uid(), 'admin'::app_role))))));
CREATE POLICY "Vendor manages own portfolio items" ON public.vendor_portfolio_items AS PERMISSIVE FOR ALL TO public USING ((EXISTS ( SELECT 1
   FROM vendors v
  WHERE ((v.id = vendor_portfolio_items.vendor_id) AND (v.user_id = auth.uid()))))) WITH CHECK ((EXISTS ( SELECT 1
   FROM vendors v
  WHERE ((v.id = vendor_portfolio_items.vendor_id) AND (v.user_id = auth.uid())))));
CREATE POLICY "Admins can manage portfolio items" ON public.vendor_portfolio_items AS PERMISSIVE FOR ALL TO public USING (has_role(auth.uid(), 'admin'::app_role)) WITH CHECK (has_role(auth.uid(), 'admin'::app_role));
CREATE POLICY "Customer creates own emergency" ON public.emergency_requests AS PERMISSIVE FOR INSERT TO public WITH CHECK ((auth.uid() = customer_id));
CREATE POLICY "Stakeholders view emergency" ON public.emergency_requests AS PERMISSIVE FOR SELECT TO public USING (((auth.uid() = customer_id) OR (EXISTS ( SELECT 1
   FROM vendors v
  WHERE ((v.id = emergency_requests.vendor_id) AND (v.user_id = auth.uid())))) OR has_role(auth.uid(), 'admin'::app_role)));
CREATE POLICY "Admin updates emergency" ON public.emergency_requests AS PERMISSIVE FOR UPDATE TO public USING (has_role(auth.uid(), 'admin'::app_role));
CREATE POLICY "Customer creates own incident report" ON public.incident_reports AS PERMISSIVE FOR INSERT TO public WITH CHECK ((auth.uid() = customer_id));
CREATE POLICY "Stakeholders view incident reports" ON public.incident_reports AS PERMISSIVE FOR SELECT TO public USING (((auth.uid() = customer_id) OR (EXISTS ( SELECT 1
   FROM vendors v
  WHERE ((v.id = incident_reports.vendor_id) AND (v.user_id = auth.uid())))) OR has_role(auth.uid(), 'admin'::app_role)));
CREATE POLICY "Admins manage incident reports" ON public.incident_reports AS PERMISSIVE FOR UPDATE TO public USING (has_role(auth.uid(), 'admin'::app_role));
CREATE POLICY "Admins delete incident reports" ON public.incident_reports AS PERMISSIVE FOR DELETE TO public USING (has_role(auth.uid(), 'admin'::app_role));
CREATE POLICY "Anyone can view published platform packages" ON public.platform_packages AS PERMISSIVE FOR SELECT TO public USING (((published = true) OR has_role(auth.uid(), 'admin'::app_role)));
CREATE POLICY "Admins can insert platform packages" ON public.platform_packages AS PERMISSIVE FOR INSERT TO public WITH CHECK (has_role(auth.uid(), 'admin'::app_role));
CREATE POLICY "Admins can update platform packages" ON public.platform_packages AS PERMISSIVE FOR UPDATE TO public USING (has_role(auth.uid(), 'admin'::app_role));
CREATE POLICY "Admins can delete platform packages" ON public.platform_packages AS PERMISSIVE FOR DELETE TO public USING (has_role(auth.uid(), 'admin'::app_role));
CREATE POLICY "Admins can manage packages" ON public.packages AS PERMISSIVE FOR ALL TO public USING (has_role(auth.uid(), 'admin'::app_role)) WITH CHECK (has_role(auth.uid(), 'admin'::app_role));
CREATE POLICY "Admins can manage vendor_availability" ON public.vendor_availability AS PERMISSIVE FOR ALL TO public USING (has_role(auth.uid(), 'admin'::app_role)) WITH CHECK (has_role(auth.uid(), 'admin'::app_role));
CREATE POLICY "Users can view own profile" ON public.profiles AS PERMISSIVE FOR SELECT TO public USING (((auth.uid() = user_id) OR has_role(auth.uid(), 'admin'::app_role)));
CREATE POLICY "Vendor manages own invoices" ON public.vendor_invoices AS PERMISSIVE FOR ALL TO public USING ((EXISTS ( SELECT 1
   FROM vendors v
  WHERE ((v.id = vendor_invoices.vendor_id) AND (v.user_id = auth.uid()))))) WITH CHECK ((EXISTS ( SELECT 1
   FROM vendors v
  WHERE ((v.id = vendor_invoices.vendor_id) AND (v.user_id = auth.uid())))));
CREATE POLICY "Admins manage all invoices" ON public.vendor_invoices AS PERMISSIVE FOR ALL TO public USING (has_role(auth.uid(), 'admin'::app_role)) WITH CHECK (has_role(auth.uid(), 'admin'::app_role));
CREATE POLICY "Vendor manages own pricing rules" ON public.vendor_pricing_rules AS PERMISSIVE FOR ALL TO public USING ((EXISTS ( SELECT 1
   FROM vendors v
  WHERE ((v.id = vendor_pricing_rules.vendor_id) AND (v.user_id = auth.uid()))))) WITH CHECK ((EXISTS ( SELECT 1
   FROM vendors v
  WHERE ((v.id = vendor_pricing_rules.vendor_id) AND (v.user_id = auth.uid())))));
CREATE POLICY "Admins manage all pricing rules" ON public.vendor_pricing_rules AS PERMISSIVE FOR ALL TO public USING (has_role(auth.uid(), 'admin'::app_role)) WITH CHECK (has_role(auth.uid(), 'admin'::app_role));
CREATE POLICY "Vendor manages own booking checklists" ON public.booking_checklists AS PERMISSIVE FOR ALL TO public USING ((EXISTS ( SELECT 1
   FROM vendors v
  WHERE ((v.id = booking_checklists.vendor_id) AND (v.user_id = auth.uid()))))) WITH CHECK ((EXISTS ( SELECT 1
   FROM vendors v
  WHERE ((v.id = booking_checklists.vendor_id) AND (v.user_id = auth.uid())))));
CREATE POLICY "Customer can view own booking checklists" ON public.booking_checklists AS PERMISSIVE FOR SELECT TO public USING ((EXISTS ( SELECT 1
   FROM bookings b
  WHERE ((b.id = booking_checklists.booking_id) AND (b.customer_id = auth.uid())))));
CREATE POLICY "Admins manage all checklists" ON public.booking_checklists AS PERMISSIVE FOR ALL TO public USING (has_role(auth.uid(), 'admin'::app_role)) WITH CHECK (has_role(auth.uid(), 'admin'::app_role));
CREATE POLICY "Vendor owner can view own profile" ON public.vendors AS PERMISSIVE FOR SELECT TO authenticated USING ((auth.uid() = user_id));
CREATE POLICY "Admins can view all vendors" ON public.vendors AS PERMISSIVE FOR SELECT TO authenticated USING (has_role(auth.uid(), 'admin'::app_role));
CREATE POLICY "Admins can view settings" ON public.platform_settings AS PERMISSIVE FOR SELECT TO authenticated USING (has_role(auth.uid(), 'admin'::app_role));
CREATE POLICY "Availability viewable by vendor, customer or admin" ON public.vendor_availability AS PERMISSIVE FOR SELECT TO authenticated USING ((has_role(auth.uid(), 'admin'::app_role) OR (EXISTS ( SELECT 1
   FROM vendors v
  WHERE ((v.id = vendor_availability.vendor_id) AND (v.user_id = auth.uid())))) OR (EXISTS ( SELECT 1
   FROM bookings b
  WHERE ((b.id = vendor_availability.booking_id) AND (b.customer_id = auth.uid()))))));
CREATE POLICY "Public can view approved active vendors" ON public.vendors AS PERMISSIVE FOR SELECT TO anon, authenticated USING (((active = true) AND (approval_status = 'approved'::approval_status) AND ((hidden = false) OR ((hidden = true) AND (hidden_until IS NOT NULL) AND (hidden_until <= now())))));
CREATE POLICY "Customer updates own emergency" ON public.emergency_requests AS PERMISSIVE FOR UPDATE TO public USING ((auth.uid() = customer_id)) WITH CHECK ((auth.uid() = customer_id));
CREATE POLICY "Reviews viewable by stakeholders" ON public.reviews AS PERMISSIVE FOR SELECT TO authenticated USING (((auth.uid() = customer_id) OR has_role(auth.uid(), 'admin'::app_role) OR (EXISTS ( SELECT 1
   FROM vendors v
  WHERE ((v.id = reviews.vendor_id) AND (v.user_id = auth.uid()))))));
CREATE POLICY "Replies viewable by stakeholders" ON public.review_replies AS PERMISSIVE FOR SELECT TO authenticated USING (((auth.uid() = vendor_user_id) OR has_role(auth.uid(), 'admin'::app_role) OR (EXISTS ( SELECT 1
   FROM reviews r
  WHERE ((r.id = review_replies.review_id) AND (r.customer_id = auth.uid()))))));
CREATE POLICY "Admins can view applications" ON public.vendor_applications AS PERMISSIVE FOR SELECT TO authenticated USING (has_role(auth.uid(), 'admin'::app_role));
CREATE POLICY "Admins can update applications" ON public.vendor_applications AS PERMISSIVE FOR UPDATE TO authenticated USING (has_role(auth.uid(), 'admin'::app_role));
CREATE POLICY "Admins can delete applications" ON public.vendor_applications AS PERMISSIVE FOR DELETE TO authenticated USING (has_role(auth.uid(), 'admin'::app_role));
CREATE POLICY "Customer or vendor can update booking" ON public.bookings AS PERMISSIVE FOR UPDATE TO public USING (((auth.uid() = customer_id) OR (EXISTS ( SELECT 1
   FROM vendors v
  WHERE ((v.id = bookings.vendor_id) AND (v.user_id = auth.uid())))))) WITH CHECK (((auth.uid() = customer_id) OR (EXISTS ( SELECT 1
   FROM vendors v
  WHERE ((v.id = bookings.vendor_id) AND (v.user_id = auth.uid()))))));
CREATE POLICY "Users update own lead" ON public.customer_leads AS PERMISSIVE FOR UPDATE TO public USING ((auth.uid() = user_id)) WITH CHECK ((auth.uid() = user_id));
CREATE POLICY "Customer updates own report while open" ON public.incident_reports AS PERMISSIVE FOR UPDATE TO public USING (((auth.uid() = customer_id) AND (status = ANY (ARRAY['open'::incident_status, 'in_review'::incident_status])))) WITH CHECK (((auth.uid() = customer_id) AND (status = ANY (ARRAY['open'::incident_status, 'in_review'::incident_status]))));
CREATE POLICY "Users can update own profile" ON public.profiles AS PERMISSIVE FOR UPDATE TO public USING ((auth.uid() = user_id)) WITH CHECK ((auth.uid() = user_id));
CREATE POLICY "Vendor can update own reply" ON public.review_replies AS PERMISSIVE FOR UPDATE TO public USING ((auth.uid() = vendor_user_id)) WITH CHECK ((auth.uid() = vendor_user_id));
CREATE POLICY "Customer can update own review" ON public.reviews AS PERMISSIVE FOR UPDATE TO public USING ((auth.uid() = customer_id)) WITH CHECK ((auth.uid() = customer_id));
CREATE POLICY "Vendor can update own profile (non-verification fields)" ON public.vendors AS PERMISSIVE FOR UPDATE TO public USING ((auth.uid() = user_id)) WITH CHECK ((auth.uid() = user_id));
CREATE POLICY "Anyone can register interest" ON public.planner_interest AS PERMISSIVE FOR INSERT TO anon, authenticated WITH CHECK (true);
CREATE POLICY "Admins can view interest signups" ON public.planner_interest AS PERMISSIVE FOR SELECT TO authenticated USING (has_role(auth.uid(), 'admin'::app_role));
CREATE POLICY "Admins can update interest signups" ON public.planner_interest AS PERMISSIVE FOR UPDATE TO authenticated USING (has_role(auth.uid(), 'admin'::app_role)) WITH CHECK (has_role(auth.uid(), 'admin'::app_role));
CREATE POLICY "Vendors manage own expenses" ON public.vendor_expenses AS PERMISSIVE FOR ALL TO authenticated USING ((EXISTS ( SELECT 1
   FROM vendors v
  WHERE ((v.id = vendor_expenses.vendor_id) AND (v.user_id = auth.uid()))))) WITH CHECK ((EXISTS ( SELECT 1
   FROM vendors v
  WHERE ((v.id = vendor_expenses.vendor_id) AND (v.user_id = auth.uid())))));
CREATE POLICY "Admins read expenses" ON public.vendor_expenses AS PERMISSIVE FOR SELECT TO authenticated USING (has_role(auth.uid(), 'admin'::app_role));
CREATE POLICY "Applicant can view own application" ON public.vendor_applications AS PERMISSIVE FOR SELECT TO authenticated USING ((user_id = auth.uid()));
CREATE POLICY "Applicant can update own pending application" ON public.vendor_applications AS PERMISSIVE FOR UPDATE TO authenticated USING (((user_id = auth.uid()) AND (status = ANY (ARRAY['new'::vendor_application_status, 'contacted'::vendor_application_status])))) WITH CHECK ((user_id = auth.uid()));
CREATE POLICY "Anyone can submit an application" ON public.vendor_applications AS PERMISSIVE FOR INSERT TO anon, authenticated WITH CHECK (((user_id IS NULL) OR (user_id = auth.uid())));
CREATE POLICY "Vendor owner reads own log" ON public.partner_activity_log AS PERMISSIVE FOR SELECT TO authenticated USING (((EXISTS ( SELECT 1
   FROM vendors v
  WHERE ((v.id = partner_activity_log.vendor_id) AND (v.user_id = auth.uid())))) OR has_role(auth.uid(), 'admin'::app_role)));
CREATE POLICY "Vendor owner logs own sign-in" ON public.partner_activity_log AS PERMISSIVE FOR INSERT TO authenticated WITH CHECK (((action = 'login'::text) AND (actor_id = auth.uid()) AND (EXISTS ( SELECT 1
   FROM vendors v
  WHERE ((v.id = partner_activity_log.vendor_id) AND (v.user_id = auth.uid()))))));
CREATE POLICY "View event schedule" ON public.event_schedule_items AS PERMISSIVE FOR SELECT TO authenticated USING (can_view_event_schedule(event_id));
CREATE POLICY "Vendors add own schedule items" ON public.event_schedule_items AS PERMISSIVE FOR INSERT TO authenticated WITH CHECK (can_edit_schedule_for_vendor(event_id, vendor_id));
CREATE POLICY "Vendors update own schedule items" ON public.event_schedule_items AS PERMISSIVE FOR UPDATE TO authenticated USING (can_edit_schedule_for_vendor(event_id, vendor_id)) WITH CHECK (can_edit_schedule_for_vendor(event_id, vendor_id));
CREATE POLICY "Vendors delete own schedule items" ON public.event_schedule_items AS PERMISSIVE FOR DELETE TO authenticated USING (can_edit_schedule_for_vendor(event_id, vendor_id));
CREATE POLICY "Anyone can submit a package request" ON public.package_requests AS PERMISSIVE FOR INSERT TO anon, authenticated WITH CHECK (true);
CREATE POLICY "Only administrators can read package requests" ON public.package_requests AS PERMISSIVE FOR SELECT TO authenticated USING (has_role(auth.uid(), 'admin'::app_role));
CREATE POLICY "Guests submit unlinked coordinator calls" ON public.decor_call_requests AS PERMISSIVE FOR INSERT TO anon, authenticated WITH CHECK ((package_request_id IS NULL));
CREATE POLICY "Administrators read coordinator calls" ON public.decor_call_requests AS PERMISSIVE FOR SELECT TO authenticated USING (has_role(auth.uid(), 'admin'::app_role));
