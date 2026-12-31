import React, { useEffect, useRef, useState } from 'react';
import { X } from 'lucide-react';
import { fetchStats } from '../../services/api';
import { StatsResponse } from '../../types';

interface DocumentStatsModalProps {
  isOpen: boolean;
  collectionName: string;
  onClose: () => void;
}

export const DocumentStatsModal: React.FC<DocumentStatsModalProps> = ({ isOpen, collectionName, onClose }) => {
  const [stats, setStats] = useState<StatsResponse | null>(null);
  const [isLoading, setIsLoading] = useState(false);
  const onCloseRef = useRef(onClose);
  onCloseRef.current = onClose;

  useEffect(() => {
    if (!isOpen) return;
    let active = true;
    setStats(null);
    setIsLoading(true);
    fetchStats(collectionName).then((value) => { if (active) setStats(value); })
      .catch(() => { if (active) setStats(null); })
      .finally(() => { if (active) setIsLoading(false); });
    const onKeyDown = (event: KeyboardEvent) => { if (event.key === 'Escape') onCloseRef.current(); };
    window.addEventListener('keydown', onKeyDown);
    return () => { active = false; window.removeEventListener('keydown', onKeyDown); };
  }, [isOpen, collectionName]);

  if (!isOpen) return null;
  return (
    <div className="modal-backdrop" onMouseDown={(event) => { if (event.target === event.currentTarget) onClose(); }}>
      <div className="modal" role="dialog" aria-modal="true" aria-label="Library details">
        <div className="modal-header">
          <div><div className="modal-title">Library details</div><div className="modal-subtitle">Index and model information</div></div>
          <button className="icon-button" onClick={onClose} aria-label="Close"><X size={18} /></button>
        </div>
        <div className="modal-body">
          {isLoading ? <p style={{ color: 'var(--muted)', fontSize: 13 }}>Loading details…</p> : stats ? (
            <>
              <div className="stats-grid">
                <div className="stat-card"><div className="stat-label">Documents</div><div className="stat-value">{stats.total_documents}</div></div>
                <div className="stat-card"><div className="stat-label">Sections</div><div className="stat-value">{stats.total_chunks}</div></div>
                <div className="stat-card"><div className="stat-label">Index size</div><div className="stat-value">{stats.db_size_mb} <small style={{ fontSize: 12, fontWeight: 400 }}>MB</small></div></div>
              </div>
              <div style={{ marginTop: 20 }}>
                <div className="stat-detail"><span>Vector store</span><span>ChromaDB</span></div>
                <div className="stat-detail"><span>Embedding model</span><span>{stats.embedding_model}</span></div>
                <div className="stat-detail"><span>Answer model</span><span>{stats.llm_model}</span></div>
              </div>
            </>
          ) : <p style={{ color: 'var(--danger)', fontSize: 13 }}>Could not load library details.</p>}
        </div>
        <div className="modal-footer"><button className="secondary-button" onClick={onClose}>Close</button></div>
      </div>
    </div>
  );
};
