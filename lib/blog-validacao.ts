/**
 * Validação dos artigos do painel do blog (sem dependências de servidor: testada em tests/blog-validacao.test.mjs).
 * Tudo o que chega das server actions é tratado como entrada não confiável.
 */

export const LIMITES = {
  titulo: 200,
  descricao: 300,
  descricaoIdeal: 160,
  slug: 120,
  alt: 200,
  categoria: 80,
  html: 400_000,
} as const;

export type AcaoSalvar = "rascunho" | "publicado";

export interface EntradaArtigo {
  slug: string;
  title: string;
  description: string;
  area: string | null;
  category: string | null;
  cover: string | null;
  coverAlt: string | null;
  date: string;
  html: string;
  acao: AcaoSalvar;
}

export type Resultado<T> = { ok: true; valor: T } | { ok: false; erro: string };

const SLUG = /^[a-z0-9]+(-[a-z0-9]+)*$/;
/** "novo" é a rota /admin/blog/novo; "page" evita confusão com paginação futura. */
const SLUGS_RESERVADOS = new Set(["novo", "page"]);
const DATA = /^\d{4}-\d{2}-\d{2}$/;

/** "Férias: o que muda?" → "ferias-o-que-muda" */
export function slugify(texto: string): string {
  return texto
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, LIMITES.slug)
    .replace(/-+$/g, "");
}

/** Data de hoje (AAAA-MM-DD) no fuso de Goiânia. */
export function hoje(agora: Date = new Date()): string {
  return new Intl.DateTimeFormat("en-CA", { timeZone: "America/Sao_Paulo" }).format(agora);
}

const texto = (v: unknown): string => (typeof v === "string" ? v.trim() : "");
const opcional = (v: unknown): string | null => texto(v) || null;

function dataValida(v: string): boolean {
  if (!DATA.test(v)) return false;
  const d = new Date(`${v}T12:00:00Z`);
  return !Number.isNaN(d.getTime()) && d.toISOString().slice(0, 10) === v;
}

export const slugValido = (s: unknown): s is string => typeof s === "string" && SLUG.test(s) && s.length <= LIMITES.slug;

/**
 * Capa: imagem local do site (/images/...) ou exatamente o formato que /api/blog/imagem gera no bucket
 * do projeto. Outro host faria o next/image lançar (remotePatterns) e derrubaria a página do artigo.
 */
const CAPA_BUCKET =
  /^https:\/\/khipnjfbxjgvmjvyxero\.supabase\.co\/storage\/v1\/object\/public\/nicoli-blog\/(capa|corpo)\/\d{4}-\d{2}\/[0-9a-f-]{36}\.webp$/;
const CAPA_LOCAL = /^\/images\/[\w-]+(\/[\w-]+)*\.(webp|jpg|jpeg|png|avif)$/i;

export function capaValida(url: string): boolean {
  return CAPA_LOCAL.test(url) || CAPA_BUCKET.test(url);
}

export function validarArtigo(bruto: unknown, areasValidas: readonly string[]): Resultado<EntradaArtigo> {
  if (!bruto || typeof bruto !== "object") return { ok: false, erro: "Dados inválidos." };
  const b = bruto as Record<string, unknown>;

  const acao = b.acao === "publicado" ? "publicado" : b.acao === "rascunho" ? "rascunho" : null;
  if (!acao) return { ok: false, erro: "Ação inválida." };

  const slug = texto(b.slug);
  if (!SLUG.test(slug) || slug.length > LIMITES.slug) {
    return { ok: false, erro: "Endereço (URL) inválido: use só letras minúsculas sem acento, números e hífens." };
  }
  if (SLUGS_RESERVADOS.has(slug)) return { ok: false, erro: "Esse endereço é reservado. Escolha outro." };

  const title = texto(b.title);
  if (!title) return { ok: false, erro: "Informe o título." };
  if (title.length > LIMITES.titulo) return { ok: false, erro: `Título muito longo (máx. ${LIMITES.titulo} caracteres).` };

  const description = texto(b.description);
  if (description.length > LIMITES.descricao) {
    return { ok: false, erro: `Resumo muito longo (máx. ${LIMITES.descricao} caracteres; o ideal é até ${LIMITES.descricaoIdeal}).` };
  }

  const area = opcional(b.area);
  if (area && !areasValidas.includes(area)) return { ok: false, erro: "Área de atuação inválida." };

  const cover = opcional(b.cover);
  if (cover && !capaValida(cover)) return { ok: false, erro: "Imagem de capa inválida. Envie a imagem pelo botão de capa." };

  const coverAlt = opcional(b.coverAlt);
  if (coverAlt && coverAlt.length > LIMITES.alt) return { ok: false, erro: "Descrição da imagem muito longa." };

  const category = opcional(b.category);
  if (category && category.length > LIMITES.categoria) return { ok: false, erro: "Categoria muito longa." };

  const date = texto(b.date) || hoje();
  if (!dataValida(date)) return { ok: false, erro: "Data de publicação inválida." };

  const html = typeof b.html === "string" ? b.html : "";
  if (html.length > LIMITES.html) return { ok: false, erro: "O texto do artigo está grande demais." };

  if (acao === "publicado") {
    if (!description) return { ok: false, erro: "Para publicar, escreva o resumo (aparece no Google e na lista do blog)." };
    if (!html.replace(/<[^>]*>/g, "").trim()) return { ok: false, erro: "Para publicar, escreva o texto do artigo." };
  }

  return {
    ok: true,
    valor: { slug, title, description, area, category, cover, coverAlt, date, html, acao },
  };
}
