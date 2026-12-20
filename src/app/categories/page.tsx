"use client";

import { useState, useEffect } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  FolderOpen,
  Cpu,
  Shield,
  FileText,
  Headphones,
  BookOpen,
  ArrowRight,
  Search,
} from "lucide-react";
import { PageHeader } from "@/components/shared/page-header";
import { Card, CardHeader, CardTitle, CardDescription, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { PrecisionCenteredLoader } from "@/components/shared/precision-loader";
import { useAuth } from "@/hooks/use-auth";
import { useLanguage } from "@/lib/i18n";
import { supabase } from "@/integrations/supabase/client";
import type { Category } from "@/integrations/supabase/types";

interface CategoryWithCounts extends Category {
  book_count?: number;
}

const CATEGORY_ICONS: Record<string, any> = {
  Cpu,
  Shield,
  FileText,
  Headphones,
  BookOpen,
  FolderOpen,
};

export default function CategoriesPage() {
  const router = useRouter();
  const { user, profile, loading: authLoading } = useAuth();
  const { t } = useLanguage();
  const [categories, setCategories] = useState<CategoryWithCounts[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    if (!authLoading && !user) {
      router.replace("/login?redirectTo=/categories");
    }
  }, [user, authLoading, router]);

  useEffect(() => {
    if (!user) return;
    async function loadData() {
      try {
        const { data: catData, error: catError } = await supabase
          .from("categories")
          .select("*")
          .order("display_order", { ascending: true });

        const { data: booksData } = await supabase
          .from("books")
          .select("category_id")
          .eq("is_archived", false);

        if (!catError && catData) {
          const counts: Record<string, number> = {};
          if (booksData) {
            booksData.forEach((b: any) => {
              if (b.category_id) {
                counts[b.category_id] = (counts[b.category_id] || 0) + 1;
              }
            });
          }

          const mapped: CategoryWithCounts[] = (catData as any[]).map((c: any) => ({
            ...c,
            book_count: counts[c.id] || 0,
          }));
          setCategories(mapped);
        }
      } catch (err) {
        console.warn("Could not fetch categories from Supabase:", err);
      } finally {
        setLoading(false);
      }
    }

    loadData();
  }, [user]);

  if (authLoading || !user) {
    return <PrecisionCenteredLoader label="Verifying institutional category access..." />;
  }

  return (
    <div className="space-y-8 pb-12">
      <PageHeader
        title={t("categories.title")}
        subtitle={t("categories.subtitle")}
        action={
          <Button asChild variant="outline" size="sm" className="gap-2">
            <Link href="/">
              <Search className="h-4 w-4" /> {t("categories.searchAll")}
            </Link>
          </Button>
        }
      />

      {loading ? (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
          {Array.from({ length: 6 }).map((_, i) => (
            <div
              key={i}
              className="h-48 rounded-2xl border border-border/60 bg-muted/20 animate-pulse p-6 space-y-4"
            >
              <div className="h-10 w-10 rounded-xl bg-muted" />
              <div className="h-5 w-1/2 rounded bg-muted" />
              <div className="h-4 w-3/4 rounded bg-muted/60" />
            </div>
          ))}
        </div>
      ) : categories.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-border/80 p-12 text-center space-y-3">
          <FolderOpen className="h-10 w-10 text-muted-foreground mx-auto" />
          <h3 className="text-base font-bold text-foreground">{t("categories.emptyTitle")}</h3>
          <p className="text-xs text-muted-foreground max-w-md mx-auto">
            {profile?.role === "admin"
              ? t("categories.emptyAdmin")
              : t("categories.emptyMember")}
          </p>
          {profile?.role === "admin" && (
            <Button size="sm" asChild className="mt-2">
              <Link href="/admin?tab=categories">{t("categories.goToManager")}</Link>
            </Button>
          )}
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
          {categories.map((cat) => {
            const IconComp = CATEGORY_ICONS[cat.icon || "FolderOpen"] || FolderOpen;
            return (
              <Card
                key={cat.id}
                className="group relative h-full overflow-hidden transition-colors duration-150 hover:shadow-md hover:border-primary/40 flex flex-col"
              >
                <CardHeader className="flex-1 space-y-3 pb-4">
                  <div className="flex items-center justify-between">
                    <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-primary/10 text-primary transition-transform duration-300 group-hover:scale-105 group-hover:bg-primary group-hover:text-primary-foreground shadow-xs">
                      <IconComp className="h-6 w-6" />
                    </div>
                    <Badge variant="secondary" className="text-xs font-semibold tabular-nums">
                      {cat.book_count ?? 0} {cat.book_count === 1 ? t("categories.resource") : t("categories.resources")}
                    </Badge>
                  </div>
                  <div>
                    <CardTitle className="text-lg font-semibold tracking-tight text-foreground group-hover:text-primary transition-colors">
                      {cat.name}
                    </CardTitle>
                    {cat.description && (
                      <CardDescription className="text-xs text-muted-foreground mt-1.5 leading-relaxed line-clamp-3">
                        {cat.description}
                      </CardDescription>
                    )}
                  </div>
                </CardHeader>

                <CardContent className="mt-auto pt-0 pb-5">
                  <Button
                    asChild
                    variant="ghost"
                    size="sm"
                    className="w-full justify-between text-xs font-semibold text-primary hover:text-primary hover:bg-primary/5 p-2 rounded-lg"
                  >
                    <Link href={`/?category=${cat.id}`}>
                      <span>{t("categories.exploreShelves")}</span>
                      <ArrowRight className="h-4 w-4 transition-transform group-hover:translate-x-1" />
                    </Link>
                  </Button>
                </CardContent>
              </Card>
            );
          })}
        </div>
      )}
    </div>
  );
}
