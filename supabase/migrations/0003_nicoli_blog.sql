-- Blog editável pelo escritório (/admin/blog). Ver docs/BLOG-ADMIN.md.
-- Cada linha é um artigo novo (origem 'painel') OU a versão editada de um artigo MDX do repositório
-- (origem 'mdx', mesmo slug do arquivo content/blog/<slug>.mdx). No site, a linha publicada vence o MDX.
-- Acesso só pela service role (servidor na Vercel). RLS ligado sem policies = bloqueado para anon/authenticated.
-- Projeto compartilhado com a Sólida: tudo daqui começa com nicoli_ (a tabela public.posts é da Sólida).
-- Idempotente: pode rodar de novo sem perder dados.

create table if not exists public.nicoli_blog_posts (
  slug          text primary key check (slug ~ '^[a-z0-9]+(-[a-z0-9]+)*$' and char_length(slug) <= 120),
  origem        text not null default 'painel' check (origem in ('painel', 'mdx')),
  -- rascunho: não aparece (num artigo MDX, o original segue no ar) · publicado: no ar · oculto: tirado do ar
  status        text not null default 'rascunho' check (status in ('rascunho', 'publicado', 'oculto')),
  title         text not null check (char_length(title) between 1 and 200),
  description   text not null default '' check (char_length(description) <= 300),
  conteudo_html text not null default '',
  area          text,
  category      text,
  cover         text,
  cover_alt     text,
  author        text not null default 'Luís Gustavo Nicoli',
  date          date not null default current_date,
  updated       date,
  -- Rascunho pendente de um artigo que está no ar: as alterações ficam aqui e a versão publicada
  -- (colunas acima) só muda quando alguém clica em Publicar. null = sem rascunho pendente.
  rascunho      jsonb,
  created_at    timestamptz not null default now(),
  updated_at    timestamptz not null default now()
);

alter table public.nicoli_blog_posts add column if not exists rascunho jsonb;

create index if not exists nicoli_blog_posts_status_date_idx
  on public.nicoli_blog_posts (status, date desc);

create or replace function public.nicoli_blog_set_updated_at()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

drop trigger if exists nicoli_blog_posts_updated_at on public.nicoli_blog_posts;
create trigger nicoli_blog_posts_updated_at
  before update on public.nicoli_blog_posts
  for each row execute function public.nicoli_blog_set_updated_at();

alter table public.nicoli_blog_posts enable row level security;
-- Sem policies: anon/authenticated não leem nem escrevem. O site e o painel usam a service role.
revoke all on public.nicoli_blog_posts from anon, authenticated;
revoke all on function public.nicoli_blog_set_updated_at() from public, anon, authenticated;

-- Imagens (capas e imagens do corpo): bucket público só para leitura pela URL pública.
-- Upload/remoção só pelo servidor (service role ignora RLS); nenhuma policy para anon/authenticated.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('nicoli-blog', 'nicoli-blog', true, 5242880, array['image/webp'])
on conflict (id) do update
  set public = excluded.public,
      file_size_limit = excluded.file_size_limit,
      allowed_mime_types = excluded.allowed_mime_types;
