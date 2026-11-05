"use server";

import { cookies } from "next/headers";
import { updateTag } from "next/cache";
import REDIRECTS from "@/content/blog/_redirects.json";
import { TAG_BLOG, lerMdx } from "@/lib/blog";
import {
  BancoIndisponivel,
  SlugEmUso,
  apagarLinha,
  gravarLinha,
  gravarRascunho,
  inserirLinha,
  linhaPorSlug,
  mudarStatus,
  type DadosBlog,
  type StatusBlog,
} from "@/lib/blog-banco";
import { markdownParaHtml, sanitizarHtml } from "@/lib/blog-html";
import { hoje, slugValido, validarArtigo } from "@/lib/blog-validacao";
import { AREAS_NAV } from "@/lib/nav";
import { COOKIE_BLOG } from "@/lib/painel/auth";
import { sessaoValida } from "@/lib/painel/sessao";

/**
 * Ações do painel do blog. Cada uma confere a sessão (cookie nicoli_blog) por conta própria:
 * server action é um endpoint público, a tela de login não protege nada sozinha.
 *
 * Regra do rascunho: artigo que está no ar (ou fora do ar) NUNCA muda de situação por "Salvar rascunho";
 * as alterações vão para a coluna `rascunho` e só substituem a versão publicada em "Publicar".
 */

export type RespostaAcao = { ok: true; slug: string } | { ok: false; erro: string };

const AREAS = AREAS_NAV.map((a) => a.slug);
const normalizar = (p: string) => p.replace(/\/+$/, "").toLowerCase();
const ORIGENS_REDIRECIONADAS = new Set((REDIRECTS as { source: string }[]).map((r) => normalizar(r.source)));
const AUTOR_PADRAO = "Luís Gustavo Nicoli";

class SessaoExpirada extends Error {}

async function exigirSessao(): Promise<void> {
  if (!(await sessaoValida("blog"))) throw new SessaoExpirada("Sessão expirada. Entre de novo no painel do blog.");
}

function mensagem(e: unknown): string {
  if (e instanceof SessaoExpirada || e instanceof BancoIndisponivel || e instanceof SlugEmUso) return e.message;
  console.error("[blog] erro inesperado numa ação do painel:", e);
  return "Erro inesperado. Tente novamente.";
}

const falhou = (erro: string): RespostaAcao => ({ ok: false, erro });

/** Cria ou atualiza um artigo. O endereço (slug) é definido na criação e não muda depois (URLs estáveis para o Google). */
export async function salvarArtigo(dados: unknown, isNovo: boolean): Promise<RespostaAcao> {
  try {
    await exigirSessao();
    const r = validarArtigo(dados, AREAS);
    if (!r.ok) return r;
    const a = r.valor;

    const [mdx, existente] = await Promise.all([lerMdx(a.slug), linhaPorSlug(a.slug)]);
    const conteudo = {
      title: a.title,
      description: a.description,
      conteudo_html: sanitizarHtml(a.html),
      area: a.area,
      category: a.category,
      cover: a.cover,
      cover_alt: a.coverAlt,
      date: a.date,
    };

    if (isNovo) {
      if (mdx || existente) return falhou("Já existe um artigo com esse endereço. Mude o endereço (URL).");
      if (ORIGENS_REDIRECIONADAS.has(`/blog/${a.slug}`) || ORIGENS_REDIRECIONADAS.has(`/${a.slug}`)) {
        return falhou("Esse endereço já foi usado por um artigo antigo e hoje redireciona para outro. Escolha outro.");
      }
      await inserirLinha({ slug: a.slug, origem: "painel", status: a.acao, author: AUTOR_PADRAO, updated: null, rascunho: null, ...conteudo });
      updateTag(TAG_BLOG);
      return { ok: true, slug: a.slug };
    }

    if (!mdx && !existente) return falhou("Artigo não encontrado.");

    // No ar ou fora do ar + "Salvar rascunho": guarda à parte, a versão publicada e a situação não mudam
    if (a.acao === "rascunho" && existente && existente.status !== "rascunho") {
      await gravarRascunho(a.slug, conteudo);
      return { ok: true, slug: a.slug };
    }

    const jaEstavaNoAr = existente ? existente.status === "publicado" : mdx !== null && !mdx.draft;
    const linha: DadosBlog = {
      slug: a.slug,
      origem: mdx ? "mdx" : "painel",
      status: a.acao,
      author: existente?.author ?? mdx?.author ?? AUTOR_PADRAO,
      // Artigo que já estava no ar e foi republicado: marca a atualização (dateModified no schema)
      updated: a.acao === "publicado" && jaEstavaNoAr ? hoje() : (existente?.updated ?? mdx?.updated ?? null),
      rascunho: null,
      ...conteudo,
    };
    await gravarLinha(linha);
    if (a.acao === "publicado" || existente?.status === "publicado") updateTag(TAG_BLOG);
    return { ok: true, slug: a.slug };
  } catch (e) {
    return falhou(mensagem(e));
  }
}

/** Publicar / tirar do ar sem abrir o editor. Num artigo MDX ainda sem edição, copia o conteúdo do arquivo. */
export async function alterarStatus(slug: string, status: StatusBlog): Promise<RespostaAcao> {
  try {
    await exigirSessao();
    if (!slugValido(slug)) return falhou("Artigo inválido.");
    if (status !== "publicado" && status !== "oculto") return falhou("Situação inválida.");
    const existente = await linhaPorSlug(slug);
    if (existente) {
      if (status === "publicado" && !existente.description.trim()) return falhou("Abra o artigo e escreva o resumo antes de publicar.");
      await mudarStatus(slug, status);
    } else {
      const mdx = await lerMdx(slug);
      if (!mdx || mdx.draft) return falhou("Artigo não encontrado.");
      await gravarLinha({
        slug,
        origem: "mdx",
        status,
        title: mdx.title,
        description: mdx.description,
        conteudo_html: await markdownParaHtml(mdx.conteudo),
        area: mdx.area ?? null,
        category: mdx.category ?? null,
        cover: mdx.cover ?? null,
        cover_alt: mdx.coverAlt ?? null,
        author: mdx.author,
        date: mdx.date,
        updated: mdx.updated ?? null,
        rascunho: null,
      });
    }
    updateTag(TAG_BLOG);
    return { ok: true, slug };
  } catch (e) {
    return falhou(mensagem(e));
  }
}

/** Artigo novo: exclui de vez. Artigo antigo (MDX): descarta a edição e volta à versão original do arquivo. */
export async function excluirOuDescartar(slug: string): Promise<RespostaAcao> {
  try {
    await exigirSessao();
    if (!slugValido(slug)) return falhou("Artigo inválido.");
    await apagarLinha(slug);
    updateTag(TAG_BLOG);
    return { ok: true, slug };
  } catch (e) {
    return falhou(mensagem(e));
  }
}

export async function sairDoBlog(): Promise<void> {
  const jar = await cookies();
  jar.delete(COOKIE_BLOG);
}
