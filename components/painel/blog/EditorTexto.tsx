"use client";

import { useRef, useState, type ReactNode } from "react";
import { EditorContent, useEditor, type Editor } from "@tiptap/react";
import StarterKit from "@tiptap/starter-kit";
import Image from "@tiptap/extension-image";
import Placeholder from "@tiptap/extension-placeholder";
import Youtube from "@tiptap/extension-youtube";
import {
  Bold,
  Heading2,
  Heading3,
  ImagePlus,
  Italic,
  Link2,
  Link2Off,
  List,
  ListOrdered,
  Loader2,
  Minus,
  Quote,
  Redo2,
  Undo2,
  Video,
} from "lucide-react";

interface EditorTextoProps {
  conteudoInicial: string;
  onChange: (html: string) => void;
  /** Sobe a imagem e devolve a URL pública (ou lança com a mensagem de erro). */
  onEnviarImagem: (arquivo: File) => Promise<string>;
}

/** Editor do corpo do artigo (TipTap). Títulos só H2/H3: o H1 é o título do artigo. Salva HTML. */
export function EditorTexto({ conteudoInicial, onChange, onEnviarImagem }: EditorTextoProps) {
  const [isEnviando, setIsEnviando] = useState(false);
  const [erro, setErro] = useState<string | null>(null);
  const inputImagem = useRef<HTMLInputElement>(null);

  const editor = useEditor({
    immediatelyRender: false,
    shouldRerenderOnTransaction: true,
    extensions: [
      StarterKit.configure({
        heading: { levels: [2, 3] },
        link: { openOnClick: false, autolink: true, defaultProtocol: "https" },
        code: false,
        codeBlock: false,
      }),
      Image.configure({ inline: false }),
      Youtube.configure({ nocookie: true, controls: true, width: 640, height: 360 }),
      Placeholder.configure({ placeholder: "Escreva o artigo aqui. Use os títulos (H2, H3) para dividir as seções." }),
    ],
    content: conteudoInicial,
    editorProps: {
      attributes: { class: "tiptap min-h-[420px] px-5 py-6 outline-none sm:px-8", "aria-label": "Texto do artigo" },
    },
    onUpdate: ({ editor: e }) => onChange(e.getHTML()),
  });

  async function handleImagem(arquivo: File | undefined) {
    if (!arquivo || !editor) return;
    setErro(null);
    setIsEnviando(true);
    try {
      const url = await onEnviarImagem(arquivo);
      const alt = window.prompt("Descreva a imagem em poucas palavras (acessibilidade e Google):", "") ?? "";
      editor.chain().focus().setImage({ src: url, alt: alt.trim() }).run();
    } catch (e) {
      setErro(e instanceof Error ? e.message : "Falha ao enviar a imagem.");
    } finally {
      setIsEnviando(false);
      if (inputImagem.current) inputImagem.current.value = "";
    }
  }

  if (!editor) {
    return <div className="min-h-[480px] rounded-2xl border border-line bg-white" aria-busy="true" />;
  }

  return (
    <div className="overflow-hidden rounded-2xl border border-line bg-white focus-within:border-brand-action">
      <BarraFerramentas editor={editor} isEnviando={isEnviando} onImagem={() => inputImagem.current?.click()} />
      <input
        ref={inputImagem}
        type="file"
        accept="image/jpeg,image/png,image/webp"
        className="hidden"
        onChange={(e) => handleImagem(e.target.files?.[0])}
      />
      {erro ? (
        <p role="alert" className="border-b border-line bg-brand-tint px-5 py-2 text-sm text-brand-hover">
          {erro}
        </p>
      ) : null}
      <div className="prosa max-w-none text-[1.05rem] leading-[1.8]">
        <EditorContent editor={editor} />
      </div>
    </div>
  );
}

function BarraFerramentas({ editor, isEnviando, onImagem }: { editor: Editor; isEnviando: boolean; onImagem: () => void }) {
  function handleLink() {
    const atual = (editor.getAttributes("link").href as string | undefined) ?? "";
    const href = window.prompt("Endereço do link (ex.: /blog/ferias-do-trabalho ou https://...):", atual);
    if (href === null) return;
    if (!href.trim()) {
      editor.chain().focus().extendMarkRange("link").unsetLink().run();
      return;
    }
    editor.chain().focus().extendMarkRange("link").setLink({ href: href.trim() }).run();
  }

  function handleVideo() {
    const src = window.prompt("Cole o link do vídeo do YouTube:", "");
    if (!src?.trim()) return;
    const ok = editor.chain().focus().setYoutubeVideo({ src: src.trim() }).run();
    if (!ok) window.alert("Link do YouTube não reconhecido.");
  }

  return (
    <div role="toolbar" aria-label="Formatação" className="sticky top-16 z-10 flex flex-wrap items-center gap-1 border-b border-line bg-surface-alt px-2 py-2">
      <Botao rotulo="Desfazer" onClick={() => editor.chain().focus().undo().run()} desativado={!editor.can().undo()}>
        <Undo2 className="size-4" />
      </Botao>
      <Botao rotulo="Refazer" onClick={() => editor.chain().focus().redo().run()} desativado={!editor.can().redo()}>
        <Redo2 className="size-4" />
      </Botao>
      <Separador />
      <Botao rotulo="Título de seção (H2)" ativo={editor.isActive("heading", { level: 2 })} onClick={() => editor.chain().focus().toggleHeading({ level: 2 }).run()}>
        <Heading2 className="size-4" />
      </Botao>
      <Botao rotulo="Subtítulo (H3)" ativo={editor.isActive("heading", { level: 3 })} onClick={() => editor.chain().focus().toggleHeading({ level: 3 }).run()}>
        <Heading3 className="size-4" />
      </Botao>
      <Botao rotulo="Negrito" ativo={editor.isActive("bold")} onClick={() => editor.chain().focus().toggleBold().run()}>
        <Bold className="size-4" />
      </Botao>
      <Botao rotulo="Itálico" ativo={editor.isActive("italic")} onClick={() => editor.chain().focus().toggleItalic().run()}>
        <Italic className="size-4" />
      </Botao>
      <Separador />
      <Botao rotulo="Lista com marcadores" ativo={editor.isActive("bulletList")} onClick={() => editor.chain().focus().toggleBulletList().run()}>
        <List className="size-4" />
      </Botao>
      <Botao rotulo="Lista numerada" ativo={editor.isActive("orderedList")} onClick={() => editor.chain().focus().toggleOrderedList().run()}>
        <ListOrdered className="size-4" />
      </Botao>
      <Botao rotulo="Citação" ativo={editor.isActive("blockquote")} onClick={() => editor.chain().focus().toggleBlockquote().run()}>
        <Quote className="size-4" />
      </Botao>
      <Botao rotulo="Linha divisória" onClick={() => editor.chain().focus().setHorizontalRule().run()}>
        <Minus className="size-4" />
      </Botao>
      <Separador />
      <Botao rotulo="Inserir ou editar link" ativo={editor.isActive("link")} onClick={handleLink}>
        <Link2 className="size-4" />
      </Botao>
      <Botao rotulo="Remover link" onClick={() => editor.chain().focus().unsetLink().run()} desativado={!editor.isActive("link")}>
        <Link2Off className="size-4" />
      </Botao>
      <Botao rotulo="Inserir imagem" onClick={onImagem} desativado={isEnviando}>
        {isEnviando ? <Loader2 className="size-4 animate-spin" /> : <ImagePlus className="size-4" />}
      </Botao>
      <Botao rotulo="Inserir vídeo do YouTube" onClick={handleVideo}>
        <Video className="size-4" />
      </Botao>
    </div>
  );
}

function Botao({
  rotulo,
  onClick,
  ativo = false,
  desativado = false,
  children,
}: {
  rotulo: string;
  onClick: () => void;
  ativo?: boolean;
  desativado?: boolean;
  children: ReactNode;
}) {
  return (
    <button
      type="button"
      title={rotulo}
      aria-label={rotulo}
      aria-pressed={ativo}
      disabled={desativado}
      onMouseDown={(e) => e.preventDefault()}
      onClick={onClick}
      className={`inline-flex size-9 cursor-pointer items-center justify-center rounded-lg transition-colors disabled:cursor-default disabled:opacity-35 ${
        ativo ? "bg-bordo-900 text-white" : "text-ink hover:bg-brand-tint hover:text-brand-action"
      }`}
    >
      {children}
    </button>
  );
}

function Separador() {
  return <span aria-hidden className="mx-1 h-6 w-px bg-line" />;
}
