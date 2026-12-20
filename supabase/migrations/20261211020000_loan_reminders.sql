-- ==============================================================================
-- LibraCore — Automated Loan Due-Date & Overdue Reminders Migration
-- Migration: 20261211020000_loan_reminders.sql
-- Adds: last_reminded_at column on public.loans to prevent duplicate daily alerts
--       and a partial index for fast active due-date scans.
-- ==============================================================================

ALTER TABLE public.loans
  ADD COLUMN IF NOT EXISTS last_reminded_at timestamptz;

CREATE INDEX IF NOT EXISTS idx_loans_active_due_date
  ON public.loans (due_date ASC)
  WHERE status <> 'returned';
