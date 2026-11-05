import { criarRotaLogin } from "@/lib/painel/rota-login";

/** Login do painel do blog (/admin/blog, senha BLOG_PASSWORD do escritório). */
const rota = criarRotaLogin("blog");

export const GET = rota.GET;
export const POST = rota.POST;
export const DELETE = rota.DELETE;
