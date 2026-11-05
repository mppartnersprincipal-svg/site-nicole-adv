import "server-only";
import { cookies } from "next/headers";
import { NextResponse } from "next/server";
import { SESSAO_DIAS, authConfigurada, cookieDo, emitirToken, senhaCorreta, type Escopo } from "@/lib/painel/auth";
import { SEM_CACHE, sessaoValida } from "@/lib/painel/sessao";
import { supabaseServidor } from "@/lib/painel/supabase";
import {
  hashDoIp,
  ipDoCliente,
  mensagemMuitasTentativas,
  registrarTentativa,
  verificarLimite,
} from "@/lib/painel/limite-login";

/** Atraso fixo em toda tentativa: freia força bruta trivial sem revelar se a senha estava perto. */
const ATRASO_MS = 400;
const TAMANHO_MAX_CORPO = 1_000;

/**
 * Tentativas em andamento por IP (por instância). O limite por falhas só enxerga tentativas já concluídas;
 * sem isto, uma rajada de POSTs simultâneos passaria inteira pela checagem antes de a 1ª falha ser gravada.
 */
const MAX_SIMULTANEAS = 2;
const emAndamento = new Map<string, number>();

const json = (body: object, status: number, extras: Record<string, string> = {}) =>
  NextResponse.json(body, { status, headers: { ...SEM_CACHE, ...extras } });

/**
 * Handlers GET/POST/DELETE de um login por senha única (painel ou blog).
 * GET → { autenticado } · POST { password } → cookie httpOnly de 30 dias · DELETE → sai.
 * Máx. 5 falhas por IP a cada 15 min (somando os dois logins) → 429 + Retry-After.
 */
export function criarRotaLogin(escopo: Escopo) {
  async function GET() {
    return json({ autenticado: await sessaoValida(escopo), configurado: authConfigurada(process.env, escopo) }, 200);
  }

  async function POST(request: Request) {
    if (!authConfigurada(process.env, escopo)) {
      // Resposta pública: não revela nomes de variáveis. O que falta está em docs/DASHBOARD.md e docs/BLOG-ADMIN.md
      return json({ error: "Login ainda não configurado. Avise a equipe da MP Assessoria." }, 503);
    }
    const db = supabaseServidor();
    const ipHash = hashDoIp(ipDoCliente((nome) => request.headers.get(nome)));
    if ((emAndamento.get(ipHash) ?? 0) >= MAX_SIMULTANEAS) {
      return json({ error: mensagemMuitasTentativas(60) }, 429, { "Retry-After": "60" });
    }
    emAndamento.set(ipHash, (emAndamento.get(ipHash) ?? 0) + 1);
    try {
      return await tentarLogin(request, db, ipHash);
    } finally {
      const restantes = (emAndamento.get(ipHash) ?? 1) - 1;
      if (restantes > 0) emAndamento.set(ipHash, restantes);
      else emAndamento.delete(ipHash);
    }
  }

  async function tentarLogin(request: Request, db: ReturnType<typeof supabaseServidor>, ipHash: string) {
    const esperar = await verificarLimite(db, ipHash);
    if (esperar > 0) return json({ error: mensagemMuitasTentativas(esperar) }, 429, { "Retry-After": String(esperar) });

    const texto = await request.text();
    let senha: unknown = null;
    if (texto.length <= TAMANHO_MAX_CORPO) {
      try {
        senha = (JSON.parse(texto) as { password?: unknown })?.password;
      } catch {
        senha = null;
      }
    }
    await new Promise((r) => setTimeout(r, ATRASO_MS));
    if (!senhaCorreta(senha, process.env, escopo)) {
      await registrarTentativa(db, ipHash, false);
      return json({ error: "Senha incorreta." }, 401);
    }
    await registrarTentativa(db, ipHash, true);

    const jar = await cookies();
    jar.set(cookieDo(escopo), emitirToken(process.env, Date.now(), escopo), {
      httpOnly: true,
      secure: process.env.NODE_ENV === "production",
      sameSite: "strict",
      path: "/",
      maxAge: SESSAO_DIAS * 24 * 60 * 60,
    });
    return json({ ok: true }, 200);
  }

  async function DELETE() {
    const jar = await cookies();
    jar.delete(cookieDo(escopo));
    return json({ ok: true }, 200);
  }

  return { GET, POST, DELETE };
}
