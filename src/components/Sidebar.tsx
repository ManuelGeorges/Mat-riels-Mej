import React from 'react';
import { UserRole } from '../types';
import {
  LayoutDashboard,
  Users,
  Package,
  CalendarClock,
  AlertTriangle,
  ClipboardList,
  FileBarChart2,
  History,
  CheckCircle,
  Truck,
  PlusCircle,
  RotateCcw,
  Sparkles,
  ShieldCheck,
  ShieldAlert,
  FileSpreadsheet,
  X,
} from 'lucide-react';

export type NavView =
  | 'dashboard'
  | 'create_order'
  | 'orders'
  | 'ready_orders'
  | 'collections_returns'
  | 'material_suggestions'
  | 'warnings_blacklist'
  | 'my_returns'
  | 'reports'
  | 'audit'
  | 'users_teams'
  | 'spreadsheet_db'
  | 'acceptance_tests';

interface Props {
  currentRole: UserRole;
  activeView: NavView;
  onSelectView: (view: NavView) => void;
  mobileOpen: boolean;
  onCloseMobile: () => void;
  isBlacklisted?: boolean;
}

export const Sidebar: React.FC<Props> = ({
  currentRole,
  activeView,
  onSelectView,
  mobileOpen,
  onCloseMobile,
  isBlacklisted = false,
}) => {
  const getNavItems = () => {
    if (currentRole === 'admin') {
      return [
        { id: 'dashboard', label: 'Executive Dashboard', icon: <LayoutDashboard className="w-4 h-4" /> },
        { id: 'orders', label: 'Orders Management', icon: <ClipboardList className="w-4 h-4" /> },
        { id: 'material_suggestions', label: 'Material Suggestions', icon: <Sparkles className="w-4 h-4 text-amber-400" /> },
        { id: 'collections_returns', label: 'Collections & Returns', icon: <Truck className="w-4 h-4" /> },
        { id: 'warnings_blacklist', label: 'Warnings & Blacklist', icon: <AlertTriangle className="w-4 h-4" /> },
        { id: 'users_teams', label: 'Users & MEJ Legions', icon: <Users className="w-4 h-4" /> },
        { id: 'reports', label: 'Reports & Exports', icon: <FileBarChart2 className="w-4 h-4" /> },
        { id: 'spreadsheet_db', label: 'Excel & Sheets DB', icon: <FileSpreadsheet className="w-4 h-4 text-emerald-400" /> },
        { id: 'audit', label: 'Audit Log', icon: <History className="w-4 h-4" /> },
      ];
    }

    if (currentRole === 'materials_responsable') {
      return [
        { id: 'dashboard', label: 'Operations Dashboard', icon: <LayoutDashboard className="w-4 h-4" /> },
        { id: 'orders', label: 'Incoming Orders', icon: <ClipboardList className="w-4 h-4" /> },
        { id: 'material_suggestions', label: 'Material Suggestions', icon: <Sparkles className="w-4 h-4 text-amber-400" /> },
        { id: 'ready_orders', label: 'Ready for Collection', icon: <CheckCircle className="w-4 h-4" /> },
        { id: 'collections_returns', label: 'Check-out & Check-in', icon: <Truck className="w-4 h-4" /> },
        { id: 'warnings_blacklist', label: 'Warnings & Blacklist', icon: <AlertTriangle className="w-4 h-4" /> },
        { id: 'reports', label: 'Reports & Exports', icon: <FileBarChart2 className="w-4 h-4" /> },
        { id: 'spreadsheet_db', label: 'Excel & Sheets DB', icon: <FileSpreadsheet className="w-4 h-4 text-emerald-400" /> },
      ];
    }

    // Chef
    return [
      { id: 'dashboard', label: 'Chef Dashboard', icon: <LayoutDashboard className="w-4 h-4" /> },
      {
        id: 'create_order',
        label: isBlacklisted ? 'New Order (Blocked)' : 'New Order',
        icon: isBlacklisted ? (
          <ShieldAlert className="w-4 h-4 text-rose-500 font-bold" />
        ) : (
          <PlusCircle className="w-4 h-4 text-rose-400 font-bold" />
        ),
        disabled: isBlacklisted,
      },
      { id: 'orders', label: 'My Orders', icon: <ClipboardList className="w-4 h-4" /> },
      { id: 'ready_orders', label: 'Ready for Pickup', icon: <CheckCircle className="w-4 h-4" /> },
      { id: 'my_returns', label: 'Borrowed Materials', icon: <RotateCcw className="w-4 h-4" /> },
      { id: 'warnings_blacklist', label: 'Warnings & Account', icon: <AlertTriangle className="w-4 h-4" /> },
    ];
  };

  const navItems = getNavItems();

  const content = (
    <div className="flex flex-col h-full bg-slate-900 border-r border-slate-800 text-slate-300">
      {/* Role tag */}
      <div className="px-4 py-3.5 border-b border-slate-800 bg-slate-950/40">
        <div className="text-[10px] uppercase font-bold tracking-wider text-slate-400">Current Role Mode</div>
        <div className="flex items-center gap-1.5 mt-0.5 font-medium text-xs text-white">
          <span className="w-2 h-2 rounded-full bg-rose-500" />
          {currentRole === 'admin'
            ? 'Administrator'
            : currentRole === 'materials_responsable'
            ? 'Materials Responsable'
            : 'Chef de Branche'}
        </div>
      </div>

      {/* Nav links */}
      <nav className="flex-1 px-3 py-4 space-y-1 overflow-y-auto">
        {navItems.map((item: any) => {
          const isActive = activeView === item.id;
          const isDisabled = Boolean(item.disabled);
          return (
            <button
              key={item.id}
              disabled={isDisabled}
              onClick={() => {
                if (isDisabled) return;
                onSelectView(item.id as NavView);
                onCloseMobile();
              }}
              className={`w-full flex items-center gap-3 px-3 py-2.5 rounded-xl text-xs font-medium transition ${
                isDisabled
                  ? 'opacity-40 cursor-not-allowed bg-slate-950/40 text-slate-500 border border-slate-800/80'
                  : isActive
                  ? 'bg-rose-600 text-white shadow-md shadow-rose-900/40 cursor-pointer'
                  : 'text-slate-300 hover:text-white hover:bg-slate-800/80 cursor-pointer'
              }`}
              title={isDisabled ? 'Action blocked: Your account is blacklisted' : item.label}
            >
              {item.icon}
              <span className="truncate">{item.label}</span>
            </button>
          );
        })}
      </nav>

      {/* MEJ motto / slogan footer */}
      <div className="p-3.5 border-t border-slate-800/80 text-[11px] text-slate-400 bg-slate-950/40 text-center space-y-1">
        <div className="font-bold text-amber-300 text-xs font-arabic tracking-wide">
          #لو_عايز_عده_كلم_ولاد_الحتة
        </div>
        <p className="font-medium text-slate-300 text-[10px]">MEJ Materials System</p>
        <p className="text-[10px] text-slate-500">Prier • Vivre • Servir</p>
      </div>
    </div>
  );

  return (
    <>
      {/* Desktop permanent sidebar */}
      <aside className="hidden md:block w-64 shrink-0 h-[calc(100vh-4rem)] sticky top-16">
        {content}
      </aside>

      {/* Mobile drawer */}
      {mobileOpen && (
        <div className="fixed inset-0 z-50 md:hidden flex">
          <div
            className="fixed inset-0 bg-slate-950/80 backdrop-blur-xs transition-opacity"
            onClick={onCloseMobile}
          />
          <div className="relative flex-1 flex flex-col max-w-xs w-full bg-slate-900 shadow-2xl">
            <div className="absolute top-2 right-2">
              <button
                onClick={onCloseMobile}
                className="p-2 rounded-lg text-slate-400 hover:text-white hover:bg-slate-800"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            {content}
          </div>
        </div>
      )}
    </>
  );
};
