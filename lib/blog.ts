import "server-only";
import { readdir, readFile } from "node:fs/promises";
import path from "node:path";
import matter from "gray-matter";
import { cacheLife, cacheTag } from "next/cache";
import { linhaPorSlug, linhasPublicas, type LinhaBlog } from "@/lib/blog-banco";
import { textoDoHtml } from "@/lib/blog-html";
import { tempoLeitura } from "@/lib/utils";

/**
 * Blog = arquivos MDX (content/blog/*.mdx, migrados do WordPress) + artigos do painel do escritório
 * (Supabase, nicoli_blog_posts). Regra de mescla por slug:
 * - linha "publicado" → é a versão no ar (substitui o MDX de mesmo slug, ou é um artigo novo)
 * - linha "oculto"    → o artigo sai do site (inclusive o MDX)
 * - linha "rascunho"  → ignorada no site (o MDX original, se houver, segue no ar)
 * Tudo em cache com a tag "blog"; o painel chama updateTag("blog") ao salvar.
 */

export const TAG_BLOG = "blog";

export interface PostMeta {
  slug: string;
  title: string;
  /** Título para o Google (title tag), quando diferente do H1. Já inclui o sufixo da marca. */
  tituloSeo?: string;
  description: string;
  date: string;
  updated?: string;
  author: string;
  category?: string;
  area?: string;
  /** Outras áreas em cuja página o artigo também aparece. */
  areasExtras?: string[];
  cover?: string;
  coverAlt?: string;
  minutos: number;
}

export type Post = PostMeta &
  ({ formato: "mdx"; conteudo: string } | { formato: "html"; html: string });

export interface PostMdx extends PostMeta {
  conteudo: string;
  draft: boolean;
}

const DIR = path.join(process.cwd(), "content", "blog");
const SLUG_VALIDO = /^[a-z0-9-]+$/;

function normalizarData(valor: unknown): string {
  if (valor instanceof Date) return valor.toISOString().slice(0, 10);
  return String(valor ?? "").slice(0, 10);
}

async function lerPost(arquivo: string): Promise<PostMdx | null> {
  const bruto = await readFile(path.join(DIR, arquivo), "utf8");
  const { data, content } = matter(bruto);
  if (!data.title) return null;
  return {
    slug: arquivo.replace(/\.mdx$/, ""),
    title: String(data.title),
    tituloSeo: data.tituloSeo ? String(data.tituloSeo) : undefined,
    description: String(data.description ?? ""),
    date: normalizarData(data.date),
    updated: data.updated ? normalizarData(data.updated) : undefined,
    author: String(data.author ?? "Luís Gustavo Nicoli"),
    category: data.category ? String(data.category) : undefined,
    area: data.area ? String(data.area) : undefined,
    areasExtras: Array.isArray(data.areasExtras) ? data.areasExtras.map(String) : undefined,
    cover: data.cover ? String(data.cover) : undefined,
    coverAlt: data.coverAlt ? String(data.coverAlt) : undefined,
    minutos: tempoLeitura(content),
    conteudo: content,
    draft: Boolean(data.draft),
  };
}

/** Todos os MDX do repositório (inclusive rascunhos), com o corpo. Sem cache: uso interno e do painel. */
export async function lerTodosMdx(): Promise<PostMdx[]> {
  let arquivos: string[] = [];
  try {
    arquivos = (await readdir(DIR)).filter((f) => f.endsWith(".mdx"));
  } catch {
    return [];
  }
  const posts = await Promise.all(arquivos.map(lerPost));
  return posts.filter((p): p is PostMdx => p !== null);
}

export async function lerMdx(slug: string): Promise<PostMdx | null> {
  if (!SLUG_VALIDO.test(slug)) return null;
  try {
    return await lerPost(`${slug}.mdx`);
  } catch {
    return null;
  }
}

function metaDaLinha(l: LinhaBlog, mdx?: PostMeta): PostMeta {
  return {
    slug: l.slug,
    title: l.title,
    description: l.description,
    date: normalizarData(l.date),
    updated: l.updated ? normalizarData(l.updated) : undefined,
    author: l.author,
    category: l.category ?? undefined,
    area: l.area ?? undefined,
    // As áreas extras continuam vindo do MDX original (o painel não edita esse campo)
    areasExtras: mdx?.areasExtras,
    tituloSeo: mdx?.tituloSeo,
    cover: l.cover ?? undefined,
    coverAlt: l.cover_alt ?? undefined,
    minutos: tempoLeitura(textoDoHtml(l.conteudo_html)),
  };
}

function semCorpo({ conteudo: _c, draft: _d, ...meta }: PostMdx): PostMeta {
  return meta;
}

export async function getPosts(): Promise<PostMeta[]> {
  "use cache";
  cacheLife("max");
  cacheTag(TAG_BLOG);
  const [mdx, linhas] = await Promise.all([lerTodosMdx(), linhasPublicas()]);
  const porSlug = new Map<string, PostMeta>(mdx.filter((p) => !p.draft).map((p) => [p.slug, semCorpo(p)]));
  const mdxPorSlug = new Map(mdx.map((p) => [p.slug, p]));
  for (const l of linhas) {
    if (l.status === "oculto") porSlug.delete(l.slug);
    else porSlug.set(l.slug, metaDaLinha(l, mdxPorSlug.get(l.slug)));
  }
  return [...porSlug.values()].sort((a, b) => b.date.localeCompare(a.date));
}

/**
 * Artigo completo. Precisa ser "use cache" no topo: assim o notFound() de um slug inexistente acontece
 * antes do streaming e a resposta sai com status 404 (sem isso vira "soft 404" 200 + noindex).
 * Slug que não está no índice volta null sem ler disco nem consultar o banco.
 */
export async function getPost(slug: string): Promise<Post | null> {
  "use cache";
  cacheLife("max");
  cacheTag(TAG_BLOG);
  if (!SLUG_VALIDO.test(slug)) return null;
  if (!(await getPosts()).some((p) => p.slug === slug)) return null;
  const [mdx, linha] = await Promise.all([lerMdx(slug), linhaPorSlug(slug)]);
  if (linha?.status === "oculto") return null;
  if (linha?.status === "publicado") return { ...metaDaLinha(linha, mdx ?? undefined), formato: "html", html: linha.conteudo_html };
  if (!mdx || mdx.draft) return null;
  const { draft: _draft, ...resto } = mdx;
  return { ...resto, formato: "mdx" };
}

export async function getPostsPorArea(area: string): Promise<PostMeta[]> {
  const posts = await getPosts();
  return posts.filter((p) => p.area === area || p.areasExtras?.includes(area));
}
