import React, { useState, useEffect } from 'react';
import { User, Team, UserRole } from '../types';
import { api } from '../lib/api';
import { Users, X, CheckCircle2, AlertTriangle, KeyRound, Trash2 } from 'lucide-react';

interface Props {
  isOpen: boolean;
  onClose: () => void;
  userToEdit?: User | null;
  currentUser?: User;
  onSaved: () => void;
}

export const UserModal: React.FC<Props> = ({
  isOpen,
  onClose,
  userToEdit,
  currentUser,
  onSaved,
}) => {
  const [teams, setTeams] = useState<Team[]>([]);
  const [mode, setMode] = useState<'profile' | 'password'>('profile');

  // Fields
  const [fullName, setFullName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [role, setRole] = useState<UserRole>('chef');
  const [teamId, setTeamId] = useState<number | ''>('');
  const [assignedLocations, setAssignedLocations] = useState('');
  const [isActive, setIsActive] = useState(true);

  // Password reset
  const [newPassword, setNewPassword] = useState('');

  // Delete confirmation
  const [showDeleteConfirm, setShowDeleteConfirm] = useState(false);
  const [deleting, setDeleting] = useState(false);

  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!isOpen) return;

    api.getTeams().then((res) => setTeams(res.teams)).catch(console.error);

    setShowDeleteConfirm(false);
    setError(null);

    if (userToEdit) {
      setFullName(userToEdit.full_name);
      setEmail(userToEdit.email);
      setRole(userToEdit.role);
      setTeamId(userToEdit.team_id || '');
      setAssignedLocations(userToEdit.assigned_locations || '');
      setIsActive(Boolean(userToEdit.is_active));
      setMode('profile');
      setPassword('');
      setNewPassword('');
    } else {
      setFullName('');
      setEmail('');
      setPassword('mej12345');
      setRole('chef');
      setTeamId('');
      setAssignedLocations('Salle Matériel Centrale');
      setIsActive(true);
      setMode('profile');
      setNewPassword('');
    }
  }, [isOpen, userToEdit]);

  if (!isOpen) return null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setSubmitting(true);

    try {
      if (mode === 'password' && userToEdit) {
        await api.resetPassword(userToEdit.id, newPassword);
      } else if (userToEdit) {
        await api.updateUser(userToEdit.id, {
          full_name: fullName.trim(),
          email: email.trim().toLowerCase(),
          role,
          team_id: role === 'chef' ? (teamId ? Number(teamId) : null) : null,
          assigned_locations: role === 'materials_responsable' ? assignedLocations : null,
          is_active: isActive,
        });
      } else {
        await api.createUser({
          full_name: fullName.trim(),
          email: email.trim().toLowerCase(),
          password,
          role,
          team_id: role === 'chef' ? (teamId ? Number(teamId) : null) : null,
          assigned_locations: role === 'materials_responsable' ? assignedLocations : null,
        });
      }

      onSaved();
      onClose();
    } catch (err: any) {
      setError(err.message || 'Operation failed');
    } finally {
      setSubmitting(false);
    }
  };

  const handleDeleteAccount = async () => {
    if (!userToEdit) return;
    setDeleting(true);
    setError(null);
    try {
      await api.deleteUser(userToEdit.id);
      onSaved();
      onClose();
    } catch (err: any) {
      setError(err.message || 'Failed to delete account');
      setShowDeleteConfirm(false);
    } finally {
      setDeleting(false);
    }
  };

  const canDelete =
    Boolean(userToEdit) &&
    currentUser?.role === 'admin' &&
    currentUser?.id !== userToEdit?.id;

  return (
    <div className="fixed inset-0 z-50 overflow-y-auto bg-slate-950/80 backdrop-blur-xs flex items-center justify-center p-3 sm:p-4">
      <div className="bg-white rounded-2xl max-w-lg w-full shadow-2xl border border-slate-200 overflow-hidden">
        {/* Header */}
        <div className="px-6 py-4 bg-slate-900 text-white flex items-center justify-between border-b-2 border-rose-600">
          <div className="flex items-center gap-3">
            <div className="p-2 bg-rose-600 text-white rounded-xl shadow-md shadow-rose-600/40">
              <Users className="w-5 h-5 text-white" />
            </div>
            <div>
              <h2 className="text-base font-bold text-white">
                {userToEdit ? `Edit User: ${userToEdit.full_name}` : 'Create MEJ Account'}
              </h2>
              <p className="text-xs text-amber-400 font-medium">MEJ Account & Credentials Management</p>
            </div>
          </div>
          <button onClick={onClose} className="p-1.5 rounded-lg text-slate-400 hover:text-white transition">
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Tab switch for password reset */}
        {userToEdit && (
          <div className="flex border-b border-slate-200 bg-slate-50 px-6">
            <button
              type="button"
              onClick={() => {
                setMode('profile');
                setShowDeleteConfirm(false);
              }}
              className={`py-3 text-xs font-bold border-b-2 mr-6 transition ${
                mode === 'profile' ? 'border-rose-600 text-rose-600' : 'border-transparent text-slate-500 hover:text-slate-800'
              }`}
            >
              Profile & Assignments
            </button>
            <button
              type="button"
              onClick={() => {
                setMode('password');
                setShowDeleteConfirm(false);
              }}
              className={`py-3 text-xs font-bold border-b-2 transition flex items-center gap-1.5 ${
                mode === 'password' ? 'border-rose-600 text-rose-600' : 'border-transparent text-slate-500 hover:text-slate-800'
              }`}
            >
              <KeyRound className="w-3.5 h-3.5" />
              <span>Reset Password</span>
            </button>
          </div>
        )}

        {error && (
          <div className="p-3 bg-rose-50 border-b border-rose-200 text-xs text-rose-900 flex items-center gap-2">
            <AlertTriangle className="w-4 h-4 text-rose-700 shrink-0" />
            <span className="font-medium">{error}</span>
          </div>
        )}

        {/* Delete Confirmation Warning Inside Modal */}
        {showDeleteConfirm && userToEdit && (
          <div className="p-5 bg-rose-50/90 border-b border-rose-200 text-xs space-y-3">
            <div className="flex items-start gap-3">
              <div className="p-2 bg-rose-600 text-white rounded-lg shrink-0">
                <Trash2 className="w-5 h-5" />
              </div>
              <div>
                <h4 className="font-bold text-rose-950 text-sm">Permanently Delete Account?</h4>
                <p className="text-rose-800 mt-1">
                  Are you sure you want to delete <strong>{userToEdit.full_name}</strong> ({userToEdit.email})?
                  This action is irreversible and immediately terminates active sessions.
                </p>
              </div>
            </div>
            <div className="flex items-center justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setShowDeleteConfirm(false)}
                className="px-3 py-1.5 bg-white border border-slate-300 rounded-lg text-slate-700 font-semibold hover:bg-slate-100 transition"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={handleDeleteAccount}
                disabled={deleting}
                className="px-4 py-1.5 bg-rose-600 hover:bg-rose-700 text-white font-bold rounded-lg transition flex items-center gap-1.5 shadow-sm"
              >
                <Trash2 className="w-3.5 h-3.5" />
                <span>{deleting ? 'Deleting...' : 'Yes, Delete Account'}</span>
              </button>
            </div>
          </div>
        )}

        <form onSubmit={handleSubmit} className="p-6 space-y-4 text-xs">
          {mode === 'profile' ? (
            <>
              <div>
                <label className="block font-bold uppercase text-slate-700 mb-1">Full Name *</label>
                <input
                  type="text"
                  value={fullName}
                  onChange={(e) => setFullName(e.target.value)}
                  placeholder="e.g. Marc Gemayel"
                  className="w-full p-2.5 rounded-xl border border-slate-300 text-xs focus:ring-2 focus:ring-rose-500 focus:border-rose-500"
                  required
                />
              </div>

              <div>
                <label className="block font-bold uppercase text-slate-700 mb-1">Email Address *</label>
                <input
                  type="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="name@mej.org"
                  className="w-full p-2.5 rounded-xl border border-slate-300 text-xs focus:ring-2 focus:ring-rose-500 focus:border-rose-500"
                  required
                />
              </div>

              {!userToEdit && (
                <div>
                  <label className="block font-bold uppercase text-slate-700 mb-1">Initial Password *</label>
                  <input
                    type="password"
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    className="w-full p-2.5 rounded-xl border border-slate-300 text-xs focus:ring-2 focus:ring-rose-500 focus:border-rose-500"
                    required
                  />
                </div>
              )}

              <div>
                <label className="block font-bold uppercase text-slate-700 mb-1">Assigned Role *</label>
                <select
                  value={role}
                  onChange={(e) => setRole(e.target.value as UserRole)}
                  className="w-full p-2.5 rounded-xl border border-slate-300 text-xs focus:ring-2 focus:ring-rose-500 focus:border-rose-500"
                >
                  <option value="chef">Chef (Legion Leader)</option>
                  <option value="materials_responsable">Materials Responsable (Salle Matériel)</option>
                  <option value="admin">Administrator (Complete System Access)</option>
                </select>
              </div>

              {role === 'chef' && (
                <div>
                  <label className="block font-bold uppercase text-slate-700 mb-1">Assigned Legion *</label>
                  <select
                    value={teamId}
                    onChange={(e) => setTeamId(e.target.value ? Number(e.target.value) : '')}
                    className="w-full p-2.5 rounded-xl border border-slate-300 text-xs focus:ring-2 focus:ring-rose-500 focus:border-rose-500"
                    required={role === 'chef'}
                  >
                    <option value="">Select legion...</option>
                    {teams.map((t) => (
                      <option key={t.id} value={t.id}>
                        Legion: {t.name} ({t.code})
                      </option>
                    ))}
                  </select>
                </div>
              )}

              {role === 'materials_responsable' && (
                <div>
                  <label className="block font-bold uppercase text-slate-700 mb-1">
                    Assigned Storage Locations
                  </label>
                  <input
                    type="text"
                    value={assignedLocations}
                    onChange={(e) => setAssignedLocations(e.target.value)}
                    placeholder="e.g. Salle Matériel Centrale, Local Paroissial, Salle Camp"
                    className="w-full p-2.5 rounded-xl border border-slate-300 text-xs focus:ring-2 focus:ring-rose-500 focus:border-rose-500"
                  />
                </div>
              )}

              {userToEdit && (
                <div className="p-3 bg-slate-50 rounded-xl border border-slate-200 flex items-center gap-3">
                  <input
                    type="checkbox"
                    id="user_active"
                    checked={isActive}
                    onChange={(e) => setIsActive(e.target.checked)}
                    className="rounded text-rose-600 focus:ring-rose-500 w-4 h-4"
                  />
                  <label htmlFor="user_active" className="text-xs text-slate-800 font-semibold cursor-pointer">
                    Account is Active (Uncheck to deactivate/suspend access)
                  </label>
                </div>
              )}
            </>
          ) : (
            // Password Reset mode
            <div className="space-y-3">
              <p className="text-slate-600 text-xs">
                Enter a new secure password for <strong>{userToEdit?.full_name}</strong> ({userToEdit?.email}).
              </p>
              <div>
                <label className="block font-bold uppercase text-slate-700 mb-1">New Password *</label>
                <input
                  type="password"
                  value={newPassword}
                  onChange={(e) => setNewPassword(e.target.value)}
                  placeholder="At least 6 characters"
                  className="w-full p-2.5 rounded-xl border border-slate-300 text-xs focus:ring-2 focus:ring-rose-500 focus:border-rose-500"
                  required
                />
              </div>
            </div>
          )}

          <div className="pt-3 border-t border-slate-200 flex items-center justify-between gap-3">
            <div>
              {canDelete && !showDeleteConfirm && (
                <button
                  type="button"
                  onClick={() => setShowDeleteConfirm(true)}
                  className="px-3 py-2 text-rose-600 hover:text-rose-800 hover:bg-rose-50 rounded-xl font-bold flex items-center gap-1.5 transition text-xs border border-rose-200"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                  <span>Delete Account</span>
                </button>
              )}
            </div>

            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={onClose}
                className="px-4 py-2 rounded-xl text-xs font-semibold text-slate-600 hover:bg-slate-100 transition"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={submitting}
                className="px-5 py-2.5 rounded-xl text-xs font-bold bg-rose-600 hover:bg-rose-700 text-white shadow-md shadow-rose-600/30 transition flex items-center gap-2"
              >
                <CheckCircle2 className="w-4 h-4" />
                <span>{submitting ? 'Saving...' : userToEdit ? 'Save Changes' : 'Create User'}</span>
              </button>
            </div>
          </div>
        </form>
      </div>
    </div>
  );
};

