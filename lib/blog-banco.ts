import "server-only";
import { supabaseServidor } from "@/lib/painel/supabase";

/** Acesso à tabela nicoli_blog_posts (service role, só servidor). Ver supabase/migrations/0003_nicoli_blog.sql. */

export type StatusBlog = "rascunho" | "publicado" | "oculto";
export type OrigemBlog = "painel" | "mdx";

/** Campos editáveis de um rascunho pendente (artigo no ar com alterações ainda não publicadas). */
export interface RascunhoBlog {
  title: string;
  description: string;
  conteudo_html: string;
  area: string | null;
  category: string | null;
  cover: string | null;
  cover_alt: string | null;
  date: string;
}

export interface LinhaBlog extends RascunhoBlog {
  slug: string;
  origem: OrigemBlog;
  status: StatusBlog;
  author: string;
  updated: string | null;
  rascunho: RascunhoBlog | null;
  updated_at: string;
}

export type DadosBlog = Omit<LinhaBlog, "updated_at">;

const TABELA = "nicoli_blog_posts";
export const BUCKET_BLOG = "nicoli-blog";

/**
 * Falha do banco. `message` é sempre amigável (vai para a tela do escritório);
 * o detalhe técnico fica só no log do servidor (não expõe tabelas/constraints do projeto compartilhado).
 */
export class BancoIndisponivel extends Error {
  constructor(amigavel: string, detalhe?: string) {
    super(amigavel);
    if (detalhe) console.error(`[blog] ${amigavel} — ${detalhe}`);
  }
}

/** Slug já existe (insert de artigo novo). */
export class SlugEmUso extends Error {}

/** Migração 0003 ainda não aplicada (Postgres 42P01 / PostgREST PGRST205): o site segue só com o MDX. */
const tabelaAusente = (e: { code?: string } | null) => e?.code === "42P01" || e?.code === "PGRST205";

/** Sem SUPABASE_URL/SERVICE_ROLE (dev local, preview): o site segue só com o MDX. */
export function bancoBlogConfigurado(): boolean {
  return supabaseServidor() !== null;
}

function db() {
  const cliente = supabaseServidor();
  if (!cliente) throw new BancoIndisponivel("Banco de dados não configurado neste ambiente.");
  return cliente;
}

const falha = (acao: string, detalhe: string) => new BancoIndisponivel(`Não foi possível ${acao} agora. Tente de novo em instantes.`, detalhe);

/**
 * Linhas que mudam o site público (publicadas e ocultas). Banco ausente → [].
 * Banco configurado mas com erro → lança: melhor falhar do que cachear um blog sem os artigos do painel.
 */
export async function linhasPublicas(): Promise<LinhaBlog[]> {
  if (!bancoBlogConfigurado()) return [];
  const { data, error } = await db().from(TABELA).select("*").in("status", ["publicado", "oculto"]);
  if (tabelaAusente(error)) return [];
  if (error) throw falha("ler os artigos", error.message);
  return (data ?? []) as LinhaBlog[];
}

export async function linhaPorSlug(slug: string): Promise<LinhaBlog | null> {
  if (!bancoBlogConfigurado()) return null;
  const { data, error } = await db().from(TABELA).select("*").eq("slug", slug).maybeSingle();
  if (tabelaAusente(error)) return null;
  if (error) throw falha("ler o artigo", error.message);
  return (data as LinhaBlog | null) ?? null;
}

export type ResumoLinha = Pick<LinhaBlog, "slug" | "origem" | "status" | "title" | "area" | "date" | "updated_at"> & {
  temRascunho: boolean;
};

/** Todas as linhas, sem o corpo (lista do painel). */
export async function listarLinhas(): Promise<ResumoLinha[]> {
  const { data, error } = await db().from(TABELA).select("slug, origem, status, title, area, date, updated_at, rascunho");
  if (tabelaAusente(error)) {
    throw new BancoIndisponivel("O banco do blog ainda não foi preparado. Avise a equipe da MP Assessoria.", error?.message);
  }
  if (error) throw falha("listar os artigos", error.message);
  return ((data ?? []) as (Omit<ResumoLinha, "temRascunho"> & { rascunho: unknown })[]).map(({ rascunho, ...r }) => ({
    ...r,
    temRascunho: rascunho !== null,
  }));
}

/** Artigo novo: insert (não sobrescreve um slug criado ao mesmo tempo por outra pessoa). */
export async function inserirLinha(dados: DadosBlog): Promise<void> {
  const { error } = await db().from(TABELA).insert(dados);
  if (error?.code === "23505") throw new SlugEmUso("Já existe um artigo com esse endereço. Mude o endereço (URL).");
  if (error) throw falha("salvar", error.message);
}

export async function gravarLinha(dados: DadosBlog): Promise<void> {
  const { error } = await db().from(TABELA).upsert(dados, { onConflict: "slug" });
  if (error) throw falha("salvar", error.message);
}

/** Guarda alterações sem mexer na versão publicada. */
export async function gravarRascunho(slug: string, rascunho: RascunhoBlog): Promise<void> {
  const { error } = await db().from(TABELA).update({ rascunho }).eq("slug", slug);
  if (error) throw falha("salvar o rascunho", error.message);
}

export async function mudarStatus(slug: string, status: StatusBlog): Promise<void> {
  const { error } = await db().from(TABELA).update({ status }).eq("slug", slug);
  if (error) throw falha("mudar a situação do artigo", error.message);
}

export async function apagarLinha(slug: string): Promise<void> {
  const { error } = await db().from(TABELA).delete().eq("slug", slug);
  if (error) throw falha("excluir", error.message);
}

/** Sobe uma imagem já convertida em WebP e devolve a URL pública. */
export async function subirImagem(caminho: string, corpo: Buffer): Promise<string> {
  const storage = db().storage.from(BUCKET_BLOG);
  const { error } = await storage.upload(caminho, corpo, {
    contentType: "image/webp",
    cacheControl: "31536000",
    upsert: false,
  });
  if (error) throw falha("guardar a imagem", error.message);
  return storage.getPublicUrl(caminho).data.publicUrl;
}
