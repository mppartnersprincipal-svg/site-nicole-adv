import type { Metadata } from "next";
import { Suspense } from "react";
import { EditorArtigo } from "@/components/painel/blog/EditorArtigo";
import { CarregandoBlog, PortaoBlog } from "@/components/painel/blog/PortaoBlog";
import { categoriasExistentes } from "@/lib/blog-admin";

export const metadata: Metadata = {
  title: "Novo artigo · painel",
  robots: { index: false, follow: false, nocache: true },
};

export default function NovoArtigoPage() {
  return (
    <Suspense fallback={<CarregandoBlog />}>
      <PortaoBlog>{async () => <EditorArtigo inicial={null} categorias={await categoriasExistentes()} />}</PortaoBlog>
    </Suspense>
  );
}
