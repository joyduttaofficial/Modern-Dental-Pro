import React from 'react';
import { createPortal } from 'react-dom';
import { AlertTriangle, X, Trash2 } from 'lucide-react';

interface ModalPortalProps {
  children: React.ReactNode;
}

export const ModalPortal: React.FC<ModalPortalProps> = ({ children }) => {
  if (typeof document === 'undefined') return null;
  return createPortal(children, document.body);
};

interface ConfirmDialogProps {
  isOpen: boolean;
  title: string;
  message: string;
  confirmLabel: string;
  cancelLabel: string;
  onConfirm: () => void | Promise<void>;
  onCancel: () => void;
  isProcessing?: boolean;
  tone?: 'danger' | 'warning';
}

export const ConfirmDialog: React.FC<ConfirmDialogProps> = ({
  isOpen,
  title,
  message,
  confirmLabel,
  cancelLabel,
  onConfirm,
  onCancel,
  isProcessing = false,
  tone = 'danger'
}) => {
  if (!isOpen) return null;

  const isDanger = tone === 'danger';

  return (
    <ModalPortal>
      <div
        className="fixed inset-0 z-[110] bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-4 overflow-y-auto font-sans animate-fade-in"
        onClick={() => !isProcessing && onCancel()}
      >
        <div
          className="bg-white max-w-md w-full p-5 sm:p-6 rounded-3xl shadow-2xl border border-slate-100 space-y-4 my-auto animate-scale-up"
          onClick={(e) => e.stopPropagation()}
        >
          <div className="flex justify-between items-center border-b border-slate-100 pb-3">
            <h3 className={`text-sm font-extrabold flex items-center gap-2 ${isDanger ? 'text-rose-700' : 'text-amber-700'}`}>
              <AlertTriangle className={`w-4 h-4 shrink-0 ${isDanger ? 'text-rose-600' : 'text-amber-600'}`} />
              <span>{title}</span>
            </h3>
            <button
              type="button"
              disabled={isProcessing}
              onClick={onCancel}
              className="p-1 text-slate-400 hover:text-slate-600 rounded-lg cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          <p className="text-xs text-slate-600 leading-relaxed">{message}</p>

          <div className="flex justify-end gap-2 pt-2 border-t border-slate-100">
            <button
              type="button"
              disabled={isProcessing}
              onClick={onCancel}
              className="px-4 py-2 rounded-xl text-xs font-bold bg-slate-100 text-slate-600 hover:bg-slate-200 cursor-pointer transition"
            >
              {cancelLabel}
            </button>
            <button
              type="button"
              disabled={isProcessing}
              onClick={onConfirm}
              className={`px-5 py-2 rounded-xl text-xs font-bold text-white cursor-pointer flex items-center gap-1.5 transition disabled:opacity-50 ${
                isDanger ? 'bg-rose-600 hover:bg-rose-700' : 'bg-amber-600 hover:bg-amber-700'
              }`}
            >
              <Trash2 className="w-3.5 h-3.5" />
              <span>{confirmLabel}</span>
            </button>
          </div>
        </div>
      </div>
    </ModalPortal>
  );
};
