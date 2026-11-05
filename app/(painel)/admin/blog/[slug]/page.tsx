import type { Metadata } from "next";
import { Suspense } from "react";
import Link from "next/link";
import { EditorArtigo } from "@/components/painel/blog/EditorArtigo";
import { CarregandoBlog, PortaoBlog } from "@/components/painel/blog/PortaoBlog";
import { carregarParaEditor, categoriasExistentes } from "@/lib/blog-admin";

export const metadata: Metadata = {
  title: "Editar artigo · painel",
  robots: { index: false, follow: false, nocache: true },
};

export default function EditarArtigoPage({ params }: { params: Promise<{ slug: string }> }) {
  return (
    <Suspense fallback={<CarregandoBlog />}>
      <PortaoBlog>
        {async () => {
          const { slug } = await params;
          const [artigo, categorias] = await Promise.all([carregarParaEditor(slug), categoriasExistentes()]);
          if (!artigo) {
            return (
              <div className="rounded-2xl border border-line bg-white p-8 text-ink">
                Artigo não encontrado.{" "}
                <Link href="/admin/blog" className="font-semibold text-brand-action underline">
                  Voltar para a lista
                </Link>
              </div>
            );
          }
          // key: ao trocar de artigo, o formulário (e o editor) recomeça do zero
          return <EditorArtigo key={slug} inicial={artigo} categorias={categorias} />;
        }}
      </PortaoBlog>
    </Suspense>
  );
}
