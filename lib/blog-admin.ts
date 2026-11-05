import "server-only";
import { lerMdx, lerTodosMdx } from "@/lib/blog";
import { linhaPorSlug, listarLinhas, type OrigemBlog, type ResumoLinha, type StatusBlog } from "@/lib/blog-banco";
import { markdownParaHtml } from "@/lib/blog-html";

/** Visão do painel do blog: os artigos MDX + as linhas do banco, com a situação de cada um no site. */

export type Situacao = "no-ar" | "no-ar-editado" | "edicao-rascunho" | "rascunho" | "oculto";

export interface ItemLista {
  slug: string;
  title: string;
  origem: OrigemBlog;
  situacao: Situacao;
  area: string | null;
  date: string;
  /** ISO da última gravação no painel (null = nunca editado no painel). */
  editadoEm: string | null;
}

export interface ArtigoEditor {
  slug: string;
  origem: OrigemBlog;
  status: StatusBlog | null;
  /** O editor abriu o rascunho pendente (a versão no ar é outra). */
  isRascunhoPendente: boolean;
  title: string;
  description: string;
  area: string | null;
  category: string | null;
  cover: string | null;
  coverAlt: string | null;
  date: string;
  html: string;
}

function situacao(l: ResumoLinha): Situacao {
  if (l.status === "oculto") return "oculto";
  if (l.status === "publicado") return l.temRascunho ? "edicao-rascunho" : l.origem === "mdx" ? "no-ar-editado" : "no-ar";
  return l.origem === "mdx" ? "edicao-rascunho" : "rascunho";
}

export async function listarParaPainel(): Promise<ItemLista[]> {
  const [mdx, linhas] = await Promise.all([lerTodosMdx(), listarLinhas()]);
  const porSlug = new Map<string, ItemLista>();
  // Rascunhos MDX (posts consolidados, com redirect 301) ficam fora: não são editáveis
  for (const p of mdx) {
    if (p.draft) continue;
    porSlug.set(p.slug, { slug: p.slug, title: p.title, origem: "mdx", situacao: "no-ar", area: p.area ?? null, date: p.date, editadoEm: null });
  }
  // Toda linha do banco aparece (inclusive de MDX removido/consolidado), para poder ser ocultada ou descartada
  for (const l of linhas) {
    porSlug.set(l.slug, { slug: l.slug, title: l.title, origem: l.origem, situacao: situacao(l), area: l.area, date: l.date, editadoEm: l.updated_at });
  }
  return [...porSlug.values()].sort(
    (a, b) => (b.editadoEm ?? "").localeCompare(a.editadoEm ?? "") || b.date.localeCompare(a.date),
  );
}

/** Categorias já usadas (sugestões do campo Categoria). */
export async function categoriasExistentes(): Promise<string[]> {
  const mdx = await lerTodosMdx();
  return [...new Set(mdx.map((p) => p.category).filter((c): c is string => Boolean(c)))].sort((a, b) => a.localeCompare(b, "pt-BR"));
}

/** Abre um artigo no editor: o rascunho pendente, se houver; senão a versão do painel; senão o MDX convertido. */
export async function carregarParaEditor(slug: string): Promise<ArtigoEditor | null> {
  const [linha, mdx] = await Promise.all([linhaPorSlug(slug), lerMdx(slug)]);
  if (linha) {
    const c = linha.rascunho ?? linha;
    return {
      slug,
      origem: linha.origem,
      status: linha.status,
      isRascunhoPendente: linha.rascunho !== null,
      title: c.title,
      description: c.description,
      area: c.area,
      category: c.category,
      cover: c.cover,
      coverAlt: c.cover_alt,
      date: c.date,
      html: c.conteudo_html,
    };
  }
  if (!mdx || mdx.draft) return null;
  return {
    slug,
    origem: "mdx",
    status: null,
    isRascunhoPendente: false,
    title: mdx.title,
    description: mdx.description,
    area: mdx.area ?? null,
    category: mdx.category ?? null,
    cover: mdx.cover ?? null,
    coverAlt: mdx.coverAlt ?? null,
    date: mdx.date,
    html: await markdownParaHtml(mdx.conteudo),
  };
}
