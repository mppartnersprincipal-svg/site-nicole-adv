/**
 * Logins internos por senha única → token HMAC com validade, guardado em cookie httpOnly
 * (o JavaScript da página nunca vê o token). Dois escopos independentes:
 * - painel (/dashboard): DASHBOARD_PASSWORD, cookie nicoli_painel
 * - blog (/admin/blog, escritório publica artigos): BLOG_PASSWORD, cookie nicoli_blog
 * O HMAC usa o mesmo DASHBOARD_SECRET, mas assina o escopo junto: o token de um não abre o outro.
 * Os dois logins dividem o limite de tentativas por IP (lib/painel/limite-login.ts).
 * As variáveis são lidas a cada chamada para valer logo após o redeploy.
 */
import { createHmac, timingSafeEqual } from "node:crypto";

export type Escopo = "painel" | "blog";

const CONFIG: Record<Escopo, { cookie: string; varSenha: string }> = {
  painel: { cookie: "nicoli_painel", varSenha: "DASHBOARD_PASSWORD" },
  blog: { cookie: "nicoli_blog", varSenha: "BLOG_PASSWORD" },
};

export const COOKIE_PAINEL = CONFIG.painel.cookie;
export const COOKIE_BLOG = CONFIG.blog.cookie;
export const cookieDo = (escopo: Escopo): string => CONFIG[escopo].cookie;
export const SESSAO_DIAS = 30;
const SESSAO_MS = SESSAO_DIAS * 24 * 60 * 60 * 1000;
const SENHA_MIN = 8;
const SEGREDO_MIN = 16;

type Env = Record<string, string | undefined>;

const senha = (env: Env, escopo: Escopo) => env[CONFIG[escopo].varSenha] ?? "";
const segredo = (env: Env) => env.DASHBOARD_SECRET ?? "";

export function authConfigurada(env: Env = process.env, escopo: Escopo = "painel"): boolean {
  return senha(env, escopo).length >= SENHA_MIN && segredo(env).length >= SEGREDO_MIN;
}

/**
 * O painel assina só a validade (tokens já emitidos continuam válidos). O blog assina "blog:validade:senha":
 * trocar BLOG_PASSWORD derruba as sessões do blog na hora (ex.: alguém saiu do escritório), sem afetar o painel.
 * A senha só entra no HMAC; nunca vai para o cookie.
 */
function assinar(exp: string, env: Env, escopo: Escopo): string {
  const payload = escopo === "painel" ? exp : `${escopo}:${exp}:${senha(env, escopo)}`;
  return createHmac("sha256", segredo(env)).update(payload).digest("base64url");
}

function iguais(a: string, b: string): boolean {
  const ba = Buffer.from(a);
  const bb = Buffer.from(b);
  return ba.length === bb.length && timingSafeEqual(ba, bb);
}

export function senhaCorreta(candidata: unknown, env: Env = process.env, escopo: Escopo = "painel"): boolean {
  return authConfigurada(env, escopo) && typeof candidata === "string" && iguais(candidata, senha(env, escopo));
}

export function emitirToken(env: Env = process.env, agora = Date.now(), escopo: Escopo = "painel"): string {
  const exp = String(agora + SESSAO_MS);
  return `${exp}.${assinar(exp, env, escopo)}`;
}

export function tokenValido(
  token: string | undefined,
  env: Env = process.env,
  agora = Date.now(),
  escopo: Escopo = "painel",
): boolean {
  if (!authConfigurada(env, escopo) || typeof token !== "string") return false;
  const [exp, sig, ...resto] = token.split(".");
  if (!exp || !sig || resto.length > 0 || !/^\d+$/.test(exp)) return false;
  if (Number(exp) < agora) return false;
  return iguais(assinar(exp, env, escopo), sig);
}
