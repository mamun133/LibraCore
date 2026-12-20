"use client";

import { useState, useEffect } from "react";
import {
  Settings,
  HardDrive,
  Shield,
  Save,
  RotateCcw,
  RefreshCw,
  Database,
  Lock,
  Cpu,
  Building2,
  Download,
  BookMarked,
  Loader2,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import { LocalizedNumberInput } from "@/components/ui/localized-number-input";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";
import {
  Select,
  SelectTrigger,
  SelectValue,
  SelectContent,
  SelectItem,
} from "@/components/ui/select";
import { toast } from "sonner";
import { useAuth } from "@/hooks/use-auth";
import { useLanguage } from "@/lib/i18n";
import { SUPPORTED_CURRENCIES, formatCurrency, type CurrencyCode } from "@/lib/currency";
import {
  DEFAULT_LIBRARY_SETTINGS,
  useLibrarySettings,
  saveLibrarySettings,
  type LibrarySettings,
} from "@/lib/library-settings";

export function AdminSettingsView() {
  const { user } = useAuth();
  const { t, n } = useLanguage();
  const { settings: liveSettings, loading, source, reload } = useLibrarySettings();
  const [config, setConfig] = useState<LibrarySettings>(DEFAULT_LIBRARY_SETTINGS);
  const [saving, setSaving] = useState(false);
  const [syncing, setSyncing] = useState(false);

  useEffect(() => {
    setConfig(liveSettings);
  }, [liveSettings]);

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      const { savedToDatabase } = await saveLibrarySettings(config, user?.id);
      if (savedToDatabase) {
        toast.success("Library settings saved to Supabase and synced globally.");
      } else {
        toast.success("Settings saved locally. Run the latest migration to sync to Supabase.");
      }
      await reload(true);
    } catch {
      toast.error("Failed to save library settings.");
    } finally {
      setSaving(false);
    }
  };

  const handleReset = async () => {
    setConfig(DEFAULT_LIBRARY_SETTINGS);
    setSaving(true);
    try {
      await saveLibrarySettings(DEFAULT_LIBRARY_SETTINGS, user?.id);
      toast.success("Settings restored to library defaults.");
    } finally {
      setSaving(false);
    }
  };

  const handleSyncFromDb = async () => {
    setSyncing(true);
    try {
      await reload(true);
      toast.success("Reloaded latest settings from database.");
    } finally {
      setSyncing(false);
    }
  };

  const handleExportConfig = () => {
    const dataStr =
      "data:text/json;charset=utf-8," + encodeURIComponent(JSON.stringify(config, null, 2));
    const dl = document.createElement("a");
    dl.setAttribute("href", dataStr);
    dl.setAttribute("download", `libracore_settings_${Date.now()}.json`);
    dl.click();
    toast.success("Library settings exported as JSON.");
  };

  if (loading && !config.repoName) {
    return (
      <div className="flex flex-col items-center justify-center py-16 text-xs text-muted-foreground gap-2">
        <Loader2 className="h-5 w-5 animate-spin text-primary" />
        <span>{t("settings.loadingConfig")}</span>
      </div>
    );
  }

  return (
    <form onSubmit={handleSave} className="space-y-6">
      {/* Header Bar */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 p-4 rounded-2xl border border-border/80 bg-card shadow-2xs">
        <div>
          <div className="flex flex-wrap items-center gap-2">
            <div className="flex h-8 w-8 items-center justify-center rounded-xl bg-primary/10 text-primary">
              <Settings className="h-4 w-4" />
            </div>
            <h2 className="text-base font-semibold text-foreground tracking-tight">
              {t("settings.title")}
            </h2>
            <Badge
              variant="outline"
              className="text-[10px] font-medium text-muted-foreground gap-1 whitespace-nowrap"
            >
              <Database className="h-2.5 w-2.5 text-primary" />
              {source === "database" ? t("settings.cloudSynced") : t("settings.localCache")}
            </Badge>
          </div>
          <p className="text-xs text-muted-foreground mt-1">
            {t("settings.subtitle")}
          </p>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <Button
            type="button"
            variant="outline"
            onClick={handleReset}
            disabled={saving}
            className="h-10 rounded-xl text-xs gap-1.5"
          >
            <RotateCcw className="h-3.5 w-3.5" /> {t("admin.defaults")}
          </Button>
          <Button
            type="submit"
            disabled={saving}
            className="h-10 rounded-xl text-xs font-semibold gap-1.5 min-w-[128px]"
          >
            {saving ? (
              <Loader2 className="h-3.5 w-3.5 animate-spin" />
            ) : (
              <Save className="h-3.5 w-3.5" />
            )}
            <span>{saving ? t("profile.saving") : t("profile.saveChanges")}</span>
          </Button>
        </div>
      </div>

      {/* Grid of Settings Sections */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* Section 1: Circulation & Fine Policies (Core LMS Rules) */}
        <div className="rounded-2xl border border-border/80 bg-card p-5 shadow-2xs space-y-4">
          <div className="flex items-center justify-between gap-2 pb-2 border-b border-border/60">
            <div className="flex items-center gap-2">
              <BookMarked className="h-4 w-4 text-primary" />
              <h3 className="text-xs font-semibold text-foreground uppercase tracking-wider">
                {t("settings.circPolicies")}
              </h3>
            </div>
            <span className="text-[11px] text-muted-foreground tabular-nums">
              {n(formatCurrency(config.dailyFineUsd, config.defaultCurrency))}{t("settings.perDay")}
            </span>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
            <div className="space-y-1.5">
              <Label htmlFor="set-loan-days" className="text-xs font-medium text-foreground">
                {t("settings.defaultLoanPeriod")}
              </Label>
              <LocalizedNumberInput
                id="set-loan-days"
                min={1}
                max={90}
                fallback={14}
                value={config.defaultLoanDays}
                onValueChange={(val) => setConfig({ ...config, defaultLoanDays: val })}
                className="h-11 rounded-xl text-xs tabular-nums"
              />
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="set-max-loans" className="text-xs font-medium text-foreground">
                {t("settings.maxActiveLoans")}
              </Label>
              <LocalizedNumberInput
                id="set-max-loans"
                min={1}
                max={50}
                fallback={5}
                value={config.maxActiveLoans}
                onValueChange={(val) => setConfig({ ...config, maxActiveLoans: val })}
                className="h-11 rounded-xl text-xs tabular-nums"
              />
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="set-max-renewals" className="text-xs font-medium text-foreground">
                {t("settings.maxRenewals")}
              </Label>
              <LocalizedNumberInput
                id="set-max-renewals"
                min={0}
                max={10}
                fallback={0}
                value={config.maxRenewals}
                onValueChange={(val) => setConfig({ ...config, maxRenewals: val })}
                className="h-11 rounded-xl text-xs tabular-nums"
              />
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="set-daily-fine" className="text-xs font-medium text-foreground">
                {t("settings.dailyLateFee")}
              </Label>
              <LocalizedNumberInput
                id="set-daily-fine"
                min={0}
                allowDecimal
                fallback={0}
                value={config.dailyFineUsd}
                onValueChange={(val) => setConfig({ ...config, dailyFineUsd: val })}
                className="h-11 rounded-xl text-xs tabular-nums"
              />
            </div>
          </div>

          <div className="space-y-1.5 pt-1">
            <Label htmlFor="set-currency" className="text-xs font-medium text-foreground">
              {t("settings.defaultCurrency")}
            </Label>
            <Select
              value={config.defaultCurrency}
              onValueChange={(val) =>
                setConfig({ ...config, defaultCurrency: val as CurrencyCode })
              }
            >
              <SelectTrigger id="set-currency" className="h-11 rounded-xl text-xs">
                <SelectValue placeholder={t("settings.defaultCurrency")} />
              </SelectTrigger>
              <SelectContent>
                {SUPPORTED_CURRENCIES.map((c) => (
                  <SelectItem key={c.code} value={c.code} className="text-xs">
                    {c.code} ({c.symbol}) · {c.name}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
        </div>

        {/* Section 2: Institutional Identity */}
        <div className="rounded-2xl border border-border/80 bg-card p-5 shadow-2xs space-y-4">
          <div className="flex items-center gap-2 pb-2 border-b border-border/60">
            <Building2 className="h-4 w-4 text-primary" />
            <h3 className="text-xs font-semibold text-foreground uppercase tracking-wider">
              {t("settings.identityAccess")}
            </h3>
          </div>

          <div className="space-y-3.5">
            <div className="space-y-1.5">
              <Label htmlFor="set-repo-name" className="text-xs font-medium text-foreground">
                {t("settings.libraryName")}
              </Label>
              <Input
                id="set-repo-name"
                value={config.repoName}
                onChange={(e) => setConfig({ ...config, repoName: e.target.value })}
                className="h-11 rounded-xl text-xs"
                placeholder="LibraCore Digital Library"
              />
            </div>

            <div className="grid grid-cols-1 gap-3">
              <div className="space-y-1.5">
                <Label htmlFor="set-institution" className="text-xs font-medium text-foreground">
                  {t("settings.institution")}
                </Label>
                <Input
                  id="set-institution"
                  value={config.institution}
                  onChange={(e) => setConfig({ ...config, institution: e.target.value })}
                  className="h-11 rounded-xl text-xs"
                  placeholder="Central Archives"
                />
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="set-email" className="text-xs font-medium text-foreground">
                  {t("settings.librarianEmail")}
                </Label>
                <Input
                  id="set-email"
                  value={config.archivistEmail}
                  onChange={(e) => setConfig({ ...config, archivistEmail: e.target.value })}
                  className="h-11 rounded-xl text-xs"
                  placeholder="librarian@yourdomain.org"
                />
              </div>
            </div>

            <div className="space-y-1.5">
              <Label className="text-xs font-medium text-foreground">{t("settings.accessPolicy")}</Label>
              <div className="grid grid-cols-3 gap-2">
                {(
                  [
                    { id: "open", label: t("settings.tierOpen") },
                    { id: "hybrid", label: t("settings.tierHybrid") },
                    { id: "restricted", label: t("settings.tierRestricted") },
                  ] as const
                ).map((tier) => (
                  <button
                    key={tier.id}
                    type="button"
                    onClick={() => setConfig({ ...config, accessPolicy: tier.id })}
                    className={`h-11 rounded-xl text-xs font-medium border text-center transition-colors duration-150 cursor-pointer ${
                      config.accessPolicy === tier.id
                        ? "bg-primary text-primary-foreground border-primary font-semibold"
                        : "bg-secondary/40 text-muted-foreground border-border/70 hover:bg-secondary hover:text-foreground"
                    }`}
                  >
                    {tier.label}
                  </button>
                ))}
              </div>
            </div>
          </div>
        </div>

        {/* Section 3: AI Engine Governance */}
        <div className="rounded-2xl border border-border/80 bg-card p-5 shadow-2xs space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2 pb-2 border-b border-border/60">
            <div className="flex items-center gap-2 min-w-0">
              <Cpu className="h-4 w-4 text-primary shrink-0" />
              <h3 className="text-xs font-semibold text-foreground uppercase tracking-wider">
                {t("settings.aiGovernance")}
              </h3>
            </div>
            <Badge
              variant="outline"
              className="text-[10px] text-primary border-primary/30 bg-primary/5 flex items-center gap-1 font-mono whitespace-nowrap shrink-0"
            >
              <Lock className="h-2.5 w-2.5 shrink-0" /> {t("settings.modelLocked")}
            </Badge>
          </div>

          <div className="space-y-3.5">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div className="space-y-1.5">
                <Label className="text-xs font-medium text-foreground">{t("settings.primaryGemini")}</Label>
                <Input
                  value={config.aiPrimaryModel}
                  disabled
                  className="h-11 rounded-xl text-xs font-mono bg-muted/60 text-foreground cursor-not-allowed"
                />
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="set-ai-timeout" className="text-xs font-medium text-foreground">
                  {t("settings.requestTimeoutMs")}
                </Label>
                <LocalizedNumberInput
                  id="set-ai-timeout"
                  min={5000}
                  max={60000}
                  fallback={20000}
                  value={config.aiTimeoutMs}
                  onValueChange={(val) => setConfig({ ...config, aiTimeoutMs: val })}
                  className="h-11 rounded-xl text-xs font-mono tabular-nums"
                />
              </div>
            </div>

            <div className="space-y-2 pt-1 border-t border-border/60">
              <label className="flex items-center justify-between p-2.5 rounded-xl bg-secondary/30 border border-border/60 cursor-pointer hover:bg-secondary/50 transition-colors">
                <div className="space-y-0.5 pr-3">
                  <span className="text-xs font-medium text-foreground block">
                    {t("settings.sectionGrounding")}
                  </span>
                  <span className="text-[11px] text-muted-foreground block">
                    {t("settings.sectionGroundingDesc")}
                  </span>
                </div>
                <Checkbox
                  checked={config.aiGroundingEnabled}
                  onCheckedChange={(checked) => setConfig({ ...config, aiGroundingEnabled: checked })}
                  className="shrink-0"
                />
              </label>

              <label className="flex items-center justify-between p-2.5 rounded-xl bg-secondary/30 border border-border/60 cursor-pointer hover:bg-secondary/50 transition-colors">
                <div className="space-y-0.5 pr-3">
                  <span className="text-xs font-medium text-foreground block">
                    {t("settings.autoAbstract")}
                  </span>
                  <span className="text-[11px] text-muted-foreground block">
                    {t("settings.autoAbstractDesc")}
                  </span>
                </div>
                <Checkbox
                  checked={config.aiAutoAbstract}
                  onCheckedChange={(checked) => setConfig({ ...config, aiAutoAbstract: checked })}
                  className="shrink-0"
                />
              </label>
            </div>
          </div>
        </div>

        {/* Section 4: Storage & Member Security */}
        <div className="rounded-2xl border border-border/80 bg-card p-5 shadow-2xs space-y-4">
          <div className="flex items-center gap-2 pb-2 border-b border-border/60">
            <Shield className="h-4 w-4 text-emerald-500" />
            <h3 className="text-xs font-semibold text-foreground uppercase tracking-wider">
              {t("settings.storageSecurity")}
            </h3>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div className="space-y-1.5">
              <Label htmlFor="set-max-file" className="text-xs font-medium text-foreground">
                {t("settings.maxBookUpload")}
              </Label>
              <LocalizedNumberInput
                id="set-max-file"
                min={1}
                max={500}
                fallback={50}
                value={config.maxFileSizeMb}
                onValueChange={(val) => setConfig({ ...config, maxFileSizeMb: val })}
                className="h-11 rounded-xl text-xs tabular-nums"
              />
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="set-max-cover" className="text-xs font-medium text-foreground">
                {t("settings.maxCoverUpload")}
              </Label>
              <LocalizedNumberInput
                id="set-max-cover"
                min={1}
                max={25}
                fallback={5}
                value={config.maxCoverSizeMb}
                onValueChange={(val) => setConfig({ ...config, maxCoverSizeMb: val })}
                className="h-11 rounded-xl text-xs tabular-nums"
              />
            </div>
          </div>

          <div className="space-y-2 pt-1 border-t border-border/60">
            <label className="flex items-center justify-between p-2.5 rounded-xl bg-secondary/30 border border-border/60 cursor-pointer hover:bg-secondary/50 transition-colors">
              <div className="space-y-0.5 pr-3">
                <span className="text-xs font-medium text-foreground block">
                  {t("settings.autoApprove")}
                </span>
                <span className="text-[11px] text-muted-foreground block">
                  {t("settings.autoApproveDesc")}
                </span>
              </div>
              <Checkbox
                checked={config.autoApproveUsers}
                onCheckedChange={(checked) => setConfig({ ...config, autoApproveUsers: checked })}
                className="shrink-0"
              />
            </label>

            <label className="flex items-center justify-between p-2.5 rounded-xl bg-secondary/30 border border-border/60 cursor-pointer hover:bg-secondary/50 transition-colors">
              <div className="space-y-0.5 pr-3">
                <span className="text-xs font-medium text-foreground block">
                  {t("settings.requireEmail")}
                </span>
                <span className="text-[11px] text-muted-foreground block">
                  {t("settings.requireEmailDesc")}
                </span>
              </div>
              <Checkbox
                checked={config.enforceInstitutionalEmail}
                onCheckedChange={(checked) =>
                  setConfig({ ...config, enforceInstitutionalEmail: checked })
                }
                className="shrink-0"
              />
            </label>
          </div>
        </div>
      </div>

      {/* Maintenance & Export Bar */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 p-4 rounded-2xl border border-border/80 bg-card shadow-2xs">
        <div className="flex items-center gap-2.5">
          <HardDrive className="h-4 w-4 text-muted-foreground shrink-0" />
          <div>
            <p className="text-xs font-semibold text-foreground">{t("settings.maintenance")}</p>
            <p className="text-[11px] text-muted-foreground">
              {t("settings.maintenanceDesc")}
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <Button
            type="button"
            variant="outline"
            onClick={handleSyncFromDb}
            disabled={syncing}
            className="h-10 rounded-xl text-xs gap-1.5"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${syncing ? "animate-spin" : ""}`} />
            {syncing ? t("settings.syncing") : t("settings.syncFromDb")}
          </Button>
          <Button
            type="button"
            variant="outline"
            onClick={handleExportConfig}
            className="h-10 rounded-xl text-xs gap-1.5"
          >
            <Download className="h-3.5 w-3.5" /> {t("profile.exportJson")}
          </Button>
        </div>
      </div>
    </form>
  );
}
