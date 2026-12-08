import React, { useState, useEffect } from 'react';
import { User, Order, DashboardStats } from '../types';
import { api } from '../lib/api';
import { OrderStatusBadge } from './OrderStatusBadge';
import {
  ClipboardList,
  PackageCheck,
  CheckCircle,
  Truck,
  RotateCcw,
  AlertTriangle,
  Printer,
  CheckCircle2,
  Sparkles,
} from 'lucide-react';
import { DailyOrdersPrintModal } from './DailyOrdersPrintModal';
import { VisibleNoteBanner } from './VisibleNoteBanner';

interface Props {
  currentUser: User;
  onSelectOrder: (orderId: number) => void;
  onNavigate: (view: any) => void;
  refreshTrigger?: number;
}

export const ResponsableDashboard: React.FC<Props> = ({
  currentUser,
  onSelectOrder,
  onNavigate,
  refreshTrigger,
}) => {
  const [stats, setStats] = useState<DashboardStats | null>(null);
  const [orders, setOrders] = useState<Order[]>([]);
  const [dailyPrintOpen, setDailyPrintOpen] = useState(false);
  const [actionLoadingId, setActionLoadingId] = useState<number | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);

  const loadData = async () => {
    const windowY = window.scrollY || document.documentElement.scrollTop || 0;
    const mainEl = document.querySelector('main');
    const mainTop = mainEl ? mainEl.scrollTop : 0;

    try {
      const [statsRes, ordersRes] = await Promise.all([
        api.getDashboardStats(),
        api.getOrders(),
      ]);
      setStats(statsRes.stats);
      setOrders(ordersRes.orders);
      requestAnimationFrame(() => {
        if (mainEl && mainTop > 0) mainEl.scrollTop = mainTop;
        if (windowY > 0) window.scrollTo({ top: windowY, behavior: 'instant' as any });
      });
    } catch (err) {
      console.error(err);
    }
  };

  useEffect(() => {
    loadData();
  }, [refreshTrigger]);

  // Quick 1: Confirm order (same as ready in model)
  const handleQuickConfirm = async (orderId: number, e: React.MouseEvent) => {
    e.stopPropagation();
    setActionLoadingId(orderId);
    setActionError(null);
    try {
      await api.updateOrder(orderId, { status: 'ready_for_collection' });
      loadData();
    } catch (err: any) {
      setActionError(err.message || 'Failed to confirm order');
    } finally {
      setActionLoadingId(null);
    }
  };

  // Quick 2: Mark order Picked Up (same as collected in model)
  const handleQuickPickup = async (orderId: number, e: React.MouseEvent) => {
    e.stopPropagation();
    setActionLoadingId(orderId);
    setActionError(null);
    try {
      await api.checkoutOrder(orderId);
      loadData();
    } catch (err: any) {
      setActionError(err.message || 'Failed to mark picked up');
    } finally {
      setActionLoadingId(null);
    }
  };

  // Quick 3: Mark order fully returned with 1 click
  const handleQuickReturnAll = async (orderId: number, e: React.MouseEvent) => {
    e.stopPropagation();
    setActionLoadingId(orderId);
    setActionError(null);
    try {
      await api.quickReturn(orderId, 'all_good');
      loadData();
    } catch (err: any) {
      setActionError(err.message || 'Failed to return items');
    } finally {
      setActionLoadingId(null);
    }
  };

  const incomingOrders = orders.filter(
    (o) => o.status === 'submitted' || o.status === 'under_review' || o.status === 'preparing'
  );
  const confirmedOrders = orders.filter((o) => o.status === 'ready_for_collection');
  const notReturnedOrders = orders.filter(
    (o) => o.status === 'collected' || o.status === 'partially_returned'
  );

  return (
    <div className="space-y-6">
      {/* Live Announcement Banner */}
      <VisibleNoteBanner currentUser={currentUser} />

      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <div className="flex items-center gap-2 flex-wrap">
            <h1 className="text-xl font-bold text-slate-900">Opérations Salle Matériel</h1>
          </div>
          <p className="text-xs text-slate-500">
            Lieu: <strong>{currentUser.assigned_locations || 'Salle Matériel Centrale & Locaux Paroissiaux'}</strong>
          </p>
        </div>

        <div className="flex items-center gap-2 flex-wrap">
          <button
            onClick={() => setDailyPrintOpen(true)}
            className="px-3.5 py-2 bg-slate-900 hover:bg-slate-800 text-white rounded-xl text-xs font-bold transition flex items-center gap-1.5 shadow-xs cursor-pointer"
            title="Print all material orders and packing checklist for any chosen date"
          >
            <Printer className="w-3.5 h-3.5 text-indigo-300" />
            <span>Print Day's Orders</span>
          </button>

          <button
            onClick={() => onNavigate('collections_returns')}
            className="px-3.5 py-2 bg-indigo-600 hover:bg-indigo-700 text-white rounded-xl text-xs font-bold transition flex items-center gap-1.5 shadow-xs cursor-pointer"
          >
            <Truck className="w-3.5 h-3.5" />
            <span>Check-out & Returns</span>
          </button>
        </div>
      </div>

      {/* 3 Main Operational KPI Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
        <div
          onClick={() => onNavigate('orders')}
          className="p-4 bg-white rounded-2xl border border-slate-200 shadow-xs hover:border-indigo-400 cursor-pointer transition"
        >
          <div className="flex items-center justify-between text-slate-500 text-xs">
            <span className="font-bold uppercase tracking-wider text-[10px]">New Incoming Orders</span>
            <ClipboardList className="w-4 h-4 text-blue-600" />
          </div>
          <span className="text-2xl font-bold text-slate-900 mt-2 block">{incomingOrders.length}</span>
          <span className="text-[11px] text-blue-700 font-medium">Awaiting confirmation</span>
        </div>

        <div
          onClick={() => onNavigate('ready_orders')}
          className="p-4 bg-white rounded-2xl border border-slate-200 shadow-xs hover:border-emerald-400 cursor-pointer transition"
        >
          <div className="flex items-center justify-between text-slate-500 text-xs">
            <span className="font-bold uppercase tracking-wider text-[10px]">Confirmed (Ready for Pickup)</span>
            <CheckCircle className="w-4 h-4 text-emerald-600" />
          </div>
          <span className="text-2xl font-bold text-emerald-700 mt-2 block">{confirmedOrders.length}</span>
          <span className="text-[11px] text-emerald-600 font-medium">Ready to be picked up</span>
        </div>

        <div
          onClick={() => onNavigate('collections_returns')}
          className="p-4 bg-white rounded-2xl border border-rose-200 bg-rose-50/20 shadow-xs hover:border-rose-400 cursor-pointer transition"
        >
          <div className="flex items-center justify-between text-slate-500 text-xs">
            <span className="font-bold uppercase tracking-wider text-[10px] text-rose-800">
              Not Returned Orders
            </span>
            <RotateCcw className="w-4 h-4 text-rose-600" />
          </div>
          <span className={`text-2xl font-bold mt-2 block ${notReturnedOrders.length > 0 ? 'text-rose-700' : 'text-slate-900'}`}>
            {notReturnedOrders.length}
          </span>
          <span className="text-[11px] text-rose-700 font-medium">Materials with chefs</span>
        </div>
      </div>

      {/* Two Columns on Front Page: Incoming Orders (with 2 options) & Not Returned Orders */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* Left: Incoming Orders with 2 Options (1. Confirmed / 2. Picked Up) */}
        <div className="bg-white rounded-2xl p-5 border border-slate-200 shadow-xs space-y-4">
          <div className="flex items-center justify-between">
            <div>
              <h2 className="text-xs font-bold uppercase tracking-wider text-slate-800">
                Incoming Orders ({incomingOrders.length})
              </h2>
              <p className="text-[11px] text-slate-500">
                Choose <strong>1. Confirmed</strong> or <strong>2. Picked Up</strong>
              </p>
            </div>
            <button
              onClick={() => onNavigate('orders')}
              className="text-xs text-indigo-600 hover:text-indigo-800 font-semibold cursor-pointer"
            >
              All Orders →
            </button>
          </div>

          {incomingOrders.length === 0 ? (
            <div className="py-8 text-center text-xs text-slate-500">
              No new pending orders right now.
            </div>
          ) : (
            <div className="divide-y divide-slate-100">
              {incomingOrders.map((ord) => (
                <div
                  key={ord.id}
                  onClick={() => onSelectOrder(ord.id)}
                  className="py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-3 hover:bg-slate-50 px-2 rounded-xl cursor-pointer transition"
                >
                  <div className="flex-1 min-w-0">
                    <div className="flex items-center gap-2">
                      <span className="font-bold text-xs text-slate-900">{ord.chef_name}</span>
                      <span className="text-[11px] text-slate-500 font-medium">({ord.team_name})</span>
                      <OrderStatusBadge status={ord.status} size="sm" />
                    </div>
                    <div className="text-[11px] text-slate-600 mt-1">
                      Pickup Date: <strong>{ord.collection_date}</strong> • {ord.items?.length || 0} items
                    </div>
                    {ord.items && ord.items.length > 0 && (
                      <div className="text-[11px] text-slate-500 truncate mt-0.5">
                        {ord.items.map((i) => `${i.approved_qty || i.requested_qty}x ${i.material_name}`).join(', ')}
                      </div>
                    )}
                  </div>

                  {/* 2 Options for Responsable: 1. Confirmed / 2. Picked Up */}
                  <div className="flex items-center gap-1.5 shrink-0" onClick={(e) => e.stopPropagation()}>
                    <button
                      onClick={(e) => handleQuickConfirm(ord.id, e)}
                      disabled={actionLoadingId === ord.id}
                      className="px-2.5 py-1.5 bg-emerald-50 hover:bg-emerald-100 text-emerald-800 border border-emerald-300 font-bold text-xs rounded-lg transition flex items-center gap-1 cursor-pointer"
                      title="1. Confirmed (ready for chef)"
                    >
                      <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600" />
                      <span>1. Confirmed</span>
                    </button>

                    <button
                      onClick={(e) => handleQuickPickup(ord.id, e)}
                      disabled={actionLoadingId === ord.id}
                      className="px-2.5 py-1.5 bg-teal-600 hover:bg-teal-700 text-white font-bold text-xs rounded-lg transition flex items-center gap-1 shadow-xs cursor-pointer"
                      title="2. Picked Up (materials handed over)"
                    >
                      <Truck className="w-3.5 h-3.5" />
                      <span>2. Picked Up</span>
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>

        {/* Right: Not Returned Orders (Visible on Front Page!) */}
        <div className="bg-white rounded-2xl p-5 border border-slate-200 shadow-xs space-y-4">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <RotateCcw className="w-4 h-4 text-purple-600" />
              <h2 className="text-xs font-bold uppercase tracking-wider text-slate-800">
                Not Returned Orders ({notReturnedOrders.length})
              </h2>
            </div>
            <button
              onClick={() => onNavigate('collections_returns')}
              className="text-xs text-indigo-600 hover:text-indigo-800 font-semibold cursor-pointer"
            >
              Returns Registry →
            </button>
          </div>

          {notReturnedOrders.length === 0 ? (
            <div className="py-8 text-center text-xs text-slate-500 space-y-1">
              <CheckCircle2 className="w-6 h-6 text-emerald-500 mx-auto" />
              <p className="font-semibold text-slate-700">All materials have been returned!</p>
              <p className="text-[11px] text-slate-400">No active orders out with chefs.</p>
            </div>
          ) : (
            <div className="divide-y divide-slate-100 max-h-96 overflow-y-auto">
              {notReturnedOrders.map((ord) => (
                <div
                  key={ord.id}
                  onClick={() => onSelectOrder(ord.id)}
                  className="py-3 flex items-center justify-between gap-3 hover:bg-slate-50 px-2 rounded-xl cursor-pointer transition"
                >
                  <div className="flex-1 min-w-0">
                    <div className="flex items-center gap-2">
                      <span className="font-bold text-xs text-slate-900">{ord.chef_name}</span>
                      <span className="text-[10px] text-slate-500 font-medium">({ord.team_name})</span>
                      <OrderStatusBadge status={ord.status} size="sm" />
                    </div>
                    <div className="text-[11px] text-slate-700 mt-1 truncate">
                      {ord.items && ord.items.length > 0 ? (
                        ord.items.map((i) => `${i.approved_qty || i.requested_qty}x ${i.material_name}`).join(', ')
                      ) : (
                        <span>Materials in field</span>
                      )}
                    </div>
                    <div className="text-[10px] text-slate-500 mt-0.5">
                      Picked up: {ord.actual_collected_at ? ord.actual_collected_at.split(' ')[0] : ord.collection_date} • Return anytime
                    </div>
                  </div>

                  <div className="flex items-center gap-2 shrink-0">
                    <button
                      disabled={actionLoadingId === ord.id}
                      onClick={(e) => handleQuickReturnAll(ord.id, e)}
                      className="px-2.5 py-1.5 text-xs bg-emerald-600 hover:bg-emerald-700 disabled:opacity-50 text-white font-bold rounded-lg transition flex items-center gap-1 shadow-xs cursor-pointer"
                      title="Mark all items in this order as returned with 1 click"
                    >
                      <CheckCircle2 className="w-3.5 h-3.5" />
                      <span>{actionLoadingId === ord.id ? 'Returning...' : 'All Returned'}</span>
                    </button>

                    <button
                      onClick={(e) => {
                        e.stopPropagation();
                        onSelectOrder(ord.id);
                      }}
                      className="px-3 py-1.5 text-xs bg-purple-50 hover:bg-purple-100 text-purple-800 border border-purple-200 font-bold rounded-lg transition cursor-pointer"
                    >
                      Check In Return
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>

      <DailyOrdersPrintModal
        isOpen={dailyPrintOpen}
        onClose={() => setDailyPrintOpen(false)}
        currentUser={currentUser}
      />
    </div>
  );
};
