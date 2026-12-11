interface InstagramVideoProps {
  /** Código do post/reel (o trecho depois de /p/ ou /reel/ no link do Instagram). */
  id: string;
  titulo: string;
}

const ID_VALIDO = /^[A-Za-z0-9_-]+$/;

/** Vídeo do Instagram dentro do artigo. Iframe oficial de incorporação, carregado só ao chegar na tela. */
export function InstagramVideo({ id, titulo }: InstagramVideoProps) {
  if (!ID_VALIDO.test(id)) return null;
  const link = `https://www.instagram.com/p/${id}/`;
  return (
    <figure className="not-prose my-10">
      <iframe
        title={titulo}
        src={`${link}embed/`}
        loading="lazy"
        allowFullScreen
        className="mx-auto block h-[800px] w-full max-w-[480px] border border-pedra bg-white"
      />
      <figcaption className="mt-3 text-center text-[0.85rem] text-cinza">
        {titulo} ·{" "}
        <a href={link} target="_blank" rel="noopener noreferrer" className="text-bordo-700 underline underline-offset-4">
          ver no Instagram
        </a>
      </figcaption>
    </figure>
  );
}
