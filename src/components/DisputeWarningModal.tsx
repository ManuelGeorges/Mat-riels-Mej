import React, { useState } from 'react';
import { Warning } from '../types';
import { api } from '../lib/api';
import { AlertCircle, X, CheckCircle2, MessageSquare } from 'lucide-react';

interface Props {
  isOpen: boolean;
  onClose: () => void;
  warning: Warning | null;
  onDisputeSubmitted: () => void;
}

export const DisputeWarningModal: React.FC<Props> = ({
  isOpen,
  onClose,
  warning,
  onDisputeSubmitted,
}) => {
  const [disputeNotes, setDisputeNotes] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  if (!isOpen || !warning) return null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    if (!disputeNotes.trim()) {
      setError('Please provide a written dispute explanation.');
      return;
    }

    setSubmitting(true);
    try {
      await api.disputeWarning(warning.id, disputeNotes.trim());
      onDisputeSubmitted();
      onClose();
    } catch (err: any) {
      setError(err.message || 'Failed to submit dispute');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 overflow-y-auto bg-slate-950/80 backdrop-blur-xs flex items-center justify-center p-3 sm:p-4">
      <div className="bg-white rounded-2xl max-w-lg w-full shadow-2xl border border-slate-200 overflow-hidden">
        {/* Header */}
        <div className="px-6 py-4 bg-slate-900 text-white flex items-center justify-between">
          <div className="flex items-center gap-3">
            <div className="p-2 bg-amber-600 rounded-lg">
              <MessageSquare className="w-5 h-5 text-white" />
            </div>
            <div>
              <h2 className="text-base font-bold">Dispute Warning</h2>
              <p className="text-xs text-slate-400">Submit an official review statement to administration</p>
            </div>
          </div>
          <button onClick={onClose} className="p-1.5 rounded-lg text-slate-400 hover:text-white">
            <X className="w-5 h-5" />
          </button>
        </div>

        {error && (
          <div className="p-3 bg-amber-50 border-b border-amber-200 text-xs text-amber-900 flex items-center gap-2">
            <AlertCircle className="w-4 h-4 text-amber-700 shrink-0" />
            <span>{error}</span>
          </div>
        )}

        <form onSubmit={handleSubmit} className="p-6 space-y-4 text-xs">
          <div className="p-3 bg-slate-50 rounded-xl border border-slate-200 space-y-1">
            <div className="font-bold text-slate-800">Violation: {warning.reason}</div>
            <div className="text-[11px] text-slate-600">Category: {warning.category.replace('_', ' ')}</div>
            <div className="text-[11px] text-slate-500 mt-1">Issued by: {warning.issued_by_name} on {new Date(warning.created_at).toLocaleDateString()}</div>
          </div>

          <div>
            <label className="block font-bold uppercase text-slate-700 mb-1">
              Your Dispute Statement & Clarification *
            </label>
            <textarea
              rows={4}
              placeholder="State the circumstances, mitigating events, dates, or receipts explaining why this warning was unwarranted..."
              value={disputeNotes}
              onChange={(e) => setDisputeNotes(e.target.value)}
              className="w-full p-2.5 rounded-xl border border-slate-300 text-xs focus:border-indigo-600"
              required
            />
          </div>

          <div className="pt-3 border-t border-slate-200 flex items-center justify-end gap-3">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 rounded-xl text-xs font-semibold text-slate-600 hover:bg-slate-100"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={submitting}
              className="px-5 py-2.5 rounded-xl text-xs font-bold bg-amber-600 hover:bg-amber-700 text-white shadow-md transition flex items-center gap-2"
            >
              <CheckCircle2 className="w-4 h-4" />
              <span>{submitting ? 'Submitting...' : 'Submit Dispute'}</span>
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
