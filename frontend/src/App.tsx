import React, { useState, useEffect, useRef } from 'react';
import { ArrowUpRight, Download, FileCode, FileText, Menu, Plus, RefreshCw } from 'lucide-react';
import { Sidebar } from './components/layout/Sidebar';
import { MessageItem } from './components/chat/MessageItem';
import { ChatInput } from './components/chat/ChatInput';
import { SourcesModal } from './components/chat/SourcesModal';
import { FileDropzone } from './components/upload/FileDropzone';
import { DocumentStatsModal } from './components/stats/DocumentStatsModal';
import { fetchDocuments, deleteDocuments, sendChatMessage, fetchHealth } from './services/api';
import { ChatMessage, DocumentInfo, SourceItem } from './types';
import { exportToMarkdown, exportToPDF } from './utils/exportUtils';
import { ThemeProvider } from './contexts/ThemeContext';

export const AppContent: React.FC = () => {
  const [documents, setDocuments] = useState<DocumentInfo[]>([]);
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [isLoadingDocs, setIsLoadingDocs] = useState(false);
  const [isChatLoading, setIsChatLoading] = useState(false);
  const activeCollection = 'documents';
  const [workspaceError, setWorkspaceError] = useState<string | null>(null);
  const [isHealthy, setIsHealthy] = useState(false);

  // Modals state
  const [isUploadOpen, setIsUploadOpen] = useState(false);
  const [isStatsOpen, setIsStatsOpen] = useState(false);
  const [isMobileSidebarOpen, setIsMobileSidebarOpen] = useState(false);
  const [inspectedSources, setInspectedSources] = useState<SourceItem[] | null>(null);

  const chatContainerRef = useRef<HTMLDivElement>(null);
  const chatAbortRef = useRef<AbortController | null>(null);
  const chatGenerationRef = useRef(0);

  const loadDocuments = async () => {
    setIsLoadingDocs(true);
    try {
      const docs = await fetchDocuments(activeCollection);
      setDocuments(docs);
      setWorkspaceError(null);
    } catch (err) {
      setWorkspaceError('Could not load the library. Check that the backend is running, then refresh.');
    } finally {
      setIsLoadingDocs(false);
      try {
        const health = await fetchHealth();
        setIsHealthy(health.status === 'healthy');
      } catch {
        setIsHealthy(false);
      }
    }
  };

  useEffect(() => {
    loadDocuments();
  }, [activeCollection]);

  // Auto scroll to bottom when messages update
  useEffect(() => {
    if (chatContainerRef.current) {
      chatContainerRef.current.scrollTop = chatContainerRef.current.scrollHeight;
    }
  }, [messages, isChatLoading]);

  const handleSendMessage = async (text: string) => {
    if (chatAbortRef.current) return;
    const controller = new AbortController();
    chatAbortRef.current = controller;
    const generation = ++chatGenerationRef.current;
    const userMsg: ChatMessage = {
      id: crypto.randomUUID(),
      role: 'user',
      content: text,
      timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
    };

    setMessages((prev) => [...prev, userMsg]);
    setIsChatLoading(true);

    try {
      const res = await sendChatMessage(text, activeCollection, 5, controller.signal);
      if (generation !== chatGenerationRef.current) return;

      const assistantMsg: ChatMessage = {
        id: crypto.randomUUID(),
        role: 'assistant',
        content: res.answer,
        sources: res.sources,
        timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
        search_latency_ms: res.search_latency_ms,
        answer_latency_ms: res.answer_latency_ms,
        total_latency_ms: res.total_latency_ms,
      };

      setMessages((prev) => [...prev, assistantMsg]);
    } catch (err: any) {
      if (generation !== chatGenerationRef.current || controller.signal.aborted) return;
      const errorContent =
        err.response?.data?.detail || err.message || 'An error occurred while getting an answer.';

      const errorMsg: ChatMessage = {
        id: crypto.randomUUID(),
        role: 'assistant',
        content: `Error: ${errorContent}`,
        timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
        isError: true,
      };

      setMessages((prev) => [...prev, errorMsg]);
    } finally {
      if (generation === chatGenerationRef.current) {
        chatAbortRef.current = null;
        setIsChatLoading(false);
      }
    }
  };

  const cancelPendingChat = () => {
    chatGenerationRef.current += 1;
    chatAbortRef.current?.abort();
    chatAbortRef.current = null;
    setIsChatLoading(false);
  };

  const handleClearChat = () => {
    cancelPendingChat();
    setMessages([]);
  };

  const handleClearDatabase = async () => {
    if (window.confirm('Are you sure you want to delete all indexed documents from ChromaDB?')) {
      cancelPendingChat();
      try {
        await deleteDocuments(activeCollection);
        setDocuments([]);
        setMessages([]);
        setWorkspaceError(null);
      } catch (err) {
        setWorkspaceError('Could not delete indexed files. Check the backend and try again.');
      }
    }
  };

  const handleUploadSuccess = () => { void loadDocuments(); };

  return (
    <div className="workspace">
      {isMobileSidebarOpen && <div className="mobile-shade" onClick={() => setIsMobileSidebarOpen(false)} />}
      {/* Left Sidebar */}
      <Sidebar
        documents={documents}
        isLoadingDocs={isLoadingDocs}
        isHealthy={isHealthy}
        onOpenUpload={() => { setIsMobileSidebarOpen(false); setIsUploadOpen(true); }}
        onClearDatabase={handleClearDatabase}
        onOpenStats={() => { setIsMobileSidebarOpen(false); setIsStatsOpen(true); }}
        onRefreshDocs={loadDocuments}
        activeCollection={activeCollection}
        isOpen={isMobileSidebarOpen}
        onClose={() => setIsMobileSidebarOpen(false)}
      />

      {/* Main Chat Workspace */}
      <main className="main-panel">
        <header className="topbar">
          <button className="icon-button mobile-menu" onClick={() => setIsMobileSidebarOpen(true)} aria-label="Open library"><Menu size={20} /></button>
          <div>
            <div className="topbar-title">Ask your library</div>
            <div className="topbar-subtitle">
              {documents.length > 0 ? `${documents.length} ${documents.length === 1 ? 'document' : 'documents'} available` : 'Document workspace'}
            </div>
          </div>
          <div className="topbar-actions">
            {messages.length > 0 && (
              <>
                <button className="secondary-button" onClick={() => exportToMarkdown(messages)} title="Export conversation to Markdown">
                  <FileCode size={15} /><span className="button-label">Markdown</span>
                </button>
                <button className="secondary-button" onClick={() => { void exportToPDF(messages).catch(() => setWorkspaceError('Could not export the PDF. Please try again.')); }} title="Export conversation to PDF">
                  <Download size={15} /><span className="button-label">PDF</span>
                </button>
              </>
            )}
            <button className="secondary-button clear-button" onClick={handleClearChat} disabled={messages.length === 0} title="Clear conversation">
              <RefreshCw size={15} /><span className="button-label">Clear</span>
            </button>
            <button className="primary-button topbar-add" onClick={() => setIsUploadOpen(true)}>
              <Plus size={16} /><span className="button-label">Add documents</span>
            </button>
          </div>
        </header>
        {workspaceError && <div className="workspace-error" role="alert">{workspaceError}</div>}

        <div ref={chatContainerRef} className="conversation">
          <div className="conversation-inner" style={{ minHeight: '100%' }}>
            {messages.length === 0 ? (
              <div className="empty-state">
                <div className="empty-intro">
                  <span className="empty-kicker">DOCUMENT INTELLIGENCE <span className="kicker-line" /></span>
                  <h1>{documents.length ? 'What would you like to know?' : 'A clearer way to read your documents.'}</h1>
                  <p>{documents.length
                    ? 'Ask a question across your library. Every answer includes the passages it used, so you can check the context.'
                    : 'Bring your PDFs and Word files together. Ask questions, compare details, and trace every answer back to its source.'}</p>
                </div>
                {documents.length === 0 ? (
                  <div className="empty-action-panel">
                    <div className="empty-action-icon"><FileText size={19} strokeWidth={1.7} /></div>
                    <div className="empty-action-copy"><strong>Start with a document</strong><span>PDF and DOCX files are ready to explore in moments.</span></div>
                    <button className="primary-button" onClick={() => setIsUploadOpen(true)}>Add documents <ArrowUpRight size={15} /></button>
                  </div>
                ) : (
                  <div className="empty-action-panel ready-panel">
                    <div className="empty-action-icon"><FileText size={19} strokeWidth={1.7} /></div>
                    <div className="empty-action-copy"><strong>Your library is ready</strong><span>{documents.length} {documents.length === 1 ? 'document' : 'documents'} indexed. Choose a prompt below or write your own question.</span></div>
                  </div>
                )}
                <div className="empty-note"><span>01 / ADD FILES</span><span>02 / ASK QUESTIONS</span><span>03 / CHECK SOURCES</span></div>
              </div>
            ) : messages.map((msg) => (
              <MessageItem key={msg.id} message={msg} onInspectSources={(sources) => setInspectedSources(sources)} />
            ))}
            {isChatLoading && <div className="message loading-message"><span className="loading-dot" /> Reading your documents…</div>}
          </div>
        </div>

        {/* Input Bar */}
        <ChatInput
          onSendMessage={handleSendMessage}
          isLoading={isChatLoading}
          hasDocuments={documents.length > 0}
        />
      </main>

      {/* Upload Modal */}
      <FileDropzone
        isOpen={isUploadOpen}
        collectionName={activeCollection}
        onClose={() => setIsUploadOpen(false)}
        onUploadSuccess={handleUploadSuccess}
      />

      {/* Sources Inspector Modal */}
      <SourcesModal
        sources={inspectedSources}
        onClose={() => setInspectedSources(null)}
      />

      {/* System Metrics Modal */}
      <DocumentStatsModal
        isOpen={isStatsOpen}
        collectionName={activeCollection}
        onClose={() => setIsStatsOpen(false)}
      />
    </div>
  );
};

export const App: React.FC = () => {
  return (
    <ThemeProvider>
      <AppContent />
    </ThemeProvider>
  );
};

export default App;
