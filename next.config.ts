import type { NextConfig } from "next";

const SEGURANCA = [
  { key: "Strict-Transport-Security", value: "max-age=63072000; includeSubDomains; preload" },
  { key: "X-Content-Type-Options", value: "nosniff" },
  { key: "X-Frame-Options", value: "SAMEORIGIN" },
  { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
  { key: "Permissions-Policy", value: "camera=(), microphone=(), geolocation=(), browsing-topics=()" },
];

const nextConfig: NextConfig = {
  cacheComponents: true,
  partialPrefetching: true,
  turbopack: {
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
  images: {
    formats: ["image/avif", "image/webp"],
    deviceSizes: [390, 640, 828, 1080, 1280, 1600, 1920],
    imageSizes: [96, 160, 256, 384, 480],
    minimumCacheTTL: 31536000,
    qualities: [60, 75],
    // Capas e imagens enviadas pelo painel do blog (bucket público nicoli-blog do Supabase)
    remotePatterns: [
      { protocol: "https", hostname: "khipnjfbxjgvmjvyxero.supabase.co", pathname: "/storage/v1/object/public/nicoli-blog/**" },
    ],
  },
  // O blog relê content/blog/*.mdx em tempo de execução quando o painel invalida o cache (updateTag "blog"):
  // os arquivos precisam estar no pacote das funções que usam getPosts/getPost
  outputFileTracingIncludes: {
    "/": ["./content/blog/**/*.mdx"],
    "/blog": ["./content/blog/**/*.mdx"],
    "/blog/[slug]": ["./content/blog/**/*.mdx"],
    "/areas-de-atuacao/[slug]": ["./content/blog/**/*.mdx"],
    "/sitemap.xml": ["./content/blog/**/*.mdx"],
    "/llms.txt": ["./content/blog/**/*.mdx"],
    "/admin/**": ["./content/blog/**/*.mdx"],
  },
  poweredByHeader: false,
  // Barra final tratada no proxy.ts para os redirects do site antigo saírem em 1 salto
  skipTrailingSlashRedirect: true,
  async redirects() {
    return [
      { source: "/areas", destination: "/areas-de-atuacao", permanent: true },
      { source: "/admin", destination: "/admin/blog", permanent: false },
      // Link antigo malformado (relatório SEO 31/10/2026). Termina em ".br", então o proxy.ts o trata como arquivo e não o vê
      { source: "/https\\:/nicoliadvogados.adv.br", destination: "/", permanent: true },
      { source: "/equipe", destination: "/quem-somos#socios", permanent: true },
      // Sitemap do WordPress antigo (Yoast), que pode estar cadastrado no Search Console
      { source: "/sitemap_index.xml", destination: "/sitemap.xml", permanent: true },
      // Endereço do documento de SEO do escritório (04/12/2026); os artigos do site ficam em /blog
      { source: "/trabalhista/empresas", destination: "/areas-de-atuacao/trabalhista-empresarial", permanent: true },
      { source: "/agronegocio", destination: "/areas-de-atuacao/agronegocio", permanent: true },
      { source: "/luis-gustavo-nicoli", destination: "/quem-somos/luis-gustavo-nicoli", permanent: true },
      { source: "/artigos/escala-5x2-produtor-rural", destination: "/blog/escala-5x2-produtor-rural", permanent: true },
    ];
  },
  async headers() {
    return [
      { source: "/:path*", headers: SEGURANCA },
      // Painel interno: fora de buscadores e de qualquer cache intermediário
      {
        source: "/dashboard",
        headers: [
          { key: "X-Robots-Tag", value: "noindex, nofollow" },
          { key: "Cache-Control", value: "private, no-store" },
        ],
      },
      {
        source: "/admin/:path*",
        headers: [
          { key: "X-Robots-Tag", value: "noindex, nofollow" },
          { key: "Cache-Control", value: "private, no-store" },
        ],
      },
      {
        source: "/images/:path*",
        headers: [{ key: "Cache-Control", value: "public, max-age=31536000, immutable" }],
      },
    ];
  },
};

export default nextConfig;
