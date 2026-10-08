import Markdown from 'react-markdown'
import remarkGfm from 'remark-gfm'

export function ChatMarkdown({ children }: { children: string }) {
  return (
    <div className="chat-markdown">
      <Markdown
        remarkPlugins={[remarkGfm]}
        components={{
          a: ({ children, href, title }) => (
            <a href={href} title={title} target="_blank" rel="noopener noreferrer">{children}</a>
          ),
          table: ({ children }) => (
            <div className="chat-table-scroll" role="region" aria-label="Message table" tabIndex={0}>
              <table>{children}</table>
            </div>
          ),
          img: ({ src, alt, title }) => <img src={src} alt={alt ?? ''} title={title} loading="lazy" />,
        }}
      >
        {children}
      </Markdown>
    </div>
  )
}
