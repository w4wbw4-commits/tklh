-- Rollback candidate. Keeps every business row: new tables move to an archive schema, nothing is deleted.
CREATE SCHEMA IF NOT EXISTS archive_023;
DROP TRIGGER IF EXISTS trg_reconciliation_append_only ON public.invoice_reconciliation_decisions;
ALTER TABLE IF EXISTS public.invoice_reconciliation_decisions SET SCHEMA archive_023;
DROP FUNCTION IF EXISTS public.reconciliation_append_only();
DROP FUNCTION IF EXISTS public.admin_record_invoice_reconciliation(uuid, public.invoice_reconciliation_decision, text);
DROP FUNCTION IF EXISTS public.admin_reconciliation_dry_run(uuid);
DROP FUNCTION IF EXISTS public.admin_legacy_shared_invoices();
DROP FUNCTION IF EXISTS public.manual_invoice_entries();
DROP FUNCTION IF EXISTS public.try_jsonb(text);
