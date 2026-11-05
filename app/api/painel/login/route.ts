import { criarRotaLogin } from "@/lib/painel/rota-login";

/** Login do /dashboard (DASHBOARD_PASSWORD). Lógica compartilhada com o login do blog em lib/painel/rota-login.ts. */
const rota = criarRotaLogin("painel");

export const GET = rota.GET;
export const POST = rota.POST;
export const DELETE = rota.DELETE;
