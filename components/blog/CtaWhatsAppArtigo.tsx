import { Button } from "@/components/ui/Button";
import { MENSAGEM_WHATSAPP_PADRAO, SITE } from "@/lib/site";

interface CtaWhatsAppArtigoProps {
  titulo: string;
  botao?: string;
  mensagem?: string;
}

/** Chamada para o WhatsApp no fim de um artigo (o clique é medido como click_whatsapp pelo TrackingEvents). */
export function CtaWhatsAppArtigo({ titulo, botao = "Falar pelo WhatsApp", mensagem = MENSAGEM_WHATSAPP_PADRAO }: CtaWhatsAppArtigoProps) {
  const wa = `https://wa.me/${SITE.whatsapp.numero}?text=${encodeURIComponent(mensagem)}`;
  return (
    <aside className="not-prose my-12 border border-pedra bg-areia p-8">
      <p className="font-display text-[1.6rem] leading-tight text-bordo-700">{titulo}</p>
      <Button href={wa} variante="whatsapp" externo className="mt-6 no-underline" trackLocation="artigo-cta">
        {botao}
      </Button>
    </aside>
  );
}
