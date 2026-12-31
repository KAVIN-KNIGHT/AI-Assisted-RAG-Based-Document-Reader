import React, { useEffect, useRef } from 'react';
import { X } from 'lucide-react';
import { SourceItem } from '../../types';

interface SourcesModalProps {
  sources: SourceItem[] | null;
  onClose: () => void;
}

export const SourcesModal: React.FC<SourcesModalProps> = ({ sources, onClose }) => {
  const onCloseRef = useRef(onClose);
  onCloseRef.current = onClose;
  useEffect(() => {
    if (!sources?.length) return;
    const onKeyDown = (event: KeyboardEvent) => { if (event.key === 'Escape') onCloseRef.current(); };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [sources]);
  if (!sources?.length) return null;
  return (
    <div className="modal-backdrop" onMouseDown={(event) => { if (event.target === event.currentTarget) onClose(); }}>
      <div className="modal" role="dialog" aria-modal="true" aria-label="Source excerpts" style={{ width: 'min(100%, 720px)' }}>
        <div className="modal-header">
          <div><div className="modal-title">Source excerpts</div><div className="modal-subtitle">Passages used to prepare the answer</div></div>
          <button className="icon-button" onClick={onClose} aria-label="Close"><X size={18} /></button>
        </div>
        <div className="modal-body">
          {sources.map((source, index) => (
            <section key={`${source.id}-${index}`} style={{ borderBottom: '1px solid var(--line)', paddingBottom: 21, marginBottom: 21 }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', gap: 12, fontSize: 13, fontWeight: 600 }}>
                <span>{source.source}</span>
                <span style={{ color: 'var(--muted)', whiteSpace: 'nowrap', fontWeight: 400 }}>Section {source.chunk_index + 1} · {(source.score * 100).toFixed(0)}%</span>
              </div>
              <p style={{ whiteSpace: 'pre-wrap', lineHeight: 1.7, fontSize: 14, color: 'var(--muted)', margin: '12px 0 0' }}>{source.snippet}</p>
            </section>
          ))}
        </div>
        <div className="modal-footer"><button className="secondary-button" onClick={onClose}>Close</button></div>
      </div>
    </div>
  );
};
