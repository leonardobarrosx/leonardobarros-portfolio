import type { Lang, Variant, WorkId, XpId, Strings } from "./i18n/types";
import { en } from "./i18n/en";

export type { Lang, Variant };

export const LANGS: { code: Lang; name: string; html: string }[] = [
  { code: "en", name: "English", html: "en" },
  { code: "pt", name: "Português", html: "pt-BR" },
  { code: "es", name: "Español", html: "es" },
  { code: "de", name: "Deutsch", html: "de" },
  { code: "ja", name: "日本語", html: "ja" },
  { code: "ko", name: "한국어", html: "ko" },
  { code: "zh", name: "中文", html: "zh-CN" },
];

export const shared = {
  name: "Leonardo Barros",
  url: "https://leonardobarrosx.github.io/leonardobarros-portfolio/",
  first: "Leonardo",
  last: "Barros",
  nameJp: "レオナルド・バロス",
  roleJp: "ソフトウェアエンジニア",
  tagline: "Java • Spring Boot • Go • React • TypeScript",
  /** The stack the hero leads with: what the target roles ask for. */
  focus: "Java/Spring · Go · React",
  volume: "Vol. 01 — 2026",
  timezone: "America/Fortaleza",
  email: "xleonardobarros@gmail.com",
  linkedin: "https://www.linkedin.com/in/leonardobarrosx",
  github: "https://github.com/leonardobarrosx",
  cv: { en: "cv/Leonardo-Barros-CV-EN.pdf", pt: "cv/Leonardo-Barros-CV-PT.pdf" },
  stack: ["React", "TypeScript", "Vite", "SWC", "Tailwind", "Go", "Python", "Java", "Spring Boot", "Apache Camel", "PostgreSQL", "Oracle", "Redis", "Docker", "GitHub Actions"],
};

/** João Pessoa landmarks; decimal degrees rendered as DMS by the Landmarks component. */
export const landmarks: { name: string; lat: number; lng: number }[] = [
  { name: "Farol do Cabo Branco", lat: -7.14861, lng: -34.79667 },
  { name: "Ponta do Seixas", lat: -7.1553, lng: -34.7934 },
  { name: "Estação Cabo Branco", lat: -7.1500, lng: -34.7985 },
  { name: "Praia de Tambaú", lat: -7.1195, lng: -34.8228 },
  { name: "Parque Solon de Lucena", lat: -7.1195, lng: -34.8790 },
  { name: "Centro Histórico", lat: -7.1167, lng: -34.8828 },
  { name: "Praia do Bessa", lat: -7.0810, lng: -34.8330 },
];

export function toDMS(lat: number, lng: number): string {
  const f = (v: number, pos: string, neg: string) => {
    const a = Math.abs(v);
    const d = Math.floor(a);
    const m = Math.floor((a - d) * 60);
    const s = ((a - d) * 60 - m) * 60;
    return `${d}°${String(m).padStart(2, "0")}'${s.toFixed(1).padStart(4, "0")}"${v < 0 ? neg : pos}`;
  };
  return `${f(lat, "N", "S")} ${f(lng, "E", "W")}`;
}

/* ---------- language-neutral bases ---------- */

const worksBase: Record<WorkId, { id: string; title: string[]; jp: string; year: string; stack: string; stackList: string[]; variant: Variant; href?: string; repo?: string; tall?: boolean }> = {
  meuchamado: { id: "meu-chamado", title: ["Meu", "Chamado"], jp: "支援", year: "2026 —", stack: "React · TypeScript · Go · PostgreSQL · Docker", stackList: ["React", "Vite", "TypeScript", "Tailwind", "shadcn/ui", "Go", "PostgreSQL", "JWT", "Docker", "Playwright", "GitHub Actions", "Render", "Vercel"], variant: "ink", tall: true, href: "https://meuchamado.vercel.app" },
  motor: { id: "motor", title: ["Motor de", "Transferências"], jp: "送金", year: "2026", stack: "Java 21 · Spring Boot · Kafka · Apache Camel · React", stackList: ["Java 21", "Spring Boot", "Spring Security", "JWT", "PostgreSQL", "Flyway", "Apache Kafka", "Apache Camel", "ISO 20022", "JUnit 5", "Mockito", "Testcontainers", "React", "TypeScript", "Docker", "GitHub Actions"], variant: "red", tall: true, repo: "https://github.com/leonardobarrosx/motor-transferencias" },
  ninho: { id: "ninho", title: ["Ninho"], jp: "巣", year: "2026", stack: "Flutter · Go · Supabase · PostgreSQL", stackList: ["Flutter", "Dart", "Go", "Supabase", "PostgreSQL", "Row Level Security", "HTML", "CSS", "JavaScript", "Render", "Vercel", "Playwright"], variant: "coffee" },
  cutucanois: { id: "cutucanois", title: ["Cutuca", "Nóis"], jp: "仲間", year: "2026", stack: "JavaScript · Canvas 3D · Supabase Edge Functions", stackList: ["JavaScript", "Canvas 2D", "3D engine", "TypeScript", "Supabase Edge Functions", "PostgreSQL", "Node.js", "SQLite"], variant: "ink", href: "https://enois.ia.br/games/obsoleto/cutucanois" },
  argus: { id: "argus", title: ["Argus"], jp: "眼", year: "2026", stack: "React · TypeScript · Go · PostgreSQL", stackList: ["React", "Vite", "TypeScript", "Tailwind", "Go", "Gin", "pgx", "PostgreSQL", "Row Level Security", "JWT", "Claude API", "SSE", "Webhooks", "Docker"], variant: "paper" },
  itam: { id: "itam", title: ["ITAM"], jp: "資産", year: "2025–26", stack: "React · TypeScript · Tailwind · Laravel · C#/.NET", stackList: ["React", "TypeScript", "Tailwind", "Laravel", "PHP", "C#/.NET", "REST API"], variant: "red" },
  vesta: { id: "vesta", title: ["Vesta"], jp: "食", year: "2026", stack: "React · TypeScript · Go · PostgreSQL", stackList: ["React", "Vite", "TypeScript", "Tailwind", "Go", "Gin", "PostgreSQL", "SSE", "PWA", "Turborepo"], variant: "paper" },
  metis: { id: "metis", title: ["Metis"], jp: "家具", year: "2026 —", stack: "Concept · Flutter · Go · Firebase", stackList: ["Figma", "Flutter", "Dart", "Go", "Firebase"], variant: "red" },
  vault: { id: "vault", title: ["Manhwa", "Vault"], jp: "書庫", year: "2026", stack: "Go · React · Wails", stackList: ["Go", "React", "TypeScript", "Wails", "SQLite", "Windows"], variant: "ink" },
  codebarx: { id: "codebarx", title: ["Code", "BarX"], jp: "符号", year: "2025", stack: "Python · PyQt6", stackList: ["Python", "PyQt6", "python-barcode"], variant: "paper" },
  soluna: { id: "soluna", title: ["Soluna"], jp: "月と太陽", year: "2026 —", stack: "C# · .NET 10 · MonoGame", stackList: ["C#", ".NET 10", "MonoGame", "LiteNetLib", "Game design"], variant: "coffee", repo: "https://github.com/leonardobarrosx/soluna" },
};
// the three products with a landing page and an application lead, then the Java banking core
const WORK_ORDER: WorkId[] = ["vesta", "argus", "meuchamado", "motor", "ninho", "soluna", "cutucanois", "vault", "codebarx", "itam"];
// metis stays in the data but off the grid until it has real screens (Leo, 2026-11-29)

const xpBase: Record<XpId, { id: XpId; years: string; site?: string; logo?: "aec" | "dental" | "polybalas" | "ipec" | "bemais" | "unicesumar" | "govpb" | "exercito" }> = {
  aec: { id: "aec", years: "2026 —", site: "https://www.aec.com.br", logo: "aec" },
  dental: { id: "dental", years: "2025 — 26", site: "https://institucional.planodentalcenter.com.br", logo: "dental" },
  polybalas: { id: "polybalas", years: "2023 — 25", site: "https://www.polybalas.com.br", logo: "polybalas" },
  ipec: { id: "ipec", years: "2023", site: "https://cetic.br", logo: "ipec" },
  unicesumar: { id: "unicesumar", years: "2022", site: "https://www.unicesumar.edu.br", logo: "unicesumar" },
  sesds: { id: "sesds", years: "2019 — 21", site: "https://paraiba.pb.gov.br", logo: "govpb" },
  army: { id: "army", years: "2017", site: "https://www.eb.mil.br", logo: "exercito" },
  freelance: { id: "freelance", years: "2016 —" },
  bemais: { id: "bemais", years: "2015 — 17", site: "https://www.bemaissupermercados.com.br", logo: "bemais" },
};
const XP_ORDER: XpId[] = ["aec", "dental", "polybalas", "ipec", "unicesumar", "sesds", "army", "freelance", "bemais"];

const certBase: { icon: "efset" | "cisco" | "google" | "connect"; id?: string }[] = [
  { icon: "efset" },
  { icon: "cisco", id: "f13d1ee4-445d-4b4c-babf-aeee86c895c5" },
  { icon: "google", id: "143822560" },
  { icon: "google", id: "130967854" },
  { icon: "google", id: "130962867" },
  { icon: "connect" },
];
const serviceJp = ["構築", "データ", "運用", "デザイン"];

/* ---------- assembled shape used by the components ---------- */

export type Work = (typeof worksBase)[WorkId] & Strings["works"][WorkId];

/** A title with a word longer than the display type can hold at full size, e.g. "Transferências". */
export const longTitle = (title: string[]) => title.some((s) => s.length > 9);
export type Experience = (typeof xpBase)[XpId] & Strings["experience"][XpId];

export interface Content {
  seo: Strings["seo"];
  meta: Strings["meta"] & { roleJp: string; tagline: string; volume: string };
  nav: Strings["nav"];
  themes: Strings["themes"];
  ask: Strings["ask"];
  labels: Strings["labels"];
  marquee: string[];
  about: Strings["about"];
  services: { n: string; title: string; jp: string; text: string }[];
  works: Work[];
  sheet: Strings["sheet"];
  xp: Strings["xp"];
  experience: Experience[];
  orgsTitle: string;
  labelsExtra: { words: string; certs: string; toolbox: string; education: string };
  toolbox: Strings["toolbox"];
  testimonials: Strings["testimonials"];
  certs: { icon: "efset" | "cisco" | "google" | "connect"; id?: string; name: string; issuer: string; meta: string }[];
  education: Strings["education"];
  credentials: string[];
  contact: Strings["contact"] & { jp: string };
}

function assemble(s: Strings): Content {
  return {
    seo: s.seo,
    meta: { ...s.meta, roleJp: shared.roleJp, tagline: shared.tagline, volume: shared.volume },
    nav: s.nav,
    themes: s.themes,
    ask: s.ask,
    labels: s.labels,
    marquee: s.marquee,
    about: s.about,
    services: s.services.map((sv, i) => ({ n: `0${i + 1}`, jp: serviceJp[i], ...sv })),
    works: WORK_ORDER.map((id) => ({ ...worksBase[id], ...s.works[id] })),
    sheet: s.sheet,
    xp: s.xp,
    experience: XP_ORDER.map((id) => ({ ...xpBase[id], ...s.experience[id] })),
    orgsTitle: s.labels.orgs,
    labelsExtra: { words: s.labels.words, certs: s.labels.certs, toolbox: s.labels.toolbox, education: s.labels.education },
    toolbox: s.toolbox,
    testimonials: s.testimonials,
    certs: certBase.map((c, i) => ({ ...c, ...s.certs[i] })),
    education: s.education,
    credentials: s.credentials,
    contact: { ...s.contact, jp: "話しましょう" },
  };
}

/* English ships with the page; the other six are fetched the first time they are selected, which
   keeps roughly 120 kB of copy out of the initial bundle. */
const LOADERS: Record<Exclude<Lang, "en">, () => Promise<{ [k: string]: Strings }>> = {
  pt: () => import("./i18n/pt"),
  es: () => import("./i18n/es"),
  de: () => import("./i18n/de"),
  ja: () => import("./i18n/ja"),
  ko: () => import("./i18n/ko"),
  zh: () => import("./i18n/zh"),
};

const cache: Partial<Record<Lang, Content>> = { en: assemble(en) };

export function contentFor(lang: Lang): Content | null {
  return cache[lang] ?? null;
}

export async function loadContent(lang: Lang): Promise<Content> {
  const hit = cache[lang];
  if (hit) return hit;
  const mod = await LOADERS[lang as Exclude<Lang, "en">]();
  const built = assemble(mod[lang] as Strings);
  cache[lang] = built;
  return built;
}

/** Synchronous access for code that runs after the active language is loaded. */
export const content = cache as Record<Lang, Content>;
