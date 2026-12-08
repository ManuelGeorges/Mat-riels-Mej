import React, { useState, useEffect } from 'react';
import { User, MaterialSuggestion } from '../types';
import { api } from '../lib/api';
import {
  Sparkles,
  Plus,
  Trash2,
  Edit2,
  Check,
  X,
  RotateCcw,
  Search,
  CheckCircle2,
  AlertCircle,
  ArrowUp,
  ArrowDown,
  Layers,
  HelpCircle,
} from 'lucide-react';

interface Props {
  currentUser: User;
}

export const MaterialSuggestionsView: React.FC<Props> = ({ currentUser }) => {
  const [suggestions, setSuggestions] = useState<MaterialSuggestion[]>([]);
  const [loading, setLoading] = useState(true);
  const [searchTerm, setSearchTerm] = useState('');
  const [newItemName, setNewItemName] = useState('');
  const [adding, setAdding] = useState(false);
  const [editingId, setEditingId] = useState<number | null>(null);
  const [editingName, setEditingName] = useState('');
  const [savingEdit, setSavingEdit] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);

  // In-app confirmation dialogs (avoids window.confirm which is blocked in iframes)
  const [deleteConfirmTarget, setDeleteConfirmTarget] = useState<MaterialSuggestion | null>(null);
  const [showResetConfirmModal, setShowResetConfirmModal] = useState(false);
  const [deletingId, setDeletingId] = useState<number | null>(null);

  // Bulk add modal/collapsible
  const [showBulkAdd, setShowBulkAdd] = useState(false);
  const [bulkText, setBulkText] = useState('');
  const [bulkImporting, setBulkImporting] = useState(false);

  const canManage =
    currentUser.role === 'admin' || currentUser.role === 'materials_responsable';

  const loadSuggestions = async () => {
    try {
      setLoading(true);
      setError(null);
      const res = await api.getMaterialSuggestions();
      setSuggestions(res.suggestions || []);
    } catch (err: any) {
      setError(err.message || 'Failed to load suggestions');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadSuggestions();
  }, []);

  const showNotification = (msg: string) => {
    setSuccessMsg(msg);
    setTimeout(() => setSuccessMsg(null), 3000);
  };

  const handleAddSingle = async (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    const trimmed = newItemName.trim();
    if (!trimmed) return;

    // Check duplicate locally
    if (suggestions.some((s) => s.name.toLowerCase() === trimmed.toLowerCase())) {
      setError(`"${trimmed}" is already in the suggestions list.`);
      return;
    }

    setAdding(true);
    setError(null);
    try {
      const res = await api.addMaterialSuggestion(trimmed);
      if (res && res.suggestion) {
        setSuggestions((prev) => [...prev, res.suggestion]);
        setNewItemName('');
        showNotification(`Added "${trimmed}" to material suggestions!`);
      }
    } catch (err: any) {
      setError(err.message || 'Failed to add suggestion');
    } finally {
      setAdding(false);
    }
  };

  const handleStartEdit = (sugg: MaterialSuggestion) => {
    setEditingId(sugg.id);
    setEditingName(sugg.name);
  };

  const handleCancelEdit = () => {
    setEditingId(null);
    setEditingName('');
  };

  const handleSaveEdit = async (id: number) => {
    const trimmed = editingName.trim();
    if (!trimmed) return;
    setSavingEdit(true);
    setError(null);
    try {
      const res = await api.updateMaterialSuggestion(id, { name: trimmed });
      setSuggestions((prev) =>
        prev.map((s) => (s.id === id ? { ...s, name: res.suggestion.name } : s))
      );
      setEditingId(null);
      setEditingName('');
      showNotification(`Updated item to "${trimmed}"`);
    } catch (err: any) {
      setError(err.message || 'Failed to update suggestion');
    } finally {
      setSavingEdit(false);
    }
  };

  const handleRequestDelete = (sugg: MaterialSuggestion) => {
    setDeleteConfirmTarget(sugg);
  };

  const handleConfirmDelete = async () => {
    if (!deleteConfirmTarget) return;
    const { id, name } = deleteConfirmTarget;
    setDeletingId(id);
    setError(null);
    try {
      await api.deleteMaterialSuggestion(id);
      setSuggestions((prev) => prev.filter((s) => s.id !== id));
      showNotification(`Removed "${name}" from suggestions`);
      setDeleteConfirmTarget(null);
    } catch (err: any) {
      setError(err.message || 'Failed to delete suggestion');
    } finally {
      setDeletingId(null);
    }
  };

  const handleMoveOrder = async (index: number, direction: 'up' | 'down') => {
    const targetIndex = direction === 'up' ? index - 1 : index + 1;
    if (targetIndex < 0 || targetIndex >= suggestions.length) return;

    const currentItem = suggestions[index];
    const targetItem = suggestions[targetIndex];

    const updatedList = [...suggestions];
    updatedList[index] = { ...targetItem, sort_order: index };
    updatedList[targetIndex] = { ...currentItem, sort_order: targetIndex };
    setSuggestions(updatedList);

    try {
      await Promise.all([
        api.updateMaterialSuggestion(currentItem.id, { sort_order: targetIndex }),
        api.updateMaterialSuggestion(targetItem.id, { sort_order: index }),
      ]);
    } catch {
      // Revert if error
      loadSuggestions();
    }
  };

  const handleOpenResetModal = () => {
    setShowResetConfirmModal(true);
  };

  const handleExecuteReset = async () => {
    setError(null);
    try {
      const res = await api.resetMaterialSuggestions();
      setSuggestions(res.suggestions || []);
      showNotification('Material suggestions reset to default 20 items successfully!');
      setShowResetConfirmModal(false);
    } catch (err: any) {
      setError(err.message || 'Failed to reset suggestions');
    }
  };

  const handleBulkImport = async () => {
    const lines = bulkText
      .split(/[\n,;]/)
      .map((s) => s.trim().replace(/^[\d+*•\-.\s]+/, '').trim())
      .filter((s) => s.length > 0);

    if (lines.length === 0) {
      setError('Please enter at least one item name to import.');
      return;
    }

    setBulkImporting(true);
    setError(null);
    try {
      let addedCount = 0;
      for (const item of lines) {
        if (!suggestions.some((s) => s.name.toLowerCase() === item.toLowerCase())) {
          await api.addMaterialSuggestion(item);
          addedCount++;
        }
      }
      await loadSuggestions();
      setBulkText('');
      setShowBulkAdd(false);
      showNotification(`Imported ${addedCount} new material suggestions!`);
    } catch (err: any) {
      setError(err.message || 'Failed to bulk import suggestions');
    } finally {
      setBulkImporting(false);
    }
  };

  const filteredSuggestions = suggestions.filter((s) =>
    s.name.toLowerCase().includes(searchTerm.toLowerCase().trim())
  );

  return (
    <div className="space-y-6">
      {/* Top Banner */}
      <div className="bg-gradient-to-r from-slate-900 via-indigo-950 to-slate-900 rounded-2xl p-6 text-white shadow-xl border border-indigo-900/40 flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <div className="flex items-center gap-2 flex-wrap">
            <span className="px-2.5 py-0.5 rounded-full text-[10px] font-bold bg-amber-500/20 text-amber-300 border border-amber-500/30 uppercase tracking-wider flex items-center gap-1">
              <Sparkles className="w-3 h-3 text-amber-400" />
              <span>Material Suggestions Control</span>
            </span>
          </div>
          <h1 className="text-2xl font-bold mt-1 text-white">
            Material Suggestions Control Panel
          </h1>
          <p className="text-xs text-slate-300 mt-1 max-w-2xl leading-relaxed">
            Manage the list of material suggestion chips that appear in order forms.
            Chefs click <strong>+ Item</strong> to quickly insert materials into their order.
          </p>
        </div>

        <div className="flex items-center gap-2 flex-wrap">
          {currentUser.role === 'admin' && (
            <button
              onClick={handleOpenResetModal}
              className="px-3.5 py-2 bg-slate-800 hover:bg-slate-700 text-slate-200 border border-slate-700 rounded-xl text-xs font-semibold transition flex items-center gap-1.5 cursor-pointer"
              title="Reset suggestions back to default 20 items"
            >
              <RotateCcw className="w-3.5 h-3.5 text-amber-400" />
              <span>Reset Defaults</span>
            </button>
          )}
          <button
            onClick={() => setShowBulkAdd(!showBulkAdd)}
            className="px-3.5 py-2 bg-indigo-600/40 hover:bg-indigo-600/60 text-indigo-200 border border-indigo-500/40 rounded-xl text-xs font-semibold transition flex items-center gap-1.5 cursor-pointer"
          >
            <Layers className="w-3.5 h-3.5 text-indigo-300" />
            <span>{showBulkAdd ? 'Hide Bulk Import' : 'Bulk Import'}</span>
          </button>
        </div>
      </div>

      {/* Notifications */}
      {successMsg && (
        <div className="p-3 bg-emerald-50 border border-emerald-200 rounded-xl flex items-center gap-2 text-xs text-emerald-800">
          <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
          <span className="font-semibold">{successMsg}</span>
        </div>
      )}

      {error && (
        <div className="p-3 bg-rose-50 border border-rose-200 rounded-xl flex items-center gap-2 text-xs text-rose-800">
          <AlertCircle className="w-4 h-4 text-rose-600 shrink-0" />
          <span className="font-semibold">{error}</span>
        </div>
      )}

      {/* Bulk Import Collapsible Panel */}
      {showBulkAdd && canManage && (
        <div className="p-5 bg-white rounded-2xl border border-indigo-200 shadow-sm space-y-3">
          <div className="flex items-center justify-between">
            <h3 className="text-xs font-bold uppercase tracking-wider text-indigo-950 flex items-center gap-2">
              <Layers className="w-4 h-4 text-indigo-600" />
              <span>Bulk Import Multiple Suggestions</span>
            </h3>
            <button
              onClick={() => setShowBulkAdd(false)}
              className="text-slate-400 hover:text-slate-600 text-xs"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
          <p className="text-xs text-slate-600">
            Paste material names separated by new lines or commas (e.g. from Excel or notes):
          </p>
          <textarea
            rows={4}
            value={bulkText}
            onChange={(e) => setBulkText(e.target.value)}
            placeholder={"Balalina\nFartaka\nKarta\nAklam Saboora\nLaza2 Dowal"}
            className="w-full text-xs font-mono p-3 border border-slate-300 rounded-xl focus:border-indigo-600 focus:outline-hidden"
          />
          <div className="flex justify-end gap-2">
            <button
              onClick={() => setShowBulkAdd(false)}
              className="px-3 py-1.5 text-xs text-slate-600 hover:bg-slate-100 rounded-lg"
            >
              Cancel
            </button>
            <button
              onClick={handleBulkImport}
              disabled={bulkImporting || !bulkText.trim()}
              className="px-4 py-1.5 bg-indigo-600 hover:bg-indigo-700 disabled:opacity-50 text-white rounded-lg text-xs font-bold flex items-center gap-1.5 cursor-pointer transition"
            >
              {bulkImporting ? 'Importing...' : 'Add All to Suggestions'}
            </button>
          </div>
        </div>
      )}

      {/* Add New Suggestion Bar */}
      {canManage && (
        <div className="bg-white p-5 rounded-2xl border border-slate-200 shadow-xs space-y-3">
          <h2 className="text-xs font-bold uppercase tracking-wider text-slate-800 flex items-center gap-2">
            <Plus className="w-4 h-4 text-indigo-600" />
            <span>Add New Material Suggestion</span>
          </h2>
          <form onSubmit={handleAddSingle} className="flex items-center gap-2">
            <input
              type="text"
              value={newItemName}
              onChange={(e) => setNewItemName(e.target.value)}
              placeholder="Enter material name (e.g. Photohall, Mokas, Patafix, Balalina)..."
              className="flex-1 text-xs px-3.5 py-2.5 bg-slate-50 border border-slate-300 rounded-xl focus:bg-white focus:border-indigo-600 focus:outline-hidden font-medium"
            />
            <button
              type="submit"
              disabled={adding || !newItemName.trim()}
              className="px-5 py-2.5 bg-indigo-600 hover:bg-indigo-700 disabled:opacity-50 text-white rounded-xl text-xs font-bold transition flex items-center gap-1.5 shadow-sm shadow-indigo-600/30 shrink-0 cursor-pointer"
            >
              <Plus className="w-4 h-4" />
              <span>{adding ? 'Adding...' : 'Add Item'}</span>
            </button>
          </form>
          <div className="flex items-center gap-2 text-[11px] text-slate-500">
            <span>Items will appear immediately as quick-click suggestion chips for all chefs.</span>
          </div>
        </div>
      )}

      {/* Suggestions List & Management Table */}
      <div className="bg-white rounded-2xl border border-slate-200 shadow-xs overflow-hidden">
        {/* Table Header with Search */}
        <div className="p-5 border-b border-slate-200 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <h2 className="text-xs font-bold uppercase tracking-wider text-slate-900 flex items-center gap-2">
              <span>All Material Suggestions</span>
              <span className="px-2 py-0.5 rounded-full text-[11px] font-bold bg-indigo-100 text-indigo-700">
                {suggestions.length} items
              </span>
            </h2>
            <p className="text-[11px] text-slate-500 mt-0.5">
              Click the pencil icon to rename an item, arrows to reorder, or trash icon to delete.
            </p>
          </div>

          <div className="relative w-full sm:w-64">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              placeholder="Search suggestions..."
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              className="w-full pl-9 pr-3 py-1.5 text-xs border border-slate-300 rounded-xl focus:outline-hidden focus:border-indigo-600"
            />
          </div>
        </div>

        {/* List Content */}
        {loading ? (
          <div className="p-8 text-center text-xs text-slate-400">Loading suggestions...</div>
        ) : filteredSuggestions.length === 0 ? (
          <div className="p-8 text-center text-xs text-slate-500 space-y-2">
            <p>No material suggestions found matching "{searchTerm}".</p>
            {searchTerm && (
              <button
                onClick={() => setSearchTerm('')}
                className="text-xs text-indigo-600 hover:underline font-semibold"
              >
                Clear Search
              </button>
            )}
          </div>
        ) : (
          <div className="divide-y divide-slate-100">
            {filteredSuggestions.map((sugg, idx) => {
              const isEditing = editingId === sugg.id;
              const originalIndex = suggestions.findIndex((s) => s.id === sugg.id);

              return (
                <div
                  key={sugg.id}
                  className="p-3.5 sm:px-6 flex items-center justify-between gap-3 hover:bg-slate-50 transition"
                >
                  <div className="flex items-center gap-3 min-w-0 flex-1">
                    {/* Index badge */}
                    <span className="w-6 h-6 rounded-md bg-slate-100 text-slate-500 font-mono text-[11px] font-bold flex items-center justify-center shrink-0">
                      {idx + 1}
                    </span>

                    {/* Item Name or Inline Edit Form */}
                    {isEditing ? (
                      <div className="flex items-center gap-1.5 flex-1 max-w-sm">
                        <input
                          type="text"
                          value={editingName}
                          onChange={(e) => setEditingName(e.target.value)}
                          onKeyDown={(e) => {
                            if (e.key === 'Enter') handleSaveEdit(sugg.id);
                            if (e.key === 'Escape') handleCancelEdit();
                          }}
                          autoFocus
                          className="flex-1 text-xs px-2.5 py-1.5 border border-indigo-500 rounded-lg focus:outline-hidden bg-white font-medium"
                        />
                        <button
                          onClick={() => handleSaveEdit(sugg.id)}
                          disabled={savingEdit || !editingName.trim()}
                          className="p-1.5 bg-emerald-600 hover:bg-emerald-700 text-white rounded-lg text-xs transition cursor-pointer"
                          title="Save changes"
                        >
                          <Check className="w-3.5 h-3.5" />
                        </button>
                        <button
                          onClick={handleCancelEdit}
                          className="p-1.5 bg-slate-200 hover:bg-slate-300 text-slate-700 rounded-lg text-xs transition cursor-pointer"
                          title="Cancel"
                        >
                          <X className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    ) : (
                      <div className="flex items-center gap-2 min-w-0">
                        <span className="text-xs font-bold text-slate-800 truncate">
                          {sugg.name}
                        </span>
                        <span className="text-[10px] text-indigo-700 bg-indigo-50 px-2 py-0.5 rounded font-mono font-medium border border-indigo-200/50">
                          +{sugg.name}
                        </span>
                      </div>
                    )}
                  </div>

                  {/* Actions */}
                  {canManage && !isEditing && (
                    <div className="flex items-center gap-1 shrink-0">
                      {/* Reorder Buttons */}
                      <button
                        onClick={() => handleMoveOrder(originalIndex, 'up')}
                        disabled={originalIndex === 0}
                        className="p-1.5 text-slate-400 hover:text-slate-700 hover:bg-slate-100 rounded-lg disabled:opacity-30 cursor-pointer"
                        title="Move up"
                      >
                        <ArrowUp className="w-3.5 h-3.5" />
                      </button>
                      <button
                        onClick={() => handleMoveOrder(originalIndex, 'down')}
                        disabled={originalIndex === suggestions.length - 1}
                        className="p-1.5 text-slate-400 hover:text-slate-700 hover:bg-slate-100 rounded-lg disabled:opacity-30 cursor-pointer"
                        title="Move down"
                      >
                        <ArrowDown className="w-3.5 h-3.5" />
                      </button>

                      {/* Edit Button */}
                      <button
                        onClick={() => handleStartEdit(sugg)}
                        className="p-1.5 text-indigo-600 hover:bg-indigo-50 rounded-lg transition cursor-pointer ml-1"
                        title="Rename suggestion"
                      >
                        <Edit2 className="w-3.5 h-3.5" />
                      </button>

                      {/* Delete Button */}
                      <button
                        type="button"
                        onClick={() => handleRequestDelete(sugg)}
                        className="p-1.5 text-rose-600 hover:bg-rose-50 rounded-lg transition cursor-pointer"
                        title="Delete suggestion"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* In-App Delete Confirmation Modal (no window.confirm) */}
      {deleteConfirmTarget && (
        <div className="fixed inset-0 z-50 bg-slate-950/70 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl max-w-sm w-full p-5 shadow-2xl border border-slate-200 space-y-4">
            <div className="flex items-center gap-3">
              <div className="p-2.5 bg-rose-100 text-rose-600 rounded-xl">
                <Trash2 className="w-5 h-5" />
              </div>
              <div>
                <h3 className="text-sm font-bold text-slate-900">Delete Suggestion?</h3>
                <p className="text-xs text-slate-500">Remove from chefs' order forms.</p>
              </div>
            </div>

            <div className="p-3 bg-slate-50 rounded-xl border border-slate-200 text-xs text-slate-800 font-semibold">
              Item: <span className="text-indigo-600 font-bold">{deleteConfirmTarget.name}</span>
            </div>

            <div className="flex items-center justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setDeleteConfirmTarget(null)}
                className="px-4 py-2 text-xs font-semibold text-slate-600 hover:bg-slate-100 rounded-xl transition cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={handleConfirmDelete}
                disabled={deletingId !== null}
                className="px-4 py-2 bg-rose-600 hover:bg-rose-700 text-white rounded-xl text-xs font-bold transition flex items-center gap-1.5 cursor-pointer shadow-md shadow-rose-600/30"
              >
                <Trash2 className="w-3.5 h-3.5" />
                <span>{deletingId ? 'Deleting...' : 'Yes, Delete Item'}</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* In-App Reset Defaults Confirmation Modal */}
      {showResetConfirmModal && (
        <div className="fixed inset-0 z-50 bg-slate-950/70 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl max-w-md w-full p-6 shadow-2xl border border-slate-200 space-y-4">
            <div className="flex items-center gap-3">
              <div className="p-2.5 bg-amber-100 text-amber-700 rounded-xl">
                <RotateCcw className="w-5 h-5" />
              </div>
              <div>
                <h3 className="text-sm font-bold text-slate-900">Reset to Default Suggestions?</h3>
                <p className="text-xs text-slate-500">Restore the initial 20 MEJ material suggestions.</p>
              </div>
            </div>

            <p className="text-xs text-slate-600 leading-relaxed">
              This will overwrite the current list and restore the standard 20 MEJ materials (Photohall, Patafix, Mokas, Col, Aklam, etc.). Any custom items will be replaced.
            </p>

            <div className="flex items-center justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setShowResetConfirmModal(false)}
                className="px-4 py-2 text-xs font-semibold text-slate-600 hover:bg-slate-100 rounded-xl transition cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={handleExecuteReset}
                className="px-4 py-2 bg-amber-600 hover:bg-amber-700 text-white rounded-xl text-xs font-bold transition flex items-center gap-1.5 cursor-pointer shadow-md shadow-amber-600/30"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                <span>Yes, Reset to 20 Defaults</span>
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
