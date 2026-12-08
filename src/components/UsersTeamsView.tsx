import React, { useState, useEffect } from 'react';
import { User, Team } from '../types';
import { api } from '../lib/api';
import {
  Users,
  Plus,
  Shield,
  KeyRound,
  FileEdit,
  UserCheck,
  UserX,
  Layers,
  Trash2,
  AlertTriangle,
  Search,
  CheckCircle2,
  X,
  UserMinus,
} from 'lucide-react';

interface Props {
  currentUser: User;
  onOpenCreateUser: () => void;
  onEditUser: (user: User) => void;
}

export const UsersTeamsView: React.FC<Props> = ({
  currentUser,
  onOpenCreateUser,
  onEditUser,
}) => {
  const [users, setUsers] = useState<User[]>([]);
  const [teams, setTeams] = useState<Team[]>([]);
  const [loading, setLoading] = useState(true);
  const [activeTab, setActiveTab] = useState<'users' | 'teams'>('users');
  const [searchQuery, setSearchQuery] = useState('');
  const [roleFilter, setRoleFilter] = useState<'all' | 'admin' | 'materials_responsable' | 'chef'>('all');

  // Deletion modal state
  const [deletingUser, setDeletingUser] = useState<User | null>(null);
  const [isDeleting, setIsDeleting] = useState(false);
  const [deleteError, setDeleteError] = useState<string | null>(null);
  const [actionSuccessMessage, setActionSuccessMessage] = useState<string | null>(null);

  // New team form state
  const [showNewTeam, setShowNewTeam] = useState(false);
  const [newTeamName, setNewTeamName] = useState('');
  const [newTeamCode, setNewTeamCode] = useState('');
  const [newTeamDesc, setNewTeamDesc] = useState('');
  const [newTeamAge, setNewTeamAge] = useState('TA (15-18 ans)');

  const loadData = () => {
    setLoading(true);
    Promise.all([api.getUsers(), api.getTeams()])
      .then(([uRes, tRes]) => {
        setUsers(uRes.users);
        setTeams(tRes.teams);
      })
      .catch(console.error)
      .finally(() => setLoading(false));
  };

  useEffect(() => {
    loadData();
  }, []);

  const handleConfirmDelete = async () => {
    if (!deletingUser) return;
    setIsDeleting(true);
    setDeleteError(null);

    try {
      const res = await api.deleteUser(deletingUser.id);
      setActionSuccessMessage(res.message || `Account for ${deletingUser.full_name} has been deleted.`);
      setDeletingUser(null);
      loadData();
      setTimeout(() => setActionSuccessMessage(null), 5000);
    } catch (err: any) {
      setDeleteError(err.message || 'Failed to delete user account');
    } finally {
      setIsDeleting(false);
    }
  };

  const handleCreateTeam = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newTeamName || !newTeamCode) return;
    try {
      await api.createTeam({
        name: newTeamName.trim(),
        code: newTeamCode.trim().toUpperCase(),
        description: newTeamDesc.trim(),
        age_group: newTeamAge,
      });
      setShowNewTeam(false);
      setNewTeamName('');
      setNewTeamCode('');
      setNewTeamDesc('');
      loadData();
    } catch (err: any) {
      console.error(`Could not create team: ${err.message}`);
    }
  };

  const filteredUsers = users.filter((u) => {
    const matchesSearch =
      !searchQuery ||
      u.full_name.toLowerCase().includes(searchQuery.toLowerCase()) ||
      u.username.toLowerCase().includes(searchQuery.toLowerCase()) ||
      u.email.toLowerCase().includes(searchQuery.toLowerCase()) ||
      (u.team_name && u.team_name.toLowerCase().includes(searchQuery.toLowerCase()));

    const matchesRole = roleFilter === 'all' || u.role === roleFilter;
    return matchesSearch && matchesRole;
  });

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-xl font-bold text-slate-900 flex items-center gap-2">
            <span className="w-3 h-3 rounded-full bg-rose-600 inline-block"></span>
            MEJ Users & Legions Administration
          </h1>
          <p className="text-xs text-slate-500 mt-0.5">
            Manage user accounts, assign legions, edit accounts, delete accounts, and regulate access
          </p>
        </div>

        <div className="flex items-center gap-2">
          {activeTab === 'users' ? (
            <button
              onClick={onOpenCreateUser}
              className="px-4 py-2 bg-rose-600 hover:bg-rose-700 text-white rounded-xl text-xs font-bold transition flex items-center gap-1.5 shadow-sm shadow-rose-600/30"
            >
              <Plus className="w-4 h-4" />
              <span>Create User Account</span>
            </button>
          ) : (
            <button
              onClick={() => setShowNewTeam(!showNewTeam)}
              className="px-4 py-2 bg-rose-600 hover:bg-rose-700 text-white rounded-xl text-xs font-bold transition flex items-center gap-1.5 shadow-sm shadow-rose-600/30"
            >
              <Plus className="w-4 h-4" />
              <span>Add MEJ Legion</span>
            </button>
          )}
        </div>
      </div>

      {actionSuccessMessage && (
        <div className="p-3 bg-emerald-50 border border-emerald-200 rounded-xl text-xs text-emerald-800 flex items-center justify-between shadow-xs">
          <div className="flex items-center gap-2">
            <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
            <span className="font-semibold">{actionSuccessMessage}</span>
          </div>
          <button
            onClick={() => setActionSuccessMessage(null)}
            className="text-emerald-700 hover:text-emerald-900"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {/* Tabs */}
      <div className="flex border-b border-slate-200 bg-white px-4 rounded-t-2xl">
        <button
          onClick={() => setActiveTab('users')}
          className={`py-3 px-3 text-xs font-bold border-b-2 transition flex items-center gap-1.5 ${
            activeTab === 'users'
              ? 'border-rose-600 text-rose-600'
              : 'border-transparent text-slate-500 hover:text-slate-800'
          }`}
        >
          <Users className="w-4 h-4" />
          <span>User Accounts ({users.length})</span>
        </button>

        <button
          onClick={() => setActiveTab('teams')}
          className={`py-3 px-3 text-xs font-bold border-b-2 transition flex items-center gap-1.5 ${
            activeTab === 'teams'
              ? 'border-rose-600 text-rose-600'
              : 'border-transparent text-slate-500 hover:text-slate-800'
          }`}
        >
          <Layers className="w-4 h-4" />
          <span>MEJ Legions ({teams.length})</span>
        </button>
      </div>

      {/* TAB 1: Users */}
      {activeTab === 'users' && (
        <div className="space-y-4">
          {/* Filter Bar */}
          <div className="bg-white p-3 rounded-2xl border border-slate-200 flex flex-col sm:flex-row items-center justify-between gap-3 shadow-xs">
            <div className="relative w-full sm:w-80">
              <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                placeholder="Search by name, email, or legion..."
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                className="w-full pl-9 pr-3 py-1.5 bg-slate-50 rounded-xl border border-slate-200 text-xs focus:ring-2 focus:ring-rose-500 focus:border-rose-500"
              />
            </div>

            <div className="flex items-center gap-2 w-full sm:w-auto">
              <span className="text-xs text-slate-500 font-medium">Role:</span>
              <select
                value={roleFilter}
                onChange={(e) => setRoleFilter(e.target.value as any)}
                className="py-1.5 px-3 rounded-xl border border-slate-200 bg-slate-50 text-xs font-semibold text-slate-700 focus:ring-2 focus:ring-rose-500"
              >
                <option value="all">All Roles ({users.length})</option>
                <option value="admin">Administrators ({users.filter((u) => u.role === 'admin').length})</option>
                <option value="materials_responsable">
                  Materials Responsables ({users.filter((u) => u.role === 'materials_responsable').length})
                </option>
                <option value="chef">Chefs ({users.filter((u) => u.role === 'chef').length})</option>
              </select>
            </div>
          </div>

          <div className="bg-white rounded-2xl border border-slate-200 shadow-xs overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs border-collapse">
                <thead className="bg-slate-50 text-slate-700 font-bold border-b border-slate-200">
                  <tr>
                    <th className="p-3.5">Full Name & Email</th>
                    <th className="p-3.5">Role</th>
                    <th className="p-3.5">Assigned Legion / Location</th>
                    <th className="p-3.5">Status</th>
                    <th className="p-3.5 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {filteredUsers.length === 0 ? (
                    <tr>
                      <td colSpan={5} className="p-8 text-center text-slate-400">
                        No accounts match your criteria.
                      </td>
                    </tr>
                  ) : (
                    filteredUsers.map((u) => {
                      const isSelf = u.id === currentUser.id;
                      const canDelete = currentUser.role === 'admin' && !isSelf;

                      return (
                        <tr key={u.id} className="hover:bg-slate-50/80 transition">
                          <td className="p-3.5">
                            <div className="flex items-center gap-2">
                              <span className="font-bold text-slate-900">{u.full_name}</span>
                              {isSelf && (
                                <span className="px-1.5 py-0.5 text-[9px] font-bold bg-amber-100 text-amber-800 rounded">
                                  You
                                </span>
                              )}
                            </div>
                            <div className="text-[11px] text-slate-500 flex items-center gap-1.5 mt-0.5">
                              <span className="font-medium text-slate-600">{u.email}</span>
                            </div>
                          </td>

                          <td className="p-3.5">
                            <span
                              className={`px-2.5 py-0.5 rounded-full text-[10px] font-bold uppercase tracking-wider ${
                                u.role === 'admin'
                                  ? 'bg-rose-100 text-rose-800 border border-rose-200'
                                  : u.role === 'materials_responsable'
                                  ? 'bg-amber-100 text-amber-900 border border-amber-300'
                                  : 'bg-slate-100 text-slate-800 border border-slate-200'
                              }`}
                            >
                              {u.role === 'materials_responsable'
                                ? 'Responsable'
                                : u.role.replace('_', ' ')}
                            </span>
                          </td>

                          <td className="p-3.5 text-slate-700">
                            {u.role === 'chef' ? (
                              <span className="font-medium text-slate-900">
                                {u.team_name ? `Legion: ${u.team_name}` : 'No legion assigned'}
                              </span>
                            ) : u.role === 'materials_responsable' ? (
                              <span className="text-[11px] text-slate-600">
                                {u.assigned_locations || 'Salle Matériel Centrale'}
                              </span>
                            ) : (
                              <span className="text-slate-400">All System Entities</span>
                            )}
                          </td>

                          <td className="p-3.5">
                            <span
                              className={`inline-flex items-center gap-1 text-[11px] font-medium ${
                                u.is_active ? 'text-emerald-700' : 'text-slate-400'
                              }`}
                            >
                              {u.is_active ? (
                                <UserCheck className="w-3.5 h-3.5" />
                              ) : (
                                <UserX className="w-3.5 h-3.5" />
                              )}
                              <span>{u.is_active ? 'Active' : 'Deactivated'}</span>
                            </span>
                          </td>

                          <td className="p-3.5 text-right">
                            <div className="flex items-center justify-end gap-1.5">
                              <button
                                onClick={() => onEditUser(u)}
                                className="px-2.5 py-1 text-xs font-semibold text-slate-700 bg-slate-100 hover:bg-slate-200 border border-slate-300 rounded-lg transition"
                                title="Edit full name, email, legion, or reset password"
                              >
                                Edit / Credentials
                              </button>

                              {canDelete && (
                                <button
                                  onClick={() => {
                                    setDeletingUser(u);
                                    setDeleteError(null);
                                  }}
                                  className="px-2 py-1 text-xs font-semibold text-rose-700 bg-rose-50 hover:bg-rose-100 border border-rose-200 rounded-lg transition flex items-center gap-1 shadow-xs"
                                  title={`Delete account for ${u.full_name}`}
                                >
                                  <Trash2 className="w-3.5 h-3.5" />
                                  <span>Delete</span>
                                </button>
                              )}
                            </div>
                          </td>
                        </tr>
                      );
                    })
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* TAB 2: Legions */}
      {activeTab === 'teams' && (
        <div className="space-y-4">
          {showNewTeam && (
            <form
              onSubmit={handleCreateTeam}
              className="p-5 bg-white rounded-2xl border border-rose-200 shadow-sm space-y-3 text-xs"
            >
              <h3 className="font-bold text-slate-900 text-sm flex items-center gap-2">
                <span className="w-2 h-2 rounded-full bg-rose-600"></span>
                Add New MEJ Legion
              </h3>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Legion Name *</label>
                  <input
                    type="text"
                    placeholder="e.g. ETL"
                    value={newTeamName}
                    onChange={(e) => setNewTeamName(e.target.value)}
                    className="w-full p-2 border border-slate-300 rounded-lg text-xs focus:ring-2 focus:ring-rose-500"
                    required
                  />
                </div>
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Code *</label>
                  <input
                    type="text"
                    placeholder="e.g. TA-ST-JEAN"
                    value={newTeamCode}
                    onChange={(e) => setNewTeamCode(e.target.value)}
                    className="w-full p-2 border border-slate-300 rounded-lg text-xs uppercase font-mono focus:ring-2 focus:ring-rose-500"
                    required
                  />
                </div>
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Age Branch *</label>
                  <select
                    value={newTeamAge}
                    onChange={(e) => setNewTeamAge(e.target.value)}
                    className="w-full p-2 border border-slate-300 rounded-lg text-xs focus:ring-2 focus:ring-rose-500"
                  >
                    <option value="Fnouf (7-10 ans)">Fnouf (Feu Nouveau 7-10 ans)</option>
                    <option value="JT (10-14 ans)">JT (Jeunes Témoins 10-14 ans)</option>
                    <option value="TA (15-18 ans)">TA (Témoins Aujourd'hui 15-18 ans)</option>
                    <option value="ES (18-25 ans)">ES (Équipes Espérance 18-25 ans)</option>
                  </select>
                </div>
              </div>

              <div>
                <label className="block font-semibold text-slate-700 mb-1">Description</label>
                <input
                  type="text"
                  placeholder="e.g. Paroisse Saint Joseph, activités du samedi après-midi"
                  value={newTeamDesc}
                  onChange={(e) => setNewTeamDesc(e.target.value)}
                  className="w-full p-2 border border-slate-300 rounded-lg text-xs focus:ring-2 focus:ring-rose-500"
                />
              </div>

              <div className="flex justify-end gap-2 pt-1">
                <button
                  type="button"
                  onClick={() => setShowNewTeam(false)}
                  className="px-3 py-1.5 text-xs text-slate-600 hover:bg-slate-100 rounded-lg"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-4 py-1.5 text-xs font-bold bg-rose-600 hover:bg-rose-700 text-white rounded-lg shadow-sm"
                >
                  Save Legion
                </button>
              </div>
            </form>
          )}

          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
            {teams.map((t) => (
              <div
                key={t.id}
                className="p-4 bg-white rounded-2xl border border-slate-200 shadow-xs space-y-2 hover:border-slate-300 transition"
              >
                <div className="flex items-center justify-between">
                  <span className="font-mono text-[10px] font-bold bg-slate-100 px-2 py-0.5 rounded text-slate-700">
                    {t.code}
                  </span>
                  <span className="text-[10px] font-semibold text-amber-800 bg-amber-50 border border-amber-200 px-2 py-0.5 rounded-full">
                    {t.age_group}
                  </span>
                </div>
                <h3 className="font-bold text-slate-900 text-sm">Legion: {t.name}</h3>
                <p className="text-xs text-slate-600 line-clamp-2">
                  {t.description || 'Active MEJ branch group.'}
                </p>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Delete User Confirmation Modal */}
      {deletingUser && (
        <div className="fixed inset-0 z-50 overflow-y-auto bg-slate-950/80 backdrop-blur-xs flex items-center justify-center p-3 sm:p-4">
          <div className="bg-white rounded-2xl max-w-md w-full shadow-2xl border border-slate-200 overflow-hidden">
            {/* Modal Header */}
            <div className="px-6 py-4 bg-slate-900 text-white flex items-center justify-between border-b-2 border-rose-600">
              <div className="flex items-center gap-3">
                <div className="p-2 bg-rose-600 text-white rounded-xl shadow-md shadow-rose-600/40">
                  <UserMinus className="w-5 h-5" />
                </div>
                <div>
                  <h3 className="text-base font-bold text-white">Delete User Account</h3>
                  <p className="text-xs text-rose-300 font-medium">Administrator Authorization Required</p>
                </div>
              </div>
              <button
                onClick={() => setDeletingUser(null)}
                className="p-1 rounded-lg text-slate-400 hover:text-white"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {/* Error Banner */}
            {deleteError && (
              <div className="p-3 bg-rose-50 border-b border-rose-200 text-xs text-rose-900 flex items-center gap-2">
                <AlertTriangle className="w-4 h-4 text-rose-700 shrink-0" />
                <span>{deleteError}</span>
              </div>
            )}

            {/* Content */}
            <div className="p-6 space-y-4 text-xs">
              <div className="p-4 bg-slate-50 rounded-xl border border-slate-200 space-y-2">
                <div className="flex items-center justify-between">
                  <span className="font-bold text-slate-900 text-sm">{deletingUser.full_name}</span>
                  <span className="text-slate-500 font-medium text-[11px]">
                    {deletingUser.email}
                  </span>
                </div>
                <div className="text-slate-600">
                  <div><strong>Email:</strong> {deletingUser.email}</div>
                  <div><strong>Role:</strong> {deletingUser.role.toUpperCase()}</div>
                  {deletingUser.team_name && <div><strong>Legion:</strong> {deletingUser.team_name}</div>}
                </div>
              </div>

              <div className="p-3.5 bg-rose-50 rounded-xl border border-rose-200 text-rose-900 flex items-start gap-3">
                <AlertTriangle className="w-5 h-5 text-rose-700 shrink-0 mt-0.5" />
                <div className="space-y-1">
                  <p className="font-bold">Permanent Deletion Warning</p>
                  <p className="text-[11px] text-rose-800 leading-relaxed">
                    This will permanently delete this account from MEJ Salle Matériel, revoke all active login sessions, and remove user warnings. This action cannot be reversed.
                  </p>
                </div>
              </div>

              {/* Action Buttons */}
              <div className="pt-2 flex items-center justify-end gap-3 border-t border-slate-200">
                <button
                  type="button"
                  onClick={() => setDeletingUser(null)}
                  disabled={isDeleting}
                  className="px-4 py-2 text-xs font-semibold text-slate-600 hover:bg-slate-100 rounded-xl transition"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  onClick={handleConfirmDelete}
                  disabled={isDeleting}
                  className="px-4 py-2 text-xs font-bold bg-rose-600 hover:bg-rose-700 text-white rounded-xl shadow-md shadow-rose-600/30 transition flex items-center gap-1.5"
                >
                  <Trash2 className="w-4 h-4" />
                  <span>{isDeleting ? 'Deleting Account...' : 'Yes, Permanently Delete'}</span>
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
