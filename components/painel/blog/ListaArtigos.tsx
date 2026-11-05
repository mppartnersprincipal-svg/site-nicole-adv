"use client";

import { useMemo, useState, useTransition } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ExternalLink, Pencil, Plus, Search } from "lucide-react";
import { alterarStatus, excluirOuDescartar } from "@/app/(painel)/admin/blog/actions";
import type { ItemLista, Situacao } from "@/lib/blog-admin";
import { AREAS_NAV } from "@/lib/nav";

const ROTULO: Record<Situacao, { texto: string; classe: string }> = {
  "no-ar": { texto: "No ar", classe: "bg-emerald-50 text-emerald-800" },
  "no-ar-editado": { texto: "No ar · editado", classe: "bg-emerald-50 text-emerald-800" },
  "edicao-rascunho": { texto: "No ar · rascunho pendente", classe: "bg-amber-50 text-amber-800" },
  rascunho: { texto: "Rascunho", classe: "bg-amber-50 text-amber-800" },
  oculto: { texto: "Fora do ar", classe: "bg-neutral-100 text-neutral-600" },
};

type Filtro = "todos" | "no-ar" | "rascunhos" | "oculto" | "painel";

const FILTROS: { id: Filtro; nome: string; teste: (i: ItemLista) => boolean }[] = [
  { id: "todos", nome: "Todos", teste: () => true },
  { id: "no-ar", nome: "No ar", teste: (i) => i.situacao.startsWith("no-ar") || i.situacao === "edicao-rascunho" },
  { id: "rascunhos", nome: "Rascunhos", teste: (i) => i.situacao === "rascunho" || i.situacao === "edicao-rascunho" },
  { id: "oculto", nome: "Fora do ar", teste: (i) => i.situacao === "oculto" },
  { id: "painel", nome: "Criados no painel", teste: (i) => i.origem === "painel" },
];

const POR_PAGINA = 40;
const NOME_AREA = new Map(AREAS_NAV.map((a) => [a.slug, a.nome]));
const semAcento = (s: string) => s.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase();
const fmtData = (iso: string) => new Date(`${iso.slice(0, 10)}T12:00:00Z`).toLocaleDateString("pt-BR", { timeZone: "UTC" });

export function ListaArtigos({ itens }: { itens: ItemLista[] }) {
  const router = useRouter();
  const [busca, setBusca] = useState("");
  const [filtro, setFiltro] = useState<Filtro>("todos");
  const [limite, setLimite] = useState(POR_PAGINA);
  const [erro, setErro] = useState<string | null>(null);
  const [emAndamento, setEmAndamento] = useState<string | null>(null);
  const [, startTransition] = useTransition();

  const filtrados = useMemo(() => {
    const termo = semAcento(busca.trim());
    const teste = FILTROS.find((f) => f.id === filtro)!.teste;
    return itens.filter((i) => teste(i) && (!termo || semAcento(`${i.title} ${i.slug}`).includes(termo)));
  }, [itens, busca, filtro]);

  function executar(slug: string, acao: () => Promise<{ ok: boolean; erro?: string }>) {
    setErro(null);
    setEmAndamento(slug);
    startTransition(async () => {
      const r = await acao();
      setEmAndamento(null);
      if (!r.ok) setErro(r.erro ?? "Não foi possível concluir.");
      else router.refresh();
    });
  }

  function handleTirarDoAr(i: ItemLista) {
    if (!window.confirm(`Tirar do ar "${i.title}"? O endereço passa a dar "página não encontrada" até você publicar de novo.`)) return;
    executar(i.slug, () => alterarStatus(i.slug, "oculto"));
  }

  function handleExcluir(i: ItemLista) {
    const pergunta =
      i.origem === "mdx"
        ? `Descartar as edições de "${i.title}" e voltar à versão original do site?`
        : `Excluir de vez "${i.title}"? Isso não pode ser desfeito.`;
    if (!window.confirm(pergunta)) return;
    executar(i.slug, () => excluirOuDescartar(i.slug));
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="font-sans text-2xl font-bold text-ink">Artigos do blog</h1>
          <p className="mt-1 text-sm text-ink-muted">
            {itens.length} artigos. Antes de escrever sobre um tema, procure aqui: se já existir, atualize o artigo em vez de criar outro.
          </p>
        </div>
        <Link href="/admin/blog/novo" className="inline-flex min-h-11 items-center gap-2 rounded-full bg-brand-action px-5 text-sm font-semibold text-white transition-colors hover:bg-brand-hover">
          <Plus aria-hidden className="size-4" /> Novo artigo
        </Link>
      </div>

      <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
        <label className="relative flex-1">
          <span className="sr-only">Buscar artigo</span>
          <Search aria-hidden className="pointer-events-none absolute top-1/2 left-4 size-4 -translate-y-1/2 text-ink-muted" />
          <input
            value={busca}
            onChange={(e) => {
              setBusca(e.target.value);
              setLimite(POR_PAGINA);
            }}
            placeholder="Buscar por título ou tema (ex.: férias, FGTS, aposentadoria)"
            className="min-h-11 w-full rounded-full border border-line bg-white pr-4 pl-11 text-ink outline-none focus:border-brand-action focus:ring-2 focus:ring-champanhe-400"
          />
        </label>
        <div role="group" aria-label="Filtrar" className="flex flex-wrap gap-2">
          {FILTROS.map((f) => (
            <button
              key={f.id}
              type="button"
              aria-pressed={filtro === f.id}
              onClick={() => {
                setFiltro(f.id);
                setLimite(POR_PAGINA);
              }}
              className={`min-h-9 cursor-pointer rounded-full px-3.5 text-sm font-semibold transition-colors ${
                filtro === f.id ? "bg-bordo-900 text-white" : "border border-line bg-white text-ink hover:border-brand-action"
              }`}
            >
              {f.nome}
            </button>
          ))}
        </div>
      </div>

      {erro ? (
        <p role="alert" className="rounded-xl bg-brand-tint px-4 py-3 text-sm text-brand-hover">
          {erro}
        </p>
      ) : null}

      <ul className="divide-y divide-line overflow-hidden rounded-2xl border border-line bg-white">
        {filtrados.slice(0, limite).map((i) => {
          const rotulo = ROTULO[i.situacao];
          const noAr = i.situacao !== "oculto" && i.situacao !== "rascunho";
          const isOcupado = emAndamento === i.slug;
          return (
            <li key={i.slug} className={`flex flex-col gap-3 px-5 py-4 sm:flex-row sm:items-center sm:gap-6 ${isOcupado ? "opacity-50" : ""}`}>
              <div className="min-w-0 flex-1">
                <Link href={`/admin/blog/${i.slug}`} className="font-semibold text-ink hover:text-brand-action">
                  {i.title}
                </Link>
                <p className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-ink-muted">
                  <span className={`rounded-full px-2 py-0.5 font-semibold ${rotulo.classe}`}>{rotulo.texto}</span>
                  <span>{fmtData(i.date)}</span>
                  {i.area ? <span>{NOME_AREA.get(i.area) ?? i.area}</span> : null}
                  {i.origem === "painel" ? <span>criado no painel</span> : null}
                </p>
              </div>
              <div className="flex shrink-0 flex-wrap items-center gap-2 text-sm font-semibold">
                <Link href={`/admin/blog/${i.slug}`} className="inline-flex min-h-9 items-center gap-1.5 rounded-full border border-line px-3 text-ink hover:border-brand-action hover:text-brand-action">
                  <Pencil aria-hidden className="size-3.5" /> Editar
                </Link>
                {noAr ? (
                  <a href={`/blog/${i.slug}`} target="_blank" rel="noopener noreferrer" className="inline-flex min-h-9 items-center gap-1.5 rounded-full px-3 text-ink-muted hover:text-brand-action">
                    Ver <ExternalLink aria-hidden className="size-3.5" />
                  </a>
                ) : null}
                {noAr ? (
                  <button type="button" disabled={isOcupado} onClick={() => handleTirarDoAr(i)} className="min-h-9 cursor-pointer rounded-full px-3 text-ink-muted hover:text-brand-hover">
                    Tirar do ar
                  </button>
                ) : (
                  <button type="button" disabled={isOcupado} onClick={() => executar(i.slug, () => alterarStatus(i.slug, "publicado"))} className="min-h-9 cursor-pointer rounded-full px-3 text-brand-action hover:underline">
                    Publicar
                  </button>
                )}
                {i.editadoEm ? (
                  <button type="button" disabled={isOcupado} onClick={() => handleExcluir(i)} className="min-h-9 cursor-pointer rounded-full px-3 text-ink-muted hover:text-brand-hover">
                    {i.origem === "mdx" ? "Descartar edição" : "Excluir"}
                  </button>
                ) : null}
              </div>
            </li>
          );
        })}
        {filtrados.length === 0 ? <li className="px-5 py-10 text-center text-sm text-ink-muted">Nenhum artigo encontrado.</li> : null}
      </ul>

      {filtrados.length > limite ? (
        <div className="text-center">
          <button type="button" onClick={() => setLimite((l) => l + POR_PAGINA)} className="min-h-11 cursor-pointer rounded-full border border-line bg-white px-5 text-sm font-semibold text-ink hover:border-brand-action">
            Mostrar mais ({filtrados.length - limite} restantes)
          </button>
        </div>
      ) : null}
    </div>
  );
}
