import type { ReactNode } from "react";
import { LoginPainel } from "@/components/painel/LoginPainel";
import { PainelShell } from "@/components/painel/PainelShell";
import { bancoBlogConfigurado } from "@/lib/blog-banco";
import { sessaoValida } from "@/lib/painel/sessao";

/**
 * Protege as páginas do admin do blog: sem sessão do blog mostra o login; sem banco, explica o que falta.
 * (As server actions e a rota de upload conferem a sessão de novo por conta própria.)
 */
export async function PortaoBlog({ children }: { children: () => Promise<ReactNode> }) {
  if (!(await sessaoValida("blog"))) {
    return (
      <PainelShell isLogado={false} escopo="blog">
        <LoginPainel escopo="blog" />
      </PainelShell>
    );
  }
  if (!bancoBlogConfigurado()) {
    return (
      <PainelShell isLogado escopo="blog">
        <p className="rounded-2xl border border-line bg-white p-8 text-ink">
          O painel do blog precisa do banco de dados (SUPABASE_URL e SUPABASE_SERVICE_ROLE_KEY) neste ambiente.
        </p>
      </PainelShell>
    );
  }
  return (
    <PainelShell isLogado escopo="blog">
      {await children()}
    </PainelShell>
  );
}

export function CarregandoBlog() {
  return (
    <PainelShell isLogado={false} escopo="blog">
      <div role="status" aria-label="Carregando" className="h-96 animate-pulse rounded-2xl border border-line bg-white" />
    </PainelShell>
  );
}
