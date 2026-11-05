"use client";

import { useState, useTransition } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ArrowLeft, CalendarCheck, ExternalLink, ImagePlus, Loader2, Trash2 } from "lucide-react";
import { salvarArtigo } from "@/app/(painel)/admin/blog/actions";
import { LIMITES, hoje, slugify, type AcaoSalvar } from "@/lib/blog-validacao";
import { AREAS_NAV } from "@/lib/nav";
import { EditorTexto } from "./EditorTexto";
import { enviarImagem } from "./enviar-imagem";

export interface ValoresArtigo {
  slug: string;
  origem: "painel" | "mdx";
  status: "rascunho" | "publicado" | "oculto" | null;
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

interface EditorArtigoProps {
  inicial: ValoresArtigo | null;
  categorias: string[];
}

const CAMPO =
  "mt-2 min-h-11 w-full rounded-xl border border-line bg-white px-4 text-ink outline-none focus:border-brand-action focus:ring-2 focus:ring-champanhe-400";
const ROTULO = "block text-sm font-semibold text-ink";
const AJUDA = "mt-1.5 text-xs text-ink-muted";

/** Formulário de criação/edição. Novo artigo: inicial = null. */
export function EditorArtigo({ inicial, categorias }: EditorArtigoProps) {
  const router = useRouter();
  const isNovo = inicial === null;
  const [title, setTitle] = useState(inicial?.title ?? "");
  const [slug, setSlug] = useState(inicial?.slug ?? "");
  const [isSlugManual, setIsSlugManual] = useState(!isNovo);
  const [description, setDescription] = useState(inicial?.description ?? "");
  const [area, setArea] = useState(inicial?.area ?? "");
  const [category, setCategory] = useState(inicial?.category ?? "");
  const [date, setDate] = useState(inicial?.date ?? hoje());
  const [cover, setCover] = useState(inicial?.cover ?? "");
  const [coverAlt, setCoverAlt] = useState(inicial?.coverAlt ?? "");
  const [html, setHtml] = useState(inicial?.html ?? "");
  const [isEnviandoCapa, setIsEnviandoCapa] = useState(false);
  const [aviso, setAviso] = useState<{ tipo: "ok" | "erro"; texto: string } | null>(null);
  const [isSalvando, startTransition] = useTransition();
  const [statusAtual, setStatusAtual] = useState(inicial?.status ?? null);
  const [isRascunhoPendente, setIsRascunhoPendente] = useState(inicial?.isRascunhoPendente ?? false);

  const isMdx = inicial?.origem === "mdx";
  const estaNoAr = statusAtual === "publicado" || (isMdx && statusAtual !== "oculto");
  // Artigo no ar/fora do ar: "Salvar rascunho" guarda à parte e não muda a situação (ver actions.ts)
  const rascunhoAParte = !isNovo && (estaNoAr || statusAtual === "oculto");

  function handleTitulo(valor: string) {
    setTitle(valor);
    if (!isSlugManual) setSlug(slugify(valor));
  }

  async function handleCapa(arquivo: File | undefined) {
    if (!arquivo) return;
    setAviso(null);
    setIsEnviandoCapa(true);
    try {
      setCover(await enviarImagem(arquivo, "capa"));
      if (!coverAlt) setCoverAlt(title);
    } catch (e) {
      setAviso({ tipo: "erro", texto: e instanceof Error ? e.message : "Falha ao enviar a capa." });
    } finally {
      setIsEnviandoCapa(false);
    }
  }

  function salvar(acao: AcaoSalvar) {
    setAviso(null);
    startTransition(async () => {
      const r = await salvarArtigo(
        { slug, title, description, area: area || null, category: category || null, cover: cover || null, coverAlt: coverAlt || null, date, html, acao },
        isNovo,
      );
      if (!r.ok) {
        setAviso({ tipo: "erro", texto: r.erro });
        return;
      }
      if (acao === "publicado") {
        setStatusAtual("publicado");
        setIsRascunhoPendente(false);
        setAviso({ tipo: "ok", texto: "Publicado! O artigo já está no ar." });
      } else if (rascunhoAParte) {
        setIsRascunhoPendente(true);
        setAviso({ tipo: "ok", texto: "Rascunho salvo. A versão do site não mudou; clique em Publicar quando quiser aplicar." });
      } else {
        setStatusAtual("rascunho");
        setAviso({ tipo: "ok", texto: isMdx ? "Rascunho salvo. A versão no ar não mudou." : "Rascunho salvo (ainda não aparece no site)." });
      }
      if (isNovo) router.replace(`/admin/blog/${r.slug}`);
      else router.refresh();
    });
  }

  const tamanhoResumo = description.trim().length;

  return (
    <div className="space-y-8">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <Link href="/admin/blog" className="inline-flex items-center gap-1.5 text-sm font-semibold text-ink-muted hover:text-brand-action">
          <ArrowLeft aria-hidden className="size-4" /> Todos os artigos
        </Link>
        {!isNovo && estaNoAr ? (
          <a href={`/blog/${slug}`} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-1.5 text-sm font-semibold text-brand-action hover:underline">
            Ver no site <ExternalLink aria-hidden className="size-3.5" />
          </a>
        ) : null}
      </div>

      {isRascunhoPendente ? (
        <p role="status" className="rounded-xl border border-amber-300 bg-amber-50 px-5 py-4 text-sm text-amber-900">
          Você está vendo um <strong>rascunho</strong>. O site ainda mostra a versão anterior; clique em <strong>Publicar alterações</strong> para aplicar.
        </p>
      ) : null}

      {isMdx && !isRascunhoPendente ? (
        <p className="rounded-xl border border-champanhe-400/60 bg-white px-5 py-4 text-sm text-ink">
          Este artigo veio do site antigo. <strong>Publicar</strong> substitui a versão no ar, no mesmo endereço.{" "}
          <strong>Salvar rascunho</strong> guarda suas alterações sem mexer no que está publicado.
        </p>
      ) : null}

      <div className="grid gap-8 lg:grid-cols-[minmax(0,1fr)_340px]">
        <div className="space-y-6">
          <div>
            <label htmlFor="titulo" className={ROTULO}>Título</label>
            <input id="titulo" value={title} maxLength={LIMITES.titulo} onChange={(e) => handleTitulo(e.target.value)} className={`${CAMPO} text-lg`} />
          </div>

          <div>
            <label htmlFor="slug" className={ROTULO}>Endereço (URL)</label>
            <div className="mt-2 flex min-h-11 items-center rounded-xl border border-line bg-surface-alt pl-4 text-sm text-ink-muted focus-within:border-brand-action">
              <span className="shrink-0">nicoliadvogados.adv.br/blog/</span>
              <input
                id="slug"
                value={slug}
                readOnly={!isNovo}
                maxLength={LIMITES.slug}
                onChange={(e) => {
                  setIsSlugManual(true);
                  setSlug(slugify(e.target.value));
                }}
                className="min-h-11 w-full min-w-0 bg-transparent pr-4 text-ink outline-none read-only:text-ink-muted"
              />
            </div>
            <p className={AJUDA}>
              {isNovo ? "Curto, sem acentos. Depois de criado, o endereço não muda (para não quebrar links no Google)." : "O endereço não muda depois de criado (para não quebrar links no Google)."}
            </p>
          </div>

          <div>
            <label htmlFor="resumo" className={ROTULO}>Resumo</label>
            <textarea id="resumo" rows={3} value={description} maxLength={LIMITES.descricao} onChange={(e) => setDescription(e.target.value)} className={`${CAMPO} py-3`} />
            <p className={`${AJUDA} ${tamanhoResumo > LIMITES.descricaoIdeal ? "text-brand-hover" : ""}`}>
              {tamanhoResumo}/{LIMITES.descricaoIdeal} caracteres. Aparece no Google e na lista do blog; o ideal é entre 120 e 160.
            </p>
          </div>

          <div>
            <span className={ROTULO}>Texto do artigo</span>
            <div className="mt-2">
              <EditorTexto conteudoInicial={inicial?.html ?? ""} onChange={setHtml} onEnviarImagem={(f) => enviarImagem(f, "corpo")} />
            </div>
            <p className={AJUDA}>Evite promessa de resultado, valores de causas e nomes de clientes (Provimento 205/2021 da OAB).</p>
          </div>
        </div>

        <aside className="space-y-6 lg:sticky lg:top-24 lg:self-start">
          <div className="rounded-2xl border border-line bg-white p-5">
            <p className="text-sm font-semibold text-ink">
              Situação: {rotuloStatus(statusAtual, isMdx)}
              {isRascunhoPendente ? ", com rascunho pendente" : ""}
            </p>
            <div className="mt-4 grid gap-3">
              <button type="button" disabled={isSalvando} onClick={() => salvar("publicado")} className="inline-flex min-h-11 cursor-pointer items-center justify-center gap-2 rounded-full bg-brand-action px-4 text-sm font-semibold text-white transition-colors hover:bg-brand-hover disabled:opacity-60">
                {isSalvando ? <Loader2 aria-hidden className="size-4 animate-spin" /> : null}
                {estaNoAr ? "Publicar alterações" : "Publicar"}
              </button>
              <button type="button" disabled={isSalvando} onClick={() => salvar("rascunho")} className="inline-flex min-h-11 cursor-pointer items-center justify-center rounded-full border border-line px-4 text-sm font-semibold text-ink transition-colors hover:border-brand-action hover:text-brand-action disabled:opacity-60">
                Salvar rascunho
              </button>
            </div>
            {aviso ? (
              <p role={aviso.tipo === "erro" ? "alert" : "status"} className={`mt-4 text-sm ${aviso.tipo === "erro" ? "text-brand-hover" : "text-emerald-700"}`}>
                {aviso.texto}
              </p>
            ) : null}
          </div>

          <div className="rounded-2xl border border-line bg-white p-5">
            <label htmlFor="data" className={ROTULO}>Data de publicação</label>
            <input id="data" type="date" value={date} onChange={(e) => setDate(e.target.value)} className={CAMPO} />
            <button type="button" onClick={() => setDate(hoje())} className="mt-2 inline-flex cursor-pointer items-center gap-1.5 text-xs font-semibold text-brand-action hover:underline">
              <CalendarCheck aria-hidden className="size-3.5" /> Usar a data de hoje
            </button>
            <p className={AJUDA}>Atualizou um artigo antigo? Use a data de hoje para ele voltar ao topo do blog.</p>

            <label htmlFor="area" className={`${ROTULO} mt-5`}>Área de atuação</label>
            <select id="area" value={area} onChange={(e) => setArea(e.target.value)} className={CAMPO}>
              <option value="">Sem área</option>
              {AREAS_NAV.map((a) => (
                <option key={a.slug} value={a.slug}>{a.nome}</option>
              ))}
            </select>
            <p className={AJUDA}>O artigo também aparece na página da área.</p>

            <label htmlFor="categoria" className={`${ROTULO} mt-5`}>Categoria</label>
            <input id="categoria" list="categorias" value={category} onChange={(e) => setCategory(e.target.value)} className={CAMPO} />
            <datalist id="categorias">
              {categorias.map((c) => (
                <option key={c} value={c} />
              ))}
            </datalist>
          </div>

          <div className="rounded-2xl border border-line bg-white p-5">
            <span className={ROTULO}>Imagem de capa</span>
            {cover ? (
              <div className="mt-3">
                {/* eslint-disable-next-line @next/next/no-img-element -- prévia no painel */}
                <img src={cover} alt="" className="aspect-[3/2] w-full rounded-xl object-cover" />
                <button type="button" onClick={() => setCover("")} className="mt-2 inline-flex cursor-pointer items-center gap-1.5 text-xs font-semibold text-brand-hover hover:underline">
                  <Trash2 aria-hidden className="size-3.5" /> Remover capa
                </button>
              </div>
            ) : null}
            <label className="mt-3 flex min-h-11 cursor-pointer items-center justify-center gap-2 rounded-full border border-dashed border-line px-4 text-sm font-semibold text-ink hover:border-brand-action hover:text-brand-action">
              {isEnviandoCapa ? <Loader2 aria-hidden className="size-4 animate-spin" /> : <ImagePlus aria-hidden className="size-4" />}
              {cover ? "Trocar imagem" : "Enviar imagem"}
              <input type="file" accept="image/jpeg,image/png,image/webp" className="sr-only" disabled={isEnviandoCapa} onChange={(e) => handleCapa(e.target.files?.[0])} />
            </label>
            <p className={AJUDA}>Horizontal, de preferência 1600 × 1067 px. Sem capa, o site usa uma foto do escritório.</p>
            <label htmlFor="alt" className={`${ROTULO} mt-4`}>Descrição da imagem</label>
            <input id="alt" value={coverAlt} maxLength={LIMITES.alt} onChange={(e) => setCoverAlt(e.target.value)} className={CAMPO} />
          </div>
        </aside>
      </div>
    </div>
  );
}

function rotuloStatus(status: ValoresArtigo["status"], isMdx: boolean): string {
  if (status === "publicado") return "no ar";
  if (status === "oculto") return "fora do ar";
  if (status === "rascunho") return isMdx ? "no ar (versão original), com rascunho" : "rascunho";
  return isMdx ? "no ar (versão original)" : "novo";
}
