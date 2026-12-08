import React, { useState, useEffect } from 'react';
import { Order, User, Team, OrderingPeriod } from '../types';
import { api } from '../lib/api';
import { OrderStatusBadge } from './OrderStatusBadge';
import {
  ClipboardList,
  Search,
  Filter,
  PlusCircle,
  Eye,
  Calendar,
  CheckCircle,
  FileDown,
  Printer,
  Truck,
  Loader2,
  CheckCircle2,
} from 'lucide-react';
import { DailyOrdersPrintModal } from './DailyOrdersPrintModal';

interface Props {
  currentUser: User;
  onSelectOrder: (orderId: number) => void;
  onOpenCreateOrder?: () => void;
  initialFilterStatus?: string;
  refreshTrigger?: number;
}

export const OrdersListView: React.FC<Props> = ({
  currentUser,
  onSelectOrder,
  onOpenCreateOrder,
  initialFilterStatus,
  refreshTrigger,
}) => {
  const [orders, setOrders] = useState<Order[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState(initialFilterStatus || 'all');
  const [periodFilter, setPeriodFilter] = useState('all');
  const [periods, setPeriods] = useState<OrderingPeriod[]>([]);
  const [dailyPrintOpen, setDailyPrintOpen] = useState(false);
  const [quickPickupLoading, setQuickPickupLoading] = useState<number | null>(null);
  const [quickPickupSuccess, setQuickPickupSuccess] = useState<string | null>(null);

  const isChef = currentUser.role === 'chef';

  const handleQuickPickup = async (orderId: number, e: React.MouseEvent) => {
    e.stopPropagation();
    setQuickPickupLoading(orderId);
    try {
      const res = await api.quickPickupOrder(orderId);
      setOrders((prev) => prev.map((o) => (o.id === orderId ? res.order : o)));
      setQuickPickupSuccess(`Order #${res.order.order_number} marked as picked up!`);
      setTimeout(() => setQuickPickupSuccess(null), 3500);
    } catch (err: any) {
      console.error(err);
    } finally {
      setQuickPickupLoading(null);
    }
  };

  const loadOrders = (showFullLoading = false) => {
    if (showFullLoading) {
      setLoading(true);
    }
    const windowY = window.scrollY || document.documentElement.scrollTop || 0;
    const mainEl = document.querySelector('main');
    const mainTop = mainEl ? mainEl.scrollTop : 0;

    api
      .getOrders({
        status: statusFilter,
        periodId: periodFilter !== 'all' ? Number(periodFilter) : undefined,
        search: search.trim() || undefined,
      })
      .then((res) => {
        setOrders(res.orders);
        requestAnimationFrame(() => {
          if (mainEl && mainTop > 0) mainEl.scrollTop = mainTop;
          if (windowY > 0) window.scrollTo({ top: windowY, behavior: 'instant' as any });
        });
      })
      .catch(console.error)
      .finally(() => setLoading(false));
  };

  useEffect(() => {
    api.getPeriods().then((res) => setPeriods(res.periods)).catch(console.error);
  }, []);

  useEffect(() => {
    loadOrders(true);
  }, [statusFilter, periodFilter, search]);

  useEffect(() => {
    if (refreshTrigger !== undefined && refreshTrigger > 0) {
      loadOrders(false);
    }
  }, [refreshTrigger]);

  const statuses = [
    { value: 'all', label: 'All Statuses' },
    { value: 'submitted', label: 'Submitted' },
    { value: 'under_review', label: 'Under Review' },
    { value: 'preparing', label: 'Preparing' },
    { value: 'ready_for_collection', label: 'Ready for Collection' },
    { value: 'collected', label: 'Collected / In Use' },
    { value: 'partially_returned', label: 'Partially Returned' },
    { value: 'returned_completed', label: 'Returned / Completed' },
    { value: 'rejected', label: 'Rejected' },
    { value: 'cancelled', label: 'Cancelled' },
  ];

  return (
    <div className="space-y-5">
      {/* Top Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-xl font-bold text-slate-900">
            {isChef ? 'My Materials Orders' : 'Central Materials Orders Management'}
          </h1>
          <p className="text-xs text-slate-500">
            {isChef
              ? 'Track the approval, preparation, and return lifecycle of all your branch requests'
              : 'Review incoming requests, manage item preparation, and process collections'}
          </p>
        </div>

        <div className="flex items-center gap-2">
          {!isChef && (
            <>
              <button
                onClick={() => setDailyPrintOpen(true)}
                className="px-3 py-2 bg-slate-900 hover:bg-slate-800 text-white rounded-xl text-xs font-bold flex items-center gap-1.5 transition cursor-pointer shadow-xs"
                title="Print all material orders and packing checklist for any chosen date"
              >
                <Printer className="w-3.5 h-3.5 text-indigo-300" />
                <span>Print Day Sheet</span>
              </button>

              <button
                onClick={() => api.downloadOrdersCsv()}
                className="px-3 py-2 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-xl text-xs font-semibold flex items-center gap-1.5 transition"
                title="Download Orders CSV"
              >
                <FileDown className="w-3.5 h-3.5 text-slate-600" />
                <span>Export CSV</span>
              </button>
            </>
          )}

          {onOpenCreateOrder && (
            <button
              onClick={onOpenCreateOrder}
              className="px-4 py-2 bg-rose-600 hover:bg-rose-700 text-white rounded-xl text-xs font-bold transition flex items-center gap-1.5 shadow-xs cursor-pointer"
            >
              <PlusCircle className="w-4 h-4" />
              <span>New Order</span>
            </button>
          )}
        </div>
      </div>

      {/* Filter and Search Bar */}
      <div className="bg-white p-4 rounded-2xl border border-slate-200 shadow-xs flex flex-col md:flex-row gap-3">
        <div className="relative flex-1">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-2.5" />
          <input
            type="text"
            placeholder="Search by order number, chef name, or activity..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            className="w-full pl-9 pr-3 py-2 text-xs rounded-xl border border-slate-300 focus:border-indigo-600"
          />
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
            className="text-xs rounded-xl border border-slate-300 p-2 bg-white"
          >
            {statuses.map((s) => (
              <option key={s.value} value={s.value}>
                {s.label}
              </option>
            ))}
          </select>

          <select
            value={periodFilter}
            onChange={(e) => setPeriodFilter(e.target.value)}
            className="text-xs rounded-xl border border-slate-300 p-2 bg-white"
          >
            <option value="all">All Ordering Windows</option>
            {periods.map((p) => (
              <option key={p.id} value={p.id}>
                {p.title}
              </option>
            ))}
          </select>
        </div>
      </div>

      {quickPickupSuccess && (
        <div className="p-3 bg-emerald-50 border border-emerald-300 text-emerald-900 rounded-xl text-xs font-bold flex items-center justify-between shadow-xs animate-in fade-in">
          <div className="flex items-center gap-2">
            <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
            <span>{quickPickupSuccess}</span>
          </div>
          <button
            onClick={() => setQuickPickupSuccess(null)}
            className="text-emerald-700 hover:text-emerald-900 cursor-pointer"
          >
            ✕
          </button>
        </div>
      )}

      {/* Orders Table */}
      <div className="bg-white rounded-2xl border border-slate-200 shadow-xs overflow-hidden">
        {loading ? (
          <div className="p-12 text-center text-xs text-slate-500">Loading orders...</div>
        ) : orders.length === 0 ? (
          <div className="p-12 text-center text-xs text-slate-500 space-y-2">
            <ClipboardList className="w-8 h-8 text-slate-300 mx-auto" />
            <p>No orders matched your selected filters.</p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs border-collapse">
              <thead className="bg-slate-50 text-slate-700 font-bold border-b border-slate-200">
                <tr>
                  <th className="p-3.5">Order Date</th>
                  <th className="p-3.5">Status</th>
                  <th className="p-3.5">Chef & Legion</th>
                  <th className="p-3.5">Order Items</th>
                  <th className="p-3.5">Pickup Day</th>
                  <th className="p-3.5">Return Status</th>
                  <th className="p-3.5 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {orders.map((ord) => (
                  <tr
                    key={ord.id}
                    onClick={() => onSelectOrder(ord.id)}
                    className="hover:bg-slate-50/80 transition cursor-pointer"
                  >
                    <td className="p-3.5">
                      <span className="font-semibold text-slate-900">
                        {new Date(ord.created_at).toLocaleDateString()}
                      </span>
                      <span className="text-[10px] text-slate-400 block">
                        {new Date(ord.created_at).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                      </span>
                    </td>

                    <td className="p-3.5">
                      <OrderStatusBadge status={ord.status} size="sm" />
                    </td>

                    <td className="p-3.5">
                      <div className="font-semibold text-slate-900">{ord.chef_name}</div>
                      <div className="text-[11px] text-slate-500 font-medium">Legion: {ord.team_name}</div>
                    </td>

                    <td className="p-3.5 max-w-xs">
                      <div className="font-medium text-slate-800 truncate">
                        {ord.items && ord.items.length > 0
                          ? ord.items.map((i) => `${i.approved_qty || i.requested_qty}x ${i.material_name}`).join(', ')
                          : ord.chef_notes || 'Materials Order'}
                      </div>
                      {ord.chef_notes && (
                        <div className="text-[11px] text-blue-700 italic truncate mt-0.5 flex items-center gap-1">
                          <span className="font-bold text-blue-900 not-italic text-[10px] bg-blue-100 px-1 rounded">Note:</span>
                          <span className="truncate">{ord.chef_notes}</span>
                        </div>
                      )}
                      <div className="text-[10px] text-slate-400 mt-0.5">
                        {ord.items?.length || 0} item{(ord.items?.length || 0) > 1 ? 's' : ''} requested
                      </div>
                    </td>

                    <td className="p-3.5">
                      <span className="font-semibold text-slate-800">{ord.collection_date}</span>
                      <span className="text-[10px] text-slate-500 block">No time needed</span>
                    </td>

                    <td className="p-3.5">
                      {ord.status === 'returned_completed' ? (
                        <span className="inline-flex items-center px-2 py-0.5 rounded-full text-[11px] font-semibold bg-emerald-100 text-emerald-800">
                          ✓ All Returned
                        </span>
                      ) : ord.status === 'partially_returned' ? (
                        <span className="inline-flex items-center px-2 py-0.5 rounded-full text-[11px] font-semibold bg-amber-100 text-amber-800">
                          ⚠️ Missing Noted
                        </span>
                      ) : ord.status === 'collected' ? (
                        <span className="text-[11px] font-medium text-rose-700 bg-rose-50 px-2 py-0.5 rounded-lg border border-rose-200">
                          In Use (Return anytime)
                        </span>
                      ) : (
                        <span className="text-[11px] text-slate-500">
                          Return anytime
                        </span>
                      )}
                    </td>

                    <td className="p-3.5 text-right whitespace-nowrap">
                      <div className="flex items-center justify-end gap-1.5">
                        {!isChef && ['submitted', 'under_review', 'preparing', 'ready_for_collection'].includes(ord.status) && (
                          <button
                            type="button"
                            onClick={(e) => handleQuickPickup(ord.id, e)}
                            disabled={quickPickupLoading === ord.id}
                            className="px-2.5 py-1 text-xs font-bold text-emerald-800 bg-emerald-50 hover:bg-emerald-100 border border-emerald-300 rounded-lg transition flex items-center gap-1 shadow-2xs cursor-pointer disabled:opacity-50"
                            title="1-Click: Confirm order items and mark as picked up by chef"
                          >
                            {quickPickupLoading === ord.id ? (
                              <Loader2 className="w-3.5 h-3.5 animate-spin text-emerald-700" />
                            ) : (
                              <Truck className="w-3.5 h-3.5 text-emerald-700" />
                            )}
                            <span>{quickPickupLoading === ord.id ? 'Confirming...' : 'Mark Picked Up'}</span>
                          </button>
                        )}
                        {isChef && (
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              onSelectOrder(ord.id);
                            }}
                            className="px-2 py-1 text-[11px] font-semibold text-blue-700 bg-blue-50 hover:bg-blue-100 border border-blue-200 rounded-lg transition flex items-center gap-1 cursor-pointer"
                            title={ord.chef_notes ? 'View or edit order note' : 'Add a note to this order'}
                          >
                            <span>{ord.chef_notes ? 'Edit Note' : '+ Note'}</span>
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            onSelectOrder(ord.id);
                          }}
                          className="px-2.5 py-1 text-xs font-semibold text-rose-700 bg-rose-50 hover:bg-rose-100 border border-rose-200 rounded-lg transition cursor-pointer"
                        >
                          Details
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      <DailyOrdersPrintModal
        isOpen={dailyPrintOpen}
        onClose={() => setDailyPrintOpen(false)}
        currentUser={currentUser}
      />
    </div>
  );
};
