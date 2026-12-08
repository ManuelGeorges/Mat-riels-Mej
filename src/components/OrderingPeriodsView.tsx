import React, { useState, useEffect } from 'react';
import { OrderingPeriod, User } from '../types';
import { api } from '../lib/api';
import {
  CalendarClock,
  Clock,
  Plus,
  RefreshCw,
  AlertTriangle,
  CheckCircle2,
  Lock,
  Unlock,
  FileEdit,
} from 'lucide-react';

interface Props {
  currentUser: User;
  onOpenCreatePeriod: () => void;
  onEditPeriod: (period: OrderingPeriod) => void;
}

export const OrderingPeriodsView: React.FC<Props> = ({
  currentUser,
  onOpenCreatePeriod,
  onEditPeriod,
}) => {
  const [periods, setPeriods] = useState<OrderingPeriod[]>([]);
  const [loading, setLoading] = useState(true);

  const isAdmin = currentUser.role === 'admin';

  const loadPeriods = () => {
    setLoading(true);
    api
      .getPeriods()
      .then((res) => setPeriods(res.periods))
      .catch(console.error)
      .finally(() => setLoading(false));
  };

  useEffect(() => {
    loadPeriods();
  }, []);

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-xl font-bold text-slate-900">MEJ Ordering Windows & Deadlines</h1>
          <p className="text-xs text-slate-500">
            Configure submission deadlines, eligible branches, and enforce automatic lockouts
          </p>
        </div>

        {isAdmin && (
          <button
            onClick={onOpenCreatePeriod}
            className="px-4 py-2 bg-indigo-600 hover:bg-indigo-700 text-white rounded-xl text-xs font-bold transition flex items-center gap-1.5 shadow-xs"
          >
            <Plus className="w-4 h-4" />
            <span>Open New Ordering Period</span>
          </button>
        )}
      </div>

      {/* Info notice */}
      <div className="p-4 bg-indigo-50/70 rounded-2xl border border-indigo-200 text-xs text-indigo-950 flex items-start gap-3">
        <Clock className="w-5 h-5 text-indigo-600 shrink-0 mt-0.5" />
        <div>
          <strong className="block">Server-Enforced Deadlines (Africa/Cairo):</strong>
          <p className="text-[11px] text-indigo-800 mt-0.5">
            Closing deadlines are verified authoritative on the server clock. When a deadline passes, chef submissions are automatically blocked to allow materials managers sufficient preparation time before reunions.
          </p>
        </div>
      </div>

      {/* Grid of Periods */}
      {loading ? (
        <div className="p-12 text-center text-xs text-slate-500 bg-white rounded-2xl border">
          Loading ordering periods...
        </div>
      ) : periods.length === 0 ? (
        <div className="p-12 text-center text-xs text-slate-500 bg-white rounded-2xl border">
          No ordering periods created yet.
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {periods.map((period) => {
            const isClosed = new Date() > new Date(period.close_deadline);

            return (
              <div
                key={period.id}
                className={`bg-white rounded-2xl border p-5 shadow-xs flex flex-col justify-between transition ${
                  isClosed ? 'border-slate-200 opacity-75' : 'border-indigo-300 shadow-md shadow-indigo-900/5'
                }`}
              >
                <div>
                  <div className="flex items-start justify-between gap-2">
                    <span className="font-bold text-sm text-slate-900 line-clamp-1">
                      {period.title}
                    </span>
                    <span
                      className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${
                        isClosed ? 'bg-slate-200 text-slate-700' : 'bg-emerald-100 text-emerald-800 border border-emerald-300'
                      }`}
                    >
                      {isClosed ? 'Locked / Closed' : 'Active Window'}
                    </span>
                  </div>

                  <p className="text-xs text-slate-600 mt-1 line-clamp-2">
                    {period.description || 'Standard MEJ ordering period.'}
                  </p>

                  <div className="mt-3 space-y-1.5 text-[11px] text-slate-600 bg-slate-50 p-2.5 rounded-xl border border-slate-100">
                    <div>
                      Opens: <strong>{new Date(period.open_date).toLocaleString()}</strong>
                    </div>
                    <div>
                      Deadline:{' '}
                      <strong className={isClosed ? 'text-rose-700' : 'text-indigo-700'}>
                        {new Date(period.close_deadline).toLocaleString()}
                      </strong>
                    </div>
                    <div>
                      Eligible: <strong>{period.eligible_teams === 'all' ? 'All MEJ Legions' : 'Restricted Legions'}</strong>
                    </div>
                  </div>

                  <div className="mt-2.5 flex flex-wrap gap-1 text-[10px]">
                    {period.is_mandatory ? (
                      <span className="px-2 py-0.5 rounded bg-amber-50 text-amber-800 font-semibold border border-amber-200">
                        Mandatory
                      </span>
                    ) : null}
                    {period.allow_late_requests ? (
                      <span className="px-2 py-0.5 rounded bg-blue-50 text-blue-800 font-semibold border border-blue-200">
                        Late Allowed (Review)
                      </span>
                    ) : (
                      <span className="px-2 py-0.5 rounded bg-slate-100 text-slate-700 font-medium">
                        Strict Lockout
                      </span>
                    )}
                    {period.is_reopened ? (
                      <span className="px-2 py-0.5 rounded bg-purple-50 text-purple-800 font-semibold border border-purple-200">
                        Reopened Window
                      </span>
                    ) : null}
                  </div>
                </div>

                {isAdmin && (
                  <div className="mt-4 pt-3 border-t border-slate-100 flex items-center justify-between">
                    <span className="text-[10px] text-slate-400">ID #{period.id}</span>
                    <button
                      onClick={() => onEditPeriod(period)}
                      className="px-3 py-1.5 text-xs font-bold text-indigo-700 hover:bg-indigo-50 border border-indigo-200 rounded-lg transition flex items-center gap-1"
                    >
                      <FileEdit className="w-3.5 h-3.5" />
                      <span>{isClosed ? 'Reopen / Edit' : 'Edit Period'}</span>
                    </button>
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
};
