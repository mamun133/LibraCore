"use client";

import { useState, useEffect, useRef } from "react";
import Image from "next/image";
import {
  GraduationCap,
  Building2,
  BookOpen,
  Camera,
  Upload,
  Check,
  X,
  Plus,
  Lock,
  Download,
  ShieldCheck,
  Loader2,
  HardDrive,
  FileText,
  AlertCircle,
  Layers,
  Award,
  Eye,
  ExternalLink,
} from "lucide-react";
import { toast } from "sonner";
import { useAuth } from "@/hooks/use-auth";
import { useLanguage } from "@/lib/i18n";
import { checkUserHasPassword, userHasPassword } from "@/lib/auth-password";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Badge } from "@/components/ui/badge";
import { PasswordInput } from "@/components/ui/password-input";
import { UserAvatar } from "@/components/shared/user-avatar";
import {
  DropdownMenu,
  DropdownMenuTrigger,
  DropdownMenuContent,
  DropdownMenuItem,
} from "@/components/ui/dropdown-menu";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
} from "@/components/ui/dialog";
import { cn } from "@/lib/utils";
import type { Profile } from "@/integrations/supabase/types";

const SUGGESTED_RESEARCH_TAGS = [
  "Computer Science",
  "Literature",
  "History",
  "Mathematics",
  "Science",
  "Engineering",
  "Philosophy",
  "Economics",
  "Medicine",
];

const ACADEMIC_TITLE_SUGGESTIONS = [
  "Doctoral Research Fellow",
  "PhD Candidate in Computer Science",
  "Postdoctoral Research Associate",
  "Assistant Professor",
  "Associate Professor of Informatics",
  "Principal Research Scientist",
  "Chief Librarian & Archival Director",
];

export function ProfileSettings() {
  const { user, profile, role, updateProfile } = useAuth();
  const { t } = useLanguage();
  const fileInputRef = useRef<HTMLInputElement>(null);

  // Form State
  const [fullName, setFullName] = useState("");
  const [academicTitle, setAcademicTitle] = useState("");
  const [institution, setInstitution] = useState("");
  const [department, setDepartment] = useState("");
  const [phone, setPhone] = useState("");
  const [bio, setBio] = useState("");
  const [avatarUrl, setAvatarUrl] = useState("");
  const [researchInterests, setResearchInterests] = useState<string[]>([]);
  const [newTagInput, setNewTagInput] = useState("");

  // Password Update State
  const [currentPassword, setCurrentPassword] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [isChangingPassword, setIsChangingPassword] = useState(false);
  const [resolvedHasPassword, setResolvedHasPassword] = useState<boolean | null>(null);

  // Authoritative check against auth.users.encrypted_password via RPC
  useEffect(() => {
    if (!user) {
      setResolvedHasPassword(null);
      return;
    }
    let cancelled = false;
    checkUserHasPassword(supabase, user).then((result) => {
      if (!cancelled) {
        setResolvedHasPassword(result);
      }
    });
    return () => {
      cancelled = true;
    };
  }, [user]);

  const hasPassword = resolvedHasPassword ?? userHasPassword(user);

  // Loading & UI States
  const [isSaving, setIsSaving] = useState(false);
  const [isUploadingAvatar, setIsUploadingAvatar] = useState(false);
  const [isViewPhotoOpen, setIsViewPhotoOpen] = useState(false);

  const normalizeAvatarUrl = (url?: string | null) =>
    url && !url.includes("images.unsplash.com") ? url : "";

  // Initialize from active profile
  useEffect(() => {
    if (profile) {
      setFullName(profile.full_name || profile.name || "");
      setAcademicTitle(profile.academic_title || "");
      setInstitution(profile.institution || "");
      setDepartment(profile.department || "");
      setPhone(profile.phone || "");
      setBio(profile.bio || "");
      setAvatarUrl(normalizeAvatarUrl(profile.avatar_url));
      setResearchInterests(profile.research_interests || []);
    }
  }, [profile]);

  // Check for unsaved changes
  const hasUnsavedChanges = (() => {
    if (!profile) return false;
    return (
      fullName !== (profile.full_name || profile.name || "") ||
      academicTitle !== (profile.academic_title || "") ||
      institution !== (profile.institution || "") ||
      department !== (profile.department || "") ||
      phone !== (profile.phone || "") ||
      bio !== (profile.bio || "") ||
      avatarUrl !== normalizeAvatarUrl(profile.avatar_url) ||
      JSON.stringify(researchInterests) !==
        JSON.stringify(profile.research_interests || [])
    );
  })();

  // Handle Avatar File Upload to Supabase Storage `avatars` bucket with local fallback
  const handleAvatarFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file || !user) return;

    const allowedTypes = ["image/png", "image/jpeg", "image/webp", "image/gif"];
    if (!allowedTypes.includes(file.type)) {
      toast.error("Please upload a valid PNG, JPEG, WebP, or GIF image.");
      return;
    }

    // Check file size (max 5MB)
    if (file.size > 5 * 1024 * 1024) {
      toast.error("Avatar image must be smaller than 5MB.");
      return;
    }

    setIsUploadingAvatar(true);

    try {
      const fileExt = file.name.split(".").pop() || "png";
      const filePath = `${user.id}/${Date.now()}.${fileExt}`;

      let finalUrl = "";

      const { data, error } = await supabase.storage
        .from("avatars")
        .upload(filePath, file, { upsert: true });

      if (!error && data) {
        const { data: pubData } = supabase.storage
          .from("avatars")
          .getPublicUrl(filePath);

        if (pubData?.publicUrl) {
          finalUrl = pubData.publicUrl;
        }
      }

      // If Supabase Storage bucket is not available or restricts public read, fallback to high-quality Data URL
      if (!finalUrl) {
        finalUrl = await new Promise<string>((resolve, reject) => {
          const reader = new FileReader();
          reader.onload = () => resolve(reader.result as string);
          reader.onerror = reject;
          reader.readAsDataURL(file);
        });
      }

      setAvatarUrl(finalUrl);

      // Persist directly to profile so user never loses it
      const result = await updateProfile({
        avatar_url: finalUrl,
        updated_at: new Date().toISOString(),
      });

      if (result.error) {
        console.warn("Auto-save profile avatar warning:", result.error);
      }

      toast.success("Profile photo uploaded successfully!");
    } catch (err: unknown) {
      console.error("Avatar upload error:", err);
      const errorMsg = err instanceof Error ? err.message : String(err);
      toast.error(errorMsg || "Failed to upload profile photo.");
    } finally {
      setIsUploadingAvatar(false);
      if (fileInputRef.current) {
        fileInputRef.current.value = "";
      }
    }
  };

  // Add Research Tag
  const handleAddTag = (tagToAdd?: string) => {
    const tag = (tagToAdd || newTagInput).trim();
    if (!tag) return;
    if (researchInterests.some((t) => t.toLowerCase() === tag.toLowerCase())) {
      toast.info(`"${tag}" is already in your research topics.`);
      setNewTagInput("");
      return;
    }
    setResearchInterests((prev) => [...prev, tag]);
    setNewTagInput("");
  };

  // Remove Research Tag
  const handleRemoveTag = (tagToRemove: string) => {
    setResearchInterests((prev) => prev.filter((t) => t !== tagToRemove));
  };

  // Save Profile Changes
  const handleSaveProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user) return;

    if (!fullName.trim()) {
      toast.error("Full Name cannot be empty.");
      return;
    }

    setIsSaving(true);
    try {
      const updates: Partial<Profile> = {
        name: fullName.trim(),
        full_name: fullName.trim(),
        academic_title: academicTitle.trim(),
        institution: institution.trim(),
        department: department.trim(),
        phone: phone.trim() || null,
        bio: bio.trim() || null,
        avatar_url: avatarUrl.trim() || null,
        research_interests: researchInterests,
        updated_at: new Date().toISOString(),
      };

      const result = await updateProfile(updates);

      if (result.error) {
        throw result.error;
      }

      toast.success("✨ Scholar profile & research credentials updated successfully!");
    } catch (err: unknown) {
      console.error("Save profile error:", err);
      const errorMsg = err instanceof Error ? err.message : String(err);
      toast.error(errorMsg || "Failed to save profile changes. Please try again.");
    } finally {
      setIsSaving(false);
    }
  };

  // Reset Changes
  const handleReset = () => {
    if (!profile) return;
    setFullName(profile.full_name || profile.name || "");
    setAcademicTitle(profile.academic_title || "");
    setInstitution(profile.institution || "");
    setDepartment(profile.department || "");
    setPhone(profile.phone || "");
    setBio(profile.bio || "");
    setAvatarUrl(normalizeAvatarUrl(profile.avatar_url));
    setResearchInterests(profile.research_interests || []);
    toast.info("Changes reverted to saved profile state.");
  };

  // Password Set / Update
  const handlePasswordChange = async (e: React.FormEvent) => {
    e.preventDefault();

    if (hasPassword && !currentPassword) {
      toast.error(t("profile.currentPasswordRequired"));
      return;
    }
    if (!newPassword || newPassword.length < 8) {
      toast.error(t("profile.passwordMinLengthError"));
      return;
    }
    if (hasPassword && newPassword === currentPassword) {
      toast.error(t("profile.samePasswordError"));
      return;
    }
    if (newPassword !== confirmPassword) {
      toast.error(t("profile.passwordMismatchError"));
      return;
    }

    setIsChangingPassword(true);
    try {
      // If user already has a password, verify their current password first
      if (hasPassword) {
        if (!user?.email) {
          throw new Error("Account email not found.");
        }
        const { error: verifyError } = await supabase.auth.signInWithPassword({
          email: user.email,
          password: currentPassword,
        });
        if (verifyError) {
          toast.error(t("profile.currentPasswordIncorrect"));
          return;
        }
      }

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

      if (!hasPassword) {
        setResolvedHasPassword(true);
        toast.success(t("profile.passwordSetSuccess"));
      } else {
        toast.success(t("profile.passwordUpdatedSuccess"));
      }

      setCurrentPassword("");
      setNewPassword("");
      setConfirmPassword("");
    } catch (err: unknown) {
      console.error("Password change error:", err);
      const errorMsg = err instanceof Error ? err.message : String(err);
      if (errorMsg.toLowerCase().includes("different from the old password")) {
        setResolvedHasPassword(true);
        toast.error(t("profile.samePasswordError"));
      } else {
        toast.error(errorMsg || "Could not update password. Please check your credentials.");
      }
    } finally {
      setIsChangingPassword(false);
    }
  };

  // Export Research Dossier (JSON / Markdown)
  const handleExportDossier = (format: "json" | "markdown") => {
    const dossierData = {
      scholar: {
        name: fullName || "Scholar",
        email: user?.email,
        academicTitle,
        institution,
        department,
        phone,
        bio,
        role: role || "user",
        researchInterests,
        status: "Active & Verified Academic Standing",
        exportedAt: new Date().toISOString(),
      },
      repositoryMetrics: {
        accessTier: `${role === "admin" ? "Administrator" : "Library Member"}`,
      },
    };

    let fileContent = "";
    let mimeType = "";
    let fileExtension = "";

    if (format === "json") {
      fileContent = JSON.stringify(dossierData, null, 2);
      mimeType = "application/json";
      fileExtension = "json";
    } else {
      fileContent = `# 🏛️ LibraCore Scholar Research Dossier

**Name:** ${dossierData.scholar.name}  
**Academic Title:** ${dossierData.scholar.academicTitle}  
**Institutional Affiliation:** ${dossierData.scholar.institution}  
**Department:** ${dossierData.scholar.department}  
**Institutional Email:** ${dossierData.scholar.email || "N/A"}  
**Office Extension:** ${dossierData.scholar.phone || "N/A"}  
**Access Tier:** ${dossierData.repositoryMetrics.accessTier}  
**Audit Timestamp:** ${new Date().toLocaleDateString("en-US", { month: "long", day: "numeric", year: "numeric" })}  

---

## 🔬 Scholarly Focus & Abstract
${dossierData.scholar.bio || "No academic abstract registered."}

## 🏷️ Research Interests & Subject Disciplines
${dossierData.scholar.researchInterests.map((t) => `- **${t}**`).join("\n")}

---
*Generated by LibraCore Digital Knowledge Repository & AI Librarian.*
`;
      mimeType = "text/markdown";
      fileExtension = "md";
    }

    const blob = new Blob([fileContent], { type: mimeType });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = `scholar_dossier_${(fullName || "scholar").toLowerCase().replace(/\s+/g, "_")}.${fileExtension}`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);

    toast.success(`Scholar dossier exported as .${fileExtension.toUpperCase()} successfully!`);
  };

  return (
    <div className="space-y-6">
      {/* 1. Scholar Identity Header Card */}
      <div className="relative overflow-hidden rounded-2xl border border-border/80 bg-card p-6 shadow-2xs">
        {/* Subtle decorative background gradient */}
        <div className="absolute right-0 top-0 -mt-12 -mr-12 h-64 w-64 rounded-full bg-primary/5 blur-3xl pointer-events-none" />

        <div className="flex flex-col sm:flex-row items-start sm:items-center gap-5">
          {/* Avatar with Dropdown Options Trigger */}
          <div className="relative shrink-0">
            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <button
                  type="button"
                  disabled={isUploadingAvatar}
                  className="group relative rounded-full focus:outline-none focus-visible:ring-2 focus-visible:ring-primary cursor-pointer select-none transition-transform hover:scale-[1.03] active:scale-[0.98]"
                  title={t("profile.photoOptions")}
                  aria-label={t("profile.photoOptions")}
                >
                  <UserAvatar
                    name={fullName || "Scholar"}
                    path={avatarUrl}
                    previewable={false}
                    className="h-20 w-20 sm:h-24 sm:w-24 border-2 border-border/80 shadow-md ring-2 ring-primary/20"
                  />

                  {/* Circular loader inside the avatar circle when uploading */}
                  {isUploadingAvatar && (
                    <div className="absolute inset-0 z-20 flex flex-col items-center justify-center rounded-full bg-black/70 backdrop-blur-[2px] transition-opacity animate-in fade-in-50 duration-150">
                      <svg className="h-8 w-8 sm:h-10 sm:w-10 animate-spin text-white" viewBox="0 0 24 24" fill="none">
                        <circle
                          className="opacity-25"
                          cx="12"
                          cy="12"
                          r="10"
                          stroke="currentColor"
                          strokeWidth="3"
                        />
                        <path
                          className="opacity-95"
                          fill="currentColor"
                          d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z"
                        />
                      </svg>
                      <span className="text-[8px] sm:text-[9px] font-semibold tracking-wide text-white/95 mt-1 uppercase">
                        {t("profile.uploading")}
                      </span>
                    </div>
                  )}

                  {/* Camera overlay & badge indicator when not uploading */}
                  {!isUploadingAvatar && (
                    <>
                      <span className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center rounded-full bg-black/40 text-white opacity-0 transition-opacity group-hover:opacity-100 backdrop-blur-[1px]">
                        <Camera className="h-5 w-5 drop-shadow-sm" />
                        <span className="text-[9px] font-medium mt-0.5">{t("profile.options")}</span>
                      </span>
                      <span className="absolute bottom-0 right-0 flex h-6 w-6 sm:h-7 sm:w-7 items-center justify-center rounded-full bg-primary text-primary-foreground shadow-md ring-2 ring-card group-hover:scale-110 transition-transform">
                        <Camera className="h-3 w-3 sm:h-3.5 sm:w-3.5" />
                      </span>
                    </>
                  )}
                </button>
              </DropdownMenuTrigger>

              <DropdownMenuContent align="start" className="w-52 p-1.5 shadow-xl rounded-xl border border-border/80 bg-popover/95 backdrop-blur-xl">
                <DropdownMenuItem
                  onClick={() => setIsViewPhotoOpen(true)}
                  className="flex items-center gap-2.5 py-2 px-2.5 text-xs font-medium cursor-pointer rounded-lg hover:bg-accent focus:bg-accent"
                >
                  <Eye className="h-4 w-4 text-primary" />
                  <span>{t("profile.viewPhoto")}</span>
                </DropdownMenuItem>

                <DropdownMenuItem
                  onClick={() => fileInputRef.current?.click()}
                  className="flex items-center gap-2.5 py-2 px-2.5 text-xs font-medium cursor-pointer rounded-lg hover:bg-accent focus:bg-accent"
                >
                  <Upload className="h-4 w-4 text-primary" />
                  <span>{t("profile.uploadPhoto")}</span>
                </DropdownMenuItem>
              </DropdownMenuContent>
            </DropdownMenu>

            <input
              ref={fileInputRef}
              type="file"
              accept="image/png,image/jpeg,image/webp,image/gif"
              onChange={handleAvatarFileChange}
              className="hidden"
            />
          </div>

          {/* Scholar Identity Info */}
          <div className="space-y-1.5">
            <div className="flex flex-wrap items-center gap-2">
              <h2 className="text-xl sm:text-2xl font-semibold tracking-tight text-foreground/95">
                {(fullName || t("profile.roleMember")).replace(/\s*\((?:Admin|Reader)\)/gi, "").trim()}
              </h2>
              <span className="inline-flex items-center rounded-full bg-secondary border border-border/80 px-2.5 py-0.5 text-[11px] font-medium text-muted-foreground capitalize">
                {role === "admin" ? t("profile.roleAdmin") : t("profile.roleMember")}
              </span>
              <span className="inline-flex items-center gap-1 rounded-full bg-secondary border border-border/80 px-2.5 py-0.5 text-[10px] font-medium text-muted-foreground">
                <ShieldCheck className="h-3 w-3 text-primary" />
                {t("profile.verifiedFellow")}
              </span>
            </div>

            {academicTitle ? (
              <p className="text-xs sm:text-sm font-medium text-foreground/90 flex items-center gap-1.5">
                <GraduationCap className="h-4 w-4 shrink-0 text-primary" />
                <span>{academicTitle}</span>
              </p>
            ) : null}

            {department || institution ? (
              <p className="text-xs text-muted-foreground flex items-center gap-1.5">
                <Building2 className="h-3.5 w-3.5 shrink-0" />
                <span>{[department, institution].filter(Boolean).join(" • ")}</span>
              </p>
            ) : null}
          </div>
        </div>
      </div>

      {/* 2. Main Profile Form & Credentials */}
      <form onSubmit={handleSaveProfile} className="space-y-6">
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-5 sm:gap-6">
          {/* Card A: Affiliation & Contact Details */}
          <div className="rounded-2xl border border-border/80 bg-card p-4 sm:p-6 shadow-2xs space-y-4">
            <div className="flex items-center gap-2 border-b border-border/60 pb-3">
              <GraduationCap className="h-4 w-4 text-primary" />
              <h3 className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                {t("profile.personalDetails")}
              </h3>
            </div>

            <div className="space-y-3.5">
              <div className="space-y-1.5">
                <Label htmlFor="prof-name" className="text-xs font-semibold">
                  {t("profile.fullName")}
                </Label>
                <Input
                  id="prof-name"
                  value={fullName}
                  onChange={(e) => setFullName(e.target.value)}
                  placeholder={t("profile.fullNamePlaceholder")}
                  className="h-11 sm:h-10 rounded-xl text-sm sm:text-xs"
                  required
                />
              </div>

              <div className="space-y-1.5">
                <div className="flex items-center justify-between gap-2">
                  <Label htmlFor="prof-title" className="text-xs font-semibold">
                    {t("profile.titleRole")}
                  </Label>
                  <span className="text-[10px] text-muted-foreground">{t("profile.selectOrType")}</span>
                </div>
                <Input
                  id="prof-title"
                  value={academicTitle}
                  onChange={(e) => setAcademicTitle(e.target.value)}
                  placeholder={t("profile.titlePlaceholder")}
                  className="h-11 sm:h-10 rounded-xl text-sm sm:text-xs"
                />
                {/* Quick Title Chips */}
                <div className="flex flex-wrap gap-1.5 pt-1">
                  {ACADEMIC_TITLE_SUGGESTIONS.slice(0, 4).map((title, i) => (
                    <button
                      key={i}
                      type="button"
                      onClick={() => setAcademicTitle(title)}
                      className="text-[11px] font-medium rounded-lg px-2.5 py-1 bg-muted/60 hover:bg-muted text-muted-foreground hover:text-foreground transition-colors"
                    >
                      {title}
                    </button>
                  ))}
                </div>
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="prof-institution" className="text-xs font-semibold">
                  {t("profile.institution")}
                </Label>
                <Input
                  id="prof-institution"
                  value={institution}
                  onChange={(e) => setInstitution(e.target.value)}
                  placeholder={t("profile.institutionPlaceholder")}
                  className="h-11 sm:h-10 rounded-xl text-sm sm:text-xs"
                />
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="prof-department" className="text-xs font-semibold">
                  {t("profile.department")}
                </Label>
                <Input
                  id="prof-department"
                  value={department}
                  onChange={(e) => setDepartment(e.target.value)}
                  placeholder={t("profile.departmentPlaceholder")}
                  className="h-11 sm:h-10 rounded-xl text-sm sm:text-xs"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-1">
                <div className="space-y-1.5">
                  <Label htmlFor="prof-email" className="text-xs font-semibold">
                    {t("profile.emailAddress")}
                  </Label>
                  <Input
                    id="prof-email"
                    value={user?.email || ""}
                    disabled
                    className="h-11 sm:h-10 rounded-xl text-sm sm:text-xs bg-muted/50 cursor-not-allowed font-mono text-muted-foreground"
                  />
                </div>

                <div className="space-y-1.5">
                  <Label htmlFor="prof-phone" className="text-xs font-semibold">
                    {t("profile.phoneNumber")}
                  </Label>
                  <Input
                    id="prof-phone"
                    value={phone}
                    onChange={(e) => setPhone(e.target.value)}
                    placeholder={t("profile.phonePlaceholder")}
                    className="h-11 sm:h-10 rounded-xl text-sm sm:text-xs"
                  />
                </div>
              </div>
            </div>
          </div>

          {/* Card B: Bio & Topics */}
          <div className="rounded-2xl border border-border/80 bg-card p-4 sm:p-6 shadow-2xs space-y-4 flex flex-col justify-between">
            <div className="space-y-4">
              <div className="flex items-center gap-2 border-b border-border/60 pb-3">
                <BookOpen className="h-4 w-4 text-primary" />
                <h3 className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                  {t("profile.bioInterests")}
                </h3>
              </div>

              <div className="space-y-1.5">
                <div className="flex items-center justify-between gap-2">
                  <Label htmlFor="prof-bio" className="text-xs font-semibold">
                    {t("profile.aboutBio")}
                  </Label>
                  <span className="text-[11px] text-muted-foreground font-mono tabular-nums">
                    {bio.length} / 500
                  </span>
                </div>
                <Textarea
                  id="prof-bio"
                  value={bio}
                  maxLength={500}
                  onChange={(e) => setBio(e.target.value)}
                  placeholder={t("profile.bioPlaceholder")}
                  className="min-h-[110px] rounded-xl text-sm sm:text-xs resize-none leading-relaxed"
                />
              </div>

              {/* Research Interests Tags */}
              <div className="space-y-2">
                <Label className="text-xs font-semibold">
                  {t("profile.interestsTopics")}
                </Label>

                {/* Current Tags */}
                <div className="flex flex-wrap gap-1.5 min-h-[40px] p-2.5 rounded-xl border border-border/70 bg-muted/20">
                  {researchInterests.length === 0 ? (
                    <span className="text-xs text-muted-foreground">
                      {t("profile.noTopics")}
                    </span>
                  ) : (
                    researchInterests.map((tag) => (
                      <Badge
                        key={tag}
                        variant="secondary"
                        className="text-xs font-medium gap-1 pl-2.5 pr-1.5 py-1 rounded-lg bg-primary/10 text-primary border border-primary/20 hover:bg-primary/15"
                      >
                        <span>{tag}</span>
                        <button
                          type="button"
                          onClick={() => handleRemoveTag(tag)}
                          className="h-4 w-4 rounded-full hover:bg-primary/20 flex items-center justify-center transition-colors"
                          aria-label={`Remove ${tag}`}
                        >
                          <X className="h-3 w-3" />
                        </button>
                      </Badge>
                    ))
                  )}
                </div>

                {/* Add Tag Input (Matched Control Geometry: h-11 sm:h-10 rounded-xl) */}
                <div className="flex items-center gap-2">
                  <Input
                    type="text"
                    value={newTagInput}
                    onChange={(e) => setNewTagInput(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === "Enter") {
                        e.preventDefault();
                        handleAddTag();
                      }
                    }}
                    placeholder={t("profile.addTopicPlaceholder")}
                    className="h-11 sm:h-10 rounded-xl text-sm sm:text-xs flex-1"
                  />
                  <Button
                    type="button"
                    variant="outline"
                    className="h-11 sm:h-10 rounded-xl text-xs px-3.5 gap-1 shrink-0 whitespace-nowrap"
                    onClick={() => handleAddTag()}
                  >
                    <Plus className="h-3.5 w-3.5" /> {t("profile.add")}
                  </Button>
                </div>

                {/* Suggested Topics */}
                <div className="pt-1 space-y-1.5">
                  <span className="text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">
                    {t("profile.suggestedTopics")}
                  </span>
                  <div className="flex flex-wrap gap-1.5">
                    {SUGGESTED_RESEARCH_TAGS.map((tag) => {
                      const isSelected = researchInterests.includes(tag);
                      return (
                        <button
                          key={tag}
                          type="button"
                          onClick={() => (isSelected ? handleRemoveTag(tag) : handleAddTag(tag))}
                          className={cn(
                            "text-[11px] rounded-lg px-2.5 py-1 font-medium transition-colors border",
                            isSelected
                              ? "bg-primary text-primary-foreground border-primary"
                              : "bg-muted/50 hover:bg-muted text-muted-foreground hover:text-foreground border-border/70"
                          )}
                        >
                          {isSelected ? `✓ ${tag}` : `+ ${tag}`}
                        </button>
                      );
                    })}
                  </div>
                </div>
              </div>
            </div>

            {/* Quota & Access Summary Box */}
            <div className="rounded-xl border border-border/70 bg-muted/30 p-3.5 text-xs space-y-2 mt-4">
              <div className="flex flex-wrap items-center justify-between gap-1.5 text-muted-foreground">
                <span className="flex items-center gap-1.5 font-medium">
                  <HardDrive className="h-3.5 w-3.5 text-primary shrink-0" /> {t("profile.libraryAccess")}
                </span>
                <span className="font-semibold text-foreground">{t("profile.standardMember")}</span>
              </div>
              <div className="flex flex-wrap items-center justify-between gap-1.5 text-muted-foreground">
                <span className="flex items-center gap-1.5 font-medium">
                  <ShieldCheck className={cn("h-3.5 w-3.5 shrink-0", profile?.is_suspended ? "text-destructive" : "text-emerald-500")} /> {t("profile.accountStatus")}
                </span>
                <span
                  className={cn(
                    "font-semibold",
                    profile?.is_suspended
                      ? "text-destructive"
                      : "text-emerald-600 dark:text-emerald-400"
                  )}
                >
                  {profile?.is_suspended ? t("admin.suspend") : t("profile.verifiedActive")}
                </span>
              </div>
            </div>
          </div>
        </div>

        {/* Sticky Unsaved Changes Bar (Discord / Slack pattern — only visible when edits exist) */}
        {(hasUnsavedChanges || isSaving) && (
          <div className="sticky bottom-4 z-30 flex flex-col sm:flex-row items-center justify-between gap-3 rounded-2xl border border-primary/30 bg-card/95 backdrop-blur-md px-4 py-3 shadow-lg ring-1 ring-black/5 dark:ring-white/10 animate-in fade-in slide-in-from-bottom-2 duration-150 ease-out">
            <div className="flex items-center gap-2 text-xs">
              <AlertCircle className="h-4 w-4 text-amber-500 shrink-0" />
              <span className="text-foreground font-medium">
                {t("profile.unsavedChanges")}
              </span>
            </div>

            <div className="flex items-center gap-2.5 w-full sm:w-auto justify-end">
              <Button
                type="button"
                variant="outline"
                disabled={isSaving}
                onClick={handleReset}
                className="h-11 sm:h-10 rounded-xl text-xs px-4 flex-1 sm:flex-none whitespace-nowrap"
              >
                {t("profile.discard")}
              </Button>

              <Button
                type="submit"
                disabled={isSaving}
                className="h-11 sm:h-10 rounded-xl bg-primary text-primary-foreground font-semibold text-xs gap-1.5 shadow-xs px-5 flex-1 sm:flex-none whitespace-nowrap"
              >
                {isSaving ? (
                  <>
                    <Loader2 className="h-4 w-4 animate-spin" /> {t("profile.saving")}
                  </>
                ) : (
                  <>
                    <Check className="h-4 w-4" /> {t("profile.saveChanges")}
                  </>
                )}
              </Button>
            </div>
          </div>
        )}
      </form>

      {/* 3. Account Security & Data Export Grid */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-5 sm:gap-6 pt-2">
        {/* Card C: Account Security & Password Set / Change */}
        <div className="rounded-2xl border border-border/80 bg-card p-4 sm:p-6 shadow-2xs space-y-4">
          <div className="flex items-center justify-between gap-2 border-b border-border/60 pb-3">
            <div className="flex items-center gap-2">
              <Lock className="h-4 w-4 text-primary" />
              <h3 className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                {hasPassword ? t("profile.securityPassword") : t("profile.setPasswordTitle")}
              </h3>
            </div>
            {!hasPassword && (
              <span className="inline-flex items-center rounded-full bg-secondary border border-border/80 px-2 py-0.5 text-[10px] font-medium text-muted-foreground">
                {t("auth.googleConnected")}
              </span>
            )}
          </div>

          <p className="text-xs text-muted-foreground leading-relaxed">
            {hasPassword ? t("profile.passwordDesc") : t("profile.setPasswordDesc")}
          </p>

          <form onSubmit={handlePasswordChange} className="space-y-3.5">
            {hasPassword && (
              <div className="space-y-1.5">
                <Label htmlFor="current-pw" className="text-xs font-semibold">
                  {t("profile.currentPassword")}
                </Label>
                <PasswordInput
                  id="current-pw"
                  autoComplete="current-password"
                  value={currentPassword}
                  onChange={(e) => setCurrentPassword(e.target.value)}
                  placeholder={t("profile.currentPasswordPlaceholder")}
                  className="h-11 sm:h-10 rounded-xl text-sm sm:text-xs"
                />
              </div>
            )}

            <div className="space-y-1.5">
              <Label htmlFor="new-pw" className="text-xs font-semibold">
                {t("profile.newPassword")}
              </Label>
              <PasswordInput
                id="new-pw"
                autoComplete="new-password"
                value={newPassword}
                onChange={(e) => setNewPassword(e.target.value)}
                placeholder={t("profile.newPasswordPlaceholder")}
                className="h-11 sm:h-10 rounded-xl text-sm sm:text-xs"
              />
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="confirm-pw" className="text-xs font-semibold">
                {t("profile.confirmPassword")}
              </Label>
              <PasswordInput
                id="confirm-pw"
                autoComplete="new-password"
                value={confirmPassword}
                onChange={(e) => setConfirmPassword(e.target.value)}
                placeholder={t("profile.confirmPasswordPlaceholder")}
                className="h-11 sm:h-10 rounded-xl text-sm sm:text-xs"
              />
            </div>

            <Button
              type="submit"
              variant={hasPassword ? "outline" : "default"}
              disabled={
                isChangingPassword ||
                !newPassword ||
                !confirmPassword ||
                (hasPassword && !currentPassword)
              }
              className="h-11 sm:h-10 rounded-xl text-xs gap-1.5 font-semibold w-full sm:w-auto px-4 whitespace-nowrap"
            >
              {isChangingPassword ? (
                <>
                  <Loader2 className="h-4 w-4 animate-spin" />{" "}
                  {hasPassword ? t("profile.updating") : t("profile.settingPassword")}
                </>
              ) : (
                <>
                  <Lock className="h-4 w-4" />{" "}
                  {hasPassword ? t("profile.updatePassword") : t("profile.setPasswordBtn")}
                </>
              )}
            </Button>
          </form>
        </div>

        {/* Card D: Data Export */}
        <div className="rounded-2xl border border-border/80 bg-card p-4 sm:p-6 shadow-2xs space-y-4 flex flex-col justify-between">
          <div className="space-y-4">
            <div className="flex items-center gap-2 border-b border-border/60 pb-3">
              <Download className="h-4 w-4 text-primary" />
              <h3 className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                {t("profile.dataExport")}
              </h3>
            </div>

            <p className="text-xs text-muted-foreground leading-relaxed">
              {t("profile.dataExportDesc")}
            </p>

            <div className="rounded-xl border border-border/70 bg-muted/20 p-3.5 space-y-2.5 text-xs">
              <div className="flex flex-wrap items-center justify-between gap-1.5 text-muted-foreground">
                <span className="flex items-center gap-1.5 font-medium">
                  <Award className="h-3.5 w-3.5 text-amber-500 shrink-0" /> {t("profile.accountId")}
                </span>
                <span className="font-mono text-foreground">{user?.id?.slice(0, 13)}...</span>
              </div>
              <div className="flex flex-wrap items-center justify-between gap-1.5 text-muted-foreground">
                <span className="flex items-center gap-1.5 font-medium">
                  <Layers className="h-3.5 w-3.5 text-indigo-500 shrink-0" /> {t("profile.savedTopics")}
                </span>
                <span className="font-semibold text-foreground tabular-nums">{researchInterests.length}</span>
              </div>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2.5 pt-4 border-t border-border/60">
            <Button
              type="button"
              variant="outline"
              onClick={() => handleExportDossier("markdown")}
              className="h-11 sm:h-10 rounded-xl text-xs gap-1.5 font-semibold flex-1 sm:flex-none px-4 shadow-2xs whitespace-nowrap"
            >
              <FileText className="h-4 w-4 text-primary" /> {t("profile.exportMarkdown")}
            </Button>

            <Button
              type="button"
              variant="outline"
              onClick={() => handleExportDossier("json")}
              className="h-11 sm:h-10 rounded-xl text-xs gap-1.5 font-semibold flex-1 sm:flex-none px-4 shadow-2xs whitespace-nowrap"
            >
              <Download className="h-4 w-4 text-emerald-500" /> {t("profile.exportJson")}
            </Button>
          </div>
        </div>
      </div>

      {/* Dialog for Viewing Profile Photo */}
      <Dialog open={isViewPhotoOpen} onOpenChange={setIsViewPhotoOpen}>
        <DialogContent className="w-[min(92vw,24rem)] sm:max-w-md p-6 text-center">
          <DialogHeader>
            <DialogTitle className="text-base font-semibold text-foreground truncate">
              {fullName || t("profile.roleMember")}
            </DialogTitle>
            <DialogDescription className="text-xs text-muted-foreground">
              {t("profile.photoPreview")}
            </DialogDescription>
          </DialogHeader>

          <div className="my-5 flex items-center justify-center">
            <div className="relative h-52 w-52 sm:h-60 sm:w-60 overflow-hidden rounded-full border-4 border-border/80 bg-muted shadow-2xl ring-4 ring-primary/20 flex items-center justify-center">
              {avatarUrl && !avatarUrl.includes("images.unsplash.com") ? (
                <Image
                  src={avatarUrl}
                  alt={fullName || "Profile"}
                  fill
                  unoptimized
                  className="object-cover"
                />
              ) : (
                <div className="flex flex-col items-center justify-center text-muted-foreground p-4">
                  <UserAvatar
                    name={fullName || "Scholar"}
                    path={null}
                    previewable={false}
                    className="h-28 w-28"
                  />
                  <span className="text-xs mt-3 text-muted-foreground font-medium">{t("profile.noCustomPhoto")}</span>
                </div>
              )}
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-center gap-2 pt-1">
            {avatarUrl && !avatarUrl.includes("images.unsplash.com") && (
              <Button type="button" variant="outline" size="sm" asChild>
                <a href={avatarUrl} target="_blank" rel="noopener noreferrer" className="gap-1.5 text-xs font-semibold">
                  <ExternalLink className="h-3.5 w-3.5" />
                  {t("profile.viewFullImage")}
                </a>
              </Button>
            )}
            <Button
              type="button"
              variant="default"
              size="sm"
              className="gap-1.5 text-xs font-semibold"
              onClick={() => {
                setIsViewPhotoOpen(false);
                fileInputRef.current?.click();
              }}
            >
              <Upload className="h-3.5 w-3.5" />
              {t("profile.uploadPhoto")}
            </Button>
            <Button
              type="button"
              variant="secondary"
              size="sm"
              className="text-xs font-medium"
              onClick={() => setIsViewPhotoOpen(false)}
            >
              {t("profile.close")}
            </Button>
          </div>
        </DialogContent>
      </Dialog>
    </div>
  );
}
