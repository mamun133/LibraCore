"use client";

import { Suspense, useState, useCallback, useEffect } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import {
  BookOpen,
  Loader2,
  Shield,
  Eye,
  EyeOff,
  ExternalLink,
  Check,
  Copy,
  HelpCircle,
  AlertTriangle,
  RefreshCw,
  Sparkles,
} from "lucide-react";
import { toast } from "sonner";
import { AnimatePresence, motion } from "framer-motion";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
} from "@/components/ui/dialog";
import { useAuth } from "@/hooks/use-auth";
import { useLanguage } from "@/lib/i18n";
import { WaveDotMatrix } from "./WaveDotMatrix";
import { PrecisionCenteredLoader } from "@/components/shared/precision-loader";

/* ─── Transition Variants ─── */
const formVariants = {
  initial: (direction: number) => ({
    opacity: 0,
    x: direction > 0 ? 18 : -18,
    filter: "blur(3px)",
  }),
  animate: {
    opacity: 1,
    x: 0,
    filter: "blur(0px)",
    transition: { duration: 0.24, ease: [0.25, 0.46, 0.45, 0.94] as const },
  },
  exit: (direction: number) => ({
    opacity: 0,
    x: direction > 0 ? -18 : 18,
    filter: "blur(3px)",
    transition: { duration: 0.18, ease: [0.55, 0.06, 0.68, 0.19] as const },
  }),
};

const textFadeVariants = {
  initial: { opacity: 0, y: 4 },
  animate: {
    opacity: 1,
    y: 0,
    transition: { duration: 0.2, ease: [0.25, 0.46, 0.45, 0.94] as const },
  },
  exit: {
    opacity: 0,
    y: -4,
    transition: { duration: 0.14 },
  },
};

/* ─── Types ─── */
type AuthTab = "signin" | "register";

interface AuthFormPanelProps {
  defaultTab?: AuthTab;
}

function AuthFormPanelInner({ defaultTab = "signin" }: AuthFormPanelProps) {
  const router = useRouter();
  const searchParams = useSearchParams();
  const redirectTo = searchParams?.get("redirectTo") || "/";
  const { signIn, signUp, signInWithGoogle } = useAuth();
  const { t } = useLanguage();

  const [activeTab, setActiveTab] = useState<AuthTab>(defaultTab);
  const [direction, setDirection] = useState(0); // +1 = going right (register), -1 = going left (signin)

  /* ── Google OAuth State ── */
  const [isGoogleLoading, setIsGoogleLoading] = useState(false);
  const [isCheckingProvider, setIsCheckingProvider] = useState(false);
  const [showGoogleSetupHelp, setShowGoogleSetupHelp] = useState(false);
  const [copiedRedirectUri, setCopiedRedirectUri] = useState(false);

  /* ── Listen for OAuth errors in URL query parameters ── */
  useEffect(() => {
    const errorParam = searchParams?.get("error");
    const errorDesc = searchParams?.get("error_description");
    if (errorParam || errorDesc) {
      const msg = errorDesc || errorParam;
      toast.error(decodeURIComponent(msg || "Authentication error occurred."));
      if (
        msg?.includes("provider is not enabled") ||
        msg?.includes("validation_failed")
      ) {
        setShowGoogleSetupHelp(true);
      }
    }
  }, [searchParams]);

  /* ── Dedicated Sign In State ── */
  const [signInEmail, setSignInEmail] = useState("");
  const [signInPassword, setSignInPassword] = useState("");
  const [showSignInPassword, setShowSignInPassword] = useState(false);
  const [signInLoading, setSignInLoading] = useState(false);

  /* ── Dedicated Register State ── */
  const [registerFullName, setRegisterFullName] = useState("");
  const [registerEmail, setRegisterEmail] = useState("");
  const [registerPassword, setRegisterPassword] = useState("");
  const [registerConfirmPassword, setRegisterConfirmPassword] = useState("");
  const [showRegisterPassword, setShowRegisterPassword] = useState(false);
  const [showRegisterConfirmPassword, setShowRegisterConfirmPassword] = useState(false);
  const [registerLoading, setRegisterLoading] = useState(false);

  /* ── Purge any unwanted browser autofill on initial mount and tab transition ── */
  useEffect(() => {
    // Immediate state reset
    setSignInEmail("");
    setSignInPassword("");
    setRegisterFullName("");
    setRegisterEmail("");
    setRegisterPassword("");
    setRegisterConfirmPassword("");

    // Secondary sanitization check: if browser attempts delayed injection before user interaction
    const timer = setTimeout(() => {
      const inputs = document.querySelectorAll<HTMLInputElement>(
        "#signin-email, #signin-password, #reg-email, #reg-password, #reg-fullName, #reg-confirmPassword"
      );
      inputs.forEach((input) => {
        if (document.activeElement !== input && input.value) {
          input.value = "";
          if (input.id === "signin-email") setSignInEmail("");
          if (input.id === "signin-password") setSignInPassword("");
          if (input.id === "reg-email") setRegisterEmail("");
          if (input.id === "reg-password") setRegisterPassword("");
          if (input.id === "reg-fullName") setRegisterFullName("");
          if (input.id === "reg-confirmPassword") setRegisterConfirmPassword("");
        }
      });
    }, 100);

    return () => clearTimeout(timer);
  }, [activeTab]);

  /* ── Tab Switching ── */
  const switchTab = useCallback(
    (tab: AuthTab) => {
      if (tab === activeTab) return;
      setDirection(tab === "register" ? 1 : -1);
      setActiveTab(tab);
      // Clean slate across tabs
      setSignInEmail("");
      setSignInPassword("");
      setRegisterFullName("");
      setRegisterEmail("");
      setRegisterPassword("");
      setRegisterConfirmPassword("");
      // Sync URL without full navigation
      const newPath = tab === "register" ? "/register" : "/login";
      window.history.replaceState(null, "", newPath);
    },
    [activeTab]
  );

  /* ── Handlers ── */
  const handleSignIn = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!signInEmail || !signInPassword) {
      toast.error("Please provide both email and password.");
      return;
    }
    setSignInLoading(true);
    try {
      const { role: resolvedRole, error } = await signIn(signInEmail, signInPassword);
      if (error) {
        toast.error(error.message);
        return;
      }
      toast.success("Welcome back to LibraCore!");
      const target =
        redirectTo && redirectTo !== "/"
          ? redirectTo
          : resolvedRole === "admin"
          ? "/admin"
          : "/dashboard";
      router.push(target);
    } catch {
      toast.error("Failed to sign in. Please verify your credentials.");
    } finally {
      setSignInLoading(false);
    }
  };

  const handleRegister = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!registerFullName.trim() || !registerEmail || !registerPassword) {
      toast.error("Please fill in all required fields.");
      return;
    }
    if (registerPassword.length < 6) {
      toast.error("Password must be at least 6 characters long.");
      return;
    }
    if (registerPassword !== registerConfirmPassword) {
      toast.error("Passwords do not match.");
      return;
    }
    setRegisterLoading(true);
    try {
      const { error } = await signUp(registerEmail, registerPassword, registerFullName);
      if (error) {
        toast.error(error.message);
        return;
      }
      toast.success("Account created successfully! Welcome to LibraCore.");
      router.push("/dashboard");
    } catch {
      toast.error("Failed to complete registration. Please try again.");
    } finally {
      setRegisterLoading(false);
    }
  };

  const handleGoogleSignIn = async () => {
    setIsGoogleLoading(true);
    try {
      const destination = redirectTo && redirectTo !== "/" ? redirectTo : "/dashboard";
      const result = await signInWithGoogle(destination);
      if (result.error) {
        setIsGoogleLoading(false);
        const errorMsg = result.error.message;
        if (
          result.isUnconfigured ||
          errorMsg.includes("provider is not enabled") ||
          errorMsg.includes("validation_failed")
        ) {
          toast.error(
            "Google Authentication is not enabled in your Supabase project dashboard yet.",
            { duration: 6000 }
          );
          setShowGoogleSetupHelp(true);
        } else {
          toast.error(errorMsg);
        }
      }
      // If error is null, browser redirects to Google OAuth endpoint automatically
    } catch (err: any) {
      setIsGoogleLoading(false);
      toast.error(err?.message || "Failed to initiate Google authentication.");
    }
  };

  const handleRecheckProvider = async () => {
    setIsCheckingProvider(true);
    try {
      const res = await fetch("/api/auth/google-status");
      const data = await res.json();
      if (data.enabled) {
        toast.success("Google OAuth is enabled and active in Supabase! You can now sign in.");
      } else {
        toast.error("Google provider is still disabled in Supabase. Please complete the setup steps.");
      }
    } catch {
      toast.error("Failed to probe Supabase provider status.");
    } finally {
      setIsCheckingProvider(false);
    }
  };

  return (
    <div className="grid w-full lg:h-[650px] grid-cols-1 lg:grid-cols-12 overflow-hidden rounded-2xl md:rounded-3xl border border-slate-200 dark:border-slate-700/60 shadow-xl dark:shadow-[0_12px_48px_rgba(0,0,0,0.6)] bg-white dark:bg-[#0d121f] transition-colors duration-300">
      {/* ── Left Scholarly Branding Panel ── */}
      <div className="hidden lg:flex lg:col-span-5 xl:col-span-5 flex-col justify-between p-8 lg:p-10 bg-slate-50 dark:bg-[#090d18] text-slate-900 dark:text-white relative overflow-hidden border-r border-slate-200 dark:border-slate-800/80 h-full transition-colors duration-300">
        {/* 3D Wave Particle Dot Matrix Background */}
        <WaveDotMatrix className="absolute inset-0 pointer-events-none z-0" />

        {/* Ambient legibility scrim to soften background dots directly behind text while keeping matrix fully active */}
        <div className="absolute inset-0 pointer-events-none z-[1] bg-[radial-gradient(ellipse_at_35%_50%,rgba(248,250,252,0.85)_0%,rgba(248,250,252,0.5)_45%,transparent_75%)] dark:bg-[radial-gradient(ellipse_at_35%_50%,rgba(9,13,24,0.85)_0%,rgba(9,13,24,0.5)_45%,transparent_75%)]" />

        {/* Top: Clean Logo */}
        <Link
          href="/"
          className="relative z-10 flex items-center gap-2.5 group w-fit px-3 py-1.5 -ml-3 rounded-xl bg-white/60 dark:bg-[#0c1222]/60 backdrop-blur-md border border-slate-200/60 dark:border-slate-800/60 shadow-xs hover:bg-white/80 dark:hover:bg-[#0c1222]/80 transition-all"
          title="Return to LibraCore Platform Overview"
        >
          <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-indigo-600 text-white shadow-md shadow-indigo-600/30 group-hover:scale-105 transition-transform">
            <BookOpen className="h-4 w-4" />
          </div>
          <span className="text-base font-extrabold tracking-tight text-slate-950 dark:text-white group-hover:text-indigo-600 dark:group-hover:text-indigo-300 transition-colors">
            LibraCore
          </span>
        </Link>

        {/* Middle: Scholarly Statement */}
        <div className="relative z-10 my-auto space-y-3.5 max-w-sm rounded-2xl bg-white/70 dark:bg-[#0c1222]/70 backdrop-blur-md border border-slate-200/80 dark:border-slate-800/80 p-6 shadow-[0_4px_20px_-4px_rgba(0,0,0,0.05)] dark:shadow-[0_4px_24px_-4px_rgba(0,0,0,0.4)]">
          <div className="inline-flex items-center gap-2 rounded-full border border-indigo-200/90 dark:border-indigo-500/40 bg-white/90 dark:bg-indigo-950/70 px-3 py-1 text-xs font-semibold text-indigo-950 dark:text-indigo-200 shadow-xs">
            <Shield className="h-3.5 w-3.5 text-indigo-600 dark:text-indigo-400" />
            <span>{t("auth.heroBadge")}</span>
          </div>

          <h2 className="text-2xl lg:text-[24px] font-extrabold tracking-tight leading-snug text-slate-950 dark:text-white [text-shadow:0_1px_4px_rgba(255,255,255,0.8)] dark:[text-shadow:0_1px_6px_rgba(0,0,0,0.6)]">
            {t("auth.heroStatement")}
          </h2>

          <p className="text-[14px] font-medium text-slate-700 dark:text-slate-300 leading-relaxed [text-shadow:0_1px_3px_rgba(255,255,255,0.9)] dark:[text-shadow:0_1px_4px_rgba(0,0,0,0.6)]">
            {t("auth.heroSub")}
          </p>
        </div>

        {/* Bottom Metrics */}
        <div className="relative z-10 p-3.5 rounded-2xl bg-white/75 dark:bg-[#0c1222]/75 backdrop-blur-md border border-slate-200/80 dark:border-slate-800/80 shadow-xs flex items-center justify-between">
          <div className="px-2">
            <h4 className="text-xl font-extrabold tracking-tight text-slate-950 dark:text-white">1.2M+</h4>
            <p className="text-xs font-semibold text-slate-600 dark:text-slate-400 mt-0.5">{t("auth.downloadsPerMonth")}</p>
          </div>
          <div className="h-8 w-px bg-slate-200 dark:bg-slate-800" />
          <div className="px-2">
            <h4 className="text-xl font-extrabold tracking-tight text-emerald-600 dark:text-emerald-400">99.9%</h4>
            <p className="text-xs font-semibold text-slate-600 dark:text-slate-400 mt-0.5">{t("auth.indexUptime")}</p>
          </div>
        </div>
      </div>

      {/* ── Right Authentication Panel ── */}
      <div className="lg:col-span-7 xl:col-span-7 flex flex-col justify-between p-6 sm:p-8 lg:px-10 lg:pt-8 lg:pb-7 bg-white dark:bg-[#111726] text-slate-900 dark:text-[#f8fafc] h-full overflow-hidden transition-colors duration-300">
        <div className="w-full max-w-md mx-auto flex flex-col h-full justify-between">
          {/* ── Zone 1: Pinned Fixed Top Area (Tabs, Heading & Subtitle) ── */}
          <div className="shrink-0">
            {/* Segmented Sign In / Register Toggle with fluid spring pill */}
            <div className="relative grid grid-cols-2 h-11 rounded-xl bg-slate-100 dark:bg-[#090d18] p-1 border border-slate-200 dark:border-slate-800/80 items-center">
              <button
                type="button"
                onClick={() => switchTab("signin")}
                className={`relative z-10 flex h-full items-center justify-center rounded-lg text-xs font-semibold transition-colors duration-150 cursor-pointer ${
                  activeTab === "signin"
                    ? "text-white"
                    : "text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-200"
                }`}
              >
                {activeTab === "signin" && (
                  <motion.div
                    layoutId="auth-tab-pill"
                    className="absolute inset-0 rounded-lg bg-indigo-600 shadow-sm"
                    transition={{ type: "spring", stiffness: 450, damping: 35 }}
                  />
                )}
                <span className="relative z-10">{t("auth.signInTab")}</span>
              </button>

              <button
                type="button"
                onClick={() => switchTab("register")}
                className={`relative z-10 flex h-full items-center justify-center rounded-lg text-xs font-semibold transition-colors duration-150 cursor-pointer ${
                  activeTab === "register"
                    ? "text-white"
                    : "text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-200"
                }`}
              >
                {activeTab === "register" && (
                  <motion.div
                    layoutId="auth-tab-pill"
                    className="absolute inset-0 rounded-lg bg-indigo-600 shadow-sm"
                    transition={{ type: "spring", stiffness: 450, damping: 35 }}
                  />
                )}
                <span className="relative z-10">{t("landing.register")}</span>
              </button>
            </div>

            {/* Pinned Heading & Subtitle slot with smooth text crossfade */}
            <div className="mt-4 sm:mt-5 text-center min-h-[48px] flex flex-col justify-center">
              <AnimatePresence mode="wait" initial={false}>
                {activeTab === "signin" ? (
                  <motion.div
                    key="signin-header"
                    variants={textFadeVariants}
                    initial="initial"
                    animate="animate"
                    exit="exit"
                  >
                    <h1 className="text-2xl font-bold tracking-tight text-slate-900 dark:text-white leading-tight">
                      {t("auth.welcomeBack")}
                    </h1>
                    <p className="text-xs text-slate-600 dark:text-slate-400 mt-1">
                      {t("auth.welcomeBackSub")}
                    </p>
                  </motion.div>
                ) : (
                  <motion.div
                    key="register-header"
                    variants={textFadeVariants}
                    initial="initial"
                    animate="animate"
                    exit="exit"
                  >
                    <h1 className="text-2xl font-bold tracking-tight text-slate-900 dark:text-white leading-tight">
                      {t("auth.createReaderTitle")}
                    </h1>
                    <p className="text-xs text-slate-600 dark:text-slate-400 mt-1">
                      {t("auth.createReaderSub")}
                    </p>
                  </motion.div>
                )}
              </AnimatePresence>
            </div>
          </div>

          {/* ── Zone 2: Animated Middle Form Content Area ── */}
          <div className="flex-1 flex flex-col min-h-0 overflow-hidden justify-start pt-1 pb-1">
            <AnimatePresence mode="wait" custom={direction} initial={false}>
              {activeTab === "signin" ? (
                <motion.div
                  key="signin-form-pane"
                  custom={direction}
                  variants={formVariants}
                  initial="initial"
                  animate="animate"
                  exit="exit"
                  className="flex-1 flex flex-col justify-start pt-2"
                >
                  <form onSubmit={handleSignIn} className="space-y-4" autoComplete="off">
                    {/* Hidden dummy credentials trap to intercept aggressive Chrome/Safari autofill */}
                    <div className="sr-only" aria-hidden="true" style={{ position: "absolute", opacity: 0, height: 0, width: 0, zIndex: -1 }}>
                      <input type="text" name="fake_user_trap" tabIndex={-1} autoComplete="off" />
                      <input type="password" name="fake_pwd_trap" tabIndex={-1} autoComplete="new-password" />
                    </div>

                    <div className="space-y-1.5">
                      <Label htmlFor="signin-email" className="text-xs font-semibold text-slate-700 dark:text-slate-200">
                        {t("auth.emailLabel")}
                      </Label>
                      <Input
                        id="signin-email"
                        name="libris_user_email"
                        type="email"
                        autoComplete="off"
                        placeholder="name@university.edu"
                        value={signInEmail}
                        onChange={(e) => setSignInEmail(e.target.value)}
                        className="h-11 rounded-xl text-sm bg-slate-50 dark:bg-[#090d18] border-slate-300 dark:border-slate-700/80 text-slate-900 dark:text-white placeholder:text-slate-400 dark:placeholder:text-slate-500 focus:border-indigo-500 focus:ring-1 focus:ring-indigo-500 px-3.5 transition-colors"
                        required
                      />
                    </div>

                    <div className="space-y-1.5">
                      <Label htmlFor="signin-password" className="text-xs font-semibold text-slate-700 dark:text-slate-200">
                        {t("auth.passwordLabel")}
                      </Label>
                      <div className="relative">
                        <Input
                          id="signin-password"
                          name="libris_user_pwd"
                          type={showSignInPassword ? "text" : "password"}
                          autoComplete="new-password"
                          placeholder="••••••••"
                          value={signInPassword}
                          onChange={(e) => setSignInPassword(e.target.value)}
                          className="h-11 rounded-xl text-sm bg-slate-50 dark:bg-[#090d18] border-slate-300 dark:border-slate-700/80 text-slate-900 dark:text-white placeholder:text-slate-400 dark:placeholder:text-slate-500 focus:border-indigo-500 focus:ring-1 focus:ring-indigo-500 pr-10 px-3.5 transition-colors"
                          required
                        />
                        <button
                          type="button"
                          onClick={() => setShowSignInPassword(!showSignInPassword)}
                          aria-label={showSignInPassword ? "Hide password" : "Show password"}
                          className="absolute right-1.5 top-1/2 -translate-y-1/2 flex h-8 w-8 items-center justify-center rounded-lg text-slate-400 hover:text-slate-700 dark:hover:text-white transition-colors cursor-pointer"
                        >
                          {showSignInPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                        </button>
                      </div>
                    </div>

                    {/* Remember me + Forgot password */}
                    <div className="flex items-center justify-between pt-0.5">
                      <label htmlFor="remember" className="flex items-center gap-2.5 cursor-pointer group select-none py-1">
                        <Checkbox
                          id="remember"
                          name="remember"
                          className="h-[18px] w-[18px] rounded-[6px] data-[state=unchecked]:border-slate-300 dark:data-[state=unchecked]:border-slate-700/90 data-[state=unchecked]:bg-slate-50 dark:data-[state=unchecked]:bg-[#090d18] data-[state=unchecked]:hover:border-indigo-500/70 data-[state=checked]:border-indigo-500 data-[state=checked]:bg-indigo-600 data-[state=checked]:text-white focus-visible:ring-indigo-500/40"
                        />
                        <span className="text-xs font-medium text-slate-600 group-hover:text-slate-900 dark:text-slate-400 dark:group-hover:text-slate-200 transition-colors">
                          {t("auth.rememberMe")}
                        </span>
                      </label>
                      <Link
                        href="/reset-password"
                        className="text-xs font-medium text-indigo-600 hover:text-indigo-700 dark:text-indigo-400 dark:hover:text-indigo-300 hover:underline transition-colors"
                      >
                        {t("auth.forgotPassword")}
                      </Link>
                    </div>

                    <div className="pt-2.5">
                      <Button
                        type="submit"
                        disabled={signInLoading}
                        className="w-full h-11 text-sm font-semibold rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white shadow-md shadow-indigo-600/30 transition-all cursor-pointer"
                      >
                        {signInLoading ? <Loader2 className="h-4 w-4 animate-spin" /> : t("nav.signIn")}
                      </Button>
                    </div>
                  </form>
                </motion.div>
              ) : (
                <motion.div
                  key="register-form-pane"
                  custom={direction}
                  variants={formVariants}
                  initial="initial"
                  animate="animate"
                  exit="exit"
                  className="flex-1 flex flex-col justify-start pt-1"
                >
                  <form onSubmit={handleRegister} className="space-y-3.5" autoComplete="off">
                    {/* Hidden dummy credentials trap to intercept aggressive Chrome/Safari autofill */}
                    <div className="sr-only" aria-hidden="true" style={{ position: "absolute", opacity: 0, height: 0, width: 0, zIndex: -1 }}>
                      <input type="text" name="fake_reg_user_trap" tabIndex={-1} autoComplete="off" />
                      <input type="password" name="fake_reg_pwd_trap" tabIndex={-1} autoComplete="new-password" />
                    </div>

                    <div className="space-y-1">
                      <Label htmlFor="reg-fullName" className="text-xs font-semibold text-slate-700 dark:text-slate-200">
                        {t("auth.fullNameLabel")}
                      </Label>
                      <Input
                        id="reg-fullName"
                        name="libris_reg_fullname"
                        autoComplete="off"
                        placeholder="Your full name"
                        value={registerFullName}
                        onChange={(e) => setRegisterFullName(e.target.value)}
                        className="h-11 rounded-xl text-sm bg-slate-50 dark:bg-[#090d18] border-slate-300 dark:border-slate-700/80 text-slate-900 dark:text-white placeholder:text-slate-400 dark:placeholder:text-slate-500 focus:border-indigo-500 focus:ring-1 focus:ring-indigo-500 px-3.5 transition-colors"
                        required
                      />
                    </div>

                    <div className="space-y-1">
                      <Label htmlFor="reg-email" className="text-xs font-semibold text-slate-700 dark:text-slate-200">
                        {t("auth.emailLabel")}
                      </Label>
                      <Input
                        id="reg-email"
                        name="libris_reg_email"
                        type="email"
                        autoComplete="off"
                        placeholder="name@university.edu"
                        value={registerEmail}
                        onChange={(e) => setRegisterEmail(e.target.value)}
                        className="h-11 rounded-xl text-sm bg-slate-50 dark:bg-[#090d18] border-slate-300 dark:border-slate-700/80 text-slate-900 dark:text-white placeholder:text-slate-400 dark:placeholder:text-slate-500 focus:border-indigo-500 focus:ring-1 focus:ring-indigo-500 px-3.5 transition-colors"
                        required
                      />
                    </div>

                    {/* Password & Confirm Password side-by-side on sm+ to eliminate congestion while using full h-11 height */}
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      <div className="space-y-1">
                        <Label htmlFor="reg-password" className="text-xs font-semibold text-slate-700 dark:text-slate-200">
                          {t("auth.passwordLabel")}
                        </Label>
                        <div className="relative">
                          <Input
                            id="reg-password"
                            name="libris_reg_pwd"
                            type={showRegisterPassword ? "text" : "password"}
                            autoComplete="new-password"
                            placeholder="At least 6 characters"
                            value={registerPassword}
                            onChange={(e) => setRegisterPassword(e.target.value)}
                            className="h-11 rounded-xl text-sm bg-slate-50 dark:bg-[#090d18] border-slate-300 dark:border-slate-700/80 text-slate-900 dark:text-white placeholder:text-slate-400 dark:placeholder:text-slate-500 focus:border-indigo-500 focus:ring-1 focus:ring-indigo-500 pr-10 px-3.5 transition-colors"
                            required
                          />
                          <button
                            type="button"
                            onClick={() => setShowRegisterPassword(!showRegisterPassword)}
                            aria-label={showRegisterPassword ? "Hide password" : "Show password"}
                            className="absolute right-1.5 top-1/2 -translate-y-1/2 flex h-8 w-8 items-center justify-center rounded-lg text-slate-400 hover:text-slate-700 dark:hover:text-white transition-colors cursor-pointer"
                          >
                            {showRegisterPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                          </button>
                        </div>
                      </div>

                      <div className="space-y-1">
                        <Label htmlFor="reg-confirmPassword" className="text-xs font-semibold text-slate-700 dark:text-slate-200">
                          {t("auth.confirmPasswordLabel")}
                        </Label>
                        <div className="relative">
                          <Input
                            id="reg-confirmPassword"
                            name="libris_reg_confirm_pwd"
                            type={showRegisterConfirmPassword ? "text" : "password"}
                            autoComplete="new-password"
                            placeholder="Repeat password"
                            value={registerConfirmPassword}
                            onChange={(e) => setRegisterConfirmPassword(e.target.value)}
                            className="h-11 rounded-xl text-sm bg-slate-50 dark:bg-[#090d18] border-slate-300 dark:border-slate-700/80 text-slate-900 dark:text-white placeholder:text-slate-400 dark:placeholder:text-slate-500 focus:border-indigo-500 focus:ring-1 focus:ring-indigo-500 pr-10 px-3.5 transition-colors"
                            required
                          />
                          <button
                            type="button"
                            onClick={() => setShowRegisterConfirmPassword(!showRegisterConfirmPassword)}
                            aria-label={showRegisterConfirmPassword ? "Hide confirm password" : "Show confirm password"}
                            className="absolute right-1.5 top-1/2 -translate-y-1/2 flex h-8 w-8 items-center justify-center rounded-lg text-slate-400 hover:text-slate-700 dark:hover:text-white transition-colors cursor-pointer"
                          >
                            {showRegisterConfirmPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                          </button>
                        </div>
                      </div>
                    </div>

                    <div className="pt-2">
                      <Button
                        type="submit"
                        disabled={registerLoading}
                        className="w-full h-11 text-sm font-semibold rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white shadow-md shadow-indigo-600/30 transition-all cursor-pointer"
                      >
                        {registerLoading ? <Loader2 className="h-4 w-4 animate-spin" /> : t("auth.createReaderTitle")}
                      </Button>
                    </div>
                  </form>
                </motion.div>
              )}
            </AnimatePresence>
          </div>

          {/* ── Zone 3: Pinned Fixed Bottom Area (Divider, Google SSO, Switch Link) ── */}
          <div className="shrink-0 pt-4 sm:pt-5 space-y-3.5 sm:space-y-4">
            {/* Pinned Divider */}
            <div className="relative flex items-center justify-center py-1.5">
              <div className="absolute inset-0 flex items-center" aria-hidden="true">
                <div className="w-full border-t border-slate-200 dark:border-slate-700/60" />
              </div>
              <div className="relative flex justify-center text-[10px] uppercase tracking-wider font-semibold">
                <span className="bg-white dark:bg-[#111726] px-3 text-slate-500 dark:text-slate-400 transition-colors">
                  {t("auth.orContinueEmail")}
                </span>
              </div>
            </div>

            {/* Pinned Google SSO button */}
            <button
              type="button"
              disabled={isGoogleLoading || signInLoading || registerLoading}
              className="w-full h-11 flex items-center justify-center gap-3 text-sm font-semibold text-slate-800 dark:text-white bg-slate-100 hover:bg-slate-200 dark:bg-[#182032] dark:hover:bg-[#202b42] disabled:opacity-60 disabled:cursor-not-allowed rounded-xl border border-slate-300 dark:border-slate-700/70 transition-colors shadow-sm cursor-pointer"
              onClick={handleGoogleSignIn}
            >
              {isGoogleLoading ? (
                <Loader2 className="h-4 w-4 shrink-0 animate-spin text-indigo-600 dark:text-indigo-400" />
              ) : (
                <svg className="h-4 w-4 shrink-0" viewBox="0 0 24 24">
                  <path d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z" fill="#4285F4" />
                  <path d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z" fill="#34A853" />
                  <path d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.06H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.94l2.85-2.22.81-.63z" fill="#FBBC05" />
                  <path d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.06l3.66 2.84c.87-2.6 3.3-4.52 6.16-4.52z" fill="#EA4335" />
                </svg>
              )}
              <span>
                {isGoogleLoading
                  ? t("auth.connectingGoogle")
                  : activeTab === "register"
                  ? t("auth.signUpWithGoogle")
                  : t("auth.continueWithGoogle")}
              </span>
            </button>

            {/* Pinned Switch Link */}
            <div className="text-center text-xs text-slate-600 dark:text-slate-400 pt-0.5">
              <AnimatePresence mode="wait" initial={false}>
                {activeTab === "signin" ? (
                  <motion.span
                    key="to-register"
                    initial={{ opacity: 0 }}
                    animate={{ opacity: 1 }}
                    exit={{ opacity: 0 }}
                    transition={{ duration: 0.15 }}
                  >
                    {t("auth.noAccount")}{" "}
                    <button
                      type="button"
                      onClick={() => switchTab("register")}
                      className="font-bold text-indigo-600 hover:text-indigo-700 dark:text-indigo-400 dark:hover:text-indigo-300 hover:underline cursor-pointer"
                    >
                      {t("landing.register")}
                    </button>
                  </motion.span>
                ) : (
                  <motion.span
                    key="to-signin"
                    initial={{ opacity: 0 }}
                    animate={{ opacity: 1 }}
                    exit={{ opacity: 0 }}
                    transition={{ duration: 0.15 }}
                  >
                    {t("auth.haveAccount")}{" "}
                    <button
                      type="button"
                      onClick={() => switchTab("signin")}
                      className="font-bold text-indigo-600 hover:text-indigo-700 dark:text-indigo-400 dark:hover:text-indigo-300 hover:underline cursor-pointer"
                    >
                      {t("nav.signIn")}
                    </button>
                  </motion.span>
                )}
              </AnimatePresence>
            </div>
          </div>
        </div>
      </div>

      {/* Google OAuth Setup Help Modal */}
      <Dialog open={showGoogleSetupHelp} onOpenChange={setShowGoogleSetupHelp}>
        <DialogContent className="max-w-xl border-border/80 bg-background/95 backdrop-blur-xl">
          <DialogHeader>
            <div className="flex items-center gap-2.5">
              <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-amber-500/10 text-amber-500 border border-amber-500/20">
                <HelpCircle className="h-5 w-5" />
              </div>
              <div>
                <DialogTitle className="text-base font-semibold">
                  Google Authentication Configuration
                </DialogTitle>
                <DialogDescription className="text-xs text-muted-foreground">
                  Google OAuth provider configuration guide for Supabase authentication.
                </DialogDescription>
              </div>
            </div>
          </DialogHeader>

          <div className="space-y-3.5 text-xs text-muted-foreground pt-1">
            {/* Live Error Telemetry Banner */}
            <div className="rounded-xl border border-amber-500/30 bg-amber-500/10 p-3 flex items-start gap-2.5">
              <AlertTriangle className="h-4 w-4 text-amber-500 shrink-0 mt-0.5" />
              <div className="text-xs space-y-1">
                <p className="font-semibold text-amber-600 dark:text-amber-400">
                  Supabase Status: Provider &quot;google&quot; is not enabled
                </p>
                <p className="text-slate-600 dark:text-slate-300 leading-relaxed text-[11px]">
                  Google OAuth credentials have not been enabled in your Supabase Authentication provider settings. You can sign in with email and password or enable Google OAuth below.
                </p>
              </div>
            </div>

            {/* Step 1 */}
            <div className="rounded-xl border border-border/70 bg-muted/40 p-3 space-y-2">
              <p className="font-semibold text-foreground text-xs flex items-center gap-1.5">
                <span>Step 1: Google Cloud Console Credentials</span>
                <a
                  href="https://console.cloud.google.com/apis/credentials"
                  target="_blank"
                  rel="noreferrer"
                  className="inline-flex items-center text-indigo-500 hover:underline gap-0.5 ml-auto text-[11px]"
                >
                  Open Console <ExternalLink className="h-3 w-3" />
                </a>
              </p>
              <p className="text-[11px]">Create an OAuth 2.0 Client ID (Web Application) and add this Authorized Redirect URI:</p>
              <div className="flex items-center gap-2 bg-background/80 rounded-lg p-2 border border-border/60">
                <code className="text-[11px] font-mono text-foreground flex-1 break-all select-all">
                  https://puqhgzyzvheicbwngjfx.supabase.co/auth/v1/callback
                </code>
                <Button
                  size="sm"
                  variant="outline"
                  className="h-7 px-2 shrink-0 text-xs cursor-pointer"
                  onClick={() => {
                    if (typeof navigator !== "undefined") {
                      navigator.clipboard.writeText("https://puqhgzyzvheicbwngjfx.supabase.co/auth/v1/callback");
                      setCopiedRedirectUri(true);
                      toast.success("Redirect URI copied to clipboard");
                      setTimeout(() => setCopiedRedirectUri(false), 2000);
                    }
                  }}
                >
                  {copiedRedirectUri ? (
                    <Check className="h-3.5 w-3.5 text-emerald-500" />
                  ) : (
                    <Copy className="h-3.5 w-3.5" />
                  )}
                </Button>
              </div>
            </div>

            {/* Step 2 */}
            <div className="rounded-xl border border-border/70 bg-muted/40 p-3 space-y-2">
              <p className="font-semibold text-foreground text-xs flex items-center gap-1.5">
                <span>Step 2: Supabase Project Providers</span>
                <a
                  href="https://supabase.com/dashboard/project/puqhgzyzvheicbwngjfx/auth/providers"
                  target="_blank"
                  rel="noreferrer"
                  className="inline-flex items-center text-indigo-500 hover:underline gap-0.5 ml-auto text-[11px]"
                >
                  Open Providers <ExternalLink className="h-3 w-3" />
                </a>
              </p>
              <ol className="list-decimal list-inside space-y-1 text-[11px]">
                <li>Go to <strong>Authentication &rarr; Providers &rarr; Google</strong></li>
                <li>Toggle on <strong>Enable Google provider</strong></li>
                <li>Paste your <strong>Client ID</strong> and <strong>Client Secret</strong></li>
                <li>Click <strong>Save</strong></li>
              </ol>
            </div>

            {/* Footer Actions */}
            <div className="flex items-center justify-between pt-1">
              <Button
                type="button"
                variant="outline"
                size="sm"
                disabled={isCheckingProvider}
                onClick={handleRecheckProvider}
                className="h-8 text-xs gap-1.5 cursor-pointer"
              >
                <RefreshCw className={`h-3.5 w-3.5 ${isCheckingProvider ? "animate-spin" : ""}`} />
                <span>{isCheckingProvider ? "Testing Connection..." : "Re-test Supabase Connection"}</span>
              </Button>
              <Button
                type="button"
                variant="ghost"
                size="sm"
                onClick={() => setShowGoogleSetupHelp(false)}
                className="h-8 text-xs cursor-pointer"
              >
                Close
              </Button>
            </div>
          </div>
        </DialogContent>
      </Dialog>
    </div>
  );
}

export default function AuthFormPanel({ defaultTab = "signin" }: AuthFormPanelProps) {
  return (
    <Suspense
      fallback={
        <PrecisionCenteredLoader
          label="Loading authentication portal..."
          className="min-h-[420px]"
        />
      }
    >
      <AuthFormPanelInner defaultTab={defaultTab} />
    </Suspense>
  );
}
