import React, { useState, useEffect } from 'react';
import { User, VisibleNote } from '../types';
import { api } from '../lib/api';
import {
  Megaphone,
  AlertTriangle,
  AlertOctagon,
  X,
  Bell,
  Settings,
} from 'lucide-react';

interface Props {
  currentUser: User;
  onManageNotes?: () => void;
  refreshTrigger?: number;
}

export const VisibleNoteBanner: React.FC<Props> = ({
  currentUser,
  onManageNotes,
  refreshTrigger,
}) => {
  const [notes, setNotes] = useState<VisibleNote[]>([]);
  const [dismissedIds, setDismissedIds] = useState<number[]>(() => {
    try {
      const stored = sessionStorage.getItem('mej_dismissed_visible_notes');
      return stored ? JSON.parse(stored) : [];
    } catch {
      return [];
    }
  });

  const loadActiveNotes = async () => {
    try {
      const res = await api.getActiveVisibleNotes();
      setNotes(res.notes || []);
    } catch (err) {
      console.error('Failed to load active visible notes', err);
    }
  };

  useEffect(() => {
    loadActiveNotes();
  }, [refreshTrigger]);

  const handleDismiss = (id: number) => {
    const updated = [...dismissedIds, id];
    setDismissedIds(updated);
    try {
      sessionStorage.setItem('mej_dismissed_visible_notes', JSON.stringify(updated));
    } catch {}
  };

  const visibleNotes = notes.filter((n) => !dismissedIds.includes(n.id));

  if (visibleNotes.length === 0) {
    return null;
  }

  return (
    <div className="space-y-3 mb-6">
      {visibleNotes.map((note) => {
        const isUrgent = note.priority === 'urgent';
        const isWarning = note.priority === 'warning';

        const containerClasses = isUrgent
          ? 'bg-gradient-to-r from-rose-900 via-rose-950 to-slate-900 border-rose-600 text-white shadow-lg shadow-rose-950/30'
          : isWarning
          ? 'bg-gradient-to-r from-amber-900/90 via-slate-900 to-amber-950/80 border-amber-500/80 text-white shadow-lg shadow-amber-950/30'
          : 'bg-gradient-to-r from-indigo-900/90 via-slate-900 to-indigo-950/80 border-indigo-500/70 text-white shadow-lg shadow-indigo-950/30';

        const badgeClasses = isUrgent
          ? 'bg-rose-500/30 text-rose-200 border-rose-400/40'
          : isWarning
          ? 'bg-amber-500/30 text-amber-200 border-amber-400/40'
          : 'bg-indigo-500/30 text-indigo-200 border-indigo-400/40';

        const iconComponent = isUrgent ? (
          <AlertOctagon className="w-5 h-5 text-rose-300 animate-pulse shrink-0 mt-0.5" />
        ) : isWarning ? (
          <AlertTriangle className="w-5 h-5 text-amber-300 shrink-0 mt-0.5" />
        ) : (
          <Megaphone className="w-5 h-5 text-indigo-300 shrink-0 mt-0.5" />
        );

        const badgeLabel = isUrgent
          ? 'URGENT NOTICE'
          : isWarning
          ? 'IMPORTANT NOTICE'
          : 'ANNOUNCEMENT';

        return (
          <div
            key={note.id}
            className={`rounded-2xl p-4 sm:p-5 border transition-all ${containerClasses}`}
          >
            <div className="flex items-start justify-between gap-3">
              <div className="flex items-start gap-3.5 flex-1 min-w-0">
                <div className="p-2 rounded-xl bg-white/10 backdrop-blur-xs shrink-0">
                  {iconComponent}
                </div>

                <div className="space-y-1.5 flex-1 min-w-0">
                  <div className="flex items-center gap-2 flex-wrap">
                    <span
                      className={`px-2 py-0.5 rounded-full text-[10px] font-bold uppercase tracking-wider border ${badgeClasses}`}
                    >
                      {badgeLabel}
                    </span>
                    <h3 className="font-bold text-sm sm:text-base text-white tracking-tight">
                      {note.title}
                    </h3>
                  </div>

                  <p className="text-xs text-slate-200 leading-relaxed whitespace-pre-line font-medium">
                    {note.content}
                  </p>

                  <div className="flex items-center gap-3 text-[11px] text-slate-300 pt-0.5">
                    {note.author_name && (
                      <span>
                        Posted by <strong>{note.author_name}</strong>
                      </span>
                    )}
                    <span>•</span>
                    <span>{new Date(note.created_at).toLocaleDateString(undefined, {
                      month: 'short',
                      day: 'numeric',
                      hour: '2-digit',
                      minute: '2-digit',
                    })}</span>
                  </div>
                </div>
              </div>

              <div className="flex items-center gap-1.5 shrink-0">
                {currentUser.role === 'admin' && onManageNotes && (
                  <button
                    onClick={onManageNotes}
                    className="p-1.5 rounded-lg text-slate-300 hover:text-white hover:bg-white/10 transition cursor-pointer"
                    title="Manage visible notes"
                  >
                    <Settings className="w-4 h-4" />
                  </button>
                )}
                <button
                  onClick={() => handleDismiss(note.id)}
                  className="p-1.5 rounded-lg text-slate-400 hover:text-white hover:bg-white/10 transition cursor-pointer"
                  title="Dismiss note for this session"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            </div>
          </div>
        );
      })}
    </div>
  );
};
