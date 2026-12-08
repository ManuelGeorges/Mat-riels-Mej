import React, { useState, useEffect } from 'react';
import { User, Order, Warning, BlacklistStatus } from '../types';
import { api } from '../lib/api';
import { OrderStatusBadge } from './OrderStatusBadge';
import { VisibleNoteBanner } from './VisibleNoteBanner';
import {
  PlusCircle,
  CheckCircle2,
  RotateCcw,
  AlertTriangle,
  Package,
  Calendar,
  ArrowRight,
  ShieldAlert,
} from 'lucide-react';

interface Props {
  currentUser: User;
  onOpenCreateOrder: () => void;
  onSelectOrder: (orderId: number) => void;
  onViewAllOrders: () => void;
  onViewReturns: () => void;
  refreshTrigger?: number;
}

export const ChefDashboard: React.FC<Props> = ({
  currentUser,
  onOpenCreateOrder,
  onSelectOrder,
  onViewAllOrders,
  onViewReturns,
  refreshTrigger,
}) => {
  const [orders, setOrders] = useState<Order[]>([]);
  const [warnings, setWarnings] = useState<Warning[]>([]);
  const [blacklist, setBlacklist] = useState<BlacklistStatus | null>(null);
  const [outstandingReturns, setOutstandingReturns] = useState<any[]>([]);
  const [ordersFrozen, setOrdersFrozen] = useState(false);
  const [freezeReason, setFreezeReason] = useState('');

  const loadData = () => {
    const windowY = window.scrollY || document.documentElement.scrollTop || 0;
    const mainEl = document.querySelector('main');
    const mainTop = mainEl ? mainEl.scrollTop : 0;

    Promise.all([
      api.getOrders(),
      api.getWarnings(currentUser.id),
      api.getBlacklists(),
      api.getOutstandingReturns(),
      api.getSystemSettings().catch(() => ({ orders_frozen: false, orders_freeze_reason: '' })),
    ])
      .then(([ordersRes, warnRes, blRes, outRes, settingsRes]) => {
        setOrders(ordersRes.orders);
        setWarnings(warnRes.warnings);
        const bl = blRes.blacklists.find((b) => b.chef_id === currentUser.id);
        if (bl) setBlacklist(bl);
        const myReturns = outRes.returns.filter((r) => r.chef_id === currentUser.id);
        setOutstandingReturns(myReturns);
        setOrdersFrozen(Boolean(settingsRes.orders_frozen));
        setFreezeReason(settingsRes.orders_freeze_reason || '');
        requestAnimationFrame(() => {
          if (mainEl && mainTop > 0) mainEl.scrollTop = mainTop;
          if (windowY > 0) window.scrollTo({ top: windowY, behavior: 'instant' as any });
        });
      })
      .catch(console.error);
  };

  useEffect(() => {
    loadData();
  }, [currentUser.id, refreshTrigger]);

  const activeWarningsCount = warnings.filter((w) => w.status === 'active').length;
  const isBlacklisted = blacklist?.is_blacklisted || activeWarningsCount >= 3;
  const canCreateOrder = !isBlacklisted && !ordersFrozen;

  // Filter ready orders
  const readyOrders = orders.filter((o) => o.status === 'ready_for_collection');
  const recentOrders = orders.slice(0, 5);

  return (
    <div className="space-y-6">
      {/* Live Announcement Banner from Administration */}
      <VisibleNoteBanner currentUser={currentUser} />

      {/* Orders Frozen Notice Banner */}
      {ordersFrozen && (
        <div className="bg-rose-50 border border-rose-300 rounded-2xl p-4 text-xs text-rose-950 flex items-start gap-3 shadow-xs">
          <ShieldAlert className="w-5 h-5 text-rose-600 shrink-0 mt-0.5" />
          <div className="space-y-1">
            <div className="flex items-center gap-2">
              <span className="font-bold text-rose-900">New Order Submissions Paused by Administration</span>
              <span className="px-2 py-0.5 rounded text-[10px] font-bold bg-rose-200 text-rose-900 uppercase">
                Notice
              </span>
            </div>
            <p className="text-slate-700">
              {freezeReason || 'New order submissions are currently paused by the Materials Administration.'}
            </p>
            <p className="text-[11px] font-semibold text-rose-800">
              ✓ All your already submitted orders remain completely active for depot pickup and return processing.
            </p>
          </div>
        </div>
      )}

      {/* Welcome & Team Banner - MEJ Logo Theme */}
      <div className="bg-gradient-to-r from-slate-900 via-rose-950 to-slate-900 rounded-2xl p-6 text-white shadow-xl border border-rose-900/40 relative overflow-hidden">
        <div className="relative z-10 flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div>
            <div className="flex items-center gap-2 flex-wrap">
              <span className="px-2.5 py-0.5 rounded-full text-[10px] font-bold bg-rose-500/20 text-rose-300 border border-rose-500/30">
                Chef Portal
              </span>
              <span className="text-xs text-slate-300 font-medium">Legion: {currentUser.team_name || 'MEJ Legion'}</span>
            </div>
            <h1 className="text-2xl font-bold mt-1 text-white">
              Bonjour, Chef {currentUser.full_name}
            </h1>
            <p className="text-xs text-slate-300 mt-1 max-w-xl">
              Manage your Legion equipment requests, verify ready pickup orders, and keep track of borrowed items.
            </p>
          </div>

          <div>
            <button
              onClick={onOpenCreateOrder}
              disabled={!canCreateOrder}
              className={`w-full sm:w-auto px-6 py-3 rounded-xl font-bold text-xs shadow-lg transition flex items-center justify-center gap-2 ${
                !canCreateOrder
                  ? 'bg-slate-700 text-slate-400 cursor-not-allowed'
                  : 'bg-rose-600 hover:bg-rose-500 text-white shadow-rose-600/40 hover:scale-[1.02] cursor-pointer'
              }`}
            >
              <PlusCircle className="w-5 h-5" />
              <span>{ordersFrozen ? 'Orders Currently Paused' : 'Create Materials Order'}</span>
            </button>
          </div>
        </div>
      </div>


      {/* Blacklist Warning Card (if applicable) */}
      {isBlacklisted && (
        <div className="p-4 bg-rose-50 rounded-2xl border border-rose-300 flex items-start gap-3 shadow-xs">
          <ShieldAlert className="w-6 h-6 text-rose-600 shrink-0 mt-0.5" />
          <div className="flex-1">
            <h3 className="text-sm font-bold text-rose-950">Account Restricted: Blacklisted</h3>
            <p className="text-xs text-rose-900 mt-0.5">
              Your account is currently restricted from creating new equipment orders by the Materials Administration.
            </p>
            <p className="text-[11px] text-rose-800 mt-1">
              You can still access previous order history, returns, and dispute individual warnings.
            </p>
          </div>
        </div>
      )}

      {/* Prominent Ready for Collection Banner (if any) */}
      {readyOrders.length > 0 && (
        <div className="p-5 bg-emerald-50 rounded-2xl border-2 border-emerald-400 shadow-md">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="flex items-center gap-3">
              <div className="p-2.5 bg-emerald-600 text-white rounded-xl shadow-xs">
                <CheckCircle2 className="w-6 h-6" />
              </div>
              <div>
                <h3 className="text-sm font-bold text-emerald-950">
                  {readyOrders.length} Order{readyOrders.length > 1 ? 's' : ''} Ready for Collection! 📦
                </h3>
                <p className="text-xs text-emerald-800 mt-0.5">
                  The materials team has confirmed and prepared your requested materials at the storage depot.
                </p>
              </div>
            </div>

            <div className="flex items-center gap-2 flex-wrap">
              {readyOrders.map((ro, rIdx) => (
                <button
                  key={ro.id}
                  onClick={() => onSelectOrder(ro.id)}
                  className="px-3 py-1.5 rounded-lg text-xs font-bold bg-emerald-600 hover:bg-emerald-700 text-white shadow-xs transition"
                >
                  View Ready Order {readyOrders.length > 1 ? `#${rIdx + 1}` : ''} →
                </button>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* Quick Metrics Bar */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
        <div className="p-4 bg-white rounded-2xl border border-slate-200 shadow-xs">
          <span className="text-[11px] font-bold uppercase text-slate-500 block">Total Orders</span>
          <span className="text-2xl font-bold text-slate-900 mt-1 block">{orders.length}</span>
          <span className="text-[11px] text-slate-500">All requested</span>
        </div>

        <div className="p-4 bg-white rounded-2xl border border-slate-200 shadow-xs">
          <span className="text-[11px] font-bold uppercase text-slate-500 block">Ready Pickup</span>
          <span className="text-2xl font-bold text-emerald-700 mt-1 block">{readyOrders.length}</span>
          <span className="text-[11px] text-emerald-600">Awaiting collection</span>
        </div>

        <div className="p-4 bg-white rounded-2xl border border-slate-200 shadow-xs cursor-pointer hover:border-rose-300 transition" onClick={onViewReturns}>
          <span className="text-[11px] font-bold uppercase text-slate-500 block">Borrowed Items</span>
          <span className="text-2xl font-bold text-rose-700 mt-1 block">{outstandingReturns.length}</span>
          <span className="text-[11px] text-rose-600">Items to return</span>
        </div>

        <div className="p-4 bg-white rounded-2xl border border-slate-200 shadow-xs">
          <span className="text-[11px] font-bold uppercase text-slate-500 block">Active Warnings</span>
          <div className="flex items-center gap-1.5 mt-1">
            <span className={`text-2xl font-bold ${activeWarningsCount > 0 ? 'text-amber-700' : 'text-slate-900'}`}>
              {activeWarningsCount}
            </span>
            <span className="text-xs text-slate-400">/ 3 max</span>
          </div>
          <span className="text-[11px] text-slate-500">
            {activeWarningsCount === 0 ? 'Clean record' : `${3 - activeWarningsCount} left before blacklist`}
          </span>
        </div>
      </div>



      {/* Section: Recent Orders & Status Tracking */}
      <div className="bg-white rounded-2xl p-5 border border-slate-200 shadow-xs space-y-4">
        <div className="flex items-center justify-between">
          <h2 className="text-xs font-bold uppercase tracking-wider text-slate-800">
            Recent Orders ({orders.length})
          </h2>
          <button
            onClick={onViewAllOrders}
            className="text-xs text-rose-600 hover:text-rose-800 font-semibold flex items-center gap-1 cursor-pointer"
          >
            <span>View All</span>
            <ArrowRight className="w-3.5 h-3.5" />
          </button>
        </div>

        {recentOrders.length === 0 ? (
          <div className="py-8 text-center text-xs text-slate-500">
            You haven't submitted any material orders yet. Click "Create Materials Order" above to get started.
          </div>
        ) : (
          <div className="divide-y divide-slate-100">
            {recentOrders.map((ord) => (
              <div
                key={ord.id}
                onClick={() => onSelectOrder(ord.id)}
                className="py-3 flex items-center justify-between gap-4 hover:bg-slate-50 px-2 rounded-xl cursor-pointer transition"
              >
                <div className="flex-1 min-w-0">
                  <div className="flex items-center gap-2">
                    <span className="font-semibold text-xs text-slate-900">{new Date(ord.created_at).toLocaleDateString()}</span>
                    <OrderStatusBadge status={ord.status} size="sm" />
                  </div>
                  <p className="text-xs font-semibold text-slate-800 mt-0.5 truncate">
                    {ord.items && ord.items.length > 0
                      ? ord.items.map((i) => `${i.approved_qty || i.requested_qty}x ${i.material_name}`).join(', ')
                      : ord.chef_notes || 'Materials Order'}
                  </p>
                  {ord.chef_notes && (
                    <p className="text-[11px] text-blue-700 italic truncate mt-0.5">
                      Note: {ord.chef_notes}
                    </p>
                  )}
                  <div className="text-[11px] text-slate-500 mt-0.5 flex items-center gap-3">
                    <span>Pickup day: {ord.collection_date} (no time needed)</span>
                    <span>• {ord.items?.length || 0} items</span>
                    <span>• Return at any time</span>
                  </div>
                </div>

                <div className="flex items-center gap-2 shrink-0">
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      onSelectOrder(ord.id);
                    }}
                    className="px-2.5 py-1 text-[11px] font-semibold text-blue-700 bg-blue-50 hover:bg-blue-100 border border-blue-200 rounded-lg transition"
                    title={ord.chef_notes ? 'View or edit order note' : 'Add special instructions/note'}
                  >
                    {ord.chef_notes ? 'Edit Note' : '+ Add Note'}
                  </button>
                  <div className="text-slate-400">
                    <ArrowRight className="w-4 h-4" />
                  </div>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
};
