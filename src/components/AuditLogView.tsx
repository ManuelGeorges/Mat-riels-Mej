import React, { useState, useEffect } from 'react';
import { AuditLog, User } from '../types';
import { api } from '../lib/api';
import {
  History,
  Search,
  ShieldCheck,
  Filter,
  Trash2,
  AlertTriangle,
  CheckCircle2,
  X,
} from 'lucide-react';

interface Props {
  currentUser: User;
}

export const AuditLogView: React.FC<Props> = ({ currentUser }) => {
  const [logs, setLogs] = useState<AuditLog[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [actionFilter, setActionFilter] = useState('all');

  // Clear modal and state
  const [showClearConfirm, setShowClearConfirm] = useState(false);
  const [clearing, setClearing] = useState(false);
  const [feedbackMsg, setFeedbackMsg] = useState<string | null>(null);

  const isAdmin = currentUser.role === 'admin';

  const loadLogs = () => {
    setLoading(true);
    api
      .getAuditLogs()
      .then((res) => setLogs(res.logs || []))
      .catch(console.error)
      .finally(() => setLoading(false));
  };

  useEffect(() => {
    loadLogs();
  }, []);

  const handleClearAuditLog = async () => {
    setClearing(true);
    try {
      await api.clearAuditLogs();
      setLogs([]);
      setShowClearConfirm(false);
      setFeedbackMsg('Audit log history has been successfully cleared.');
      setTimeout(() => setFeedbackMsg(null), 4000);
      loadLogs();
    } catch (err: any) {
      console.error(err);
      setFeedbackMsg(err.message || 'Failed to clear audit log.');
    } finally {
      setClearing(false);
    }
  };

  const filteredLogs = logs.filter((l) => {
    const matchesSearch =
      l.details.toLowerCase().includes(search.toLowerCase()) ||
      l.user_name.toLowerCase().includes(search.toLowerCase()) ||
      l.action.toLowerCase().includes(search.toLowerCase());
    const matchesAction = actionFilter === 'all' || l.action === actionFilter;
    return matchesSearch && matchesAction;
  });

  const actions = Array.from(new Set(logs.map((l) => l.action)));

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-xl font-bold text-slate-900 flex items-center gap-2">
            <span className="w-3 h-3 rounded-full bg-rose-600 inline-block"></span>
            Security & Operational Audit Log
          </h1>
          <p className="text-xs text-slate-500 mt-0.5">
            Operational ledger tracking user authentications, orders, inventory, warnings, and overrides.
          </p>
        </div>

        {isAdmin && (
          <button
            onClick={() => setShowClearConfirm(true)}
            disabled={clearing || logs.length === 0}
            className="px-3.5 py-2 bg-rose-50 hover:bg-rose-100 text-rose-700 border border-rose-200 rounded-xl text-xs font-bold transition flex items-center gap-1.5 shadow-xs cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed"
            title="Clear all audit log history"
          >
            <Trash2 className="w-4 h-4" />
            <span>Clear Audit Log</span>
          </button>
        )}
      </div>

      {feedbackMsg && (
        <div className="p-3 bg-emerald-50 border border-emerald-200 rounded-xl text-xs text-emerald-800 flex items-center justify-between shadow-xs">
          <div className="flex items-center gap-2">
            <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
            <span className="font-semibold">{feedbackMsg}</span>
          </div>
          <button
            onClick={() => setFeedbackMsg(null)}
            className="text-emerald-700 hover:text-emerald-900 cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {/* Filter and Search */}
      <div className="bg-white p-4 rounded-2xl border border-slate-200 shadow-xs flex flex-col sm:flex-row gap-3">
        <div className="relative flex-1">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-2.5" />
          <input
            type="text"
            placeholder="Search audit trail by detail description, user, or action name..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            className="w-full pl-9 pr-3 py-2 text-xs rounded-xl border border-slate-300 focus:border-rose-600 focus:ring-1 focus:ring-rose-500 focus:outline-hidden"
          />
        </div>

        <select
          value={actionFilter}
          onChange={(e) => setActionFilter(e.target.value)}
          className="text-xs rounded-xl border border-slate-300 p-2 bg-white font-medium text-slate-700 focus:border-rose-600 focus:outline-hidden"
        >
          <option value="all">All Actions ({logs.length})</option>
          {actions.map((act) => (
            <option key={act} value={act}>
              {act}
            </option>
          ))}
        </select>
      </div>

      {/* Logs Table */}
      <div className="bg-white rounded-2xl border border-slate-200 shadow-xs overflow-hidden">
        {loading ? (
          <div className="p-12 text-center text-xs text-slate-500">Loading audit log records...</div>
        ) : filteredLogs.length === 0 ? (
          <div className="p-12 text-center text-xs text-slate-500 flex flex-col items-center justify-center gap-2">
            <div className="w-10 h-10 rounded-full bg-emerald-50 text-emerald-600 flex items-center justify-center border border-emerald-200">
              <CheckCircle2 className="w-5 h-5" />
            </div>
            <span className="font-semibold text-slate-800 text-sm">Audit log is clear</span>
            <span className="text-[11px] text-slate-400">Zero active audit events currently recorded.</span>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs border-collapse">
              <thead className="bg-slate-50 text-slate-700 font-bold border-b border-slate-200">
                <tr>
                  <th className="p-3">Timestamp</th>
                  <th className="p-3">User & Role</th>
                  <th className="p-3">Action Type</th>
                  <th className="p-3">Entity</th>
                  <th className="p-3">Operation Details</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 font-mono text-[11px]">
                {filteredLogs.map((l) => (
                  <tr key={l.id} className="hover:bg-slate-50 transition">
                    <td className="p-3 text-slate-500 whitespace-nowrap">
                      {new Date(l.created_at).toLocaleString()}
                    </td>
                    <td className="p-3 font-sans text-xs">
                      <span className="font-semibold text-slate-900 block">{l.user_name}</span>
                      <span className="text-[10px] text-slate-500 capitalize">{l.user_role}</span>
                    </td>
                    <td className="p-3">
                      <span
                        className={`px-2 py-0.5 rounded text-[10px] font-bold border ${
                          l.action.includes('DELETE') || l.action.includes('CLEAR')
                            ? 'bg-rose-50 text-rose-700 border-rose-200'
                            : l.action.includes('CREATE') || l.action.includes('RETURN')
                            ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                            : l.action.includes('WARNING') || l.action.includes('FREEZE')
                            ? 'bg-amber-50 text-amber-800 border-amber-200'
                            : 'bg-slate-100 text-slate-700 border-slate-200'
                        }`}
                      >
                        {l.action}
                      </span>
                    </td>
                    <td className="p-3 text-slate-600">
                      {l.entity_type} {l.entity_id ? `#${l.entity_id}` : ''}
                    </td>
                    <td className="p-3 font-sans text-xs text-slate-800 max-w-md">
                      {l.details}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Confirmation Modal to Clear Audit Log */}
      {showClearConfirm && (
        <div className="fixed inset-0 z-50 overflow-y-auto bg-slate-950/80 backdrop-blur-xs flex items-center justify-center p-3 sm:p-4">
          <div className="bg-white rounded-2xl max-w-md w-full shadow-2xl border border-slate-200 overflow-hidden">
            <div className="px-6 py-4 bg-slate-900 text-white flex items-center justify-between border-b-2 border-rose-600">
              <div className="flex items-center gap-3">
                <div className="p-2 bg-rose-600 text-white rounded-xl shadow-md shadow-rose-600/40">
                  <Trash2 className="w-5 h-5" />
                </div>
                <div>
                  <h3 className="text-base font-bold text-white">Clear Audit Log</h3>
                  <p className="text-xs text-rose-300 font-medium">Administrator Authorization Required</p>
                </div>
              </div>
              <button
                onClick={() => setShowClearConfirm(false)}
                className="p-1 rounded-lg text-slate-400 hover:text-white cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="p-6 space-y-4 text-xs">
              <div className="p-3.5 bg-rose-50 rounded-xl border border-rose-200 text-rose-900 flex items-start gap-3">
                <AlertTriangle className="w-5 h-5 text-rose-700 shrink-0 mt-0.5" />
                <div className="space-y-1">
                  <p className="font-bold text-sm">Purge All Recorded History?</p>
                  <p className="text-[11px] text-rose-800 leading-relaxed">
                    This will permanently clear all recorded security events, user logins, and operational status logs from the database. This action cannot be reversed.
                  </p>
                </div>
              </div>

              <div className="pt-2 flex items-center justify-end gap-3 border-t border-slate-200">
                <button
                  type="button"
                  onClick={() => setShowClearConfirm(false)}
                  disabled={clearing}
                  className="px-4 py-2 text-xs font-semibold text-slate-600 hover:bg-slate-100 rounded-xl transition cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  onClick={handleClearAuditLog}
                  disabled={clearing}
                  className="px-4 py-2 text-xs font-bold bg-rose-600 hover:bg-rose-700 text-white rounded-xl shadow-md shadow-rose-600/30 transition flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
                >
                  <Trash2 className="w-4 h-4" />
                  <span>{clearing ? 'Clearing Records...' : 'Yes, Clear All Logs'}</span>
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
