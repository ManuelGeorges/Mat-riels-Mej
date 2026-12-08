import React, { useState, useEffect } from 'react';
import { OrderingPeriod, Team } from '../types';
import { api } from '../lib/api';
import { CalendarClock, X, CheckCircle2, AlertTriangle, RefreshCw } from 'lucide-react';

interface Props {
  isOpen: boolean;
  onClose: () => void;
  periodToEdit?: OrderingPeriod | null;
  onSaved: () => void;
}

export const PeriodModal: React.FC<Props> = ({
  isOpen,
  onClose,
  periodToEdit,
  onSaved,
}) => {
  const [teams, setTeams] = useState<Team[]>([]);
  const [isReopenMode, setIsReopenMode] = useState(false);

  // Form fields
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [eventType, setEventType] = useState<'thursday_reunion' | 'weekend_activity' | 'camp' | 'kermess' | 'special_event'>('thursday_reunion');
  const [openDate, setOpenDate] = useState('');
  const [closeDeadline, setCloseDeadline] = useState('');
  const [eligibleAll, setEligibleAll] = useState(true);
  const [selectedTeams, setSelectedTeams] = useState<number[]>([]);
  const [isMandatory, setIsMandatory] = useState(false);
  const [allowLateRequests, setAllowLateRequests] = useState(false);

  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!isOpen) return;

    api.getTeams().then((res) => setTeams(res.teams)).catch(console.error);

    if (periodToEdit) {
      setTitle(periodToEdit.title);
      setDescription(periodToEdit.description || '');
      setEventType(periodToEdit.event_type);
      setOpenDate(periodToEdit.open_date.slice(0, 16));
      setCloseDeadline(periodToEdit.close_deadline.slice(0, 16));
      setIsMandatory(Boolean(periodToEdit.is_mandatory));
      setAllowLateRequests(Boolean(periodToEdit.allow_late_requests));

      if (periodToEdit.eligible_teams === 'all') {
        setEligibleAll(true);
        setSelectedTeams([]);
      } else {
        setEligibleAll(false);
        try {
          setSelectedTeams(JSON.parse(periodToEdit.eligible_teams));
        } catch {
          setSelectedTeams([]);
        }
      }

      // If closed, default to reopen mode option
      setIsReopenMode(new Date() > new Date(periodToEdit.close_deadline));
    } else {
      const now = new Date();
      const inTwoDays = new Date(now.getTime() + 2 * 24 * 60 * 60 * 1000);
      setTitle('Weekly Reunion Materials Window');
      setDescription('Standard materials request period for upcoming MEJ gatherings.');
      setEventType('thursday_reunion');
      setOpenDate(now.toISOString().slice(0, 16));
      setCloseDeadline(inTwoDays.toISOString().slice(0, 16));
      setEligibleAll(true);
      setSelectedTeams([]);
      setIsMandatory(false);
      setAllowLateRequests(false);
      setIsReopenMode(false);
    }
  }, [isOpen, periodToEdit]);

  if (!isOpen) return null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setSubmitting(true);

    try {
      const eligibleTeamsStr = eligibleAll ? 'all' : JSON.stringify(selectedTeams);

      if (periodToEdit) {
        if (isReopenMode) {
          await api.reopenPeriod(periodToEdit.id, closeDeadline);
        } else {
          await api.updatePeriod(periodToEdit.id, {
            title,
            description,
            event_type: eventType,
            open_date: openDate,
            close_deadline: closeDeadline,
            eligible_teams: eligibleTeamsStr,
            is_mandatory: isMandatory,
            allow_late_requests: allowLateRequests,
          });
        }
      } else {
        await api.createPeriod({
          title,
          description,
          event_type: eventType,
          open_date: openDate,
          close_deadline: closeDeadline,
          eligible_teams: eligibleTeamsStr,
          is_mandatory: isMandatory,
          allow_late_requests: allowLateRequests,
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

  return (
    <div className="fixed inset-0 z-50 overflow-y-auto bg-slate-950/80 backdrop-blur-xs flex items-center justify-center p-3 sm:p-4">
      <div className="bg-white rounded-2xl max-w-xl w-full shadow-2xl border border-slate-200 overflow-hidden">
        {/* Header */}
        <div className="px-6 py-4 bg-slate-900 text-white flex items-center justify-between">
          <div className="flex items-center gap-3">
            <div className="p-2 bg-indigo-600 rounded-lg">
              <CalendarClock className="w-5 h-5 text-white" />
            </div>
            <div>
              <h2 className="text-base font-bold">
                {periodToEdit
                  ? isReopenMode
                    ? `Reopen Period: ${periodToEdit.title}`
                    : `Edit Period: ${periodToEdit.title}`
                  : 'Open New Ordering Period'}
              </h2>
              <p className="text-xs text-slate-400">Enforces server-time closing deadlines for chefs</p>
            </div>
          </div>
          <button onClick={onClose} className="p-1.5 rounded-lg text-slate-400 hover:text-white">
            <X className="w-5 h-5" />
          </button>
        </div>

        {error && (
          <div className="p-3 bg-amber-50 border-b border-amber-200 text-xs text-amber-900 flex items-center gap-2">
            <AlertTriangle className="w-4 h-4 text-amber-700 shrink-0" />
            <span>{error}</span>
          </div>
        )}

        <form onSubmit={handleSubmit} className="p-6 space-y-4 text-xs">
          {periodToEdit && (
            <div className="p-3 bg-indigo-50/70 border border-indigo-200 rounded-xl flex items-center justify-between">
              <div>
                <span className="font-bold text-indigo-950 block">Reopen Mode</span>
                <span className="text-[11px] text-indigo-800">
                  Extend deadline date/time to permit chef requests again
                </span>
              </div>
              <button
                type="button"
                onClick={() => setIsReopenMode(!isReopenMode)}
                className={`px-3 py-1 rounded-lg text-xs font-semibold transition ${
                  isReopenMode ? 'bg-indigo-600 text-white' : 'bg-slate-200 text-slate-700'
                }`}
              >
                {isReopenMode ? 'Reopen Mode Active' : 'Switch to Reopen'}
              </button>
            </div>
          )}

          {!isReopenMode && (
            <>
              <div>
                <label className="block font-bold uppercase text-slate-700 mb-1">Period Title *</label>
                <input
                  type="text"
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  placeholder="e.g. Thursday Reunion Cycle 4"
                  className="w-full p-2.5 rounded-xl border border-slate-300 text-xs"
                  required
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block font-bold uppercase text-slate-700 mb-1">Event Category *</label>
                  <select
                    value={eventType}
                    onChange={(e) => setEventType(e.target.value as any)}
                    className="w-full p-2.5 rounded-xl border border-slate-300 text-xs"
                  >
                    <option value="thursday_reunion">Thursday Reunion</option>
                    <option value="weekend_activity">Weekend Activity</option>
                    <option value="camp">MEJ Camp</option>
                    <option value="kermess">Kermess / Festival</option>
                    <option value="special_event">Special Event / Rally</option>
                  </select>
                </div>

                <div>
                  <label className="block font-bold uppercase text-slate-700 mb-1">Opening Date & Time *</label>
                  <input
                    type="datetime-local"
                    value={openDate}
                    onChange={(e) => setOpenDate(e.target.value)}
                    className="w-full p-2.5 rounded-xl border border-slate-300 text-xs"
                    required
                  />
                </div>
              </div>
            </>
          )}

          <div>
            <label className="block font-bold uppercase text-slate-700 mb-1">
              Closing Deadline (Server Enforced) *
            </label>
            <input
              type="datetime-local"
              value={closeDeadline}
              onChange={(e) => setCloseDeadline(e.target.value)}
              className="w-full p-2.5 rounded-xl border border-indigo-300 bg-indigo-50/30 text-xs font-semibold"
              required
            />
            <p className="text-[10px] text-slate-500 mt-1">
              When this server timestamp passes, orders for this period are automatically locked.
            </p>
          </div>

          {!isReopenMode && (
            <>
              <div>
                <label className="block font-bold uppercase text-slate-700 mb-1">Eligible Legions</label>
                <div className="space-y-1.5 p-3 bg-slate-50 rounded-xl border border-slate-200">
                  <label className="flex items-center gap-2">
                    <input
                      type="radio"
                      name="team_eligibility"
                      checked={eligibleAll}
                      onChange={() => setEligibleAll(true)}
                    />
                    <span className="font-semibold text-slate-800">All MEJ Legions</span>
                  </label>

                  <label className="flex items-center gap-2">
                    <input
                      type="radio"
                      name="team_eligibility"
                      checked={!eligibleAll}
                      onChange={() => setEligibleAll(false)}
                    />
                    <span className="font-semibold text-slate-800">Specific Legions only:</span>
                  </label>

                  {!eligibleAll && (
                    <div className="pl-6 pt-1 space-y-1">
                      {teams.map((t) => (
                        <label key={t.id} className="flex items-center gap-2">
                          <input
                            type="checkbox"
                            checked={selectedTeams.includes(t.id)}
                            onChange={(e) => {
                              if (e.target.checked) {
                                setSelectedTeams([...selectedTeams, t.id]);
                              } else {
                                setSelectedTeams(selectedTeams.filter((id) => id !== t.id));
                              }
                            }}
                          />
                          <span>Legion: {t.name}</span>
                        </label>
                      ))}
                    </div>
                  )}
                </div>
              </div>

              <div className="space-y-2 pt-1">
                <label className="flex items-center gap-2 text-xs">
                  <input
                    type="checkbox"
                    checked={isMandatory}
                    onChange={(e) => setIsMandatory(e.target.checked)}
                    className="rounded text-indigo-600 focus:ring-indigo-500"
                  />
                  <span>Mandatory submission (all branches must submit an order or nil declaration)</span>
                </label>

                <label className="flex items-center gap-2 text-xs">
                  <input
                    type="checkbox"
                    checked={allowLateRequests}
                    onChange={(e) => setAllowLateRequests(e.target.checked)}
                    className="rounded text-indigo-600 focus:ring-indigo-500"
                  />
                  <span>Allow late submissions after deadline (requires special approval)</span>
                </label>
              </div>
            </>
          )}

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
              className="px-5 py-2.5 rounded-xl text-xs font-bold bg-indigo-600 hover:bg-indigo-700 text-white shadow-md shadow-indigo-600/30 transition flex items-center gap-2"
            >
              <CheckCircle2 className="w-4 h-4" />
              <span>{submitting ? 'Saving...' : isReopenMode ? 'Reopen Period' : 'Save Ordering Period'}</span>
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
