import type { Metadata } from "next";
import { Suspense } from "react";
import { ListaArtigos } from "@/components/painel/blog/ListaArtigos";
import { CarregandoBlog, PortaoBlog } from "@/components/painel/blog/PortaoBlog";
import { listarParaPainel } from "@/lib/blog-admin";

export const metadata: Metadata = {
  title: "Blog · painel",
  robots: { index: false, follow: false, nocache: true },
};

/** Painel do blog do escritório: lista, busca e ações rápidas. Fora de app/(site): sem GTM nem chrome do site. */
export default function AdminBlogPage() {
  return (
    <Suspense fallback={<CarregandoBlog />}>
      <PortaoBlog>
        {async () => {
          try {
            return <ListaArtigos itens={await listarParaPainel()} />;
          } catch (e) {
            return (
              <p role="alert" className="rounded-2xl border border-line bg-white p-8 text-ink">
                {e instanceof Error ? e.message : "Não foi possível carregar os artigos."}
              </p>
            );
          }
        }}
      </PortaoBlog>
    </Suspense>
  );
}
