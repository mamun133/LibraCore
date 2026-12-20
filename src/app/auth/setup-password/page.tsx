"use client";

import { Suspense, useEffect, useMemo, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { BookOpen, Check, Loader2, ShieldCheck } from "lucide-react";
import { toast } from "sonner";
import { useAuth } from "@/hooks/use-auth";
import { useLanguage } from "@/lib/i18n";
import { checkUserHasPassword, sanitizeNextPath, userHasPassword } from "@/lib/auth-password";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { PasswordInput } from "@/components/ui/password-input";
import { LanguageToggle } from "@/components/layout/language-toggle";
import { PrecisionCenteredLoader } from "@/components/shared/precision-loader";
import { cn } from "@/lib/utils";

function SetupPasswordContent() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const { user, loading: isLoading } = useAuth();
  const { t } = useLanguage();

  const nextPath = useMemo(
    () => sanitizeNextPath(searchParams.get("next")),
    [searchParams]
  );

  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [isSaving, setIsSaving] = useState(false);
  const [isSkipping, setIsSkipping] = useState(false);
  const [isCheckingStatus, setIsCheckingStatus] = useState(true);

  const hasMinLength = newPassword.length >= 8;
  const passwordsMatch =
    newPassword.length > 0 && newPassword === confirmPassword;
  const canSubmit = hasMinLength && passwordsMatch && !isSaving && !isSkipping;

  useEffect(() => {
    if (isLoading) return;
    if (!user) {
      router.replace("/login");
      return;
    }

    let cancelled = false;
    (async () => {
      const alreadyHas = await checkUserHasPassword(supabase, user);
      if (cancelled) return;
      if (alreadyHas) {
        router.replace(nextPath);
        return;
      }
      setIsCheckingStatus(false);
    })();

    return () => {
      cancelled = true;
    };
  }, [isLoading, user, nextPath, router]);

  const handleSavePassword = async (e: React.FormEvent) => {
    e.preventDefault();

    if (!hasMinLength) {
      toast.error(t("profile.passwordMinLengthError"));
      return;
    }
    if (!passwordsMatch) {
      toast.error(t("profile.passwordMismatchError"));
      return;
    }

    setIsSaving(true);
    try {
      const { error } = await supabase.auth.updateUser({
        password: newPassword,
        data: {
          has_password: true,
          password_setup_prompted: true,
        },
      });

      if (error) {
        throw error;
      }

      toast.success(t("auth.passwordSetSuccess"));
      router.replace(nextPath);
    } catch (err: unknown) {
      console.error("Setup password error:", err);
      const message = err instanceof Error ? err.message : String(err);
      toast.error(message || "Could not save password. Please try again.");
      setIsSaving(false);
    }
  };

  const handleSkip = async () => {
    setIsSkipping(true);
    try {
      await supabase.auth.updateUser({
        data: {
          password_setup_prompted: true,
        },
      });
    } catch (err) {
      console.warn("Skip password prompt metadata update warning:", err);
    } finally {
      router.replace(nextPath);
    }
  };

  if (isLoading || isCheckingStatus || !user || userHasPassword(user)) {
    return <PrecisionCenteredLoader />;
  }

  return (
    <div className="min-h-dvh bg-background text-foreground flex flex-col">
      {/* Minimal top bar: Brand + Language Switcher */}
      <header className="w-full max-w-5xl mx-auto px-4 sm:px-6 h-16 flex items-center justify-between">
        <div className="flex items-center gap-2.5">
          <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-primary/10 text-primary border border-primary/20">
            <BookOpen className="h-4 w-4" />
          </div>
          <span className="text-sm font-semibold tracking-tight">LibraCore</span>
        </div>

        <LanguageToggle />
      </header>

      {/* Calm centered auth card (production-app-ui-design: max-w-[440px], flat surface, crisp 1px border) */}
      <main className="flex-1 flex items-center justify-center px-4 py-8 sm:py-12">
        <div className="w-full max-w-[440px] rounded-2xl border border-border/80 bg-card p-6 sm:p-8 shadow-sm space-y-6">
          {/* Header */}
          <div className="space-y-2">
            <div className="flex items-center gap-2">
              <span className="inline-flex items-center gap-1.5 rounded-full bg-emerald-500/10 border border-emerald-500/20 px-2.5 py-0.5 text-[11px] font-medium text-emerald-600 dark:text-emerald-400">
                <ShieldCheck className="h-3.5 w-3.5" />
                {t("auth.googleConnected")}
              </span>
              <span className="inline-flex items-center rounded-full bg-secondary border border-border/80 px-2 py-0.5 text-[11px] font-medium text-muted-foreground">
                {t("auth.setupPasswordOptional")}
              </span>
            </div>

            <h1 className="text-2xl font-semibold tracking-tight text-foreground">
              {t("auth.setupPasswordTitle")}
            </h1>
            <p className="text-sm text-muted-foreground leading-relaxed">
              {t("auth.setupPasswordSub")}
            </p>

            {user.email && (
              <p className="text-xs font-mono text-muted-foreground bg-muted/40 border border-border/60 rounded-lg px-3 py-2 truncate">
                {user.email}
              </p>
            )}
          </div>

          {/* Form */}
          <form onSubmit={handleSavePassword} className="space-y-4">
            <div className="space-y-1.5">
              <Label htmlFor="setup-new-pw" className="text-xs font-semibold">
                {t("profile.newPassword")}
              </Label>
              <PasswordInput
                id="setup-new-pw"
                autoComplete="new-password"
                autoFocus
                value={newPassword}
                onChange={(e) => setNewPassword(e.target.value)}
                placeholder={t("profile.newPasswordPlaceholder")}
                className="h-11 rounded-xl text-sm"
                disabled={isSaving || isSkipping}
              />
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="setup-confirm-pw" className="text-xs font-semibold">
                {t("profile.confirmPassword")}
              </Label>
              <PasswordInput
                id="setup-confirm-pw"
                autoComplete="new-password"
                value={confirmPassword}
                onChange={(e) => setConfirmPassword(e.target.value)}
                placeholder={t("profile.confirmPasswordPlaceholder")}
                className="h-11 rounded-xl text-sm"
                disabled={isSaving || isSkipping}
              />
            </div>

            {/* Live validation indicators */}
            <div className="flex flex-wrap items-center gap-2 pt-0.5">
              <span
                className={cn(
                  "inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-[11px] font-medium border transition-colors",
                  hasMinLength
                    ? "bg-emerald-500/10 border-emerald-500/25 text-emerald-600 dark:text-emerald-400"
                    : "bg-muted/40 border-border/70 text-muted-foreground"
                )}
              >
                <Check className={cn("h-3 w-3", hasMinLength ? "opacity-100" : "opacity-40")} />
                {t("auth.eightChars")}
              </span>

              <span
                className={cn(
                  "inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-[11px] font-medium border transition-colors",
                  passwordsMatch
                    ? "bg-emerald-500/10 border-emerald-500/25 text-emerald-600 dark:text-emerald-400"
                    : "bg-muted/40 border-border/70 text-muted-foreground"
                )}
              >
                <Check className={cn("h-3 w-3", passwordsMatch ? "opacity-100" : "opacity-40")} />
                {t("auth.passwordsMatch")}
              </span>
            </div>

            {/* Primary & Secondary Actions */}
            <div className="space-y-2.5 pt-2">
              <Button
                type="submit"
                disabled={!canSubmit}
                className="w-full h-11 rounded-xl font-semibold text-sm gap-2"
              >
                {isSaving ? (
                  <>
                    <Loader2 className="h-4 w-4 animate-spin" />
                    {t("auth.savingPassword")}
                  </>
                ) : (
                  t("auth.saveAndContinue")
                )}
              </Button>

              <Button
                type="button"
                variant="ghost"
                disabled={isSaving || isSkipping}
                onClick={handleSkip}
                className="w-full h-11 rounded-xl text-sm font-medium text-muted-foreground hover:text-foreground"
              >
                {isSkipping ? (
                  <>
                    <Loader2 className="h-4 w-4 animate-spin mr-2" />
                    {t("auth.skipping")}
                  </>
                ) : (
                  t("auth.skipForNow")
                )}
              </Button>
            </div>
          </form>
        </div>
      </main>
    </div>
  );
}

export default function SetupPasswordPage() {
  return (
    <Suspense fallback={<PrecisionCenteredLoader />}>
      <SetupPasswordContent />
    </Suspense>
  );
}
