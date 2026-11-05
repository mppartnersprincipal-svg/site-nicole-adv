import sanitizeHtml from "sanitize-html";
import { unified } from "unified";
import remarkParse from "remark-parse";
import remarkGfm from "remark-gfm";
import remarkRehype from "remark-rehype";
import rehypeStringify from "rehype-stringify";

/**
 * HTML dos artigos editados no painel do blog (TipTap).
 * Sanitizado ao salvar E ao exibir (allowlist): mesmo com login, nada de script, estilo inline,
 * eventos ou URLs javascript:. Vídeo só do YouTube (modo sem cookies).
 */

/** Domínio do site seguido de fim, "/", "?" ou "#" (não casa "nicoliadvogados.adv.br.evil.com" nem "...adv.br@x"). */
const PROPRIO_SITE = /^https?:\/\/(www\.)?nicoliadvogados\.adv\.br(?=[/?#]|$)/i;

const YOUTUBE =/^https:\/\/www\.youtube(-nocookie)?\.com\/embed\/[\w-]{6,20}(\?[\w=&%-]*)?$/;

const OPCOES: sanitizeHtml.IOptions = {
  allowedTags: [
    "h2", "h3", "h4", "p", "br", "hr", "strong", "b", "em", "i", "u", "s", "a", "ul", "ol", "li",
    "blockquote", "code", "pre", "img", "figure", "figcaption", "table", "thead", "tbody", "tr", "th", "td",
    "iframe", "div",
  ],
  allowedAttributes: {
    a: ["href", "target", "rel"],
    img: ["src", "alt", "title", "width", "height"],
    iframe: ["src", "width", "height", "allow", "allowfullscreen", "title"],
    div: ["data-youtube-video"],
    th: ["colspan", "rowspan"],
    td: ["colspan", "rowspan"],
    ol: ["start"],
  },
  allowedSchemes: ["https", "http", "mailto", "tel"],
  allowedSchemesByTag: { img: ["https"] },
  allowProtocolRelative: false,
  exclusiveFilter: (frame) => frame.tag === "iframe" && !YOUTUBE.test(frame.attribs.src ?? ""),
  transformTags: {
    // h1 é o título da página: no corpo vira h2 (hierarquia de headings correta para SEO)
    h1: "h2",
    a: (tagName, attribs): sanitizeHtml.Tag => {
      const href = (attribs.href ?? "").trim();
      if (!href) return { tagName, attribs: {} };
      if (PROPRIO_SITE.test(href)) {
        // Link absoluto para o próprio site vira relativo (sem nova aba)
        const relativo = href.replace(PROPRIO_SITE, "") || "/";
        // "/\x" e "//x" o navegador lê como outro domínio: trata como externo
        if (!/^\/[/\\]/.test(relativo)) return { tagName, attribs: { href: relativo } };
      }
      const externo = /^(https?:)?\/\//i.test(href) || /^https?:/i.test(href);
      return { tagName, attribs: externo ? { href, target: "_blank", rel: "noopener noreferrer" } : { href } };
    },
    img: (tagName, attribs) => ({ tagName, attribs: { ...attribs, loading: "lazy", decoding: "async" } }),
    iframe: (tagName, attribs) => ({
      tagName,
      attribs: {
        src: (attribs.src ?? "").replace("https://www.youtube.com/", "https://www.youtube-nocookie.com/"),
        width: "640",
        height: "360",
        title: attribs.title || "Vídeo do YouTube",
        allow: "accelerometer; encrypted-media; gyroscope; picture-in-picture",
        allowfullscreen: "true",
      },
    }),
  },
};

// O transform de img adiciona loading/decoding: liberados só na saída
const OPCOES_SAIDA: sanitizeHtml.IOptions = {
  ...OPCOES,
  allowedAttributes: { ...OPCOES.allowedAttributes, img: ["src", "alt", "title", "width", "height", "loading", "decoding"] },
};

export function sanitizarHtml(html: string): string {
  return sanitizeHtml(html, OPCOES_SAIDA).trim();
}

/** Texto puro (tempo de leitura, contagem de palavras). */
export function textoDoHtml(html: string): string {
  // Fim de bloco vira espaço antes de tirar as tags, senão "<p>a</p><p>b</p>" viraria "ab"
  const comEspacos = html.replace(/<\/(p|h[1-6]|li|blockquote|div|figcaption|tr|td|th)>|<br\s*\/?>/gi, " $&");
  return sanitizeHtml(comEspacos, { allowedTags: [], allowedAttributes: {} }).replace(/\s+/g, " ").trim();
}

/** Converte o corpo de um artigo MDX (markdown puro, sem JSX) em HTML para abrir no editor. */
export async function markdownParaHtml(markdown: string): Promise<string> {
  const arquivo = await unified()
    .use(remarkParse)
    .use(remarkGfm)
    .use(remarkRehype)
    .use(rehypeStringify)
    .process(markdown);
  return sanitizarHtml(String(arquivo));
}
