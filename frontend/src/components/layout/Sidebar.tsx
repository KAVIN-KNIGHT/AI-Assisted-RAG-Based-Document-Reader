import React from 'react';
import { BarChart2, FileText, Moon, Plus, RefreshCw, Sun, Trash2, X } from 'lucide-react';
import { DocumentInfo } from '../../types';
import { useTheme } from '../../contexts/ThemeContext';

interface SidebarProps {
  documents: DocumentInfo[];
  isLoadingDocs: boolean;
  isHealthy: boolean;
  onOpenUpload: () => void;
  onClearDatabase: () => void;
  onOpenStats: () => void;
  onRefreshDocs: () => void;
  activeCollection: string;
  isOpen: boolean;
  onClose: () => void;
}

export const Sidebar: React.FC<SidebarProps> = ({
  documents, isLoadingDocs, isHealthy, onOpenUpload, onClearDatabase,
  onOpenStats, onRefreshDocs, activeCollection, isOpen, onClose,
}) => {
  const { theme, toggleTheme } = useTheme();
  const totalChunks = documents.reduce((sum, doc) => sum + doc.chunk_count, 0);

  return (
    <aside className={`sidebar ${isOpen ? 'open' : ''}`}>
      <div className="sidebar-head">
        <div className="brand">
          <span className="brand-mark"><FileText size={18} strokeWidth={1.8} /></span>
          <div className="brand-copy">
            <div className="brand-name">Document Reader<span className="brand-period">.</span></div>
            <div className="brand-subtitle">Your research workspace</div>
          </div>
          <button className="icon-button sidebar-close" onClick={onClose} aria-label="Close library"><X size={18} /></button>
        </div>
      </div>

      <div className="sidebar-main">
        <button className="sidebar-add" onClick={onOpenUpload}>
          <Plus size={16} /> Add documents
        </button>
        <div className="sidebar-section-head">
          <span className="sidebar-label">LIBRARY <span className="library-count">{documents.length}</span></span>
          <button className="icon-button" onClick={onRefreshDocs} disabled={isLoadingDocs} title="Refresh documents" aria-label="Refresh documents">
            <RefreshCw size={15} className={isLoadingDocs ? 'animate-spin' : ''} />
          </button>
        </div>

        <div className="document-list" aria-label={`${activeCollection} documents`}>
          {isLoadingDocs ? (
            <div className="sidebar-empty">Loading documents…</div>
          ) : documents.length === 0 ? (
            <div className="sidebar-empty">Your library is empty. Add a PDF or Word file to begin.</div>
          ) : documents.map((doc) => (
            <div className="document-row" key={doc.file_hash || doc.name}>
              <FileText size={16} className="document-icon" />
              <div style={{ minWidth: 0 }}>
                <div className="document-name" title={doc.name}>{doc.name}</div>
                <div className="document-meta">{doc.chunk_count} sections · {(doc.size_bytes / 1024).toFixed(0)} KB</div>
              </div>
            </div>
          ))}
        </div>
      </div>

      <div className="sidebar-footer">
        <button className="sidebar-action" onClick={onOpenStats}><BarChart2 size={16} /> Library details</button>
        <button className="sidebar-action" onClick={toggleTheme}>
          {theme === 'dark' ? <Sun size={16} /> : <Moon size={16} />}
          {theme === 'dark' ? 'Light appearance' : 'Dark appearance'}
        </button>
        <button className="sidebar-action danger" onClick={onClearDatabase} disabled={documents.length === 0}><Trash2 size={16} /> Delete indexed files</button>
        <div className="sidebar-footnote"><span className={`status-dot ${isHealthy ? '' : 'unhealthy'}`} /> {totalChunks} indexed sections · {isHealthy ? 'System ready' : 'Service unavailable'}</div>
      </div>
    </aside>
  );
};
