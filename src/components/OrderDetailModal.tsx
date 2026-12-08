import React, { useState, useEffect } from 'react';
import { Order, User, Material, OrderStatus } from '../types';
import { api } from '../lib/api';
import { OrderStatusBadge } from './OrderStatusBadge';
import {
  X,
  Package,
  Calendar,
  Printer,
  CheckCircle,
  Truck,
  RotateCcw,
  AlertTriangle,
  History,
  FileEdit,
  Save,
  Plus,
  Trash2,
  ArrowRight,
  UserCheck,
  CheckCircle2,
  HelpCircle,
  AlertCircle,
} from 'lucide-react';

interface Props {
  orderId: number | null;
  isOpen: boolean;
  onClose: () => void;
  currentUser: User;
  onOrderUpdated: (order: Order) => void;
  onDuplicateOrder?: (order: Order) => void;
  onOpenIssueWarning?: (order: Order) => void;
}

export const OrderDetailModal: React.FC<Props> = ({
  orderId,
  isOpen,
  onClose,
  currentUser,
  onOrderUpdated,
  onDuplicateOrder,
  onOpenIssueWarning,
}) => {
  const [order, setOrder] = useState<Order | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);

  // Editing state for Responsable/Admin (Step 2: We edit if needed)
  const [isEditingItems, setIsEditingItems] = useState(false);
  const [editableItems, setEditableItems] = useState<
    {
      id?: number;
      name: string;
      approvedQty: number;
      requestedQty: number;
      itemStatus: string;
      isDeleted?: boolean;
    }[]
  >([]);
  const [newItemName, setNewItemName] = useState('');
  const [newItemQty, setNewItemQty] = useState(1);
  const [responsableNotes, setResponsableNotes] = useState('');

  // Step 4 Return panel state (Returned / Missing something / Not returned)
  const [showReturnPanel, setShowReturnPanel] = useState(false);
  const [returnOutcome, setReturnOutcome] = useState<'all_good' | 'missing_items' | 'not_returned'>('all_good');
  const [returnNotes, setReturnNotes] = useState('');
  const [itemIssues, setItemIssues] = useState<
    Record<number, { isMissing: boolean; missingQty: number; isDamaged: boolean; damagedQty: number; notes: string }>
  >({});

  // Chef Notes editing state
  const [isEditingChefNotes, setIsEditingChefNotes] = useState(false);
  const [chefNotesInput, setChefNotesInput] = useState('');
  const [savingChefNotes, setSavingChefNotes] = useState(false);

  // Active view tab
  const [activeTab, setActiveTab] = useState<'overview' | 'history'>('overview');

  const isResponsableOrAdmin = currentUser.role === 'admin' || currentUser.role === 'materials_responsable';

  const loadOrder = async () => {
    if (!orderId) return;
    setLoading(true);
    setError(null);
    try {
      const res = await api.getOrder(orderId);
      setOrder(res.order);
      setResponsableNotes(res.order.responsable_notes || '');
      setChefNotesInput(res.order.chef_notes || '');

      // Initialize editable items
      if (res.order.items) {
        setEditableItems(
          res.order.items.map((it) => ({
            id: it.id,
            name: it.material_name,
            approvedQty: it.approved_qty,
            requestedQty: it.requested_qty,
            itemStatus: it.item_status,
          }))
        );

        // Initialize return issues state
        const initialIssues: Record<
          number,
          { isMissing: boolean; missingQty: number; isDamaged: boolean; damagedQty: number; notes: string }
        > = {};
        res.order.items.forEach((it) => {
          initialIssues[it.id] = {
            isMissing: it.missing_damaged_qty > 0,
            missingQty: it.missing_damaged_qty || 0,
            isDamaged: false,
            damagedQty: 0,
            notes: it.notes || '',
          };
        });
        setItemIssues(initialIssues);
      }
    } catch (err: any) {
      setError(err.message || 'Failed to load order');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (isOpen && orderId) {
      loadOrder();
      setShowReturnPanel(false);
      setIsEditingItems(false);
      setIsEditingChefNotes(false);
      setSuccessMsg(null);
    }
  }, [isOpen, orderId]);

  const handleSaveChefNotes = async () => {
    if (!order) return;
    setSavingChefNotes(true);
    setError(null);
    try {
      const res = await api.updateOrder(order.id, {
        chef_notes: chefNotesInput.trim(),
      });
      setOrder(res.order);
      setIsEditingChefNotes(false);
      setSuccessMsg('Chef notes successfully updated!');
      setTimeout(() => setSuccessMsg(null), 3500);
      onOrderUpdated(res.order);
    } catch (err: any) {
      setError(err.message || 'Failed to save notes');
    } finally {
      setSavingChefNotes(false);
    }
  };

  if (!isOpen || !orderId) return null;

  // STEP 2: Save order edits (Quantities, added items, removed items, notes)
  const handleSaveItemEdits = async () => {
    if (!order) return;
    setError(null);
    try {
      const payloadItems = editableItems.map((it) => ({
        id: it.id,
        custom_item_name: it.name,
        material_id: null,
        approved_qty: it.approvedQty,
        item_status: it.itemStatus,
        isDeleted: it.isDeleted,
      }));

      const res = await api.updateOrder(order.id, {
        items: payloadItems,
        responsable_notes: responsableNotes,
      });

      setOrder(res.order);
      setIsEditingItems(false);
      setSuccessMsg('Order changes successfully saved!');
      setTimeout(() => setSuccessMsg(null), 3500);
      onOrderUpdated(res.order);
    } catch (err: any) {
      setError(err.message || 'Failed to save order edits');
    }
  };

  const handleAddNewItemToOrder = () => {
    const name = newItemName.trim();
    if (!name) return;
    setEditableItems([
      ...editableItems,
      {
        name,
        requestedQty: newItemQty,
        approvedQty: newItemQty,
        itemStatus: 'approved',
      },
    ]);
    setNewItemName('');
    setNewItemQty(1);
  };

  const handleToggleDeleteItem = (index: number) => {
    const updated = [...editableItems];
    updated[index].isDeleted = !updated[index].isDeleted;
    setEditableItems(updated);
  };

  // STEP 3: Chef takes materials on the selected day (Handover)
  const handleConfirmPickup = async () => {
    if (!order) return;
    setError(null);
    try {
      const res = await api.quickPickupOrder(
        order.id,
        responsableNotes.trim() || `Materials confirmed and handed over to Chef on ${order.collection_date}`
      );

      setOrder(res.order);
      setSuccessMsg('Order confirmed & picked up! Materials are now marked as taken by the chef.');
      setTimeout(() => setSuccessMsg(null), 3500);
      onOrderUpdated(res.order);
    } catch (err: any) {
      setError(err.message || 'Failed to record handover');
    }
  };

  // STEP 4: Chef returns at any time -> mark as returned or not or missing something
  const handleSaveReturnStatus = async (outcome: 'all_good' | 'missing_items' | 'not_returned') => {
    if (!order) return;
    setError(null);
    const modalScrollEl = document.querySelector('.flex-1.overflow-y-auto') as HTMLElement | null;
    const modalTop = modalScrollEl ? modalScrollEl.scrollTop : 0;
    try {
      let issuesPayload: { itemId: number; missingQty?: number; damagedQty?: number; conditionNotes?: string }[] | undefined;

      if (outcome === 'missing_items') {
        issuesPayload = Object.entries(itemIssues).map(([id, iss]) => ({
          itemId: Number(id),
          missingQty: iss.isMissing ? iss.missingQty : 0,
          damagedQty: iss.isDamaged ? iss.damagedQty : 0,
          conditionNotes: iss.notes,
        }));
      }

      const res = await api.quickReturn(order.id, outcome, returnNotes || undefined, issuesPayload);
      setOrder(res.order);
      setShowReturnPanel(false);

      if (outcome === 'all_good') {
        setSuccessMsg('All materials marked as fully returned in good condition! Order completed.');
      } else if (outcome === 'missing_items') {
        setSuccessMsg('Return recorded with missing or damaged items flagged.');
      } else {
        setSuccessMsg('Marked as not yet returned (still with chef).');
      }

      setTimeout(() => setSuccessMsg(null), 3500);
      requestAnimationFrame(() => {
        if (modalScrollEl && modalTop > 0) modalScrollEl.scrollTop = modalTop;
      });
      onOrderUpdated(res.order);
    } catch (err: any) {
      setError(err.message || 'Failed to save return status');
    }
  };

  // Quick status change (e.g. Mark Ready for Pickup)
  const handleSetStatus = async (newStatus: OrderStatus) => {
    if (!order) return;
    try {
      const res = await api.updateOrder(order.id, {
        status: newStatus,
        responsable_notes: responsableNotes,
      });
      setOrder(res.order);
      onOrderUpdated(res.order);
    } catch (err: any) {
      setError(err.message || 'Failed to update order status');
    }
  };

  // Printable picking list
  const handlePrint = () => {
    window.print();
  };

  // Compute active step index (1-based)
  const getStepIndex = () => {
    if (!order) return 1;
    if (order.status === 'returned_completed') return 4;
    if (order.status === 'collected' || order.status === 'partially_returned') return 4;
    if (order.status === 'ready_for_collection') return 3;
    if (order.status === 'preparing' || order.status === 'under_review') return 2;
    return 1;
  };

  const currentStep = getStepIndex();

  return (
    <div className="fixed inset-0 z-50 overflow-y-auto bg-slate-950/80 backdrop-blur-xs flex items-center justify-center p-3 sm:p-4 print:p-0 print:bg-white">
      <div className="bg-white rounded-2xl max-w-4xl w-full shadow-2xl border border-slate-200 overflow-hidden flex flex-col max-h-[94vh] print:max-h-none print:shadow-none print:border-none">
        {/* Header */}
        <div className="px-6 py-4 bg-slate-900 text-white flex items-center justify-between print:bg-white print:text-black print:border-b">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-white p-1 flex items-center justify-center shrink-0 border border-slate-700/60 shadow-xs print:w-8 print:h-8 print:border-slate-300">
              <img src="/mej-logo.png" alt="MEJ Logo" className="w-full h-full object-contain" />
            </div>
            <div>
              <div className="flex items-center gap-2.5">
                <h2 className="text-lg font-bold tracking-tight text-white print:text-black">
                  Materials Order
                </h2>
                {order && <OrderStatusBadge status={order.status} />}
              </div>
              <p className="text-xs text-slate-400 print:text-slate-600 mt-0.5">
                Chef: <strong className="text-slate-200 print:text-black">{order?.chef_name}</strong> • Legion: {order?.team_name}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2 print:hidden">
            <button
              onClick={handlePrint}
              className="px-2.5 py-1.5 rounded-lg text-xs bg-slate-800 hover:bg-slate-700 text-slate-200 flex items-center gap-1.5 transition"
              title="Print picking list"
            >
              <Printer className="w-3.5 h-3.5 text-indigo-400" />
              <span className="hidden sm:inline">Print List</span>
            </button>
            <button
              onClick={onClose}
              className="p-1.5 rounded-lg text-slate-400 hover:text-white hover:bg-slate-800 transition"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        {/* 4-Step Process Bar */}
        <div className="bg-slate-50 border-b border-slate-200 px-6 py-3 print:hidden">
          <div className="grid grid-cols-4 gap-2 text-center text-[11px]">
            <div
              className={`p-2 rounded-xl transition ${
                currentStep >= 1
                  ? 'bg-indigo-50 border border-indigo-200 text-indigo-900 font-bold'
                  : 'text-slate-400'
              }`}
            >
              <span className="block text-[10px] uppercase text-indigo-600">Step 1</span>
              <span>1. Chef Made Order</span>
            </div>

            <div
              className={`p-2 rounded-xl transition ${
                currentStep >= 2
                  ? 'bg-indigo-50 border border-indigo-200 text-indigo-900 font-bold'
                  : 'text-slate-400'
              }`}
            >
              <span className="block text-[10px] uppercase text-indigo-600">Step 2</span>
              <span>2. Edit / Review</span>
            </div>

            <div
              className={`p-2 rounded-xl transition ${
                currentStep >= 3
                  ? 'bg-teal-50 border border-teal-200 text-teal-900 font-bold'
                  : 'text-slate-400'
              }`}
            >
              <span className="block text-[10px] uppercase text-teal-600">Step 3</span>
              <span>3. Take on Selected Day</span>
            </div>

            <div
              className={`p-2 rounded-xl transition ${
                currentStep >= 4
                  ? order?.status === 'returned_completed'
                    ? 'bg-emerald-50 border border-emerald-200 text-emerald-900 font-bold'
                    : 'bg-amber-50 border border-amber-200 text-amber-900 font-bold'
                  : 'text-slate-400'
              }`}
            >
              <span className="block text-[10px] uppercase text-slate-600">Step 4</span>
              <span>4. Return Status</span>
            </div>
          </div>
        </div>

        {/* Alerts & Messages */}
        {error && (
          <div className="p-3 bg-rose-50 border-b border-rose-200 text-xs text-rose-800 flex items-center gap-2">
            <AlertCircle className="w-4 h-4 text-rose-600 shrink-0" />
            <span>{error}</span>
          </div>
        )}

        {successMsg && (
          <div className="p-3 bg-emerald-50 border-b border-emerald-200 text-xs text-emerald-800 flex items-center gap-2 font-medium">
            <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
            <span>{successMsg}</span>
          </div>
        )}

        {/* Modal Body */}
        <div className="flex-1 overflow-y-auto p-6 space-y-6">
          {loading ? (
            <div className="py-12 text-center text-xs text-slate-500">Loading order information...</div>
          ) : !order ? (
            <div className="py-12 text-center text-xs text-slate-500">Order not found.</div>
          ) : (
            <>
              {/* Summary Header Cards */}
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 p-4 bg-slate-50 rounded-2xl border border-slate-200 text-xs">
                <div>
                  <span className="text-[10px] font-bold uppercase text-slate-500 block">Chef & Legion</span>
                  <strong className="text-slate-900 text-sm block mt-0.5">{order.chef_name}</strong>
                  <p className="text-slate-600 text-[11px] mt-0.5">Legion: {order.team_name}</p>
                </div>

                <div>
                  <span className="text-[10px] font-bold uppercase text-slate-500 block">
                    Step 3: Day to Take Materials
                  </span>
                  <div className="text-slate-900 font-bold text-sm mt-0.5 flex items-center gap-1.5">
                    <Calendar className="w-4 h-4 text-indigo-600" />
                    <span>{order.collection_date}</span>
                  </div>
                  <span className="text-[10px] text-slate-500 mt-0.5 block">
                    (No specific time needed — take anytime on this day)
                  </span>
                </div>

                <div>
                  <span className="text-[10px] font-bold uppercase text-slate-500 block">
                    Step 4: Return Policy
                  </span>
                  <div className="text-slate-900 font-bold text-sm mt-0.5 flex items-center gap-1.5">
                    <RotateCcw className="w-4 h-4 text-emerald-600" />
                    <span>Return at any time</span>
                  </div>
                  <span className="text-[10px] text-slate-500 mt-0.5 block">
                    No return deadline — return whenever done
                  </span>
                </div>
              </div>

              {/* ACTION CALLOUTS FOR STEPS 3 & 4 (FOR RESPONSABLES & ADMINS) */}
              {isResponsableOrAdmin && (
                <div className="space-y-3">
                  {/* STEP 3 ACTION: Handover when chef arrives */}
                  {(order.status === 'submitted' ||
                    order.status === 'under_review' ||
                    order.status === 'preparing' ||
                    order.status === 'ready_for_collection') && (
                    <div className="p-4 bg-teal-50/80 rounded-2xl border border-teal-200 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                      <div>
                        <span className="text-[10px] font-bold uppercase tracking-wider text-teal-800">
                          Step 3 Handover
                        </span>
                        <h4 className="text-xs font-bold text-teal-950 mt-0.5">
                          Chef arrives on {order.collection_date} to take materials
                        </h4>
                        <p className="text-[11px] text-teal-800">
                          Click below to confirm the chef took all approved items. No specific time needed!
                        </p>
                      </div>

                      <div className="flex flex-wrap items-center gap-2">
                        {order.status !== 'ready_for_collection' && (
                          <button
                            onClick={() => handleSetStatus('ready_for_collection')}
                            className="px-3 py-2 text-xs font-semibold bg-white text-slate-700 border border-slate-300 rounded-xl hover:bg-slate-50 transition shadow-2xs flex items-center gap-1.5 cursor-pointer"
                            title="Mark order as ready for chef to pick up later"
                          >
                            <CheckCircle2 className="w-4 h-4 text-slate-500" />
                            <span>Mark Ready Only</span>
                          </button>
                        )}
                        <button
                          onClick={handleConfirmPickup}
                          className="px-4 py-2 text-xs font-bold bg-emerald-600 hover:bg-emerald-700 active:scale-95 text-white rounded-xl shadow-xs transition flex items-center gap-1.5 cursor-pointer"
                          title="1-Click: Confirm order items and mark as picked up immediately"
                        >
                          <Truck className="w-4 h-4" />
                          <span>⚡ Confirm & Mark Picked Up</span>
                        </button>
                      </div>
                    </div>
                  )}

                  {/* STEP 4 ACTION: Return Check-in when chef brings materials back */}
                  {(order.status === 'collected' || order.status === 'partially_returned') && (
                    <div className="p-4 bg-purple-50/80 rounded-2xl border border-purple-200 space-y-3">
                      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                        <div>
                          <span className="text-[10px] font-bold uppercase tracking-wider text-purple-800">
                            Step 4 Returns
                          </span>
                          <h4 className="text-xs font-bold text-purple-950 mt-0.5">
                            Chef returns materials at any time
                          </h4>
                          <p className="text-[11px] text-purple-800">
                            Choose how the materials were returned:
                          </p>
                        </div>

                        {order.actual_collected_at && (
                          <span className="text-[11px] text-slate-500 bg-white px-2.5 py-1 rounded-lg border border-purple-200">
                            Taken by chef on {order.actual_collected_at.split(' ')[0]}
                          </span>
                        )}
                      </div>

                      {/* 3 User-friendly Return Buttons: Returned, Missing Something, or Not Returned */}
                      <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5 pt-1">
                        <button
                          onClick={() => handleSaveReturnStatus('all_good')}
                          className="p-3 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-xs flex items-center justify-center gap-2 shadow-xs transition"
                        >
                          <CheckCircle2 className="w-4 h-4" />
                          <span>All Returned (Good)</span>
                        </button>

                        <button
                          onClick={() => {
                            setReturnOutcome('missing_items');
                            setShowReturnPanel(true);
                          }}
                          className="p-3 rounded-xl bg-amber-500 hover:bg-amber-600 text-white font-bold text-xs flex items-center justify-center gap-2 shadow-xs transition"
                        >
                          <AlertTriangle className="w-4 h-4" />
                          <span>Missing Something / Damaged</span>
                        </button>

                        <button
                          onClick={() => handleSaveReturnStatus('not_returned')}
                          className="p-3 rounded-xl bg-white hover:bg-slate-100 text-slate-700 border border-slate-300 font-bold text-xs flex items-center justify-center gap-2 transition"
                        >
                          <RotateCcw className="w-4 h-4 text-slate-500" />
                          <span>Not Returned Yet</span>
                        </button>
                      </div>

                      {/* Expanded Panel if Missing Something / Damaged selected */}
                      {showReturnPanel && (
                        <div className="mt-3 p-4 bg-white rounded-xl border border-amber-300 space-y-3">
                          <h5 className="text-xs font-bold text-slate-900">
                            Specify what is missing or damaged:
                          </h5>

                          <div className="space-y-2 max-h-48 overflow-y-auto">
                            {order.items?.map((it) => {
                              const iss = itemIssues[it.id] || {
                                isMissing: false,
                                missingQty: 0,
                                isDamaged: false,
                                damagedQty: 0,
                                notes: '',
                              };

                              return (
                                <div
                                  key={it.id}
                                  className="p-2.5 bg-slate-50 rounded-xl border border-slate-200 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs"
                                >
                                  <div>
                                    <strong className="text-slate-900">{it.material_name}</strong>
                                    <span className="text-[11px] text-slate-500 ml-2">
                                      (Handed out: {it.handed_over_qty > 0 ? it.handed_over_qty : it.approved_qty})
                                    </span>
                                  </div>

                                  <div className="flex items-center gap-3">
                                    <label className="flex items-center gap-1.5 text-rose-700 font-semibold cursor-pointer">
                                      <input
                                        type="checkbox"
                                        checked={iss.isMissing}
                                        onChange={(e) =>
                                          setItemIssues({
                                            ...itemIssues,
                                            [it.id]: {
                                              ...iss,
                                              isMissing: e.target.checked,
                                              missingQty: e.target.checked ? 1 : 0,
                                            },
                                          })
                                        }
                                        className="rounded text-rose-600"
                                      />
                                      <span>Missing</span>
                                    </label>

                                    {iss.isMissing && (
                                      <input
                                        type="number"
                                        min="1"
                                        max={it.handed_over_qty || it.approved_qty}
                                        value={iss.missingQty}
                                        onChange={(e) =>
                                          setItemIssues({
                                            ...itemIssues,
                                            [it.id]: {
                                              ...iss,
                                              missingQty: parseInt(e.target.value) || 1,
                                            },
                                          })
                                        }
                                        className="w-14 p-1 text-center border border-rose-300 rounded font-bold"
                                        title="Missing quantity"
                                      />
                                    )}

                                    <input
                                      type="text"
                                      placeholder="Notes (optional)"
                                      value={iss.notes}
                                      onChange={(e) =>
                                        setItemIssues({
                                          ...itemIssues,
                                          [it.id]: {
                                            ...iss,
                                            notes: e.target.value,
                                          },
                                        })
                                      }
                                      className="text-xs p-1 border border-slate-300 rounded w-36"
                                    />
                                  </div>
                                </div>
                              );
                            })}
                          </div>

                          <div>
                            <label className="text-[11px] font-bold text-slate-700 block mb-1">
                              General Return Note / Remarks:
                            </label>
                            <input
                              type="text"
                              placeholder="e.g. 1 ball lost during game, chef notified and will check again..."
                              value={returnNotes}
                              onChange={(e) => setReturnNotes(e.target.value)}
                              className="w-full text-xs p-2 border border-slate-300 rounded-xl"
                            />
                          </div>

                          <div className="flex items-center justify-end gap-2 pt-1">
                            <button
                              onClick={() => setShowReturnPanel(false)}
                              className="px-3 py-1.5 text-xs text-slate-600 hover:bg-slate-100 rounded-lg"
                            >
                              Cancel
                            </button>
                            <button
                              onClick={() => handleSaveReturnStatus('missing_items')}
                              className="px-4 py-2 bg-amber-600 hover:bg-amber-700 text-white font-bold text-xs rounded-xl transition shadow-xs"
                            >
                              Save Return with Issues
                            </button>
                          </div>
                        </div>
                      )}
                    </div>
                  )}

                  {/* Fully Returned Notice */}
                  {order.status === 'returned_completed' && (
                    <div className="p-4 bg-emerald-50 rounded-2xl border border-emerald-300 flex items-center justify-between">
                      <div className="flex items-center gap-2.5">
                        <CheckCircle2 className="w-5 h-5 text-emerald-600" />
                        <div>
                          <strong className="text-xs text-emerald-950 block">All Materials Returned</strong>
                          <span className="text-[11px] text-emerald-800">
                            Completed on {order.actual_returned_at ? order.actual_returned_at.split(' ')[0] : 'record'}
                          </span>
                        </div>
                      </div>

                      <button
                        onClick={() => handleSaveReturnStatus('not_returned')}
                        className="px-2.5 py-1 text-[11px] text-slate-600 hover:bg-emerald-100 rounded-lg transition"
                      >
                        Reopen Return
                      </button>
                    </div>
                  )}
                </div>
              )}

              {/* Chef Notes & Depot Responsable Notes */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
                {/* Chef Notes Card */}
                <div className="p-3.5 bg-blue-50/70 rounded-xl border border-blue-200 flex flex-col justify-between">
                  <div>
                    <div className="flex items-center justify-between mb-1.5">
                      <span className="font-bold text-blue-950 flex items-center gap-1.5 text-xs">
                        <FileEdit className="w-4 h-4 text-blue-600" />
                        <span>Chef's Order Notes & Instructions</span>
                      </span>
                      {(currentUser.id === order.chef_id || isResponsableOrAdmin) && !isEditingChefNotes && (
                        <button
                          type="button"
                          onClick={() => {
                            setChefNotesInput(order.chef_notes || '');
                            setIsEditingChefNotes(true);
                          }}
                          className="px-2 py-0.5 rounded-md text-[11px] font-bold text-blue-700 bg-white border border-blue-300 hover:bg-blue-50 transition cursor-pointer flex items-center gap-1 shadow-2xs"
                        >
                          <FileEdit className="w-3 h-3" />
                          <span>{order.chef_notes ? 'Edit Note' : '+ Add Note'}</span>
                        </button>
                      )}
                    </div>

                    {isEditingChefNotes ? (
                      <div className="space-y-2 mt-2">
                        <textarea
                          rows={3}
                          value={chefNotesInput}
                          onChange={(e) => setChefNotesInput(e.target.value)}
                          className="w-full text-xs p-2.5 border border-blue-300 rounded-lg bg-white focus:ring-1 focus:ring-blue-500 leading-relaxed"
                          autoFocus
                        />
                        <div className="flex items-center justify-end gap-2">
                          <button
                            type="button"
                            onClick={() => setIsEditingChefNotes(false)}
                            className="px-2.5 py-1 text-[11px] font-semibold text-slate-600 hover:bg-blue-100/50 rounded-md transition"
                          >
                            Cancel
                          </button>
                          <button
                            type="button"
                            onClick={handleSaveChefNotes}
                            disabled={savingChefNotes}
                            className="px-3 py-1 bg-blue-600 hover:bg-blue-700 text-white text-[11px] font-bold rounded-md transition shadow-2xs flex items-center gap-1 cursor-pointer disabled:opacity-50"
                          >
                            <Save className="w-3 h-3" />
                            <span>{savingChefNotes ? 'Saving...' : 'Save Note'}</span>
                          </button>
                        </div>
                      </div>
                    ) : order.chef_notes ? (
                      <p className="text-blue-950 mt-1 whitespace-pre-line leading-relaxed font-medium">
                        {order.chef_notes}
                      </p>
                    ) : (
                      <div className="mt-1 flex items-center justify-between text-slate-500">
                        <span className="text-[11px] italic">No special notes added yet by the chef.</span>
                        {currentUser.id === order.chef_id && (
                          <button
                            type="button"
                            onClick={() => {
                              setChefNotesInput('');
                              setIsEditingChefNotes(true);
                            }}
                            className="text-[11px] font-bold text-indigo-600 hover:text-indigo-800 underline cursor-pointer"
                          >
                            Click to add a note
                          </button>
                        )}
                      </div>
                    )}
                  </div>
                </div>

                {/* Salle Matériel Note Card */}
                <div className="p-3.5 bg-amber-50/70 rounded-xl border border-amber-200">
                  <span className="font-bold text-amber-950 block text-xs mb-1">
                    Note Salle Matériel (Visible au Chef)
                  </span>
                  {isEditingItems && isResponsableOrAdmin ? (
                    <textarea
                      rows={2}
                      value={responsableNotes}
                      onChange={(e) => setResponsableNotes(e.target.value)}
                      placeholder="Add notes for the chef (e.g. please pick up at Salle Matériel, return by Sunday)..."
                      className="w-full text-xs p-1.5 mt-1 border border-amber-300 rounded-lg bg-white"
                    />
                  ) : (
                    <p className="text-amber-900 mt-1 leading-relaxed">
                      {order.responsable_notes || 'No special notes from the materials team.'}
                    </p>
                  )}
                </div>
              </div>

              {/* STEP 2: Items List & Easy Responsable Editing */}
              <div className="space-y-3">
                <div className="flex items-center justify-between">
                  <div>
                    <h3 className="text-xs font-bold uppercase tracking-wider text-slate-800">
                      Materials Requested ({order.items?.length || 0} items)
                    </h3>
                    <p className="text-[11px] text-slate-500">
                      {isEditingItems
                        ? 'Edit quantities, add or remove items as needed'
                        : 'Items requested freely by the chef'}
                    </p>
                  </div>

                  {isResponsableOrAdmin && (
                    <div>
                      {isEditingItems ? (
                        <div className="flex items-center gap-2">
                          <button
                            onClick={() => {
                              setIsEditingItems(false);
                              loadOrder();
                            }}
                            className="px-2.5 py-1 text-xs text-slate-600 hover:bg-slate-100 rounded-lg font-medium"
                          >
                            Cancel
                          </button>
                          <button
                            onClick={handleSaveItemEdits}
                            className="px-3.5 py-1.5 text-xs bg-indigo-600 text-white rounded-xl font-bold flex items-center gap-1 shadow-xs hover:bg-indigo-700 transition"
                          >
                            <Save className="w-3.5 h-3.5" />
                            <span>Save Changes</span>
                          </button>
                        </div>
                      ) : (
                        <button
                          onClick={() => setIsEditingItems(true)}
                          className="px-3 py-1.5 text-xs text-indigo-700 bg-indigo-50 hover:bg-indigo-100 border border-indigo-200 rounded-xl font-bold flex items-center gap-1.5 transition"
                        >
                          <FileEdit className="w-3.5 h-3.5" />
                          <span>Edit Order Items</span>
                        </button>
                      )}
                    </div>
                  )}
                </div>

                {/* Items List */}
                <div className="border border-slate-200 rounded-xl overflow-hidden shadow-xs bg-white divide-y divide-slate-100">
                  {isEditingItems ? (
                    // EDIT MODE
                    <div className="p-3 space-y-3">
                      <div className="space-y-2">
                        {editableItems.map((item, idx) => (
                          <div
                            key={idx}
                            className={`p-2.5 rounded-xl border flex items-center justify-between gap-3 text-xs transition ${
                              item.isDeleted ? 'bg-rose-50/50 border-rose-200 opacity-60' : 'bg-slate-50 border-slate-200'
                            }`}
                          >
                            <div className="flex-1 min-w-0">
                              <span
                                className={`font-semibold text-slate-900 block truncate ${
                                  item.isDeleted ? 'line-through text-slate-400' : ''
                                }`}
                              >
                                {item.name}
                              </span>
                              <span className="text-[10px] text-slate-500">
                                Requested: {item.requestedQty}
                              </span>
                            </div>

                            {!item.isDeleted && (
                              <div className="flex items-center gap-2">
                                <label className="text-[11px] text-slate-600">Approved Qty:</label>
                                <input
                                  type="number"
                                  min="0"
                                  value={item.approvedQty}
                                  onChange={(e) => {
                                    const updated = [...editableItems];
                                    updated[idx].approvedQty = parseInt(e.target.value) || 0;
                                    setEditableItems(updated);
                                  }}
                                  className="w-16 p-1 text-center font-bold border border-indigo-300 rounded-lg text-xs"
                                />
                              </div>
                            )}

                            <button
                              type="button"
                              onClick={() => handleToggleDeleteItem(idx)}
                              className={`p-1.5 rounded-lg text-xs transition ${
                                item.isDeleted
                                  ? 'text-indigo-600 hover:bg-indigo-50'
                                  : 'text-slate-400 hover:text-rose-600 hover:bg-rose-50'
                              }`}
                              title={item.isDeleted ? 'Undo removal' : 'Remove item from order'}
                            >
                              {item.isDeleted ? 'Undo' : <Trash2 className="w-4 h-4" />}
                            </button>
                          </div>
                        ))}
                      </div>

                      {/* Add new item row */}
                      <div className="pt-2 border-t border-slate-200 flex gap-2">
                        <input
                          type="text"
                          placeholder="Add new item to this order..."
                          value={newItemName}
                          onChange={(e) => setNewItemName(e.target.value)}
                          onKeyDown={(e) => {
                            if (e.key === 'Enter') {
                              e.preventDefault();
                              handleAddNewItemToOrder();
                            }
                          }}
                          className="flex-1 text-xs p-2 border border-slate-300 rounded-xl focus:border-indigo-600"
                        />
                        <input
                          type="number"
                          min="1"
                          value={newItemQty}
                          onChange={(e) => setNewItemQty(parseInt(e.target.value) || 1)}
                          className="w-16 text-center text-xs p-2 border border-slate-300 rounded-xl font-bold"
                          title="Quantity"
                        />
                        <button
                          type="button"
                          onClick={handleAddNewItemToOrder}
                          className="px-3 py-2 bg-indigo-600 hover:bg-indigo-700 text-white font-bold rounded-xl text-xs flex items-center gap-1 transition"
                        >
                          <Plus className="w-4 h-4" />
                          <span>Add</span>
                        </button>
                      </div>
                    </div>
                  ) : (
                    // VIEW MODE
                    <table className="w-full text-left text-xs border-collapse">
                      <thead className="bg-slate-100/80 text-slate-700 font-bold border-b border-slate-200">
                        <tr>
                          <th className="p-3">Item Description</th>
                          <th className="p-3 text-center">Requested</th>
                          <th className="p-3 text-center">Approved</th>
                          <th className="p-3 text-center">Handed Over</th>
                          <th className="p-3 text-center">Return Status</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100">
                        {order.items?.map((item) => (
                          <tr key={item.id} className="hover:bg-slate-50/70 transition">
                            <td className="p-3">
                              <div className="font-semibold text-slate-900">{item.material_name}</div>
                              {item.notes && (
                                <div className="text-[10px] text-slate-500 mt-0.5">{item.notes}</div>
                              )}
                            </td>

                            <td className="p-3 text-center font-bold text-slate-700">
                              {item.requested_qty}
                            </td>

                            <td className="p-3 text-center font-bold text-indigo-700">
                              {item.approved_qty}
                            </td>

                            <td className="p-3 text-center text-teal-800 font-semibold">
                              {item.handed_over_qty > 0 ? item.handed_over_qty : '-'}
                            </td>

                            <td className="p-3 text-center">
                              {item.missing_damaged_qty > 0 ? (
                                <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-rose-100 text-rose-800 border border-rose-300">
                                  {item.missing_damaged_qty} Missing/Dmg
                                </span>
                              ) : item.returned_qty > 0 ? (
                                <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-emerald-100 text-emerald-800">
                                  ✓ Returned
                                </span>
                              ) : order.status === 'collected' ? (
                                <span className="px-2 py-0.5 rounded-full text-[10px] font-semibold bg-blue-50 text-blue-700">
                                  With Chef
                                </span>
                              ) : (
                                <span className="text-slate-400 text-[11px]">-</span>
                              )}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  )}
                </div>
              </div>

              {/* Order History Timeline */}
              <div className="space-y-2 pt-2">
                <button
                  type="button"
                  onClick={() => setActiveTab(activeTab === 'history' ? 'overview' : 'history')}
                  className="text-xs font-bold text-slate-600 hover:text-slate-900 flex items-center gap-1.5 transition"
                >
                  <History className="w-3.5 h-3.5 text-slate-500" />
                  <span>
                    {activeTab === 'history' ? 'Hide Audit History' : `View Order Audit History (${order.history?.length || 0})`}
                  </span>
                </button>

                {activeTab === 'history' && (
                  <div className="border border-slate-200 rounded-xl p-3 divide-y divide-slate-100 bg-slate-50 max-h-56 overflow-y-auto">
                    {order.history && order.history.length > 0 ? (
                      order.history.map((h) => (
                        <div key={h.id} className="py-2 text-xs flex items-start gap-2.5">
                          <History className="w-3.5 h-3.5 text-slate-400 mt-0.5 shrink-0" />
                          <div className="flex-1">
                            <div className="flex items-center justify-between">
                              <span className="font-semibold text-slate-900">{h.details}</span>
                              <span className="text-[10px] text-slate-500">
                                {new Date(h.created_at).toLocaleString()}
                              </span>
                            </div>
                            <div className="text-[10px] text-slate-500 mt-0.5">
                              By <strong>{h.changed_by_name}</strong>
                            </div>
                          </div>
                        </div>
                      ))
                    ) : (
                      <p className="text-slate-500 text-xs text-center py-2">No history recorded yet.</p>
                    )}
                  </div>
                )}
              </div>
            </>
          )}
        </div>

        {/* Footer */}
        <div className="px-6 py-3.5 bg-slate-50 border-t border-slate-200 flex items-center justify-between print:hidden">
          <div>
            {onDuplicateOrder && order && (
              <button
                onClick={() => {
                  onDuplicateOrder(order);
                  onClose();
                }}
                className="text-xs text-indigo-600 hover:text-indigo-800 font-semibold flex items-center gap-1.5 transition"
              >
                <ArrowRight className="w-3.5 h-3.5" />
                <span>Reorder / Duplicate</span>
              </button>
            )}
          </div>

          <div className="flex items-center gap-2">
            {onOpenIssueWarning && isResponsableOrAdmin && order && (
              <button
                onClick={() => onOpenIssueWarning(order)}
                className="px-3 py-1.5 text-xs text-rose-700 bg-rose-50 hover:bg-rose-100 border border-rose-200 rounded-xl font-bold flex items-center gap-1 transition"
              >
                <AlertTriangle className="w-3.5 h-3.5 text-rose-600" />
                <span>Issue Warning</span>
              </button>
            )}

            <button
              onClick={onClose}
              className="px-4 py-2 rounded-xl text-xs font-semibold bg-slate-200 hover:bg-slate-300 text-slate-800 transition"
            >
              Close
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
