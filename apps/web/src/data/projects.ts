export interface ProjectShowcase {
  id: string;
  entryId: string;
  name: string;
  description: string;
  url: string;
  image: {
    src: string;
    fullSrc: string;
    alt: string;
    width: number;
    height: number;
  };
}

const PROJECTS: readonly ProjectShowcase[] = [
  {
    id: "typefi",
    entryId: "proyecto-typefi",
    name: "Typefi",
    description:
      "Typefi es una aplicación de mecanografía en español con frases para pensar. Mide tu velocidad y precisión mientras un cielo reacciona a cada palabra.",
    url: "https://typefi.vercel.app/",
    image: {
      src: "/projects/typefi.webp",
      fullSrc: "/projects/typefi-full.webp",
      alt: "Captura de Typefi, aplicación de mecanografía en español",
      width: 1400,
      height: 688,
    },
  },
  {
    id: "cine-leonelda",
    entryId: "proyecto-cine-leonelda",
    name: "Cine Leonelda",
    description:
      "Cine Leonelda es una demo independiente y no oficial de una plataforma de cine. Permite explorar películas y probar la reserva de asientos, sin cobros ni entradas reales.",
    url: "https://cinema-platform-7k5.pages.dev/inicio",
    image: {
      src: "/projects/cine-leonelda.webp",
      fullSrc: "/projects/cine-leonelda-full.webp",
      alt: "Captura de Cine Leonelda, demo no oficial de una plataforma de cine",
      width: 1400,
      height: 666,
    },
  },
  {
    id: "cocodisk",
    entryId: "proyecto-cocodisk",
    name: "Cocodisk Disco Bar",
    description:
      "Cocodisk Disco Bar es una página web para un bar discoteca. Reúne la programación, fotos, reservas y ubicación.",
    url: "https://cocodisk-design.pages.dev/",
    image: {
      src: "/projects/cocodisk.webp",
      fullSrc: "/projects/cocodisk-full.webp",
      alt: "Captura de Cocodisk Disco Bar, página web para un bar discoteca",
      width: 1400,
      height: 688,
    },
  },
];

const ALL_PROJECTS_ENTRY_IDS = new Set(["proyectos", "ver-demos"]);

export function getProjectsForEntryIds(
  entryIds: readonly string[] | undefined,
): ProjectShowcase[] {
  if (!entryIds || entryIds.length === 0) return [];
  if (entryIds.some((entryId) => ALL_PROJECTS_ENTRY_IDS.has(entryId))) {
    return [...PROJECTS];
  }
  const cited = new Set(entryIds);
  return PROJECTS.filter((project) => cited.has(project.entryId));
}
