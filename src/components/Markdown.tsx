import { isValidElement, useMemo, type ReactNode } from "react"
import ReactMarkdown, { defaultUrlTransform } from "react-markdown"
import remarkGfm from "remark-gfm"
import { CodeBlock } from "./CodeBlock"
import { MermaidDiagram } from "./MermaidDiagram"
import { MarkdownImage, extractMarkdownImages, isSafeImageSrc } from "./MarkdownImage"
import { MediaGalleryContext } from "./MediaGalleryContext"

interface ExtractedCode {
  language?: string
  source: string
}

function extractCodeBlock(children: ReactNode): ExtractedCode | null {
  if (!isValidElement<{ className?: string; children?: ReactNode }>(children)) return null
  const className = children.props.className ?? ""
  const match = /\blanguage-([^\s]+)/i.exec(className)
  const raw = children.props.children
  const source =
    typeof raw === "string"
      ? raw
      : Array.isArray(raw)
        ? raw.map((item) => (typeof item === "string" ? item : "")).join("")
        : ""
  return {
    language: match?.[1],
    source: source.replace(/\n$/, ""),
  }
}

export function Markdown({ text, streaming = false }: { text: string; streaming?: boolean }) {
  const gallery = useMemo(() => extractMarkdownImages(text), [text])

  return (
    <MediaGalleryContext.Provider value={gallery}>
      <div className="msg-body">
        <ReactMarkdown
          remarkPlugins={[remarkGfm]}
          urlTransform={(url, key) => (key === "src" && isSafeImageSrc(url) ? url : defaultUrlTransform(url))}
          components={{
            a: ({ node: _node, ...props }) => <a {...props} target="_blank" rel="noreferrer" />,
            pre: ({ node: _node, children, ...props }) => {
              const block = extractCodeBlock(children)
              if (block && block.language?.toLowerCase() === "mermaid") {
                return <MermaidDiagram code={block.source} streaming={streaming} />
              }
              if (block) {
                return (
                  <CodeBlock language={block.language} code={block.source}>
                    {children}
                  </CodeBlock>
                )
              }
              return <pre {...props}>{children}</pre>
            },
            img: ({ node: _node, src, alt, title }) => (
              <MarkdownImage src={src} alt={alt} title={title} />
            ),
          }}
        >
          {text}
        </ReactMarkdown>
      </div>
    </MediaGalleryContext.Provider>
  )
}
