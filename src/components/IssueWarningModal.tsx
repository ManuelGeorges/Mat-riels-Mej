import React, { useState, useEffect } from 'react';
import { User, Order, WarningCategory } from '../types';
import { api } from '../lib/api';
import { X, ShieldAlert, CheckCircle2, AlertTriangle, FileText } from 'lucide-react';

interface Props {
  isOpen: boolean;
  onClose: () => void;
  currentUser: User;
  initialOrder?: Order | null;
  onWarningIssued: () => void;
}

const COMMON_REASONS = [
  { label: 'Late Return', category: 'late_return' as WarningCategory, text: 'Late return of borrowed materials past expected date' },
  { label: 'Damaged Materials', category: 'damaged_materials' as WarningCategory, text: 'Returned items damaged or broken during activity' },
  { label: 'Lost Materials', category: 'lost_materials' as WarningCategory, text: 'Missing or lost items not returned to Salle Matériel' },
  { label: 'Unreturned Equipment', category: 'non_return' as WarningCategory, text: 'Failed to return equipment after activity conclusion' },
  { label: 'Ignored Instructions', category: 'ignored_instructions' as WarningCategory, text: 'Disregarded Salle Matériel handling or storage guidelines' },
];

export const IssueWarningModal: React.FC<Props> = ({
  isOpen,
  onClose,
  currentUser,
  initialOrder,
  onWarningIssued,
}) => {
  const [chefs, setChefs] = useState<User[]>([]);
  const [selectedChefId, setSelectedChefId] = useState<number | ''>('');
  const [orderId, setOrderId] = useState<number | ''>('');
  const [reason, setReason] = useState('');
  const [category, setCategory] = useState<WarningCategory>('late_return');
  const [explanation, setExplanation] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const [chefWarningCounts, setChefWarningCounts] = useState<Record<number, number>>({});

  useEffect(() => {
    if (!isOpen) return;

    setError(null);
    setReason('');
    setExplanation('');
    setCategory('late_return');

    Promise.all([api.getUsers(), api.getWarnings()]).then(([userRes, warnRes]) => {
      const chefList = userRes.users.filter((u) => u.role === 'chef' && u.is_active);
      setChefs(chefList);

      // Count active warnings per chef
      const counts: Record<number, number> = {};
      for (const w of warnRes.warnings) {
        if (w.status === 'active') {
          counts[w.chef_id] = (counts[w.chef_id] || 0) + 1;
        }
      }
      setChefWarningCounts(counts);

      if (initialOrder) {
        setSelectedChefId(initialOrder.chef_id);
        setOrderId(initialOrder.id);
      } else if (chefList.length > 0 && !selectedChefId) {
        setSelectedChefId(chefList[0].id);
      }
    });
  }, [isOpen, initialOrder]);

  if (!isOpen) return null;

  const currentCount = selectedChefId ? (chefWarningCounts[Number(selectedChefId)] || 0) : 0;
  const nextWarningNumber = currentCount + 1;

  const handleSelectPreset = (preset: typeof COMMON_REASONS[0]) => {
    setReason(preset.text);
    setCategory(preset.category);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    if (!selectedChefId) {
      setError('Please select a chef.');
      return;
    }

    const finalReason = reason.trim() || `Warning #${nextWarningNumber}`;

    setSubmitting(true);
    try {
      // Direct warning issuance - supports multiple warnings to the same chef
      await api.issueWarning({
        chef_id: Number(selectedChefId),
        reason: finalReason,
        category: category || 'other',
        explanation: explanation.trim() || finalReason,
        order_id: orderId ? Number(orderId) : null,
      });

      onWarningIssued();
      onClose();
    } catch (err: any) {
      setError(err.message || 'Failed to issue warning');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 overflow-y-auto bg-slate-950/80 backdrop-blur-xs flex items-center justify-center p-3 sm:p-4">
      <div className="bg-white rounded-2xl max-w-lg w-full shadow-2xl border border-slate-200 overflow-hidden">
        {/* Header - MEJ Crimson Red */}
        <div className="px-5 py-4 bg-gradient-to-r from-rose-800 to-rose-700 text-white flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <div className="p-2 bg-rose-900/60 rounded-xl">
              <ShieldAlert className="w-5 h-5 text-amber-300" />
            </div>
            <div>
              <h2 className="text-sm font-bold tracking-tight">Issue Materials Warning</h2>
              <p className="text-[11px] text-rose-200">
                Log a violation record for the chef's accountability
              </p>
            </div>
          </div>
          <button
            onClick={onClose}
            className="p-1.5 rounded-lg text-rose-200 hover:text-white hover:bg-rose-800 transition cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {error && (
          <div className="p-3 bg-amber-50 border-b border-amber-200 text-xs text-amber-900 flex items-center gap-2">
            <AlertTriangle className="w-4 h-4 text-amber-700 shrink-0" />
            <span>{error}</span>
          </div>
        )}

        <form onSubmit={handleSubmit} className="p-5 space-y-4 text-xs">
          {/* Select Chef & Live Warning Counter */}
          <div>
            <div className="flex items-center justify-between mb-1">
              <label className="font-bold text-slate-800">
                Select Chef *
              </label>
              <span className="text-[11px] font-semibold text-rose-700 bg-rose-50 px-2 py-0.5 rounded-md border border-rose-200">
                {currentCount} active warning{currentCount === 1 ? '' : 's'} (This will be #{nextWarningNumber})
              </span>
            </div>
            <select
              value={selectedChefId}
              onChange={(e) => setSelectedChefId(Number(e.target.value))}
              className="w-full p-2.5 rounded-xl border border-slate-300 text-xs bg-white font-medium focus:border-rose-600 focus:outline-hidden"
              required
            >
              {chefs.map((c) => {
                const count = chefWarningCounts[c.id] || 0;
                return (
                  <option key={c.id} value={c.id}>
                    {c.full_name} {c.team_name ? `(${c.team_name})` : ''} — {count} active warning{count === 1 ? '' : 's'}
                  </option>
                );
              })}
            </select>
          </div>

          {/* Quick Preset Reasons */}
          <div>
            <label className="block text-[11px] font-bold text-slate-600 mb-1.5">
              Quick Preset Reasons:
            </label>
            <div className="flex flex-wrap gap-1.5">
              {COMMON_REASONS.map((preset) => (
                <button
                  type="button"
                  key={preset.label}
                  onClick={() => handleSelectPreset(preset)}
                  className="px-2.5 py-1 rounded-lg text-[11px] font-medium bg-slate-100 hover:bg-rose-50 hover:text-rose-700 border border-slate-200 transition cursor-pointer"
                >
                  {preset.label}
                </button>
              ))}
            </div>
          </div>

          {/* Custom Reason Input */}
          <div>
            <label className="block font-bold text-slate-800 mb-1">
              Reason for Warning *
            </label>
            <input
              type="text"
              value={reason}
              onChange={(e) => setReason(e.target.value)}
              placeholder="e.g. Returned camp sound system broken, 4 chairs missing..."
              className="w-full p-2.5 rounded-xl border border-slate-300 text-xs bg-white font-medium focus:border-rose-600 focus:outline-hidden"
              required
            />
          </div>

          {/* Violation Category */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block font-bold text-slate-800 mb-1">
                Violation Category
              </label>
              <select
                value={category}
                onChange={(e) => setCategory(e.target.value as WarningCategory)}
                className="w-full p-2.5 rounded-xl border border-slate-300 text-xs bg-white font-medium focus:border-rose-600 focus:outline-hidden"
              >
                <option value="late_return">Late Return</option>
                <option value="damaged_materials">Damaged Materials</option>
                <option value="lost_materials">Lost Materials</option>
                <option value="non_return">Non-Return</option>
                <option value="ignored_instructions">Ignored Instructions</option>
                <option value="other">Other Violation</option>
              </select>
            </div>

            <div>
              <label className="block font-bold text-slate-800 mb-1">
                Linked Order ID (Optional)
              </label>
              <input
                type="number"
                value={orderId}
                onChange={(e) => setOrderId(e.target.value ? Number(e.target.value) : '')}
                placeholder="Order # (if related)"
                className="w-full p-2.5 rounded-xl border border-slate-300 text-xs bg-white font-medium focus:border-rose-600 focus:outline-hidden"
              />
            </div>
          </div>

          {/* Additional Explanation / Details */}
          <div>
            <label className="block font-bold text-slate-800 mb-1">
              Additional Details / Description (Optional)
            </label>
            <textarea
              rows={2}
              value={explanation}
              onChange={(e) => setExplanation(e.target.value)}
              placeholder="Provide extra details for the chef or Salle Matériel record..."
              className="w-full p-2.5 rounded-xl border border-slate-300 text-xs bg-white font-medium focus:border-rose-600 focus:outline-hidden"
            />
          </div>

          <div className="p-3 bg-amber-50 rounded-xl border border-amber-200 text-xs text-amber-900">
            <strong>Multiple Warnings Supported:</strong> You can issue multiple warnings to the same chef without restriction. Each warning is logged with its reason, timestamp, and logged issuer.
          </div>

          {/* Action Buttons */}
          <div className="pt-2 border-t border-slate-200 flex items-center justify-end gap-2.5">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 rounded-xl text-xs font-semibold text-slate-600 hover:bg-slate-100 cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={submitting || !reason.trim()}
              className="px-5 py-2.5 rounded-xl text-xs font-bold bg-rose-600 hover:bg-rose-700 text-white shadow-xs transition flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
            >
              <CheckCircle2 className="w-4 h-4" />
              <span>{submitting ? 'Issuing...' : `Issue Warning #${nextWarningNumber}`}</span>
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};

