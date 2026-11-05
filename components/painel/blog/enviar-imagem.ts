/** Reduz a imagem no navegador (limite de 4,5 MB da Vercel) e envia para /api/blog/imagem. Devolve a URL pública. */

const LADO_MAX = 2400;
const QUALIDADE_JPEG = 0.9;

async function reduzir(arquivo: File): Promise<Blob> {
  const bitmap = await createImageBitmap(arquivo);
  const escala = Math.min(1, LADO_MAX / Math.max(bitmap.width, bitmap.height));
  if (escala === 1 && arquivo.size < 3 * 1024 * 1024) {
    bitmap.close();
    return arquivo;
  }
  const canvas = document.createElement("canvas");
  canvas.width = Math.round(bitmap.width * escala);
  canvas.height = Math.round(bitmap.height * escala);
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("Seu navegador não conseguiu processar a imagem.");
  ctx.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
  bitmap.close();
  return new Promise((resolve, reject) =>
    canvas.toBlob((b) => (b ? resolve(b) : reject(new Error("Falha ao preparar a imagem."))), "image/jpeg", QUALIDADE_JPEG),
  );
}

export async function enviarImagem(arquivo: File, tipo: "capa" | "corpo"): Promise<string> {
  if (!arquivo.type.startsWith("image/")) throw new Error("Escolha um arquivo de imagem (JPG, PNG ou WebP).");
  const form = new FormData();
  form.append("arquivo", await reduzir(arquivo), "imagem");
  form.append("tipo", tipo);
  const resposta = await fetch("/api/blog/imagem", { method: "POST", body: form });
  const corpo = (await resposta.json().catch(() => ({}))) as { url?: string; error?: string };
  if (!resposta.ok || !corpo.url) throw new Error(corpo.error ?? "Falha ao enviar a imagem.");
  return corpo.url;
}
