# Painel do blog (`/admin/blog`)

O escritório usa este painel para publicar artigos novos e atualizar os antigos. A experiência é a mesma do admin da Sólida: login, lista, editor TipTap, capa, rascunho e publicação. A infraestrutura é diferente, porque o projeto Supabase é **compartilhado com a Sólida**.

## Por que não é cópia literal da Sólida

- A Sólida usa Supabase Auth com RLS `to authenticated using (true)`. Um usuário da Nicoli criado no mesmo projeto conseguiria entrar no `/admin` da Sólida e editar os posts de lá. Por isso a Nicoli **não usa Supabase Auth**.
- Login: senha única do escritório (`BLOG_PASSWORD`). O token HMAC fica em cookie httpOnly `nicoli_blog`, com o mesmo mecanismo e rate limit do `/dashboard` (`lib/painel/auth.ts`, escopo `blog`). O token do painel não abre o blog, e o do blog não abre o painel.
- Dados: tabela `nicoli_blog_posts` e bucket `nicoli-blog`, acessados **só pela service role** no servidor. RLS fica ligado sem policies.

## Como o site mescla MDX e banco (`lib/blog.ts`)

- Os 443 artigos migrados do WordPress continuam em `content/blog/*.mdx`.
- Cada linha do banco tem um `slug`. A regra de mescla:

| Linha no banco | No site |
|---|---|
| nenhuma | vale o MDX |
| `publicado` | vale a versão do painel (substitui o MDX de mesmo slug ou é artigo novo) |
| `rascunho` | o MDX original continua no ar; artigo novo não aparece |
| `oculto` | o artigo some do site (404), inclusive o MDX |

- "Descartar edição" apaga a linha e o artigo volta ao MDX original.
- O slug não muda depois de criado, para manter as URLs estáveis (recomendação do relatório de SEO).
- Slugs que já são origem de redirect 301 são recusados.
- Os MDX com `draft: true` (posts consolidados) não aparecem no painel.

## Cache

- `getPosts`/`getPost` usam `"use cache"`, `cacheLife("max")` e `cacheTag("blog")`.
- As server actions chamam `updateTag("blog")`, e a mudança aparece na hora.
- Depois de invalidar, a Vercel relê os MDX em tempo de execução. Por isso o `next.config.ts` tem `outputFileTracingIncludes` com `content/blog/**/*.mdx` nas rotas que usam o blog. **Rota nova que chame `getPosts` precisa entrar nessa lista.**
- Banco configurado mas com erro faz a leitura lançar exceção: é melhor falhar do que cachear por 30 dias um blog sem os artigos do painel. Se a tabela ainda não existe, a leitura devolve vazio (o deploy não depende da migração).

## Segurança

- O HTML do editor passa por allowlist (`lib/blog-html.ts`, sanitize-html) ao salvar **e** ao exibir: sem script, estilo inline, eventos nem `javascript:`. Iframe só do YouTube, convertido para `youtube-nocookie`.
- O upload (`/api/blog/imagem`) confere a sessão e valida o arquivo pelo conteúdo (sharp). A imagem sai em WebP, com no máximo 1600 px e sem EXIF, e vai para `nicoli-blog/{capa|corpo}/AAAA-MM/uuid.webp`. O navegador reduz a imagem antes de enviar, por causa do limite de 4,5 MB do corpo na Vercel.
- `/admin` fica fora de `app/(site)`, então não tem GTM nem banner. Também é noindex (cabeçalho e robots.txt) e `no-store`.

## Configuração (uma vez)

1. Rodar `supabase/migrations/0003_nicoli_blog.sql` no SQL Editor do projeto `khipnjfbxjgvmjvyxero`. A migração é idempotente e cria a tabela e o bucket.
2. Na Vercel (Production), criar `BLOG_PASSWORD` com no mínimo 8 caracteres. `DASHBOARD_SECRET`, `SUPABASE_URL` e `SUPABASE_SERVICE_ROLE_KEY` já existem.
3. Fazer o redeploy.
4. Passar ao escritório o endereço `https://nicoliadvogados.adv.br/admin` e a senha.

Para trocar a senha, mude `BLOG_PASSWORD` e faça o redeploy. Para derrubar todas as sessões (do painel **e** do blog), troque `DASHBOARD_SECRET`.

## Arquivos

| Arquivo | Função |
|---|---|
| `app/(painel)/admin/blog/page.tsx` | lista com busca, filtros e ações rápidas |
| `app/(painel)/admin/blog/novo/page.tsx`, `[slug]/page.tsx` | editor |
| `app/(painel)/admin/blog/actions.ts` | salvar, mudar status, excluir/descartar, sair (cada ação confere a sessão) |
| `app/api/blog/login/route.ts`, `app/api/blog/imagem/route.ts` | login e upload |
| `components/painel/blog/*` | `ListaArtigos`, `EditorArtigo`, `EditorTexto` (TipTap), `PortaoBlog`, `enviar-imagem` |
| `lib/blog.ts` | mescla MDX + banco (site público) |
| `lib/blog-banco.ts`, `lib/blog-admin.ts`, `lib/blog-html.ts`, `lib/blog-validacao.ts` | banco, visão do painel, sanitização/conversão e validação |
| `tests/blog-admin.test.mjs` | escopo do login, validação, sanitização e migração no PGlite |
