import React, { useState, useEffect } from 'react';
import { Warning, BlacklistStatus, User } from '../types';
import { api } from '../lib/api';
import {
  AlertTriangle,
  ShieldAlert,
  ShieldCheck,
  Search,
  Plus,
  RotateCcw,
  MessageSquare,
  FileDown,
  CheckCircle2,
  XCircle,
  Eye,
  Lock,
  Unlock,
} from 'lucide-react';

interface Props {
  currentUser: User;
  onOpenIssueWarning?: () => void;
  onOpenDispute?: (warning: Warning) => void;
}

export const WarningsBlacklistView: React.FC<Props> = ({
  currentUser,
  onOpenIssueWarning,
  onOpenDispute,
}) => {
  const [warnings, setWarnings] = useState<Warning[]>([]);
  const [blacklists, setBlacklists] = useState<BlacklistStatus[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('all');
  const [activeTab, setActiveTab] = useState<'warnings' | 'blacklists'>('warnings');

  // Admin revocation modal state
  const [revokingWarning, setRevokingWarning] = useState<Warning | null>(null);
  const [submittingRevoke, setSubmittingRevoke] = useState(false);

  // Blacklist toggle state
  const [togglingChefId, setTogglingChefId] = useState<number | null>(null);

  const isChef = currentUser.role === 'chef';
  const isAdmin = currentUser.role === 'admin';
  const isResponsableOrAdmin = currentUser.role === 'admin' || currentUser.role === 'materials_responsable';

  const loadData = () => {
    setLoading(true);
    Promise.all([api.getWarnings(), api.getBlacklists()])
      .then(([wRes, bRes]) => {
        setWarnings(wRes.warnings);
        setBlacklists(bRes.blacklists);
      })
      .catch(console.error)
      .finally(() => setLoading(false));
  };

  useEffect(() => {
    loadData();
  }, []);

  const filteredWarnings = warnings.filter((w) => {
    const matchesSearch =
      w.chef_name.toLowerCase().includes(search.toLowerCase()) ||
      w.reason.toLowerCase().includes(search.toLowerCase()) ||
      w.category.toLowerCase().includes(search.toLowerCase());
    const matchesStatus = statusFilter === 'all' || w.status === statusFilter;
    return matchesSearch && matchesStatus;
  });

  const handleConfirmRevoke = async () => {
    if (!revokingWarning) return;
    setSubmittingRevoke(true);
    try {
      await api.revokeWarning(revokingWarning.id);
      setRevokingWarning(null);
      loadData();
    } catch (err: any) {
      console.error(`Could not revoke warning: ${err.message}`);
    } finally {
      setSubmittingRevoke(false);
    }
  };

  const handleToggleBlacklist = async (chefId: number, setBlacklisted: boolean) => {
    setTogglingChefId(chefId);
    try {
      await api.toggleBlacklist(chefId, setBlacklisted);
      loadData();
    } catch (err: any) {
      console.error(`Could not update blacklist: ${err.message}`);
    } finally {
      setTogglingChefId(null);
    }
  };

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-xl font-bold text-slate-900">
            {isChef ? 'My Account Warnings & Status' : 'MEJ Shared Warning & Blacklist Registry'}
          </h1>
          <p className="text-xs text-slate-500">
            Accountability and blacklist registry. Materials Responsable and Admin can put or remove chefs from blacklist manually (no automatic 3-warning trigger).
          </p>
        </div>

        <div className="flex items-center gap-2">
          {isResponsableOrAdmin && (
            <>
              <button
                onClick={() => api.downloadWarningsCsv()}
                className="px-3 py-2 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-xl text-xs font-semibold flex items-center gap-1.5 transition"
                title="Export warnings report"
              >
                <FileDown className="w-3.5 h-3.5 text-slate-600" />
                <span>Export CSV</span>
              </button>

              {onOpenIssueWarning && (
                <button
                  onClick={onOpenIssueWarning}
                  className="px-4 py-2 bg-rose-600 hover:bg-rose-700 text-white rounded-xl text-xs font-bold transition flex items-center gap-1.5 shadow-xs"
                >
                  <AlertTriangle className="w-4 h-4" />
                  <span>Issue Warning</span>
                </button>
              )}
            </>
          )}
        </div>
      </div>

      {/* Tabs */}
      <div className="flex border-b border-slate-200 bg-white px-4 rounded-t-2xl">
        <button
          onClick={() => setActiveTab('warnings')}
          className={`py-3 px-3 text-xs font-bold border-b-2 transition flex items-center gap-1.5 ${
            activeTab === 'warnings'
              ? 'border-indigo-600 text-indigo-600'
              : 'border-transparent text-slate-500 hover:text-slate-800'
          }`}
        >
          <AlertTriangle className="w-4 h-4" />
          <span>Warnings Registry ({warnings.length})</span>
        </button>

        <button
          onClick={() => setActiveTab('blacklists')}
          className={`py-3 px-3 text-xs font-bold border-b-2 transition flex items-center gap-1.5 ${
            activeTab === 'blacklists'
              ? 'border-indigo-600 text-indigo-600'
              : 'border-transparent text-slate-500 hover:text-slate-800'
          }`}
        >
          <ShieldAlert className="w-4 h-4" />
          <span>Blacklist Status Overview ({blacklists.filter((b) => b.is_blacklisted).length} active)</span>
        </button>
      </div>

      {/* Search & Filter */}
      {activeTab === 'warnings' && (
        <div className="bg-white p-4 rounded-2xl border border-slate-200 shadow-xs flex flex-col sm:flex-row gap-3">
          <div className="relative flex-1">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-2.5" />
            <input
              type="text"
              placeholder="Search by chef name, violation reason, category..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              className="w-full pl-9 pr-3 py-2 text-xs rounded-xl border border-slate-300 focus:border-indigo-600"
            />
          </div>

          <select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
            className="text-xs rounded-xl border border-slate-300 p-2 bg-white"
          >
            <option value="all">All Statuses</option>
            <option value="active">Active Warnings</option>
            <option value="disputed">Disputed by Chef</option>
            <option value="revoked">Revoked by Admin</option>
            <option value="under_review">Under Review</option>
          </select>
        </div>
      )}

      {/* TAB 1: Warnings List */}
      {activeTab === 'warnings' && (
        <div className="bg-white rounded-2xl border border-slate-200 shadow-xs overflow-hidden">
          {loading ? (
            <div className="p-12 text-center text-xs text-slate-500">Loading warnings...</div>
          ) : filteredWarnings.length === 0 ? (
            <div className="p-12 text-center text-xs text-slate-500 space-y-2">
              <CheckCircle2 className="w-8 h-8 text-emerald-500 mx-auto" />
              <p>No warnings matched your criteria.</p>
            </div>
          ) : (
            <div className="divide-y divide-slate-100">
              {filteredWarnings.map((w) => {
                const isMine = isChef && w.chef_id === currentUser.id;

                return (
                  <div key={w.id} className="p-4 hover:bg-slate-50/70 transition space-y-2">
                    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                      <div className="flex items-center gap-2">
                        <span className="font-bold text-sm text-slate-900">{w.chef_name}</span>
                        {w.team_name && <span className="text-xs text-slate-500">({w.team_name})</span>}
                        <span
                          className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${
                            w.status === 'active'
                              ? 'bg-rose-100 text-rose-800 border border-rose-300'
                              : w.status === 'disputed'
                              ? 'bg-amber-100 text-amber-800 border border-amber-300'
                              : 'bg-slate-100 text-slate-600 line-through'
                          }`}
                        >
                          {w.status.toUpperCase()}
                        </span>
                        <span className="text-[10px] text-slate-400 font-mono">
                          Category: {w.category.replace('_', ' ')}
                        </span>
                      </div>

                      <div className="flex items-center gap-2">
                        {/* Chef dispute button */}
                        {isChef && isMine && w.status === 'active' && onOpenDispute && (
                          <button
                            onClick={() => onOpenDispute(w)}
                            className="px-2.5 py-1 text-xs bg-amber-50 hover:bg-amber-100 text-amber-800 font-semibold rounded-lg border border-amber-200 transition flex items-center gap-1"
                          >
                            <MessageSquare className="w-3 h-3" />
                            <span>Dispute</span>
                          </button>
                        )}

                        {/* Admin revoke button */}
                        {isAdmin && w.status === 'active' && (
                          <button
                            onClick={() => setRevokingWarning(w)}
                            className="px-2.5 py-1 text-xs bg-slate-100 hover:bg-rose-50 text-slate-700 hover:text-rose-700 font-semibold rounded-lg border border-slate-200 transition"
                          >
                            Revoke Warning
                          </button>
                        )}
                      </div>
                    </div>

                    {w.dispute_notes && (
                      <div className="text-xs text-amber-900 bg-amber-50 p-2 rounded-lg border border-amber-200">
                        <strong>Chef's Statement:</strong> {w.dispute_notes}
                      </div>
                    )}

                    {w.status === 'revoked' && (
                      <div className="text-[11px] text-slate-500 italic">
                        Warning revoked by {w.revoked_by_name || 'Admin'}
                      </div>
                    )}

                    <div className="text-[10px] text-slate-400 flex items-center gap-3 pt-1">
                      <span>Issued by: {w.issued_by_name}</span>
                      <span>• Issued: {new Date(w.created_at).toLocaleString()}</span>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* TAB 2: Blacklist Management */}
      {activeTab === 'blacklists' && (
        <div className="bg-white rounded-2xl border border-slate-200 shadow-xs overflow-hidden">
          <div className="p-4 border-b border-slate-200">
            <h3 className="text-xs font-bold uppercase tracking-wider text-slate-800">
              Chefs Blacklist Management
            </h3>
            <p className="text-[11px] text-slate-500 mt-0.5">
              The Materials Responsable and Administrators can place chefs on the blacklist or remove them at any time. Blacklisting is manual and not automatic after 3 warnings.
            </p>
          </div>

          <div className="divide-y divide-slate-100 text-xs">
            {blacklists.map((b) => (
              <div key={b.chef_id} className="p-4 flex items-center justify-between gap-4">
                <div>
                  <div className="flex items-center gap-2">
                    <span className="font-bold text-sm text-slate-900">{b.chef_name}</span>
                    {b.team_name && <span className="text-xs text-slate-500">({b.team_name})</span>}
                    <span
                      className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${
                        b.is_blacklisted
                          ? 'bg-rose-100 text-rose-800 border border-rose-300'
                          : 'bg-emerald-100 text-emerald-800'
                      }`}
                    >
                      {b.is_blacklisted ? 'BLACKLISTED' : 'CLEAR / ACTIVE'}
                    </span>
                  </div>

                  <div className="text-slate-600 mt-1">
                    Active warnings on record: <strong className="text-slate-800">{b.active_warning_count}</strong>
                  </div>

                  {b.reason && (
                    <div className="text-[11px] text-slate-500 mt-0.5">
                      Status Note: {b.reason}
                    </div>
                  )}
                </div>

                {isResponsableOrAdmin && (
                  <div>
                    {b.is_blacklisted ? (
                      <button
                        onClick={() => handleToggleBlacklist(b.chef_id, false)}
                        disabled={togglingChefId === b.chef_id}
                        className="px-3.5 py-1.5 bg-emerald-50 hover:bg-emerald-100 text-emerald-800 rounded-xl font-bold text-xs border border-emerald-300 transition flex items-center gap-1.5 cursor-pointer shadow-2xs"
                      >
                        <Unlock className="w-3.5 h-3.5 text-emerald-700" />
                        <span>{togglingChefId === b.chef_id ? 'Removing...' : 'Remove from Blacklist'}</span>
                      </button>
                    ) : (
                      <button
                        onClick={() => handleToggleBlacklist(b.chef_id, true)}
                        disabled={togglingChefId === b.chef_id}
                        className="px-3.5 py-1.5 bg-rose-50 hover:bg-rose-100 text-rose-800 rounded-xl font-bold text-xs border border-rose-300 transition flex items-center gap-1.5 cursor-pointer shadow-2xs"
                      >
                        <Lock className="w-3.5 h-3.5 text-rose-700" />
                        <span>{togglingChefId === b.chef_id ? 'Blacklisting...' : 'Put on Blacklist'}</span>
                      </button>
                    )}
                  </div>
                )}
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Admin Revoke Modal - Simple Confirmation (No Reason Required) */}
      {revokingWarning && (
        <div className="fixed inset-0 z-50 bg-slate-950/80 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl max-w-sm w-full p-6 shadow-2xl space-y-4">
            <h3 className="font-bold text-base text-slate-900">
              Revoke Warning
            </h3>
            <p className="text-xs text-slate-600">
              Are you sure you want to revoke this warning for <strong>{revokingWarning.chef_name}</strong>?
            </p>
            <div className="p-3 bg-slate-50 rounded-xl border border-slate-200 text-xs text-slate-700">
              <strong>Warning:</strong> {revokingWarning.reason}
            </div>

            <div className="flex items-center justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setRevokingWarning(null)}
                className="px-4 py-2 text-xs font-semibold text-slate-600 hover:bg-slate-100 rounded-xl"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={handleConfirmRevoke}
                disabled={submittingRevoke}
                className="px-4 py-2 text-xs font-bold bg-rose-600 hover:bg-rose-700 text-white rounded-xl shadow-xs disabled:opacity-50"
              >
                {submittingRevoke ? 'Revoking...' : 'Revoke Warning'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
