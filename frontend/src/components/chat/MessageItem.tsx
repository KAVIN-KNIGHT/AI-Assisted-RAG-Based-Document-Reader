import React, { useEffect, useRef, useState } from 'react';
import ReactMarkdown from 'react-markdown';
import remarkGfm from 'remark-gfm';
import rehypeHighlight from 'rehype-highlight';
import 'highlight.js/styles/github.css';
import { FileText } from 'lucide-react';
import { ChatMessage, SourceItem } from '../../types';

interface MessageItemProps {
  message: ChatMessage;
  onInspectSources: (sources: SourceItem[]) => void;
}

export const MessageItem: React.FC<MessageItemProps> = ({ message, onInspectSources }) => {
  const [copied, setCopied] = useState(false);
  const copyTimer = useRef<number | null>(null);
  const isUser = message.role === 'user';

  useEffect(() => () => { if (copyTimer.current !== null) window.clearTimeout(copyTimer.current); }, []);

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(message.content);
      setCopied(true);
      if (copyTimer.current !== null) window.clearTimeout(copyTimer.current);
      copyTimer.current = window.setTimeout(() => setCopied(false), 2000);
    } catch {
      setCopied(false);
    }
  };

  return (
    <article className={`message ${isUser ? 'message-user' : 'message-assistant'}`}>
      <div className="message-header">
        <div>
          <span className="message-author">{isUser ? 'You' : 'Answer'}</span>
          <span className="message-time">{message.timestamp}</span>
        </div>
        {!isUser && (
          <div className="message-tools">
            {message.total_latency_ms != null && <span>{(message.total_latency_ms / 1000).toFixed(1)}s</span>}
            <button className="text-button" onClick={copy}>{copied ? 'Copied' : 'Copy'}</button>
          </div>
        )}
      </div>

      <div className={`message-body ${message.isError ? 'message-error' : ''}`}>
        {isUser ? <p style={{ whiteSpace: 'pre-wrap' }}>{message.content}</p> : (
          <ReactMarkdown remarkPlugins={[remarkGfm]} rehypePlugins={[rehypeHighlight]} components={{ a: ({ node: _node, ...props }) => <a {...props} target="_blank" rel="noopener noreferrer" /> }}>
            {message.content}
          </ReactMarkdown>
        )}
      </div>

      {!isUser && message.sources && message.sources.length > 0 && (
        <div className="sources">
          <div className="sources-head">
            <span>Sources · {message.sources.length}</span>
            <button className="text-button" onClick={() => onInspectSources(message.sources!)}>View excerpts</button>
          </div>
          <div className="source-list">
            {message.sources.map((source, index) => (
              <button className="source-pill" key={`${source.id}-${index}`} onClick={() => onInspectSources([source])} title={source.source}>
                <FileText size={13} style={{ flex: 'none' }} />
                <span>{source.source}</span>
                <strong className="source-score">{(source.score * 100).toFixed(0)}%</strong>
              </button>
            ))}
          </div>
        </div>
      )}
    </article>
  );
};
