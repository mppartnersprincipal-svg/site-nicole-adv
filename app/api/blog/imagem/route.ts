import { randomUUID } from "node:crypto";
import { NextResponse } from "next/server";
import sharp from "sharp";
import { BancoIndisponivel, subirImagem } from "@/lib/blog-banco";
import { SEM_CACHE, sessaoValida } from "@/lib/painel/sessao";

/**
 * Upload de imagem do painel do blog (capa ou corpo). Só com sessão do blog.
 * O navegador já reduz a imagem antes de enviar (limite de corpo da Vercel: 4,5 MB);
 * aqui ela é validada pelo conteúdo (sharp), redimensionada e convertida para WebP sem metadados (EXIF/GPS).
 */

const MAX_BYTES = 4 * 1024 * 1024;
const LARGURA = { capa: 1600, corpo: 1400 } as const;
const FORMATOS_ACEITOS = new Set(["jpeg", "png", "webp"]);
/** 40 MP: sobra para fotos de celular (≈12–48 MP já reduzidas no navegador) e barra "bombas" de 16000×16000 px. */
const MAX_PIXELS = 40_000_000;
const OPCOES_SHARP = { limitInputPixels: MAX_PIXELS, animated: false, failOn: "error" } as const;

const json = (body: object, status: number) => NextResponse.json(body, { status, headers: SEM_CACHE });

export async function POST(request: Request) {
  if (!(await sessaoValida("blog"))) return json({ error: "Sessão expirada. Entre de novo." }, 401);

  let form: FormData;
  try {
    form = await request.formData();
  } catch {
    return json({ error: "Envio inválido." }, 400);
  }
  const arquivo = form.get("arquivo");
  const tipo = form.get("tipo") === "capa" ? "capa" : "corpo";
  if (!(arquivo instanceof File)) return json({ error: "Nenhuma imagem enviada." }, 400);
  if (arquivo.size > MAX_BYTES) return json({ error: "Imagem grande demais (máx. 4 MB)." }, 413);

  try {
    const entrada = Buffer.from(await arquivo.arrayBuffer());
    const meta = await sharp(entrada, OPCOES_SHARP).metadata();
    if (!meta.format || !FORMATOS_ACEITOS.has(meta.format)) {
      return json({ error: "Formato não aceito. Use JPG, PNG ou WebP." }, 415);
    }
    if (!meta.width || !meta.height || meta.width * meta.height > MAX_PIXELS) {
      return json({ error: "Imagem com resolução grande demais. Reduza e tente de novo." }, 413);
    }
    const webp = await sharp(entrada, OPCOES_SHARP)
      .rotate()
      .resize({ width: LARGURA[tipo], withoutEnlargement: true })
      .webp({ quality: 80 })
      .toBuffer();
    const info = await sharp(webp).metadata();
    const mes = new Date().toISOString().slice(0, 7);
    const url = await subirImagem(`${tipo}/${mes}/${randomUUID()}.webp`, webp);
    return json({ url, width: info.width, height: info.height }, 200);
  } catch (e) {
    if (e instanceof BancoIndisponivel) return json({ error: "Não foi possível guardar a imagem agora. Tente de novo em instantes." }, 503);
    return json({ error: "Não foi possível processar a imagem. Tente outro arquivo." }, 422);
  }
}
