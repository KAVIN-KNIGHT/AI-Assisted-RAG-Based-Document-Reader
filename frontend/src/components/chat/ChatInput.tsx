import React, { useEffect, useRef, useState } from 'react';
import { Send } from 'lucide-react';

interface ChatInputProps {
  onSendMessage: (message: string) => void;
  isLoading: boolean;
  hasDocuments: boolean;
}

const SUGGESTIONS = [
  'Summarize these documents',
  'List the key findings',
  'Find dates and figures',
];

export const ChatInput: React.FC<ChatInputProps> = ({ onSendMessage, isLoading, hasDocuments }) => {
  const [input, setInput] = useState('');
  const textareaRef = useRef<HTMLTextAreaElement>(null);

  useEffect(() => {
    if (textareaRef.current) {
      textareaRef.current.style.height = 'auto';
      textareaRef.current.style.height = `${Math.min(textareaRef.current.scrollHeight, 180)}px`;
    }
  }, [input]);

  const submit = (event?: React.FormEvent) => {
    event?.preventDefault();
    if (!input.trim() || isLoading || !hasDocuments) return;
    onSendMessage(input.trim());
    setInput('');
  };

  return (
    <div className="composer-area">
      <div className="composer-inner">
        {hasDocuments && !input && (
          <div className="suggestions" aria-label="Suggested questions">
            {SUGGESTIONS.map((suggestion) => (
              <button className="suggestion" key={suggestion} onClick={() => onSendMessage(suggestion)} disabled={isLoading}>
                {suggestion}
              </button>
            ))}
          </div>
        )}
        <form className="composer" onSubmit={submit}>
          <textarea
            ref={textareaRef}
            value={input}
            onChange={(event) => setInput(event.target.value)}
            onKeyDown={(event) => {
              if (event.key === 'Enter' && !event.shiftKey) { event.preventDefault(); submit(); }
            }}
            placeholder={hasDocuments ? 'Ask a question about your documents' : 'Add documents to start asking questions'}
            aria-label="Question about your documents"
            disabled={!hasDocuments || isLoading}
            rows={1}
          />
          <button className="composer-send" type="submit" disabled={!input.trim() || isLoading || !hasDocuments} aria-label="Send question">
            <Send size={16} />
          </button>
        </form>
        <div className="composer-hint"><span>Answers are grounded in your library.</span><span>Enter to send · Shift+Enter for a new line</span></div>
      </div>
    </div>
  );
};
