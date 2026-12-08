import React, { useState, useEffect } from 'react';
import { User, Notification } from '../types';
import { api } from '../lib/api';
import { googleLogout } from '../lib/googleAuth';
import {
  Bell,
  Clock,
  LogOut,
  Menu,
  Shield,
  Package,
  User as UserIcon,
} from 'lucide-react';

interface Props {
  currentUser: User | null;
  onUserChanged: (user: User | null) => void;
  onOpenMobileMenu: () => void;
  onOpenLoginModal: () => void;
  onOpenAcceptanceTests: () => void;
}

export const Navbar: React.FC<Props> = ({
  currentUser,
  onUserChanged,
  onOpenMobileMenu,
  onOpenLoginModal,
  onOpenAcceptanceTests,
}) => {
  const [notifications, setNotifications] = useState<Notification[]>([]);
  const [showNotifMenu, setShowNotifMenu] = useState(false);
  const [cairoTime, setCairoTime] = useState('');

  // Cairo clock ticker
  useEffect(() => {
    const updateTime = () => {
      try {
        const str = new Intl.DateTimeFormat('en-GB', {
          timeZone: 'Africa/Cairo',
          weekday: 'short',
          day: '2-digit',
          month: 'short',
          hour: '2-digit',
          minute: '2-digit',
          second: '2-digit',
          hour12: false,
        }).format(new Date());
        setCairoTime(`${str} (Cairo)`);
      } catch {
        setCairoTime(new Date().toLocaleTimeString());
      }
    };
    updateTime();
    const interval = setInterval(updateTime, 1000);
    return () => clearInterval(interval);
  }, []);

  // Fetch notifications
  const loadNotifications = () => {
    if (currentUser) {
      api.getNotifications().then((res) => setNotifications(res.notifications)).catch(console.error);
    }
  };

  useEffect(() => {
    loadNotifications();
    const timer = setInterval(loadNotifications, 15000);
    return () => clearInterval(timer);
  }, [currentUser]);

  const unreadCount = notifications.filter((n) => !n.is_read).length;

  const handleMarkAllRead = async () => {
    try {
      await api.markAllNotificationsRead();
      setNotifications((prev) => prev.map((n) => ({ ...n, is_read: 1 })));
    } catch (err) {
      console.error(err);
    }
  };

  const handleMarkOneRead = async (id: number) => {
    try {
      await api.markNotificationRead(id);
      setNotifications((prev) => prev.map((n) => (n.id === id ? { ...n, is_read: 1 } : n)));
    } catch (err) {
      console.error(err);
    }
  };

  const getRoleLabel = (role: string) => {
    switch (role) {
      case 'admin':
        return 'Admin';
      case 'materials_responsable':
        return 'Materials Responsable';
      case 'chef':
        return 'Chef';
      default:
        return role;
    }
  };

  return (
    <header className="sticky top-0 z-40 bg-slate-900 border-b border-slate-800 text-white shadow-md w-full max-w-full overflow-x-clip">
      <div className="max-w-7xl mx-auto px-2 sm:px-6 lg:px-8">
        <div className="flex items-center justify-between h-14 sm:h-16 gap-1.5 sm:gap-2">
          {/* Brand & Mobile Hamburger */}
          <div className="flex items-center gap-1 sm:gap-2 min-w-0">
            <button
              onClick={onOpenMobileMenu}
              className="md:hidden p-1.5 rounded-lg text-slate-300 hover:text-white hover:bg-slate-800 focus:outline-none shrink-0"
              aria-label="Toggle menu"
            >
              <Menu className="w-5 h-5" />
            </button>

            <div className="flex items-center gap-1.5 sm:gap-2.5 min-w-0">
              <div className="w-8 h-8 sm:w-10 sm:h-10 rounded-xl bg-white flex items-center justify-center shadow-md p-1 shrink-0 border border-slate-700/50">
                <img src="/mej-logo.png" alt="MEJ Logo" className="w-full h-full object-contain" />
              </div>
              <div className="min-w-0">
                <div className="flex items-center gap-1.5">
                  <span className="font-bold text-xs sm:text-base tracking-tight text-white truncate">
                    MEJ Materials
                  </span>
                </div>
                <p className="text-[10px] sm:text-xs text-slate-400 hidden sm:block truncate">
                  Mouvement Eucharistique des Jeunes
                </p>
              </div>
            </div>
          </div>

          {/* Right Header items */}
          <div className="flex items-center gap-1 sm:gap-2.5 shrink-0">
            {/* Server Cairo Clock - Desktop only */}
            <div className="hidden lg:flex items-center gap-1.5 px-3 py-1 rounded-lg bg-slate-800/80 border border-slate-700/60 text-xs text-slate-300">
              <Clock className="w-3.5 h-3.5 text-amber-400" />
              <span className="font-mono text-[11px]">{cairoTime}</span>
            </div>

            {/* Authenticated User Status & Secure Sign Out */}
            {currentUser ? (
              <div className="flex items-center gap-1.5 sm:gap-2">
                <div className="flex items-center gap-1.5 px-2 sm:px-2.5 py-1 sm:py-1.5 rounded-lg bg-slate-800/80 border border-slate-700/60 text-xs">
                  <div className="w-2 h-2 rounded-full bg-emerald-400 shrink-0" />
                  <div className="min-w-0 max-w-[85px] sm:max-w-[130px]">
                    <span className="font-semibold text-white text-[11px] sm:text-xs truncate block">
                      {currentUser.full_name}
                    </span>
                    <span className="text-[10px] text-amber-300 font-medium block truncate">
                      {getRoleLabel(currentUser.role)} {currentUser.team_name ? `• Legion: ${currentUser.team_name}` : ''}
                    </span>
                  </div>
                </div>

                <button
                  onClick={() => {
                    api.logout();
                    googleLogout().catch(() => {});
                    onUserChanged(null);
                  }}
                  className="p-1.5 sm:px-2.5 sm:py-1.5 rounded-lg text-slate-300 hover:text-rose-300 hover:bg-slate-800 border border-slate-700/60 transition flex items-center gap-1.5 shrink-0"
                  title="Sign out securely"
                  aria-label="Sign out"
                >
                  <LogOut className="w-3.5 h-3.5 sm:w-4 sm:h-4 text-rose-400" />
                  <span className="hidden md:inline text-xs font-semibold text-slate-300">Sign out</span>
                </button>
              </div>
            ) : (
              <button
                onClick={onOpenLoginModal}
                className="px-3 py-1.5 rounded-lg bg-rose-600 hover:bg-rose-700 text-white font-bold text-xs shadow-md transition cursor-pointer"
              >
                Sign In
              </button>
            )}

            {/* Notification Bell - Always immediately visible on mobile */}
            <div className="relative">
              <button
                onClick={() => setShowNotifMenu(!showNotifMenu)}
                className="relative p-1.5 sm:p-2 rounded-lg text-slate-300 hover:text-white hover:bg-slate-800 transition shrink-0"
                aria-label="Notifications"
              >
                <Bell className="w-4.5 h-4.5 sm:w-5 sm:h-5" />
                {unreadCount > 0 && (
                  <span className="absolute top-0.5 right-0.5 sm:top-1 sm:right-1 flex h-4 w-4 items-center justify-center rounded-full bg-rose-600 text-[10px] font-bold text-white shadow-xs">
                    {unreadCount > 9 ? '9+' : unreadCount}
                  </span>
                )}
              </button>

              {showNotifMenu && (
                <div className="absolute right-0 mt-2 w-[calc(100vw-1.25rem)] max-w-sm sm:w-96 rounded-xl bg-slate-900 border border-slate-700 shadow-2xl py-2 z-50 text-slate-200">
                  <div className="px-4 py-2 border-b border-slate-800 flex items-center justify-between">
                    <div className="flex items-center gap-2">
                      <span className="font-semibold text-sm text-white">Notifications</span>
                      {unreadCount > 0 && (
                        <span className="px-2 py-0.5 text-xs font-semibold bg-rose-900/60 text-rose-300 border border-rose-700/40 rounded-full">
                          {unreadCount} unread
                        </span>
                      )}
                    </div>
                    {unreadCount > 0 && (
                      <button
                        onClick={handleMarkAllRead}
                        className="text-xs text-indigo-400 hover:text-indigo-300 transition"
                      >
                        Mark all as read
                      </button>
                    )}
                  </div>

                  <div className="max-h-80 overflow-y-auto divide-y divide-slate-800/60">
                    {notifications.length === 0 ? (
                      <div className="p-6 text-center text-xs text-slate-400">
                        No notifications at this time.
                      </div>
                    ) : (
                      notifications.map((n) => (
                        <div
                          key={n.id}
                          onClick={() => handleMarkOneRead(n.id)}
                          className={`p-3 text-xs hover:bg-slate-800/80 transition cursor-pointer flex gap-3 items-start ${
                            !n.is_read ? 'bg-indigo-950/20' : 'opacity-70'
                          }`}
                        >
                          <div
                            className={`w-2 h-2 rounded-full mt-1.5 shrink-0 ${
                              !n.is_read ? 'bg-indigo-400' : 'bg-transparent'
                            }`}
                          />
                          <div className="flex-1">
                            <div className="font-medium text-white text-xs">{n.title}</div>
                            <p className="text-slate-300 text-[11px] mt-0.5 line-clamp-2">
                              {n.message}
                            </p>
                            <span className="text-[10px] text-slate-500 mt-1 block">
                              {new Date(n.created_at).toLocaleString()}
                            </span>
                          </div>
                        </div>
                      ))
                    )}
                  </div>
                </div>
              )}
            </div>
          </div>
        </div>
      </div>
    </header>
  );
};
