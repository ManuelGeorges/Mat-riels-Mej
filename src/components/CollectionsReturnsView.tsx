import React, { useState, useEffect } from 'react';
import { User, Order } from '../types';
import { api } from '../lib/api';
import { OrderStatusBadge } from './OrderStatusBadge';
import {
  Truck,
  RotateCcw,
  AlertTriangle,
  CheckCircle2,
  Calendar,
  Search,
  UserCheck,
  ShieldAlert,
} from 'lucide-react';

interface Props {
  currentUser: User;
  onSelectOrder: (orderId: number) => void;
  onOpenIssueWarning?: (order: Order) => void;
  refreshTrigger?: number;
}

// Helpers to capture and cleanly restore scroll position so the user never jumps to the top
const getScrollPos = () => {
  const windowY = window.scrollY || document.documentElement.scrollTop || document.body.scrollTop || 0;
  const mainEl = document.querySelector('main');
  const mainTop = mainEl ? mainEl.scrollTop : 0;
  return { windowY, mainTop };
};

const restoreScrollPos = (pos: { windowY: number; mainTop: number }) => {
  requestAnimationFrame(() => {
    const mainEl = document.querySelector('main');
    if (mainEl && pos.mainTop > 0) {
      mainEl.scrollTop = pos.mainTop;
    }
    if (pos.windowY > 0) {
      window.scrollTo({ top: pos.windowY, behavior: 'instant' as any });
    }
  });
};

export const CollectionsReturnsView: React.FC<Props> = ({
  currentUser,
  onSelectOrder,
  onOpenIssueWarning,
  refreshTrigger,
}) => {
  const [activeTab, setActiveTab] = useState<'checkout' | 'checkin' | 'outstanding'>('outstanding');
  const [readyOrders, setReadyOrders] = useState<Order[]>([]);
  const [activeInUseOrders, setActiveInUseOrders] = useState<Order[]>([]);
  const [outstandingData, setOutstandingData] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [processingAction, setProcessingAction] = useState<string | null>(null);
  const [actionToast, setActionToast] = useState<{ type: 'success' | 'error'; text: string } | null>(null);

  const isChef = currentUser.role === 'chef';

  const sortOutstanding = (list: any[]) => {
    return [...list].sort((a, b) => {
      const aOverdue = a.days_overdue > 0 ? 1 : 0;
      const bOverdue = b.days_overdue > 0 ? 1 : 0;
      if (aOverdue !== bOverdue) return bOverdue - aOverdue;
      if (a.return_date !== b.return_date) return a.return_date.localeCompare(b.return_date);
      const nameDiff = (a.chef_name || '').localeCompare(b.chef_name || '');
      if (nameDiff !== 0) return nameDiff;
      return a.order_id - b.order_id;
    });
  };

  const loadData = (showFullLoading = false) => {
    if (showFullLoading) {
      setLoading(true);
    }
    const savedPos = getScrollPos();

    Promise.all([
      api.getOrders(),
      api.getOutstandingReturns(),
    ])
      .then(([allRes, outRes]) => {
        const pendingPickup = allRes.orders.filter((o) =>
          ['submitted', 'under_review', 'preparing', 'ready_for_collection'].includes(o.status)
        );
        setReadyOrders(pendingPickup);
        setActiveInUseOrders(
          allRes.orders.filter((o) => o.status === 'collected' || o.status === 'partially_returned')
        );
        const rawOutstanding = isChef
          ? outRes.returns.filter((r: any) => r.chef_id === currentUser.id)
          : outRes.returns;
        setOutstandingData(sortOutstanding(rawOutstanding));
        restoreScrollPos(savedPos);
      })
      .catch(console.error)
      .finally(() => {
        setLoading(false);
        restoreScrollPos(savedPos);
      });
  };

  useEffect(() => {
    loadData(true);
  }, [currentUser.id]);

  useEffect(() => {
    if (refreshTrigger !== undefined && refreshTrigger > 0) {
      loadData(false);
    }
  }, [refreshTrigger]);

  const showToast = (type: 'success' | 'error', text: string) => {
    setActionToast({ type, text });
    setTimeout(() => setActionToast(null), 3500);
  };

  // 1-Click: Mark entire order as fully returned in good condition without jumping scroll
  const handleMarkAllReturned = async (orderId: number, e?: React.MouseEvent) => {
    if (e) e.stopPropagation();
    const savedPos = getScrollPos();
    setProcessingAction(`all-${orderId}`);

    // Optimistically remove this order from outstanding list so position never shifts
    setOutstandingData((prev) => prev.filter((group) => group.order_id !== orderId));

    try {
      await api.quickReturn(orderId, 'all_good');
      showToast('success', 'All materials marked as fully returned! Order completed.');
      loadData(false);
      restoreScrollPos(savedPos);
    } catch (err: any) {
      showToast('error', err.message || 'Failed to mark order returned');
      loadData(false);
    } finally {
      setProcessingAction(null);
      restoreScrollPos(savedPos);
    }
  };

  // 1-Click: Mark an individual item as returned without jumping scroll or re-sorting chef to the bottom
  const handleMarkSingleItemReturned = async (
    orderId: number,
    item: { item_id?: number; id?: number; material_name: string; outstanding_qty?: number; handed_over_qty?: number; returned_qty?: number },
    e?: React.MouseEvent
  ) => {
    if (e) e.stopPropagation();
    const itemId = item.item_id || item.id;
    if (!itemId) return;

    const savedPos = getScrollPos();
    const outstandingQty = item.outstanding_qty ?? Math.max(1, (item.handed_over_qty || 1) - (item.returned_qty || 0));
    setProcessingAction(`item-${itemId}`);

    // 1. Optimistic in-place state update: The chef remains in the EXACT same card position
    setOutstandingData((prev) =>
      prev
        .map((group) => {
          if (group.order_id !== orderId) return group;
          const nextItems = group.outstanding_items
            .map((it: any) => {
              if (it.item_id === itemId || it.id === itemId) {
                const rem = it.outstanding_qty - outstandingQty;
                return rem > 0
                  ? { ...it, outstanding_qty: rem, returned_qty: (it.returned_qty || 0) + outstandingQty }
                  : null;
              }
              return it;
            })
            .filter(Boolean);

          return {
            ...group,
            outstanding_items: nextItems,
          };
        })
        .filter((group) => group.outstanding_items.length > 0)
    );

    setActiveInUseOrders((prev) =>
      prev.map((ord) => {
        if (ord.id !== orderId) return ord;
        return {
          ...ord,
          items: ord.items?.map((it) => {
            if (it.id === itemId) {
              const prevRet = it.returned_qty || 0;
              return { ...it, returned_qty: prevRet + outstandingQty };
            }
            return it;
          }),
        };
      })
    );

    try {
      await api.returnOrderItems(orderId, {
        items: [{ itemId, returnedQty: outstandingQty }],
      });
      showToast('success', `✓ ${outstandingQty}x ${item.material_name} marked as returned!`);
      loadData(false);
      restoreScrollPos(savedPos);
    } catch (err: any) {
      showToast('error', err.message || 'Failed to return item');
      loadData(false);
    } finally {
      setProcessingAction(null);
      restoreScrollPos(savedPos);
    }
  };

  const overdueItems = outstandingData.filter((o) => o.days_overdue > 0);

  return (
    <div className="space-y-6">
      {/* Toast Feedback */}
      {actionToast && (
        <div
          className={`p-3.5 rounded-xl text-xs font-semibold flex items-center justify-between shadow-xs transition ${
            actionToast.type === 'success'
              ? 'bg-emerald-50 text-emerald-900 border border-emerald-300'
              : 'bg-rose-50 text-rose-900 border border-rose-300'
          }`}
        >
          <div className="flex items-center gap-2">
            <CheckCircle2 className="w-4 h-4 shrink-0 text-emerald-600" />
            <span>{actionToast.text}</span>
          </div>
          <button
            onClick={() => setActionToast(null)}
            className="text-slate-400 hover:text-slate-600 text-sm leading-none cursor-pointer"
          >
            ✕
          </button>
        </div>
      )}

      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-xl font-bold text-slate-900">
            {isChef ? 'My Borrowed Materials & Returns' : 'Gestion des Retraits & Retours Salle Matériel'}
          </h1>
          <p className="text-xs text-slate-500">
            {isChef
              ? 'Track your borrowed equipment and return status'
              : 'Fast 1-click item returns, checkout handover verification, and overdue monitoring'}
          </p>
        </div>
      </div>

      {/* Tabs */}
      <div className="flex border-b border-slate-200 bg-white px-4 rounded-t-2xl">
        <button
          onClick={() => setActiveTab('outstanding')}
          className={`py-3 px-3 text-xs font-bold border-b-2 transition flex items-center gap-1.5 ${
            activeTab === 'outstanding'
              ? 'border-rose-600 text-rose-600'
              : 'border-transparent text-slate-500 hover:text-slate-800'
          }`}
        >
          <AlertTriangle className="w-4 h-4 text-amber-600" />
          <span>
            Outstanding Equipment ({outstandingData.length})
          </span>
        </button>

        {!isChef && (
          <>
            <button
              onClick={() => setActiveTab('checkout')}
              className={`py-3 px-3 text-xs font-bold border-b-2 transition flex items-center gap-1.5 ${
                activeTab === 'checkout'
                  ? 'border-rose-600 text-rose-600'
                  : 'border-transparent text-slate-500 hover:text-slate-800'
              }`}
            >
              <Truck className="w-4 h-4 text-teal-600" />
              <span>Ready Check-out Handover ({readyOrders.length})</span>
            </button>

            <button
              onClick={() => setActiveTab('checkin')}
              className={`py-3 px-3 text-xs font-bold border-b-2 transition flex items-center gap-1.5 ${
                activeTab === 'checkin'
                  ? 'border-rose-600 text-rose-600'
                  : 'border-transparent text-slate-500 hover:text-slate-800'
              }`}
            >
              <RotateCcw className="w-4 h-4 text-purple-600" />
              <span>Active Orders in Field ({activeInUseOrders.length})</span>
            </button>
          </>
        )}
      </div>

      {/* TAB 1: Outstanding Equipment Grouped List */}
      {activeTab === 'outstanding' && (
        <div className="space-y-4">
          {overdueItems.length > 0 && (
            <div className="p-4 bg-rose-50 border border-rose-300 rounded-2xl flex items-start gap-3">
              <ShieldAlert className="w-5 h-5 text-rose-600 shrink-0 mt-0.5" />
              <div>
                <h3 className="text-xs font-bold text-rose-950">
                  {overdueItems.length} Order{overdueItems.length > 1 ? 's' : ''} with Overdue Materials
                </h3>
                <p className="text-[11px] text-rose-800 mt-0.5">
                  Items listed below have passed their scheduled return deadline.
                </p>
              </div>
            </div>
          )}

          <div className="space-y-3">
            {loading ? (
              <div className="p-12 text-center text-xs text-slate-500 bg-white rounded-2xl border">
                Loading equipment returns registry...
              </div>
            ) : outstandingData.length === 0 ? (
              <div className="p-12 text-center text-xs text-slate-500 bg-white rounded-2xl border space-y-2">
                <CheckCircle2 className="w-8 h-8 text-emerald-500 mx-auto" />
                <p>All borrowed equipment has been fully returned in good condition. Zero outstanding items!</p>
              </div>
            ) : (
              outstandingData.map((group) => (
                <div
                  key={group.order_id}
                  className={`p-4 rounded-2xl border bg-white shadow-xs space-y-3 transition ${
                    group.days_overdue > 0 ? 'border-rose-300' : 'border-slate-200'
                  }`}
                >
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 border-b border-slate-100 pb-3">
                    <div>
                      <div className="flex items-center gap-2">
                        <span className="font-bold text-sm text-slate-900">{group.chef_name}</span>
                        <span className="text-xs text-slate-500">({group.team_name})</span>
                        {group.days_overdue > 0 ? (
                          <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-rose-100 text-rose-800 border border-rose-300">
                            {group.days_overdue} days overdue!
                          </span>
                        ) : (
                          <span className="px-2 py-0.5 rounded-full text-[10px] font-semibold bg-blue-50 text-blue-700">
                            Active loan
                          </span>
                        )}
                      </div>
                      <div className="text-[11px] text-slate-500 mt-0.5">
                        Order #{group.order_number} • Legion: <strong>{group.team_name || 'MEJ'}</strong> • Return anytime
                      </div>
                    </div>

                    <div className="flex items-center gap-2" onClick={(e) => e.stopPropagation()}>
                      {!isChef && (
                        <button
                          type="button"
                          onClick={(e) => handleMarkAllReturned(group.order_id, e)}
                          disabled={processingAction === `all-${group.order_id}`}
                          className="px-3.5 py-1.5 bg-emerald-600 hover:bg-emerald-700 active:scale-95 text-white font-bold text-xs rounded-xl shadow-xs transition flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
                          title="1-Click: Mark ALL items for this order as returned in good condition"
                        >
                          <CheckCircle2 className="w-3.5 h-3.5" />
                          <span>{processingAction === `all-${group.order_id}` ? 'Returning...' : 'All Returned'}</span>
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => onSelectOrder(group.order_id)}
                        className="px-3 py-1.5 bg-slate-100 hover:bg-slate-200 text-slate-700 font-semibold text-xs rounded-xl border border-slate-300 transition cursor-pointer"
                      >
                        {isChef ? 'Order Details' : 'Missing / Damage →'}
                      </button>
                    </div>
                  </div>

                  {/* Outstanding Items list with 1-Click Return per item */}
                  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5">
                    {group.outstanding_items.map((it: any) => {
                      const isItemLoading = processingAction === `item-${it.item_id}`;

                      return (
                        <div
                          key={it.item_id || it.material_id}
                          className="p-3 rounded-xl bg-slate-50 border border-slate-200 text-xs flex items-center justify-between gap-2.5 hover:bg-white hover:border-slate-300 transition"
                        >
                          <div className="min-w-0 flex-1">
                            <span className="font-bold text-slate-900 block truncate">{it.material_name}</span>
                            <div className="text-[10px] text-slate-500 mt-0.5">
                              Handed: {it.handed_over_qty} • Returned: {it.returned_qty}
                            </div>
                          </div>

                          <div className="flex items-center gap-2 shrink-0" onClick={(e) => e.stopPropagation()}>
                            <span className="text-xs font-bold text-rose-700 bg-rose-50 px-2 py-0.5 rounded-md border border-rose-200">
                              {it.outstanding_qty} left
                            </span>

                            {!isChef && (
                              <button
                                type="button"
                                onClick={(e) => handleMarkSingleItemReturned(group.order_id, it, e)}
                                disabled={isItemLoading}
                                className="px-2.5 py-1 bg-emerald-600 hover:bg-emerald-700 active:scale-95 text-white font-bold text-[11px] rounded-lg transition flex items-center gap-1 cursor-pointer shadow-2xs disabled:opacity-50"
                                title={`1-Click: Mark ${it.outstanding_qty}x ${it.material_name} as returned`}
                              >
                                <CheckCircle2 className="w-3 h-3" />
                                <span>{isItemLoading ? '...' : 'Return'}</span>
                              </button>
                            )}
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>
              ))
            )}
          </div>
        </div>
      )}

      {/* TAB 2: Check-out Handover Queue */}
      {activeTab === 'checkout' && (
        <div className="space-y-3">
          <div className="text-xs text-slate-600 bg-teal-50/70 p-3 rounded-xl border border-teal-200">
            Orders packed and ready for collection. Click an order to confirm handover quantities with the chef.
          </div>

          {readyOrders.length === 0 ? (
            <div className="p-12 text-center text-xs text-slate-500 bg-white rounded-2xl border">
              No orders are currently awaiting collection.
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
              {readyOrders.map((ord) => (
                <div
                  key={ord.id}
                  onClick={() => onSelectOrder(ord.id)}
                  className="p-4 bg-white rounded-2xl border border-emerald-300 hover:border-emerald-500 shadow-xs cursor-pointer transition flex flex-col justify-between"
                >
                  <div>
                    <div className="flex items-center justify-between">
                      <span className="font-bold text-xs text-slate-900">{ord.chef_name}</span>
                      <OrderStatusBadge status={ord.status} size="sm" />
                    </div>
                    <h3 className="font-bold text-slate-900 text-sm mt-1">{ord.intended_activity}</h3>
                    <p className="text-xs text-slate-600 mt-0.5">Legion: {ord.team_name}</p>
                    <p className="text-[11px] text-slate-500 mt-1">Pickup day: {ord.collection_date}</p>
                  </div>

                  <div className="mt-3 pt-2 border-t border-slate-100 flex items-center justify-between gap-2">
                    <span className="text-[11px] text-slate-500">{ord.items?.length || 0} items prepared</span>
                    <div className="flex items-center gap-1.5" onClick={(e) => e.stopPropagation()}>
                      <button
                        onClick={async () => {
                          try {
                            await api.quickPickupOrder(ord.id);
                            showToast('success', `✓ Order #${ord.order_number} marked as picked up by ${ord.chef_name}`);
                            loadData(false);
                          } catch (err: any) {
                            showToast('error', err.message || 'Failed to record pickup');
                          }
                        }}
                        className="px-2.5 py-1 bg-emerald-600 text-white rounded-lg text-xs font-bold hover:bg-emerald-700 flex items-center gap-1 shadow-xs transition cursor-pointer"
                        title="1-Click: Confirm order & mark as picked up today"
                      >
                        <Truck className="w-3.5 h-3.5" />
                        <span>Mark Picked Up</span>
                      </button>
                      <button
                        onClick={() => onSelectOrder(ord.id)}
                        className="px-2 py-1 text-slate-600 hover:bg-slate-100 rounded-lg text-xs font-medium cursor-pointer"
                      >
                        Details →
                      </button>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* TAB 3: Field Orders in Use (Check-in Ready) */}
      {activeTab === 'checkin' && (
        <div className="space-y-3">
          <div className="text-xs text-slate-600 bg-purple-50/70 p-3 rounded-xl border border-purple-200">
            Materials currently in the field. Click <strong>All Returned</strong> to clear the order in one click, or return individual items below.
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            {activeInUseOrders.map((ord) => (
              <div
                key={ord.id}
                className="p-4 bg-white rounded-2xl border border-slate-200 hover:border-purple-300 shadow-xs transition flex flex-col justify-between space-y-3"
              >
                <div>
                  <div className="flex items-center justify-between">
                    <span className="font-bold text-xs text-slate-900">{ord.chef_name}</span>
                    <OrderStatusBadge status={ord.status} size="sm" />
                  </div>
                  <div className="text-xs text-slate-600 mt-0.5">
                    Legion: <strong>{ord.team_name}</strong> • Taken on: {ord.actual_collected_at?.split(' ')[0] || ord.collection_date}
                  </div>
                </div>

                {/* Items in this order with 1-click return button */}
                <div className="space-y-1.5 pt-1">
                  <span className="text-[10px] font-bold uppercase text-slate-400 block">Borrowed Items:</span>
                  <div className="space-y-1.5 max-h-40 overflow-y-auto">
                    {ord.items?.map((it) => {
                      const handed = it.handed_over_qty > 0 ? it.handed_over_qty : it.approved_qty;
                      const returned = it.returned_qty || 0;
                      const isFullyReturned = returned >= handed;
                      const isItemLoading = processingAction === `item-${it.id}`;

                      return (
                        <div
                          key={it.id}
                          className="p-2 rounded-xl bg-slate-50 border border-slate-200 text-xs flex items-center justify-between gap-2"
                        >
                          <div className="min-w-0 flex-1">
                            <span className="font-semibold text-slate-800 block truncate">{it.material_name}</span>
                            <span className="text-[10px] text-slate-500">
                              {returned}/{handed} returned
                            </span>
                          </div>

                          <div>
                            {isFullyReturned ? (
                              <span className="text-[11px] font-bold text-emerald-700 bg-emerald-50 px-2 py-0.5 rounded border border-emerald-200 flex items-center gap-1">
                                <CheckCircle2 className="w-3 h-3" />
                                <span>Returned</span>
                              </span>
                            ) : (
                              <button
                                type="button"
                                onClick={(e) =>
                                  handleMarkSingleItemReturned(
                                    ord.id,
                                    { id: it.id, material_name: it.material_name, outstanding_qty: handed - returned },
                                    e
                                  )
                                }
                                disabled={isItemLoading}
                                className="px-2.5 py-1 bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-[11px] rounded-lg transition flex items-center gap-1 shadow-2xs cursor-pointer disabled:opacity-50"
                                title={`1-Click: Mark ${it.material_name} as returned`}
                              >
                                <CheckCircle2 className="w-3 h-3" />
                                <span>{isItemLoading ? '...' : 'Return'}</span>
                              </button>
                            )}
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>

                <div className="pt-2 border-t border-slate-100 flex items-center justify-between gap-2">
                  <button
                    onClick={() => onSelectOrder(ord.id)}
                    className="px-2.5 py-1 text-slate-600 hover:bg-slate-100 rounded-lg text-xs font-semibold cursor-pointer"
                  >
                    Missing / Damage Review →
                  </button>

                  <button
                    onClick={(e) => handleMarkAllReturned(ord.id, e)}
                    disabled={processingAction === `all-${ord.id}`}
                    className="px-3.5 py-1.5 bg-emerald-600 hover:bg-emerald-700 active:scale-95 text-white rounded-xl text-xs font-bold transition flex items-center gap-1 shadow-xs cursor-pointer disabled:opacity-50"
                    title="1-Click: Mark all items in this order as returned in good condition"
                  >
                    <CheckCircle2 className="w-3.5 h-3.5" />
                    <span>{processingAction === `all-${ord.id}` ? 'Returning...' : 'All Returned (1-Click)'}</span>
                  </button>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
};
