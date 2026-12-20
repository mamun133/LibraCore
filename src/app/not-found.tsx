"use client";

import Link from "next/link";
import { BookOpen, Compass, Home } from "lucide-react";
import { Button } from "@/components/ui/button";
import { useLanguage } from "@/lib/i18n";

export default function NotFound() {
  const { t } = useLanguage();

  return (
    <div className="flex min-h-[calc(100vh-8rem)] flex-col items-center justify-center px-4 py-16 text-center">
      <div className="mx-auto mb-6 flex h-20 w-20 items-center justify-center rounded-3xl bg-primary/10 text-primary shadow-inner">
        <BookOpen className="h-10 w-10" />
      </div>

      <div className="inline-flex items-center gap-1.5 rounded-full bg-muted px-3 py-1 text-xs font-semibold text-muted-foreground mb-4">
        <span>{t("notFound.badge")}</span>
      </div>

      <h1 className="text-3xl sm:text-4xl font-semibold tracking-tight text-foreground max-w-lg mb-4">
        {t("notFound.title")}
      </h1>

      <p className="text-muted-foreground text-sm sm:text-base max-w-md mx-auto mb-8 leading-relaxed">
        {t("notFound.desc")}
      </p>

      <div className="flex flex-wrap items-center justify-center gap-3">
        <Button asChild size="default" className="gap-2 bg-primary text-primary-foreground shadow-sm">
          <Link href="/">
            <Home className="h-4 w-4" /> {t("notFound.returnCatalog")}
          </Link>
        </Button>
        <Button asChild variant="outline" size="default" className="gap-2">
          <Link href="/categories">
            <Compass className="h-4 w-4" /> {t("notFound.browseCategories")}
          </Link>
        </Button>
      </div>
    </div>
  );
}
