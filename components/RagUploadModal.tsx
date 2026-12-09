'use client';

import React, { useState, useEffect } from 'react';
import { FileText, X, Upload, Trash2, Loader2, CheckCircle2 } from 'lucide-react';

interface RagUploadModalProps {
  open: boolean;
  onClose: () => void;
  onConfirmDocument: (doc: {
    id: string;
    filename: string;
    chunkCount: number;
  }) => void;
}

interface DocItem {
  id: string;
  filename: string;
  chunkCount: number;
  uploadedAt: string; // 👈 TypeScript ko iski zarurat thi
}

export default function RagUploadModal({
  open,
  onClose,
  onConfirmDocument,
}: RagUploadModalProps) {
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [indexedInfo, setIndexedInfo] = useState<{
    id: string;
    filename: string;
    sizeLabel: string;
    chunkCount: number;
  }>({
    id: 'doc-promptroute-arch',
    filename: 'PromptRoute_Architecture.pdf',
    sizeLabel: '1.4 MB',
    chunkCount: 24,
  });
  const [isIndexing, setIsIndexing] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const [documents, setDocuments] = useState<DocItem[]>([]);
  const [isLoadingDocs, setIsLoadingDocs] = useState(false);

  // 🛑 Fix 1: React Error - setState synchronously in useEffect
  useEffect(() => {
    if (!open) return;

    let isMounted = true;

    const loadDocs = async () => {
      try {
        const res = await fetch('/api/documents');
        const data = await res.json();
        if (isMounted) {
          setDocuments(data.documents || []);
        }
      } catch (err) {
        console.error('Failed to load docs:', err);
      } finally {
        if (isMounted) {
          setIsLoadingDocs(false);
        }
      }
    };

    // Wrap in Promise to avoid synchronous setState warning
    Promise.resolve().then(() => {
      if (isMounted) {
        setIsLoadingDocs(true);
        loadDocs();
      }
    });

    return () => {
      isMounted = false;
    };
  }, [open]);

  if (!open) return null;

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setSelectedFile(file);
    setError(null);
    setIsIndexing(true);

    try {
      const formData = new FormData();
      formData.append('file', file);
      const res = await fetch('/api/documents', {
        method: 'POST',
        body: formData,
      });
      if (!res.ok) {
        const body = (await res.json().catch(() => ({}))) as { error?: string };
        throw new Error(body.error || 'Failed to index document.');
      }
      const data = (await res.json()) as {
        document: {
          id: string;
          filename: string;
          sizeBytes: number;
          chunkCount: number;
        };
      };
      const kb = Math.max(1, Math.round(data.document.sizeBytes / 1024));
      
      // 🛑 Fix 2: TypeScript Error - Added uploadedAt to satisfy DocItem interface
      const newDoc: DocItem = {
        id: data.document.id,
        filename: data.document.filename,
        chunkCount: data.document.chunkCount,
        uploadedAt: new Date().toISOString(),
      };

      setIndexedInfo({
        id: newDoc.id,
        filename: newDoc.filename,
        sizeLabel: kb >= 1024 ? `${(kb / 1024).toFixed(1)} MB` : `${kb} KB`,
        chunkCount: newDoc.chunkCount,
      });

      // Add to list without breaking types
      setDocuments((prev) => [newDoc, ...prev]);

    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to index file.');
    } finally {
      setIsIndexing(false);
    }
  };

  const handleConfirm = async () => {
    if (!selectedFile && indexedInfo.id === 'doc-promptroute-arch') {
      await fetch('/api/documents', { method: 'POST' }).catch(() => {});
    }
    onConfirmDocument({
      id: indexedInfo.id,
      filename: indexedInfo.filename,
      chunkCount: indexedInfo.chunkCount,
    });
    onClose();
  };

  const handleDeleteDoc = async (e: React.MouseEvent, id: string) => {
    e.stopPropagation();
    if (!window.confirm('Delete this document permanently? This cannot be undone.')) return;

    try {
      const res = await fetch(`/api/documents?id=${id}`, { method: 'DELETE' });
      if (res.ok) {
        setDocuments((prev) => prev.filter((doc) => doc.id !== id));
      } else {
        alert('Failed to delete document.');
      }
    } catch (err) {
      console.error(err);
      alert('Error deleting document.');
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-light-inverse-surface/50 p-gutter-md"
      role="dialog"
      aria-modal="true"
      aria-labelledby="rag-modal-title"
    >
      <div className="w-full max-w-lg rounded-lg bg-light-surface-container-lowest dark:bg-dark-surface-container-low border border-light-outline-variant dark:border-dark-outline-variant p-gutter-lg flex flex-col gap-gutter-md shadow-lg max-h-[90vh] overflow-y-auto">
        <header className="flex items-center justify-between gap-gutter-sm shrink-0">
          <div className="flex items-center gap-gutter-sm">
            <span className="inline-flex items-center justify-center w-8 h-8 rounded bg-light-surface-variant dark:bg-dark-surface-variant text-light-primary dark:text-dark-primary">
              <FileText className="w-[18px] h-[18px]" aria-hidden="true" />
            </span>
            <div className="flex flex-col">
              <h2
                id="rag-modal-title"
                className="font-headline text-title-md text-light-on-surface dark:text-dark-on-surface"
              >
                RAG Documents
              </h2>
              <span className="font-mono text-mono-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
                Manage your knowledge base
              </span>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close upload modal"
            className="inline-flex items-center justify-center w-8 h-8 rounded text-light-on-surface-variant dark:text-dark-on-surface-variant hover:bg-light-surface-container dark:hover:bg-dark-surface-container cursor-pointer"
          >
            <X className="w-[18px] h-[18px]" aria-hidden="true" />
          </button>
        </header>

        {error && (
          <div
            role="alert"
            className="rounded-md bg-light-error-container text-light-on-error-container px-gutter-md py-2 font-body text-body-md shrink-0"
          >
            {error}
          </div>
        )}

        {/* UPLOAD NEW FILE */}
        <label
          htmlFor="rag-file-input"
          className="rounded-lg border-2 border-dashed border-light-outline-variant dark:border-dark-outline-variant bg-light-surface-container-low dark:bg-dark-surface-container p-gutter-md flex flex-col items-center text-center gap-gutter-xs cursor-pointer hover:border-light-primary transition-colors shrink-0"
        >
          <Upload
            className="w-[24px] h-[24px] text-light-primary dark:text-dark-primary"
            aria-hidden="true"
          />
          <span className="font-label text-label-lg text-light-on-surface dark:text-dark-on-surface">
            Upload New Document
          </span>
          <span className="font-body text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
            Click to browse (.pdf, .txt, .md)
          </span>
          <input
            id="rag-file-input"
            type="file"
            accept=".pdf,.txt,.md"
            onChange={handleFileChange}
            className="sr-only"
          />
        </label>

        {isIndexing && (
           <div className="flex items-center gap-2 justify-center text-sm font-medium text-light-primary animate-pulse shrink-0">
             <Loader2 className="w-4 h-4 animate-spin" />
             Extracting text & creating embeddings...
           </div>
        )}

        {/* EXISTING DOCUMENTS LIST */}
        <div className="flex flex-col gap-gutter-xs mt-2 shrink-0">
          <h3 className="font-label text-label-md text-light-on-surface dark:text-dark-on-surface">
            Previously Uploaded
          </h3>
          
          {isLoadingDocs ? (
            <div className="flex justify-center py-4">
              <Loader2 className="w-5 h-5 animate-spin text-gray-400" />
            </div>
          ) : documents.length === 0 ? (
            <p className="font-body text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant italic py-2">
              No documents uploaded yet.
            </p>
          ) : (
            <ul className="flex flex-col gap-2 max-h-48 overflow-y-auto pr-1">
              {documents.map((doc) => (
                <li 
                  key={doc.id} 
                  className="group flex items-center justify-between p-2.5 rounded-md border border-light-outline-variant dark:border-dark-outline-variant bg-light-surface-container-lowest dark:bg-dark-surface-container hover:border-light-primary cursor-pointer transition-colors"
                  onClick={() => {
                    onConfirmDocument({ id: doc.id, filename: doc.filename, chunkCount: doc.chunkCount });
                    onClose();
                  }}
                >
                  <div className="flex items-center gap-3 overflow-hidden">
                    <FileText className="w-5 h-5 text-light-primary shrink-0" />
                    <div className="flex flex-col overflow-hidden text-left">
                      <span className="font-label text-label-md text-light-on-surface dark:text-dark-on-surface truncate">
                        {doc.filename}
                      </span>
                      <span className="font-mono text-[11px] text-light-on-surface-variant dark:text-dark-on-surface-variant">
                        {doc.chunkCount} chunks
                      </span>
                    </div>
                  </div>
                  
                  <button
                    onClick={(e) => handleDeleteDoc(e, doc.id)}
                    className="opacity-0 group-hover:opacity-100 p-1.5 text-gray-400 hover:text-red-500 hover:bg-red-50 dark:hover:bg-red-900/20 rounded transition-all shrink-0 ml-2"
                    title="Delete document"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </li>
              ))}
            </ul>
          )}
        </div>

        <footer className="flex items-center justify-end gap-gutter-sm pt-gutter-sm border-t border-light-outline-variant dark:border-dark-outline-variant mt-auto shrink-0">
          <button
            type="button"
            onClick={onClose}
            className="inline-flex items-center justify-center px-gutter-md py-1.5 rounded bg-light-surface-container-lowest dark:bg-dark-surface-container text-light-on-surface dark:text-dark-on-surface border border-light-outline-variant dark:border-dark-outline-variant font-label text-label-md hover:bg-light-surface-container-low cursor-pointer"
          >
            <span>Cancel</span>
          </button>
          <button
            type="button"
            disabled={isIndexing}
            onClick={handleConfirm}
            className="inline-flex items-center justify-center gap-1.5 px-gutter-md py-1.5 rounded bg-light-primary dark:bg-dark-primary text-light-on-primary dark:text-dark-on-primary font-label text-label-md hover:bg-light-primary-container disabled:opacity-60 cursor-pointer"
          >
            <CheckCircle2 className="w-4 h-4" />
            <span>Use in chat</span>
          </button>
        </footer>
      </div>
    </div>
  );
}