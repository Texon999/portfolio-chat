import type { Language, ProfileResponse } from "../types/api";

interface PortfolioHeaderProps {
  profile: ProfileResponse | null;
  language: Language;
  onLanguageChange: (language: Language) => void;
  onOpenHowItWorks: () => void;
}

export function PortfolioHeader({
  profile,
  language,
  onLanguageChange,
  onOpenHowItWorks,
}: PortfolioHeaderProps) {
  const availabilityLabel = profile
    ? language === "en"
      ? profile.availability.labelEn
      : profile.availability.labelEs
    : null;

  return (
    <header className="border-b border-slate-200 bg-white px-4 py-4">
      <div className="mx-auto flex max-w-3xl flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
        <div className="space-y-1">
          <h1 className="text-xl font-semibold text-slate-900">
            {profile?.fullName || "Portafolio Interactivo"}
          </h1>
          <p className="text-sm text-slate-600">
            {profile?.role ?? "Desarrollador Full Stack"}
            {profile?.workMode ? ` · ${profile.workMode}` : ""}
          </p>
          {availabilityLabel && (
            <p className="inline-block rounded-full bg-slate-100 px-2.5 py-0.5 text-xs font-medium text-slate-700">
              {availabilityLabel}
            </p>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-3 text-sm">
          {profile?.links.github && (
            <a
              href={profile.links.github}
              target="_blank"
              rel="noreferrer"
              className="underline"
            >
              GitHub
            </a>
          )}
          {profile?.links.linkedin && (
            <a
              href={profile.links.linkedin}
              target="_blank"
              rel="noreferrer"
              className="underline"
            >
              LinkedIn
            </a>
          )}
          {profile?.links.cv && (
            <a
              href={profile.links.cv}
              target="_blank"
              rel="noreferrer"
              className="underline"
            >
              CV
            </a>
          )}
          <button
            type="button"
            onClick={onOpenHowItWorks}
            className="underline"
          >
            {language === "en" ? "How it works" : "Cómo funciona"}
          </button>
          <div
            className="inline-flex rounded border border-slate-300"
            role="group"
            aria-label="Idioma"
          >
            <button
              type="button"
              onClick={() => onLanguageChange("es")}
              className={`px-2 py-0.5 text-xs ${language === "es" ? "bg-slate-900 text-white" : "text-slate-700"}`}
            >
              ES
            </button>
            <button
              type="button"
              onClick={() => onLanguageChange("en")}
              className={`px-2 py-0.5 text-xs ${language === "en" ? "bg-slate-900 text-white" : "text-slate-700"}`}
            >
              EN
            </button>
          </div>
        </div>
      </div>
    </header>
  );
}
