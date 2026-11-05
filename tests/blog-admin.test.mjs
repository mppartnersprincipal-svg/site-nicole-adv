// Painel do blog: login por escopo, validação dos artigos, sanitização do HTML e a migração 0003 no PGlite.
import "./helpers/ts-resolve.mjs";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { before, describe, test } from "node:test";
import { PGlite } from "@electric-sql/pglite";

const auth = await import("../lib/painel/auth.ts");
const v = await import("../lib/blog-validacao.ts");
const html = await import("../lib/blog-html.ts");

const env = {
  DASHBOARD_PASSWORD: "senha-do-painel-1",
  BLOG_PASSWORD: "senha-do-blog-22",
  DASHBOARD_SECRET: "segredo-com-mais-de-16",
};
const AGORA = Date.UTC(2026, 10, 5, 15, 0, 0);
const AREAS = ["advogado-trabalhista", "direito-previdenciario"];

describe("login do blog (escopo separado do painel)", () => {
  test("cada escopo usa a própria senha", () => {
    assert.equal(auth.senhaCorreta("senha-do-blog-22", env, "blog"), true);
    assert.equal(auth.senhaCorreta("senha-do-painel-1", env, "blog"), false);
    assert.equal(auth.senhaCorreta("senha-do-blog-22", env, "painel"), false);
    assert.equal(auth.authConfigurada({ ...env, BLOG_PASSWORD: "" }, "blog"), false);
    assert.equal(auth.authConfigurada({ ...env, BLOG_PASSWORD: "" }, "painel"), true);
  });

  test("token do painel não abre o blog e vice-versa", () => {
    const doPainel = auth.emitirToken(env, AGORA, "painel");
    const doBlog = auth.emitirToken(env, AGORA, "blog");
    assert.equal(auth.tokenValido(doBlog, env, AGORA, "blog"), true);
    assert.equal(auth.tokenValido(doPainel, env, AGORA, "painel"), true);
    assert.equal(auth.tokenValido(doPainel, env, AGORA, "blog"), false);
    assert.equal(auth.tokenValido(doBlog, env, AGORA, "painel"), false);
  });

  test("trocar BLOG_PASSWORD derruba as sessões do blog, mas não as do painel", () => {
    const doBlog = auth.emitirToken(env, AGORA, "blog");
    const doPainel = auth.emitirToken(env, AGORA, "painel");
    const novaSenha = { ...env, BLOG_PASSWORD: "outra-senha-do-blog" };
    assert.equal(auth.tokenValido(doBlog, novaSenha, AGORA, "blog"), false);
    assert.equal(auth.tokenValido(doPainel, novaSenha, AGORA, "painel"), true);
  });

  test("tokens antigos do painel (emitidos sem escopo) continuam valendo", () => {
    assert.equal(auth.tokenValido(auth.emitirToken(env, AGORA), env, AGORA), true);
    assert.equal(auth.cookieDo("blog"), "nicoli_blog");
    assert.equal(auth.cookieDo("painel"), auth.COOKIE_PAINEL);
  });
});

const base = {
  slug: "ferias-coletivas-2027",
  title: "Férias coletivas em 2027",
  description: "O que a empresa precisa saber antes de conceder férias coletivas aos empregados.",
  area: "advogado-trabalhista",
  category: "Direito Trabalhista",
  cover: null,
  coverAlt: null,
  date: "2026-11-05",
  html: "<h2>O que são</h2><p>Texto.</p>",
  acao: "publicado",
};

describe("validação do artigo", () => {
  test("aceita um artigo completo", () => {
    const r = v.validarArtigo(base, AREAS);
    assert.equal(r.ok, true);
    assert.equal(r.valor.slug, "ferias-coletivas-2027");
  });

  test("slug: só minúsculas, números e hífens; reservados recusados", () => {
    for (const slug of ["Ferias", "férias", "a--b", "-a", "a-", "a/b", "", "novo"]) {
      assert.equal(v.validarArtigo({ ...base, slug }, AREAS).ok, false, slug);
    }
  });

  test("publicar exige resumo e texto; rascunho não", () => {
    assert.equal(v.validarArtigo({ ...base, description: "" }, AREAS).ok, false);
    assert.equal(v.validarArtigo({ ...base, html: "<p> </p>" }, AREAS).ok, false);
    assert.equal(v.validarArtigo({ ...base, description: "", html: "", acao: "rascunho" }, AREAS).ok, true);
  });

  test("recusa área, data, capa e ação inválidas", () => {
    assert.equal(v.validarArtigo({ ...base, area: "inventada" }, AREAS).ok, false);
    assert.equal(v.validarArtigo({ ...base, date: "2026-02-30" }, AREAS).ok, false);
    assert.equal(v.validarArtigo({ ...base, cover: "https://evil.com/x.webp" }, AREAS).ok, false);
    assert.equal(v.validarArtigo({ ...base, cover: "/images/../../etc/passwd.webp" }, AREAS).ok, false);
    assert.equal(v.validarArtigo({ ...base, acao: "apagar" }, AREAS).ok, false);
    assert.equal(v.validarArtigo(null, AREAS).ok, false);
  });

  test("capa: só o formato que o upload gera no bucket do projeto, ou imagem local", () => {
    const pasta = "https://khipnjfbxjgvmjvyxero.supabase.co/storage/v1/object/public/nicoli-blog";
    const uuid = "3f2b8c1e-9a4d-4e6f-8b2a-1c3d5e7f9a0b";
    assert.equal(v.capaValida(`${pasta}/capa/2026-11/${uuid}.webp`), true);
    assert.equal(v.capaValida("/images/blog/ferias.webp"), true);
    for (const ruim of [
      `https://outroprojeto.supabase.co/storage/v1/object/public/nicoli-blog/capa/2026-11/${uuid}.webp`,
      `${pasta}/capa/2026-11/../../outro-bucket/${uuid}.webp`,
      `${pasta}/capa/2026-11/${uuid}.png`,
      "/images/../segredo.webp",
    ]) {
      assert.equal(v.capaValida(ruim), false, ruim);
    }
    assert.equal(v.validarArtigo({ ...base, category: "x".repeat(81) }, AREAS).ok, false);
  });

  test("slugify e hoje no fuso de Goiânia", () => {
    assert.equal(v.slugify("Férias: o que muda em 2027?"), "ferias-o-que-muda-em-2027");
    assert.equal(v.hoje(new Date("2026-11-06T02:30:00Z")), "2026-11-05"); // 23h30 em Goiânia
  });
});

describe("sanitização do HTML do editor", () => {
  test("remove script, eventos, estilo e javascript:", () => {
    const sujo = `<p onclick="x()" style="color:red">Oi<script>alert(1)</script></p><a href="javascript:alert(1)">x</a><img src="x" onerror="y()">`;
    const limpo = html.sanitizarHtml(sujo);
    assert.doesNotMatch(limpo, /script|onclick|onerror|style=|javascript:/i);
    assert.match(limpo, /<p>Oi<\/p>/);
  });

  test("h1 vira h2; link externo abre em nova aba; link do próprio site vira relativo", () => {
    const limpo = html.sanitizarHtml(
      `<h1>T</h1><a href="https://www.gov.br/inss">INSS</a><a href="https://nicoliadvogados.adv.br/blog/fgts">FGTS</a>`,
    );
    assert.match(limpo, /<h2>T<\/h2>/);
    assert.match(limpo, /href="https:\/\/www\.gov\.br\/inss" target="_blank" rel="noopener noreferrer"/);
    assert.match(limpo, /<a href="\/blog\/fgts">FGTS<\/a>/);
  });

  test("domínio parecido com o do site continua externo; link vazio perde o href", () => {
    const parecido = html.sanitizarHtml(`<a href="https://nicoliadvogados.adv.br.evil.com/x">x</a>`);
    assert.match(parecido, /href="https:\/\/nicoliadvogados\.adv\.br\.evil\.com\/x" target="_blank"/);
    assert.doesNotMatch(html.sanitizarHtml(`<a href="https://nicoliadvogados.adv.br//evil.com">x</a>`), /href="\/\//);
    assert.equal(html.sanitizarHtml(`<a href="">x</a>`), "<a>x</a>");
  });

  test("iframe só do YouTube (e vira youtube-nocookie)", () => {
    const yt = html.sanitizarHtml(`<div data-youtube-video><iframe src="https://www.youtube.com/embed/dQw4w9WgXcQ"></iframe></div>`);
    assert.match(yt, /src="https:\/\/www\.youtube-nocookie\.com\/embed\/dQw4w9WgXcQ"/);
    assert.equal(html.sanitizarHtml(`<iframe src="https://evil.com/embed/x"></iframe>`), "");
  });

  test("imagem só https, com lazy loading", () => {
    assert.match(html.sanitizarHtml(`<img src="https://x.supabase.co/a.webp" alt="a">`), /loading="lazy"/);
    assert.doesNotMatch(html.sanitizarHtml(`<img src="data:image/png;base64,AAA">`), /data:/);
  });

  test("markdown dos posts antigos abre no editor como HTML", async () => {
    const r = await html.markdownParaHtml("## Seção\n\nTexto com **negrito** e [link](/blog/fgts).\n\n- item");
    assert.match(r, /<h2>Seção<\/h2>/);
    assert.match(r, /<strong>negrito<\/strong>/);
    assert.match(r, /<a href="\/blog\/fgts">link<\/a>/);
    assert.match(r, /<li>item<\/li>/);
    assert.equal(html.textoDoHtml("<p>um <b>dois</b></p><p>três</p>"), "um dois três");
  });
});

describe("migração 0003 (nicoli_blog_posts) no PGlite", () => {
  const SQL = readFileSync(new URL("../supabase/migrations/0003_nicoli_blog.sql", import.meta.url), "utf8");
  const db = new PGlite();
  const q = async (sql, p = []) => (await db.query(sql, p)).rows;

  before(async () => {
    await db.exec("create role anon; create role authenticated; create role service_role;");
    // Simula o schema storage do Supabase
    await db.exec(`create schema storage;
      create table storage.buckets (id text primary key, name text, public boolean, file_size_limit bigint, allowed_mime_types text[]);`);
    await db.exec(SQL);
    await db.exec(SQL); // idempotente
  });

  test("cria o bucket público só para WebP", async () => {
    const [b] = await q("select * from storage.buckets where id = 'nicoli-blog'");
    assert.equal(b.public, true);
    assert.deepEqual(b.allowed_mime_types, ["image/webp"]);
  });

  test("defaults, checks de slug/status e updated_at automático", async () => {
    await db.exec(`insert into nicoli_blog_posts (slug, title) values ('teste-um', 'Teste')`);
    const [l] = await q("select * from nicoli_blog_posts where slug = 'teste-um'");
    assert.equal(l.status, "rascunho");
    assert.equal(l.origem, "painel");
    assert.equal(l.author, "Luís Gustavo Nicoli");
    assert.equal(l.rascunho, null);
    for (const ruim of [
      `insert into nicoli_blog_posts (slug, title) values ('Com Espaco', 'x')`,
      `insert into nicoli_blog_posts (slug, title, status) values ('ok-1', 'x', 'apagado')`,
      `insert into nicoli_blog_posts (slug, title, origem) values ('ok-2', 'x', 'wordpress')`,
      `insert into nicoli_blog_posts (slug, title) values ('ok-3', '')`,
    ]) {
      await assert.rejects(db.exec(ruim), undefined, ruim);
    }
    const antes = l.updated_at;
    await new Promise((r) => setTimeout(r, 15));
    await db.exec(`update nicoli_blog_posts set status = 'publicado' where slug = 'teste-um'`);
    const [depois] = await q("select updated_at from nicoli_blog_posts where slug = 'teste-um'");
    assert.ok(depois.updated_at > antes);
  });

  test("anon e authenticated não leem nem escrevem", async () => {
    for (const papel of ["anon", "authenticated"]) {
      const [p] = await q(
        `select has_table_privilege($1, 'public.nicoli_blog_posts', 'select') as ler,
                has_table_privilege($1, 'public.nicoli_blog_posts', 'insert') as gravar`,
        [papel],
      );
      assert.equal(p.ler, false, papel);
      assert.equal(p.gravar, false, papel);
    }
  });
});
