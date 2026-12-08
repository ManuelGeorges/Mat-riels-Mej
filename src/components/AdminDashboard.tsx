import React, { useState, useEffect } from 'react';
import { User, DashboardStats, Order, MaterialSuggestion, VisibleNote } from '../types';
import { api } from '../lib/api';
import { OrderStatusBadge } from './OrderStatusBadge';
import { VisibleNoteBanner } from './VisibleNoteBanner';
import {
  ClipboardList,
  History,
  RotateCcw,
  CheckCircle2,
  ArrowRight,
  Sparkles,
  Plus,
  Trash2,
  Edit2,
  X,
  Megaphone,
  AlertTriangle,
  AlertOctagon,
  Check,
  PauseCircle,
  PlayCircle,
  ShieldAlert,
  Power,
} from 'lucide-react';

interface Props {
  currentUser: User;
  onSelectOrder: (orderId: number) => void;
  onNavigate: (view: any) => void;
  onOpenAcceptanceTests: () => void;
  refreshTrigger?: number;
}

export const AdminDashboard: React.FC<Props> = ({
  currentUser,
  onSelectOrder,
  onNavigate,
  refreshTrigger,
}) => {
  const [stats, setStats] = useState<DashboardStats | null>(null);
  const [allOrders, setAllOrders] = useState<Order[]>([]);
  const [returnActionLoadingId, setReturnActionLoadingId] = useState<number | null>(null);
  const [returnToast, setReturnToast] = useState<{ type: 'success' | 'error'; text: string } | null>(null);

  // Stop All Orders Freeze State
  const [ordersFrozen, setOrdersFrozen] = useState(false);
  const [freezeReason, setFreezeReason] = useState('');
  const [togglingFreeze, setTogglingFreeze] = useState(false);
  const [freezeFeedback, setFreezeFeedback] = useState<string | null>(null);
  const [showFreezeModal, setShowFreezeModal] = useState(false);
  const [customFreezeReason, setCustomFreezeReason] = useState('');

  // Visible Notes Management state
  const [notes, setNotes] = useState<VisibleNote[]>([]);
  const [loadingNotes, setLoadingNotes] = useState(false);
  const [showNoteForm, setShowNoteForm] = useState(false);
  const [noteTitle, setNoteTitle] = useState('');
  const [noteContent, setNoteContent] = useState('');
  const [notePriority, setNotePriority] = useState<'info' | 'warning' | 'urgent'>('info');
  const [editingNoteId, setEditingNoteId] = useState<number | null>(null);
  const [savingNote, setSavingNote] = useState(false);
  const [noteFeedback, setNoteFeedback] = useState<string | null>(null);
  const [deleteNoteTarget, setDeleteNoteTarget] = useState<VisibleNote | null>(null);
  const [deletingNote, setDeletingNote] = useState(false);
  const [notesRefreshTrigger, setNotesRefreshTrigger] = useState(0);

  const loadData = async () => {
    const windowY = window.scrollY || document.documentElement.scrollTop || 0;
    const mainEl = document.querySelector('main');
    const mainTop = mainEl ? mainEl.scrollTop : 0;

    try {
      const [statsRes, ordersRes, settingsRes] = await Promise.all([
        api.getDashboardStats(),
        api.getOrders(),
        api.getSystemSettings().catch(() => ({ orders_frozen: false, orders_freeze_reason: '' })),
      ]);
      setStats(statsRes.stats);
      setAllOrders(ordersRes.orders);
      setOrdersFrozen(Boolean(settingsRes.orders_frozen));
      setFreezeReason(settingsRes.orders_freeze_reason || '');
      loadVisibleNotes();
      requestAnimationFrame(() => {
        if (mainEl && mainTop > 0) mainEl.scrollTop = mainTop;
        if (windowY > 0) window.scrollTo({ top: windowY, behavior: 'instant' as any });
      });
    } catch (err) {
      console.error(err);
    }
  };

  useEffect(() => {
    loadData();
  }, [refreshTrigger]);

  const loadVisibleNotes = async () => {
    try {
      setLoadingNotes(true);
      const res = await api.getVisibleNotes();
      setNotes(res.notes || []);
    } catch (err) {
      console.error('Failed to load visible notes', err);
    } finally {
      setLoadingNotes(false);
    }
  };

  useEffect(() => {
    loadData();
  }, []);

  const handleStartCreateNote = () => {
    setEditingNoteId(null);
    setNoteTitle('');
    setNoteContent('');
    setNotePriority('info');
    setShowNoteForm(true);
  };

  const handleStartEditNote = (note: VisibleNote) => {
    setEditingNoteId(note.id);
    setNoteTitle(note.title);
    setNoteContent(note.content);
    setNotePriority(note.priority);
    setShowNoteForm(true);
  };

  const handleCancelNoteForm = () => {
    setEditingNoteId(null);
    setNoteTitle('');
    setNoteContent('');
    setNotePriority('info');
    setShowNoteForm(false);
  };

  const handleSaveNote = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!noteContent.trim()) return;

    setSavingNote(true);
    setNoteFeedback(null);
    try {
      if (editingNoteId) {
        await api.updateVisibleNote(editingNoteId, {
          title: noteTitle.trim() || 'Notice from Administration',
          content: noteContent.trim(),
          priority: notePriority,
        });
        setNoteFeedback('Note updated successfully!');
      } else {
        await api.createVisibleNote({
          title: noteTitle.trim() || 'Notice from Administration',
          content: noteContent.trim(),
          priority: notePriority,
        });
        setNoteFeedback('Note broadcasted to all users successfully!');
      }
      handleCancelNoteForm();
      await loadVisibleNotes();
      setNotesRefreshTrigger((p) => p + 1);
      setTimeout(() => setNoteFeedback(null), 3500);
    } catch (err: any) {
      setNoteFeedback(err.message || 'Failed to save note');
    } finally {
      setSavingNote(false);
    }
  };

  const handleToggleNoteActive = async (note: VisibleNote) => {
    try {
      const newStatus = note.is_active ? 0 : 1;
      await api.updateVisibleNote(note.id, { is_active: newStatus });
      setNotes((prev) =>
        prev.map((n) => (n.id === note.id ? { ...n, is_active: newStatus } : n))
      );
      setNotesRefreshTrigger((p) => p + 1);
    } catch (err: any) {
      console.error('Failed to toggle note status', err);
    }
  };

  const handleConfirmDeleteNote = async () => {
    if (!deleteNoteTarget) return;
    setDeletingNote(true);
    try {
      await api.deleteVisibleNote(deleteNoteTarget.id);
      setNotes((prev) => prev.filter((n) => n.id !== deleteNoteTarget.id));
      setDeleteNoteTarget(null);
      setNotesRefreshTrigger((p) => p + 1);
      setNoteFeedback('Note removed successfully');
      setTimeout(() => setNoteFeedback(null), 3000);
    } catch (err: any) {
      setNoteFeedback(err.message || 'Failed to delete note');
    } finally {
      setDeletingNote(false);
    }
  };

  const handleToggleFreeze = async (targetFrozen: boolean, reasonText?: string) => {
    try {
      setTogglingFreeze(true);
      const res = await api.setSystemFreeze(targetFrozen, reasonText);
      setOrdersFrozen(res.orders_frozen);
      setFreezeReason(res.orders_freeze_reason);
      setFreezeFeedback(
        targetFrozen
          ? 'All new orders have been stopped. Existing orders remain completely active for collection and returns.'
          : 'Order intake has been resumed. Chefs can submit orders freely.'
      );
      setShowFreezeModal(false);
      setTimeout(() => setFreezeFeedback(null), 5000);
    } catch (err: any) {
      alert(err.message || 'Failed to update order freeze status');
    } finally {
      setTogglingFreeze(false);
    }
  };

  const notReturnedOrders = allOrders.filter(
    (o) => o.status === 'collected' || o.status === 'partially_returned'
  );

  return (
    <div className="space-y-6">
      {/* Live Announcement Banner visible to Admin */}
      <VisibleNoteBanner
        currentUser={currentUser}
        onManageNotes={() => setShowNoteForm(true)}
        refreshTrigger={notesRefreshTrigger}
      />

      {/* Freeze Action Toast Feedback */}
      {freezeFeedback && (
        <div className="p-3.5 bg-emerald-50 border border-emerald-300 text-emerald-900 rounded-xl text-xs font-semibold flex items-center gap-2 shadow-xs">
          <Check className="w-4 h-4 text-emerald-600 shrink-0" />
          <span>{freezeFeedback}</span>
        </div>
      )}

      {/* Executive Welcome Bar - Styled with MEJ Crimson & Gold */}
      <div className="bg-gradient-to-r from-slate-900 via-rose-950 to-slate-900 rounded-2xl p-6 text-white shadow-xl border border-rose-900/40 flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <div className="flex items-center gap-2 flex-wrap">
            <span className="px-2.5 py-0.5 rounded-full text-[10px] font-bold bg-rose-500/20 text-rose-300 border border-rose-500/30 uppercase tracking-wider">
              System Administration
            </span>
          </div>
          <h1 className="text-2xl font-bold mt-1 text-white">
            MEJ Central Materials Command
          </h1>
          <p className="text-xs text-slate-300 mt-1">
            Direction Générale MEJ • Complete operational oversight of all Legions, materials, and returns.
          </p>
        </div>

        <div className="flex items-center gap-2 flex-wrap">
          <button
            onClick={() => onNavigate('orders')}
            className="px-4 py-2.5 bg-rose-600 hover:bg-rose-500 text-white rounded-xl text-xs font-bold transition flex items-center gap-2 shadow-lg shadow-rose-950/40 cursor-pointer"
          >
            <ClipboardList className="w-4 h-4" />
            <span>Manage Orders</span>
          </button>
        </div>
      </div>

      {/* ORDER INTAKE CONTROL: STOP ALL ORDERS (Admin Authority) */}
      <div
        className={`rounded-2xl p-4 sm:p-5 border transition shadow-xs ${
          ordersFrozen
            ? 'bg-rose-50 border-rose-300 text-rose-950'
            : 'bg-white border-slate-200 text-slate-800'
        }`}
      >
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="flex items-start gap-3.5">
            <div
              className={`p-2.5 rounded-xl shrink-0 ${
                ordersFrozen
                  ? 'bg-rose-600 text-white shadow-md shadow-rose-900/30'
                  : 'bg-emerald-50 text-emerald-700 border border-emerald-200'
              }`}
            >
              {ordersFrozen ? (
                <PauseCircle className="w-6 h-6 text-white" />
              ) : (
                <Power className="w-6 h-6 text-emerald-600" />
              )}
            </div>
            <div>
              <div className="flex items-center gap-2 flex-wrap">
                <h2 className="text-sm font-bold tracking-tight text-slate-900">
                  {ordersFrozen ? 'Order Intake is Stopped' : 'Order Intake is Active'}
                </h2>
                <span
                  className={`px-2 py-0.5 rounded-md text-[10px] font-bold uppercase tracking-wider ${
                    ordersFrozen
                      ? 'bg-rose-200 text-rose-900'
                      : 'bg-emerald-100 text-emerald-800'
                  }`}
                >
                  {ordersFrozen ? 'STOPPED / FROZEN' : 'ACCEPTING ORDERS'}
                </span>
              </div>
              <p className="text-xs text-slate-600 mt-1 max-w-2xl">
                {ordersFrozen
                  ? `New order submissions are paused: "${freezeReason}". All existing orders remain completely unchanged and active for pickup and returns.`
                  : 'All Legion Chefs can place new material orders freely. You can pause all new orders at any time without affecting existing orders.'}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            {ordersFrozen ? (
              <button
                onClick={() => handleToggleFreeze(false)}
                disabled={togglingFreeze}
                className="px-4 py-2.5 rounded-xl text-xs font-bold bg-emerald-600 hover:bg-emerald-700 text-white shadow-md transition flex items-center gap-2 cursor-pointer disabled:opacity-50"
              >
                <PlayCircle className="w-4 h-4" />
                <span>{togglingFreeze ? 'Resuming...' : 'Resume Accepting Orders'}</span>
              </button>
            ) : (
              <button
                onClick={() => {
                  setCustomFreezeReason(
                    'Ordering is currently paused by Administration. Existing orders remain active for pickup and returns.'
                  );
                  setShowFreezeModal(true);
                }}
                disabled={togglingFreeze}
                className="px-4 py-2.5 rounded-xl text-xs font-bold bg-rose-600 hover:bg-rose-700 text-white shadow-md transition flex items-center gap-2 cursor-pointer disabled:opacity-50"
              >
                <PauseCircle className="w-4 h-4" />
                <span>Stop All Orders</span>
              </button>
            )}
          </div>
        </div>
      </div>

      {/* Stop All Orders Confirmation Modal */}
      {showFreezeModal && (
        <div className="fixed inset-0 z-50 overflow-y-auto bg-slate-950/80 backdrop-blur-xs flex items-center justify-center p-3 sm:p-4">
          <div className="bg-white rounded-2xl max-w-md w-full shadow-2xl border border-slate-200 overflow-hidden">
            <div className="px-5 py-4 bg-rose-700 text-white flex items-center justify-between">
              <div className="flex items-center gap-2.5">
                <ShieldAlert className="w-5 h-5 text-amber-300" />
                <h3 className="text-sm font-bold">Stop All New Orders</h3>
              </div>
              <button
                onClick={() => setShowFreezeModal(false)}
                className="text-rose-200 hover:text-white"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="p-5 space-y-4 text-xs">
              <div className="p-3 bg-amber-50 rounded-xl border border-amber-200 text-amber-900 space-y-1">
                <p className="font-bold">What happens when you stop orders:</p>
                <ul className="list-disc list-inside text-[11px] text-amber-800 space-y-0.5">
                  <li>Chefs will be prevented from submitting new orders.</li>
                  <li><strong>All already made orders remain exactly the same</strong> and continue to be processed, collected, and returned as normal.</li>
                </ul>
              </div>

              <div>
                <label className="block font-bold text-slate-800 mb-1">
                  Message / Reason for Chefs:
                </label>
                <textarea
                  rows={3}
                  value={customFreezeReason}
                  onChange={(e) => setCustomFreezeReason(e.target.value)}
                  placeholder="Explain why ordering is paused..."
                  className="w-full p-2.5 rounded-xl border border-slate-300 text-xs font-medium focus:border-rose-600 focus:outline-hidden"
                />
              </div>

              <div className="flex items-center justify-end gap-2 pt-2 border-t border-slate-200">
                <button
                  type="button"
                  onClick={() => setShowFreezeModal(false)}
                  className="px-4 py-2 rounded-xl text-xs font-semibold text-slate-600 hover:bg-slate-100 cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  disabled={togglingFreeze}
                  onClick={() => handleToggleFreeze(true, customFreezeReason)}
                  className="px-5 py-2.5 rounded-xl text-xs font-bold bg-rose-600 hover:bg-rose-700 text-white shadow-xs transition flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
                >
                  <PauseCircle className="w-4 h-4" />
                  <span>{togglingFreeze ? 'Stopping...' : 'Confirm: Stop All Orders'}</span>
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* KPI Stats Grid - 6 cards */}
      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3">
        <div
          onClick={() => onNavigate('users_teams')}
          className="p-4 bg-white rounded-2xl border border-slate-200 shadow-xs hover:border-rose-400 cursor-pointer transition"
        >
          <span className="text-[10px] font-bold uppercase text-slate-500 block">Total Chefs</span>
          <span className="text-2xl font-bold text-slate-900 mt-1 block">{stats?.totalChefs ?? '-'}</span>
          <span className="text-[11px] text-slate-500">Active Legion leaders</span>
        </div>

        <div
          onClick={() => onNavigate('users_teams')}
          className="p-4 bg-white rounded-2xl border border-slate-200 shadow-xs hover:border-amber-400 cursor-pointer transition"
        >
          <span className="text-[10px] font-bold uppercase text-slate-500 block">MEJ Legions</span>
          <span className="text-2xl font-bold text-amber-600 mt-1 block">{stats?.totalTeams ?? 5}</span>
          <span className="text-[11px] text-slate-500">ETL, FN, JTC, TA, EA</span>
        </div>

        <div
          onClick={() => onNavigate('orders')}
          className="p-4 bg-white rounded-2xl border border-slate-200 shadow-xs hover:border-rose-400 cursor-pointer transition"
        >
          <span className="text-[10px] font-bold uppercase text-slate-500 block">Pending Orders</span>
          <span className="text-2xl font-bold text-blue-700 mt-1 block">{stats?.pendingOrdersCount ?? '-'}</span>
          <span className="text-[11px] text-blue-600">Requiring action</span>
        </div>

        <div
          onClick={() => onNavigate('ready_orders')}
          className="p-4 bg-white rounded-2xl border border-slate-200 shadow-xs hover:border-emerald-400 cursor-pointer transition"
        >
          <span className="text-[10px] font-bold uppercase text-slate-500 block">Confirmed</span>
          <span className="text-2xl font-bold text-emerald-700 mt-1 block">{stats?.readyOrdersCount ?? '-'}</span>
          <span className="text-[11px] text-emerald-600">Ready for pickup</span>
        </div>

        <div
          onClick={() => onNavigate('collections_returns')}
          className="p-4 bg-white rounded-2xl border border-rose-200 bg-rose-50/20 shadow-xs hover:border-rose-400 cursor-pointer transition"
        >
          <span className="text-[10px] font-bold uppercase text-slate-500 block text-rose-800">Not Returned</span>
          <span className="text-2xl font-bold text-rose-700 mt-1 block">{notReturnedOrders.length}</span>
          <span className="text-[11px] text-rose-700">In the field</span>
        </div>

        <div
          onClick={() => onNavigate('warnings_blacklist')}
          className="p-4 bg-white rounded-2xl border border-slate-200 shadow-xs hover:border-amber-400 cursor-pointer transition"
        >
          <span className="text-[10px] font-bold uppercase text-slate-500 block">Warnings</span>
          <span className="text-2xl font-bold text-amber-700 mt-1 block">{stats?.activeWarningsCount ?? 0}</span>
          <span className="text-[11px] text-amber-600">Violations logged</span>
        </div>
      </div>

      {/* ADMIN BROADCAST: VISIBLE NOTE TO ALL USERS */}
      <div className="bg-white rounded-2xl p-5 border border-slate-200 shadow-xs space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <div className="p-2.5 bg-rose-100 text-rose-700 rounded-xl">
              <Megaphone className="w-5 h-5 text-rose-600" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h2 className="text-sm font-bold uppercase tracking-wider text-slate-900">
                  Visible Note to All Users
                </h2>
                <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-rose-50 text-rose-700 border border-rose-200">
                  {notes.filter((n) => n.is_active).length} Active Notice{notes.filter((n) => n.is_active).length === 1 ? '' : 's'}
                </span>
              </div>
              <p className="text-xs text-slate-500">
                Post official announcements and return instructions visible to all Chefs and Responsables across the app.
              </p>
            </div>
          </div>

          <button
            onClick={showNoteForm ? handleCancelNoteForm : handleStartCreateNote}
            className="px-4 py-2 bg-rose-600 hover:bg-rose-700 text-white rounded-xl text-xs font-bold transition flex items-center gap-1.5 shrink-0 cursor-pointer shadow-xs"
          >
            {showNoteForm ? (
              <>
                <X className="w-3.5 h-3.5" />
                <span>Close Form</span>
              </>
            ) : (
              <>
                <Plus className="w-3.5 h-3.5" />
                <span>+ Post New Note</span>
              </>
            )}
          </button>
        </div>

        {noteFeedback && (
          <div className="p-3 bg-emerald-50 border border-emerald-200 text-emerald-800 rounded-xl text-xs font-semibold flex items-center gap-2">
            <Check className="w-4 h-4 text-emerald-600 shrink-0" />
            <span>{noteFeedback}</span>
          </div>
        )}

        {/* Note Creation / Edit Form */}
        {showNoteForm && (
          <form onSubmit={handleSaveNote} className="p-4 bg-slate-50 rounded-2xl border border-slate-200 space-y-3">
            <div className="flex items-center justify-between">
              <h3 className="text-xs font-bold text-slate-800 uppercase tracking-wide">
                {editingNoteId ? 'Edit Visible Note' : 'Create New Visible Note to All'}
              </h3>
              <span className="text-[11px] text-slate-500">Visible on all dashboards</span>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div className="sm:col-span-2">
                <label className="block text-[11px] font-bold text-slate-700 mb-1">
                  Note Title
                </label>
                <input
                  type="text"
                  placeholder="e.g. Materials Return Deadline for Friday, Salle Matériel Hours..."
                  value={noteTitle}
                  onChange={(e) => setNoteTitle(e.target.value)}
                  className="w-full text-xs px-3 py-2 bg-white border border-slate-300 rounded-xl focus:border-rose-600 focus:outline-hidden font-medium"
                />
              </div>

              <div>
                <label className="block text-[11px] font-bold text-slate-700 mb-1">
                  Priority Banner Style
                </label>
                <select
                  value={notePriority}
                  onChange={(e: any) => setNotePriority(e.target.value)}
                  className="w-full text-xs px-3 py-2 bg-white border border-slate-300 rounded-xl focus:border-rose-600 focus:outline-hidden font-medium"
                >
                  <option value="info">General Announcement (Gold / Slate)</option>
                  <option value="warning">Important Notice (Amber)</option>
                  <option value="urgent">Urgent Notice (Crimson Red)</option>
                </select>
              </div>
            </div>

            <div>
              <label className="block text-[11px] font-bold text-slate-700 mb-1">
                Note Content (Visible Message) *
              </label>
              <textarea
                rows={3}
                placeholder="Type the announcement that all Chefs and Responsables will see at the top of their screens..."
                value={noteContent}
                onChange={(e) => setNoteContent(e.target.value)}
                className="w-full text-xs p-3 bg-white border border-slate-300 rounded-xl focus:border-rose-600 focus:outline-hidden font-medium"
                required
              />
            </div>

            <div className="flex items-center justify-end gap-2 pt-1">
              <button
                type="button"
                onClick={handleCancelNoteForm}
                className="px-3.5 py-1.5 text-xs text-slate-600 hover:bg-slate-200 rounded-xl transition cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={savingNote || !noteContent.trim()}
                className="px-4 py-2 bg-rose-600 hover:bg-rose-700 disabled:opacity-50 text-white rounded-xl text-xs font-bold flex items-center gap-1.5 transition cursor-pointer shadow-xs"
              >
                <Megaphone className="w-3.5 h-3.5" />
                <span>{savingNote ? 'Publishing...' : editingNoteId ? 'Save Changes' : 'Broadcast Note'}</span>
              </button>
            </div>
          </form>
        )}

        {/* Existing Notes List */}
        <div className="space-y-2">
          {loadingNotes ? (
            <div className="py-4 text-center text-xs text-slate-400">Loading notes...</div>
          ) : notes.length === 0 ? (
            <div className="py-6 text-center text-xs text-slate-400 bg-slate-50/50 rounded-xl border border-dashed border-slate-200">
              No visible notes posted yet. Click <strong>+ Post New Note</strong> above to broadcast a notice to all users.
            </div>
          ) : (
            <div className="divide-y divide-slate-100">
              {notes.map((note) => {
                const isUrgent = note.priority === 'urgent';
                const isWarning = note.priority === 'warning';

                return (
                  <div
                    key={note.id}
                    className={`py-3 px-3 rounded-xl flex flex-col sm:flex-row sm:items-center justify-between gap-3 transition ${
                      note.is_active ? 'bg-white hover:bg-slate-50' : 'bg-slate-50/60 opacity-60'
                    }`}
                  >
                    <div className="flex items-start gap-3 flex-1 min-w-0">
                      <div className="mt-1">
                        {isUrgent ? (
                          <AlertOctagon className="w-4 h-4 text-rose-600" />
                        ) : isWarning ? (
                          <AlertTriangle className="w-4 h-4 text-amber-600" />
                        ) : (
                          <Megaphone className="w-4 h-4 text-indigo-600" />
                        )}
                      </div>

                      <div className="space-y-0.5 flex-1 min-w-0">
                        <div className="flex items-center gap-2 flex-wrap">
                          <span
                            className={`px-2 py-0.5 rounded text-[10px] font-bold uppercase tracking-wider ${
                              isUrgent
                                ? 'bg-rose-100 text-rose-800'
                                : isWarning
                                ? 'bg-amber-100 text-amber-800'
                                : 'bg-indigo-100 text-indigo-800'
                            }`}
                          >
                            {note.priority}
                          </span>
                          <span className="font-bold text-xs text-slate-900 truncate">
                            {note.title}
                          </span>
                          {!note.is_active && (
                            <span className="text-[10px] bg-slate-200 text-slate-600 px-1.5 py-0.5 rounded font-semibold">
                              Deactivated
                            </span>
                          )}
                        </div>
                        <p className="text-xs text-slate-700 leading-relaxed line-clamp-2">
                          {note.content}
                        </p>
                        <div className="text-[10px] text-slate-400">
                          {note.author_name ? `By ${note.author_name} • ` : ''}
                          {new Date(note.created_at).toLocaleString()}
                        </div>
                      </div>
                    </div>

                    <div className="flex items-center gap-1.5 shrink-0 self-end sm:self-center">
                      <button
                        onClick={() => handleToggleNoteActive(note)}
                        className={`px-2.5 py-1 text-[11px] font-semibold rounded-lg border transition cursor-pointer ${
                          note.is_active
                            ? 'bg-emerald-50 text-emerald-700 border-emerald-200 hover:bg-emerald-100'
                            : 'bg-slate-100 text-slate-600 border-slate-300 hover:bg-slate-200'
                        }`}
                        title={note.is_active ? 'Click to hide note from users' : 'Click to show note to all users'}
                      >
                        {note.is_active ? 'Active (Visible)' : 'Hidden (Inactive)'}
                      </button>

                      <button
                        onClick={() => handleStartEditNote(note)}
                        className="p-1.5 text-indigo-600 hover:bg-indigo-50 rounded-lg transition cursor-pointer"
                        title="Edit note"
                      >
                        <Edit2 className="w-3.5 h-3.5" />
                      </button>

                      <button
                        onClick={() => setDeleteNoteTarget(note)}
                        className="p-1.5 text-rose-600 hover:bg-rose-50 rounded-lg transition cursor-pointer"
                        title="Delete note"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </div>

      {/* NOT RETURNED ORDERS SECTION */}
      <div className="bg-white rounded-2xl p-5 border border-slate-200 shadow-xs space-y-4">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2">
            <RotateCcw className="w-4 h-4 text-rose-600" />
            <div>
              <h2 className="text-xs font-bold uppercase tracking-wider text-slate-900">
                Not Returned Orders ({notReturnedOrders.length})
              </h2>
              <p className="text-[11px] text-slate-500">
                Orders with materials currently in the field with chefs
              </p>
            </div>
          </div>
          <button
            onClick={() => onNavigate('collections_returns')}
            className="text-xs text-indigo-600 hover:text-indigo-800 font-semibold cursor-pointer"
          >
            Returns Registry →
          </button>
        </div>

        {/* 1-Click Return Feedback Toast */}
        {returnToast && (
          <div
            className={`p-3 rounded-xl text-xs font-semibold flex items-center justify-between shadow-xs transition ${
              returnToast.type === 'success'
                ? 'bg-emerald-50 text-emerald-900 border border-emerald-300'
                : 'bg-rose-50 text-rose-900 border border-rose-300'
            }`}
          >
            <div className="flex items-center gap-2">
              <CheckCircle2 className="w-4 h-4 shrink-0 text-emerald-600" />
              <span>{returnToast.text}</span>
            </div>
            <button
              onClick={() => setReturnToast(null)}
              className="text-slate-400 hover:text-slate-600 text-sm leading-none cursor-pointer"
            >
              ✕
            </button>
          </div>
        )}

        {notReturnedOrders.length === 0 ? (
          <div className="py-8 text-center text-xs text-slate-500 space-y-1">
            <CheckCircle2 className="w-6 h-6 text-emerald-500 mx-auto" />
            <p className="font-semibold text-slate-700">All materials returned!</p>
            <p className="text-[11px] text-slate-400">Zero unreturned orders currently in the field.</p>
          </div>
        ) : (
          <div className="divide-y divide-slate-100 max-h-80 overflow-y-auto">
            {notReturnedOrders.map((ord) => (
              <div
                key={ord.id}
                onClick={() => onSelectOrder(ord.id)}
                className="py-3 flex items-center justify-between gap-3 hover:bg-slate-50 px-2 rounded-xl cursor-pointer transition"
              >
                <div className="flex-1 min-w-0">
                  <div className="flex items-center gap-2">
                    <span className="font-bold text-xs text-slate-900">{ord.chef_name}</span>
                    <span className="text-[11px] text-slate-500 font-medium">(Legion: {ord.team_name})</span>
                    <OrderStatusBadge status={ord.status} size="sm" />
                  </div>
                  <div className="text-xs text-slate-700 mt-1 truncate">
                    {ord.items && ord.items.length > 0 ? (
                      ord.items.map((i) => `${i.approved_qty || i.requested_qty}x ${i.material_name}`).join(', ')
                    ) : (
                      <span>Materials in field</span>
                    )}
                  </div>
                  <div className="text-[10px] text-slate-500 mt-0.5">
                    Picked up: {ord.actual_collected_at ? ord.actual_collected_at.split(' ')[0] : ord.collection_date} • Return anytime
                  </div>
                </div>

                <div className="flex items-center gap-2 shrink-0">
                  <button
                    disabled={returnActionLoadingId === ord.id}
                    onClick={async (e) => {
                      e.stopPropagation();
                      setReturnActionLoadingId(ord.id);
                      setReturnToast(null);
                      try {
                        await api.quickReturn(ord.id, 'all_good');
                        setReturnToast({
                          type: 'success',
                          text: `✓ Order #${ord.id} (${ord.chef_name}) marked as all returned!`,
                        });
                        loadData();
                      } catch (err: any) {
                        setReturnToast({
                          type: 'error',
                          text: err?.message || 'Failed to mark return',
                        });
                      } finally {
                        setReturnActionLoadingId(null);
                      }
                    }}
                    className="px-2.5 py-1.5 text-xs bg-emerald-600 hover:bg-emerald-700 disabled:opacity-50 text-white font-bold rounded-lg transition flex items-center gap-1 shadow-xs cursor-pointer"
                    title="Mark all items in this order as returned with 1 click"
                  >
                    <Check className="w-3.5 h-3.5" />
                    <span>{returnActionLoadingId === ord.id ? 'Returning...' : 'All Returned'}</span>
                  </button>

                  <button
                    onClick={(e) => {
                      e.stopPropagation();
                      onSelectOrder(ord.id);
                    }}
                    className="px-3 py-1.5 text-xs bg-rose-50 hover:bg-rose-100 text-rose-800 border border-rose-200 font-bold rounded-lg transition shrink-0 cursor-pointer"
                  >
                    Review Order
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Recent Orders Stream */}
      <div className="bg-white rounded-2xl p-5 border border-slate-200 shadow-xs space-y-4">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2">
            <ClipboardList className="w-4 h-4 text-indigo-600" />
            <h2 className="text-xs font-bold uppercase tracking-wider text-slate-800">
              Recent Orders
            </h2>
          </div>
          <button
            onClick={() => onNavigate('orders')}
            className="text-xs text-indigo-600 hover:text-indigo-800 font-semibold cursor-pointer"
          >
            All Orders →
          </button>
        </div>

        {(!stats?.recentOrders || stats.recentOrders.length === 0) ? (
          <div className="py-8 text-center text-xs text-slate-500">
            No orders submitted yet.
          </div>
        ) : (
          <div className="divide-y divide-slate-100">
            {stats.recentOrders.map((ord) => (
              <div
                key={ord.id}
                onClick={() => onSelectOrder(ord.id)}
                className="py-3 flex items-center justify-between gap-3 hover:bg-slate-50 px-2 rounded-xl cursor-pointer transition"
              >
                <div className="flex-1 min-w-0">
                  <div className="flex items-center gap-2">
                    <span className="font-bold text-xs text-slate-900">{ord.chef_name}</span>
                    <span className="text-[11px] text-slate-500 font-medium">(Legion: {ord.team_name})</span>
                    <OrderStatusBadge status={ord.status} size="sm" />
                  </div>
                  <div className="text-xs text-slate-600 mt-0.5 truncate">
                    Pickup: {ord.collection_date || 'Scheduled'}
                  </div>
                </div>
                <ArrowRight className="w-4 h-4 text-slate-400" />
              </div>
            ))}
          </div>
        )}
      </div>

      {/* System Audit Activity Preview */}
      <div className="bg-white rounded-2xl p-5 border border-slate-200 shadow-xs space-y-4">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2">
            <History className="w-4 h-4 text-indigo-600" />
            <h2 className="text-xs font-bold uppercase tracking-wider text-slate-800">
              System Audit Stream
            </h2>
          </div>
          <button
            onClick={() => onNavigate('audit')}
            className="text-xs text-indigo-600 hover:text-indigo-800 font-semibold cursor-pointer"
          >
            Full Audit Log →
          </button>
        </div>

        <div className="divide-y divide-slate-100 text-xs">
          {stats?.recentActivity?.map((a) => (
            <div key={a.id} className="py-2.5 flex items-start justify-between gap-4">
              <div>
                <span className="font-semibold text-slate-900">{a.details}</span>
                <div className="text-[10px] text-slate-500 mt-0.5">
                  Action: <code className="bg-slate-100 px-1 py-0.5 rounded text-indigo-700">{a.action}</code> by{' '}
                  <strong>{a.user_name}</strong> ({a.user_role})
                </div>
              </div>
              <span className="text-[10px] text-slate-400 whitespace-nowrap">
                {new Date(a.created_at).toLocaleString()}
              </span>
            </div>
          ))}
        </div>
      </div>

      {/* In-App Delete Confirmation Modal for Visible Note */}
      {deleteNoteTarget && (
        <div className="fixed inset-0 z-50 bg-slate-950/70 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl max-w-sm w-full p-5 shadow-2xl border border-slate-200 space-y-4">
            <div className="flex items-center gap-3">
              <div className="p-2.5 bg-rose-100 text-rose-600 rounded-xl">
                <Trash2 className="w-5 h-5" />
              </div>
              <div>
                <h3 className="text-sm font-bold text-slate-900">Delete Visible Note?</h3>
                <p className="text-xs text-slate-500">Remove this notice from all users.</p>
              </div>
            </div>

            <div className="p-3 bg-slate-50 rounded-xl border border-slate-200 text-xs text-slate-800">
              <span className="font-bold block text-slate-900">{deleteNoteTarget.title}</span>
              <span className="text-slate-600 mt-0.5 block truncate">{deleteNoteTarget.content}</span>
            </div>

            <div className="flex items-center justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setDeleteNoteTarget(null)}
                className="px-4 py-2 text-xs font-semibold text-slate-600 hover:bg-slate-100 rounded-xl transition cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={handleConfirmDeleteNote}
                disabled={deletingNote}
                className="px-4 py-2 bg-rose-600 hover:bg-rose-700 text-white rounded-xl text-xs font-bold transition flex items-center gap-1.5 cursor-pointer shadow-md shadow-rose-600/30"
              >
                <Trash2 className="w-3.5 h-3.5" />
                <span>{deletingNote ? 'Deleting...' : 'Yes, Delete Note'}</span>
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
