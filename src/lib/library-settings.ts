"use client";

import { useState, useEffect, useCallback } from "react";
import { supabase } from "@/integrations/supabase/client";
import { setStoredCurrency, type CurrencyCode } from "@/lib/currency";

export interface LibrarySettings {
  repoName: string;
  institution: string;
  archivistEmail: string;
  classificationStandard: string;
  accessPolicy: "open" | "hybrid" | "restricted";
  defaultCurrency: CurrencyCode;
  // Circulation Policies
  defaultLoanDays: number;
  maxActiveLoans: number;
  maxRenewals: number;
  dailyFineUsd: number;
  // AI, Storage & Security Policies
  aiPrimaryModel: string;
  aiTimeoutMs: number;
  aiGroundingEnabled: boolean;
  aiAutoAbstract: boolean;
  maxFileSizeMb: number;
  maxCoverSizeMb: number;
  storageAlertThreshold: number;
  autoApproveUsers: boolean;
  enforceInstitutionalEmail: boolean;
  sessionTimeoutDays: number;
}

export const DEFAULT_LIBRARY_SETTINGS: LibrarySettings = {
  repoName: "LibraCore Digital Library & Repository",
  institution: "",
  archivistEmail: "",
  classificationStandard: "Dewey Decimal & Library of Congress",
  accessPolicy: "hybrid",
  defaultCurrency: "USD",
  defaultLoanDays: 14,
  maxActiveLoans: 5,
  maxRenewals: 3,
  dailyFineUsd: 0.5,
  aiPrimaryModel: "gemini-3.5-flash",
  aiTimeoutMs: 20000,
  aiGroundingEnabled: true,
  aiAutoAbstract: true,
  maxFileSizeMb: 50,
  maxCoverSizeMb: 5,
  storageAlertThreshold: 80,
  autoApproveUsers: true,
  enforceInstitutionalEmail: false,
  sessionTimeoutDays: 14,
};

const SETTINGS_STORAGE_KEY = "librisai_admin_repository_settings";
export const SETTINGS_UPDATED_EVENT = "libracore-settings-updated";

let cachedSettings: LibrarySettings | null = null;
let lastFetchedAt = 0;
const CACHE_TTL_MS = 30_000;

function readLocalSettings(): Partial<LibrarySettings> {
  if (typeof window === "undefined") return {};
  try {
    const raw = localStorage.getItem(SETTINGS_STORAGE_KEY);
    return raw ? (JSON.parse(raw) as Partial<LibrarySettings>) : {};
  } catch {
    return {};
  }
}

function writeLocalSettings(settings: LibrarySettings) {
  if (typeof window === "undefined") return;
  try {
    localStorage.setItem(SETTINGS_STORAGE_KEY, JSON.stringify(settings));
  } catch {}
}

function mapDbRowToSettings(row: any): LibrarySettings {
  return {
    repoName: row.repo_name || DEFAULT_LIBRARY_SETTINGS.repoName,
    institution: row.institution || DEFAULT_LIBRARY_SETTINGS.institution,
    archivistEmail: row.archivist_email || DEFAULT_LIBRARY_SETTINGS.archivistEmail,
    classificationStandard:
      row.classification_standard || DEFAULT_LIBRARY_SETTINGS.classificationStandard,
    accessPolicy: (row.access_policy || DEFAULT_LIBRARY_SETTINGS.accessPolicy) as
      | "open"
      | "hybrid"
      | "restricted",
    defaultCurrency: (row.default_currency || DEFAULT_LIBRARY_SETTINGS.defaultCurrency) as CurrencyCode,
    defaultLoanDays:
      typeof row.default_loan_days === "number"
        ? row.default_loan_days
        : DEFAULT_LIBRARY_SETTINGS.defaultLoanDays,
    maxActiveLoans:
      typeof row.max_active_loans === "number"
        ? row.max_active_loans
        : DEFAULT_LIBRARY_SETTINGS.maxActiveLoans,
    maxRenewals:
      typeof row.max_renewals === "number"
        ? row.max_renewals
        : DEFAULT_LIBRARY_SETTINGS.maxRenewals,
    dailyFineUsd:
      row.daily_fine_usd !== undefined && row.daily_fine_usd !== null
        ? Number(row.daily_fine_usd)
        : DEFAULT_LIBRARY_SETTINGS.dailyFineUsd,
    aiPrimaryModel: row.ai_primary_model || DEFAULT_LIBRARY_SETTINGS.aiPrimaryModel,
    aiTimeoutMs:
      typeof row.ai_timeout_ms === "number"
        ? row.ai_timeout_ms
        : DEFAULT_LIBRARY_SETTINGS.aiTimeoutMs,
    aiGroundingEnabled:
      typeof row.ai_grounding_enabled === "boolean"
        ? row.ai_grounding_enabled
        : DEFAULT_LIBRARY_SETTINGS.aiGroundingEnabled,
    aiAutoAbstract:
      typeof row.ai_auto_abstract === "boolean"
        ? row.ai_auto_abstract
        : DEFAULT_LIBRARY_SETTINGS.aiAutoAbstract,
    maxFileSizeMb:
      typeof row.max_file_size_mb === "number"
        ? row.max_file_size_mb
        : DEFAULT_LIBRARY_SETTINGS.maxFileSizeMb,
    maxCoverSizeMb:
      typeof row.max_cover_size_mb === "number"
        ? row.max_cover_size_mb
        : DEFAULT_LIBRARY_SETTINGS.maxCoverSizeMb,
    storageAlertThreshold:
      typeof row.storage_alert_threshold === "number"
        ? row.storage_alert_threshold
        : DEFAULT_LIBRARY_SETTINGS.storageAlertThreshold,
    autoApproveUsers:
      typeof row.auto_approve_users === "boolean"
        ? row.auto_approve_users
        : DEFAULT_LIBRARY_SETTINGS.autoApproveUsers,
    enforceInstitutionalEmail:
      typeof row.enforce_institutional_email === "boolean"
        ? row.enforce_institutional_email
        : DEFAULT_LIBRARY_SETTINGS.enforceInstitutionalEmail,
    sessionTimeoutDays:
      typeof row.session_timeout_days === "number"
        ? row.session_timeout_days
        : DEFAULT_LIBRARY_SETTINGS.sessionTimeoutDays,
  };
}

export function getCachedLibrarySettings(): LibrarySettings {
  if (cachedSettings) return cachedSettings;
  return { ...DEFAULT_LIBRARY_SETTINGS, ...readLocalSettings() };
}

export async function fetchLibrarySettings(forceRefresh = false): Promise<{
  settings: LibrarySettings;
  source: "database" | "local";
}> {
  if (!forceRefresh && cachedSettings && Date.now() - lastFetchedAt < CACHE_TTL_MS) {
    return { settings: cachedSettings, source: "database" };
  }

  try {
    const { data, error } = await (supabase.from("library_settings") as any)
      .select("*")
      .eq("id", 1)
      .maybeSingle();

    if (!error && data) {
      const mapped = mapDbRowToSettings(data);
      cachedSettings = mapped;
      lastFetchedAt = Date.now();
      writeLocalSettings(mapped);
      return { settings: mapped, source: "database" };
    }
  } catch {}

  const fallback = { ...DEFAULT_LIBRARY_SETTINGS, ...readLocalSettings() };
  cachedSettings = fallback;
  return { settings: fallback, source: "local" };
}

export async function saveLibrarySettings(
  settings: LibrarySettings,
  updatedBy?: string
): Promise<{ savedToDatabase: boolean }> {
  const normalized: LibrarySettings = {
    ...settings,
    defaultLoanDays: Math.max(1, Math.min(90, Number(settings.defaultLoanDays) || 14)),
    maxActiveLoans: Math.max(1, Math.min(50, Number(settings.maxActiveLoans) || 5)),
    maxRenewals: Math.max(
      0,
      Math.min(
        10,
        Number.isFinite(Number(settings.maxRenewals)) ? Number(settings.maxRenewals) : 3
      )
    ),
    dailyFineUsd: Math.max(0, Number(Number(settings.dailyFineUsd || 0).toFixed(2))),
    aiTimeoutMs: Math.max(5000, Math.min(60000, Number(settings.aiTimeoutMs) || 20000)),
    maxFileSizeMb: Math.max(1, Math.min(500, Number(settings.maxFileSizeMb) || 50)),
    maxCoverSizeMb: Math.max(1, Math.min(25, Number(settings.maxCoverSizeMb) || 5)),
    storageAlertThreshold: Math.max(50, Math.min(99, Number(settings.storageAlertThreshold) || 80)),
    sessionTimeoutDays: Math.max(1, Math.min(90, Number(settings.sessionTimeoutDays) || 14)),
  };

  let savedToDatabase = false;

  try {
    const { error } = await (supabase.from("library_settings") as any).upsert(
      {
        id: 1,
        repo_name: normalized.repoName,
        institution: normalized.institution,
        archivist_email: normalized.archivistEmail,
        classification_standard: normalized.classificationStandard,
        access_policy: normalized.accessPolicy,
        default_currency: normalized.defaultCurrency,
        default_loan_days: normalized.defaultLoanDays,
        max_active_loans: normalized.maxActiveLoans,
        max_renewals: normalized.maxRenewals,
        daily_fine_usd: normalized.dailyFineUsd,
        ai_primary_model: normalized.aiPrimaryModel,
        ai_timeout_ms: normalized.aiTimeoutMs,
        ai_grounding_enabled: normalized.aiGroundingEnabled,
        ai_auto_abstract: normalized.aiAutoAbstract,
        max_file_size_mb: normalized.maxFileSizeMb,
        max_cover_size_mb: normalized.maxCoverSizeMb,
        storage_alert_threshold: normalized.storageAlertThreshold,
        auto_approve_users: normalized.autoApproveUsers,
        enforce_institutional_email: normalized.enforceInstitutionalEmail,
        session_timeout_days: normalized.sessionTimeoutDays,
        ...(updatedBy ? { updated_by: updatedBy } : {}),
      },
      { onConflict: "id" }
    );

    if (!error) {
      savedToDatabase = true;
    }
  } catch {}

  cachedSettings = normalized;
  lastFetchedAt = Date.now();
  writeLocalSettings(normalized);
  setStoredCurrency(normalized.defaultCurrency);

  if (typeof window !== "undefined") {
    window.dispatchEvent(new CustomEvent(SETTINGS_UPDATED_EVENT, { detail: normalized }));
  }

  return { savedToDatabase };
}

export function useLibrarySettings() {
  const [settings, setSettings] = useState<LibrarySettings>(DEFAULT_LIBRARY_SETTINGS);
  const [loading, setLoading] = useState(true);
  const [source, setSource] = useState<"database" | "local">("local");

  const reload = useCallback(async (force = false) => {
    setLoading(true);
    try {
      const res = await fetchLibrarySettings(force);
      setSettings(res.settings);
      setSource(res.source);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    reload(false);

    const onUpdated = (e: Event) => {
      const custom = e as CustomEvent<LibrarySettings>;
      if (custom.detail) {
        setSettings(custom.detail);
      } else {
        setSettings(getCachedLibrarySettings());
      }
    };

    window.addEventListener(SETTINGS_UPDATED_EVENT, onUpdated);
    return () => window.removeEventListener(SETTINGS_UPDATED_EVENT, onUpdated);
  }, [reload]);

  return { settings, loading, source, reload };
}
