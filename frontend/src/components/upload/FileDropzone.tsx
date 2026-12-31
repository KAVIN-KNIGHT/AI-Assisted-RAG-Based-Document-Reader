import React, { useEffect, useRef, useState } from 'react';
import { FileText, Upload, X } from 'lucide-react';
import { uploadFiles } from '../../services/api';
import { UploadResponse } from '../../types';

interface FileDropzoneProps {
  isOpen: boolean;
  collectionName: string;
  onClose: () => void;
  onUploadSuccess: (response: UploadResponse) => void;
}

export const FileDropzone: React.FC<FileDropzoneProps> = ({ isOpen, collectionName, onClose, onUploadSuccess }) => {
  const [selectedFiles, setSelectedFiles] = useState<File[]>([]);
  const [isDragOver, setIsDragOver] = useState(false);
  const [isUploading, setIsUploading] = useState(false);
  const [uploadResult, setUploadResult] = useState<UploadResponse | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const onCloseRef = useRef(onClose);
  const uploadingRef = useRef(isUploading);
  onCloseRef.current = onClose;
  uploadingRef.current = isUploading;

  useEffect(() => {
    if (!isOpen) return;
    setSelectedFiles([]);
    setUploadResult(null);
    setErrorMessage(null);
    const onKeyDown = (event: KeyboardEvent) => { if (event.key === 'Escape' && !uploadingRef.current) onCloseRef.current(); };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isOpen]);

  if (!isOpen) return null;

  const handleFileSelect = (files: FileList | null) => {
    if (!files) return;
    const candidates = Array.from(files);
    const validFiles = candidates.filter((file) => /\.(pdf|docx)$/i.test(file.name) && file.size <= 25 * 1024 * 1024);
    setErrorMessage(validFiles.length < candidates.length ? 'Some files were skipped. Only PDF or DOCX files up to 25 MB are supported.' : null);
    setUploadResult(null);
    setSelectedFiles((previous) => {
      const seen = new Set(previous.map((file) => `${file.name}:${file.size}:${file.lastModified}`));
      return [...previous, ...validFiles.filter((file) => {
        const key = `${file.name}:${file.size}:${file.lastModified}`;
        if (seen.has(key)) return false;
        seen.add(key);
        return true;
      })];
    });
  };

  const handleStartUpload = async () => {
    if (!selectedFiles.length || isUploading) return;
    setIsUploading(true);
    setErrorMessage(null);
    setUploadResult(null);
    try {
      const result = await uploadFiles(selectedFiles, collectionName);
      setUploadResult(result);
      onUploadSuccess(result);
      setSelectedFiles([]);
    } catch (error: any) {
      setErrorMessage(error.response?.data?.detail || error.message || 'Could not add documents.');
    } finally {
      setIsUploading(false);
    }
  };

  return (
    <div className="modal-backdrop" onMouseDown={(event) => { if (event.target === event.currentTarget) onClose(); }}>
      <div className="modal" role="dialog" aria-modal="true" aria-label="Add documents">
        <div className="modal-header">
          <div><div className="modal-title">Add documents</div><div className="modal-subtitle">PDF or Word files, up to 25 MB each</div></div>
          <button className="icon-button" onClick={onClose} aria-label="Close"><X size={18} /></button>
        </div>
        <div className="modal-body">
          <div
            className={`dropzone ${isDragOver ? 'dragging' : ''}`}
            role="button" tabIndex={0}
            onKeyDown={(event) => { if (event.key === 'Enter' || event.key === ' ') { event.preventDefault(); fileInputRef.current?.click(); } }}
            onDragOver={(event) => { event.preventDefault(); setIsDragOver(true); }}
            onDragLeave={(event) => { if (!event.currentTarget.contains(event.relatedTarget as Node)) setIsDragOver(false); }}
            onDrop={(event) => { event.preventDefault(); setIsDragOver(false); handleFileSelect(event.dataTransfer.files); }}
            onClick={() => fileInputRef.current?.click()}
          >
            <input ref={fileInputRef} type="file" multiple accept=".pdf,.docx" hidden onChange={(event) => { handleFileSelect(event.target.files); event.target.value = ''; }} />
            <Upload size={24} style={{ margin: 'auto', color: 'var(--accent)' }} />
            <div className="dropzone-title">Drop files here or browse</div>
            <div className="dropzone-note">Your documents are indexed for questions and search.</div>
          </div>

          {errorMessage && <div className="notice error">{errorMessage}</div>}
          {uploadResult && <div className={`notice ${uploadResult.documents.length ? 'success' : uploadResult.errors.length ? 'error' : ''}`}>{uploadResult.message}</div>}
          {uploadResult?.errors.length ? <ul className="upload-details error-details">{uploadResult.errors.map((error, index) => <li key={`${error}-${index}`}>{error}</li>)}</ul> : null}
          {uploadResult?.skipped.length ? <ul className="upload-details">{uploadResult.skipped.map((skipped, index) => <li key={`${skipped}-${index}`}>{skipped}</li>)}</ul> : null}

          {selectedFiles.length > 0 && (
            <div className="file-list">
              <div className="sidebar-label">Selected files · {selectedFiles.length}</div>
              {selectedFiles.map((file, index) => (
                <div className="file-row" key={`${file.name}-${file.size}-${file.lastModified}`}>
                  <FileText size={15} style={{ color: 'var(--muted)' }} />
                  <span className="file-row-name">{file.name}</span>
                  <span className="file-row-size">{(file.size / 1024 / 1024).toFixed(1)} MB</span>
                  <button className="icon-button" onClick={() => setSelectedFiles((previous) => previous.filter((_, i) => i !== index))} aria-label={`Remove ${file.name}`}><X size={15} /></button>
                </div>
              ))}
            </div>
          )}
        </div>
        <div className="modal-footer">
          <button className="secondary-button" onClick={onClose}>Close</button>
          <button className="primary-button" onClick={handleStartUpload} disabled={!selectedFiles.length || isUploading}>{isUploading ? 'Indexing…' : 'Add to library'}</button>
        </div>
      </div>
    </div>
  );
};
