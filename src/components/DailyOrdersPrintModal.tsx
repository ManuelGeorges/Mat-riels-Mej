import React, { useState, useEffect } from 'react';
import { Order, User } from '../types';
import { api } from '../lib/api';
import {
  Printer,
  Calendar,
  X,
  Package,
  CheckCircle2,
  AlertCircle,
  FileText,
  UserCheck,
} from 'lucide-react';
import { OrderStatusBadge } from './OrderStatusBadge';

interface Props {
  isOpen: boolean;
  onClose: () => void;
  currentUser: User;
  initialDate?: string;
}

export const DailyOrdersPrintModal: React.FC<Props> = ({
  isOpen,
  onClose,
  currentUser,
  initialDate,
}) => {
  // Default to today's date formatted as YYYY-MM-DD
  const todayStr = new Date().toISOString().split('T')[0];
  const [selectedDate, setSelectedDate] = useState<string>(initialDate || todayStr);
  const [orders, setOrders] = useState<Order[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (initialDate) {
      setSelectedDate(initialDate);
    }
  }, [initialDate]);

  useEffect(() => {
    if (!isOpen) return;

    setLoading(true);
    setError(null);

    api
      .getOrders({ collectionDate: selectedDate })
      .then((res) => {
        setOrders(res.orders);
      })
      .catch((err: any) => {
        setError(err.message || 'Failed to load orders for this date');
      })
      .finally(() => {
        setLoading(false);
      });
  }, [isOpen, selectedDate]);

  if (!isOpen) return null;

  const handlePrint = () => {
    window.print();
  };

  // Quick date jump helpers
  const setDateOffset = (days: number) => {
    const d = new Date();
    d.setDate(d.getDate() + days);
    setSelectedDate(d.toISOString().split('T')[0]);
  };

  const setNextWeekend = (dayOfWeek: number) => { // 6 = Saturday, 0 = Sunday
    const d = new Date();
    const currentDay = d.getDay();
    const distance = (dayOfWeek + 7 - currentDay) % 7 || 7;
    d.setDate(d.getDate() + distance);
    setSelectedDate(d.toISOString().split('T')[0]);
  };

  const totalItemsCount = orders.reduce((sum, o) => {
    return sum + (o.items?.reduce((iSum, it) => iSum + (it.approved_qty || it.requested_qty || 0), 0) || 0);
  }, 0);

  const formattedDisplayDate = new Date(selectedDate + 'T00:00:00').toLocaleDateString(undefined, {
    weekday: 'long',
    year: 'numeric',
    month: 'long',
    day: 'numeric',
  });

  return (
    <div className="fixed inset-0 z-50 overflow-y-auto bg-slate-950/85 backdrop-blur-xs flex items-center justify-center p-2 sm:p-4 print:p-0 print:bg-white print:static print:inset-auto">
      {/* Modal Card */}
      <div className="bg-white rounded-2xl max-w-4xl w-full shadow-2xl border border-slate-200 overflow-hidden flex flex-col max-h-[95vh] print:max-h-none print:shadow-none print:border-none print:w-full">
        
        {/* Top Controls Bar - Hidden when printing */}
        <div className="px-6 py-4 bg-slate-900 text-white flex flex-col sm:flex-row sm:items-center justify-between gap-4 print:hidden">
          <div className="flex items-center gap-3">
            <div className="p-2 bg-indigo-600 rounded-xl">
              <Printer className="w-5 h-5 text-white" />
            </div>
            <div>
              <h2 className="text-base font-bold text-white">Daily Materials Orders Manifest</h2>
              <p className="text-xs text-slate-400">
                Print pickup slips & packing checklist for materials depot operations
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <button
              onClick={handlePrint}
              disabled={orders.length === 0}
              className="px-4 py-2 bg-indigo-600 hover:bg-indigo-700 text-white rounded-xl text-xs font-bold transition flex items-center gap-2 shadow-sm disabled:opacity-50 cursor-pointer"
            >
              <Printer className="w-4 h-4" />
              <span>Print Sheet / Save PDF</span>
            </button>
            <button
              onClick={onClose}
              className="p-1.5 rounded-lg text-slate-400 hover:text-white hover:bg-slate-800 transition cursor-pointer"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        {/* Date Selection Bar - Hidden when printing */}
        <div className="p-4 bg-slate-50 border-b border-slate-200 flex flex-wrap items-center justify-between gap-3 print:hidden">
          <div className="flex items-center gap-2">
            <Calendar className="w-4 h-4 text-indigo-600 shrink-0" />
            <label className="text-xs font-bold text-slate-700">Select Collection Date:</label>
            <input
              type="date"
              value={selectedDate}
              onChange={(e) => setSelectedDate(e.target.value)}
              className="px-3 py-1.5 text-xs font-bold rounded-xl border border-slate-300 bg-white focus:border-indigo-600"
            />
          </div>

          {/* Quick presets */}
          <div className="flex flex-wrap items-center gap-1.5 text-xs">
            <span className="text-[11px] text-slate-400 font-semibold mr-1">Quick:</span>
            <button
              onClick={() => setDateOffset(0)}
              className={`px-2.5 py-1 rounded-lg text-[11px] font-semibold border transition ${
                selectedDate === todayStr
                  ? 'bg-indigo-600 text-white border-indigo-600'
                  : 'bg-white text-slate-700 border-slate-200 hover:bg-slate-100'
              }`}
            >
              Today
            </button>
            <button
              onClick={() => setDateOffset(1)}
              className="px-2.5 py-1 rounded-lg text-[11px] font-semibold bg-white text-slate-700 border border-slate-200 hover:bg-slate-100 transition"
            >
              Tomorrow
            </button>
            <button
              onClick={() => setNextWeekend(6)}
              className="px-2.5 py-1 rounded-lg text-[11px] font-semibold bg-white text-slate-700 border border-slate-200 hover:bg-slate-100 transition"
            >
              Next Saturday
            </button>
            <button
              onClick={() => setNextWeekend(0)}
              className="px-2.5 py-1 rounded-lg text-[11px] font-semibold bg-white text-slate-700 border border-slate-200 hover:bg-slate-100 transition"
            >
              Next Sunday
            </button>
          </div>
        </div>

        {/* Printable Document Content */}
        <div className="flex-1 overflow-y-auto p-6 sm:p-8 space-y-6 print:p-0 print:overflow-visible">
          {/* Printable Manifest Header */}
          <div className="border-b-2 border-slate-900 pb-4 flex flex-col sm:flex-row sm:items-end justify-between gap-4">
            <div>
              <div className="flex items-center gap-2">
                <span className="text-xs font-bold uppercase tracking-widest text-indigo-700">
                  Mouvement Eucharistique des Jeunes (MEJ)
                </span>
              </div>
              <h1 className="text-xl sm:text-2xl font-black text-slate-950 mt-1">
                Depot Materials Order Sheet
              </h1>
              <p className="text-xs text-slate-600 mt-0.5">
                Daily preparation, collection, and packing manifest
              </p>
            </div>

            <div className="text-right sm:text-right">
              <div className="text-sm font-bold text-slate-950 font-mono">
                {formattedDisplayDate}
              </div>
              <div className="text-xs text-slate-500 mt-0.5">
                Printed: {new Date().toLocaleDateString()} {new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
              </div>
            </div>
          </div>

          {/* Quick Metrics Bar */}
          <div className="grid grid-cols-3 gap-3 p-3 bg-slate-50 rounded-xl border border-slate-200 text-xs print:border-slate-400 print:bg-slate-100">
            <div>
              <span className="text-[10px] uppercase text-slate-500 font-bold block">Scheduled Orders:</span>
              <span className="text-base font-bold text-slate-900">{orders.length} orders</span>
            </div>
            <div>
              <span className="text-[10px] uppercase text-slate-500 font-bold block">Total Items to Pack:</span>
              <span className="text-base font-bold text-indigo-700">{totalItemsCount} units</span>
            </div>
            <div>
              <span className="text-[10px] uppercase text-slate-500 font-bold block">Depot Location:</span>
              <span className="text-base font-bold text-slate-900 truncate">
                {currentUser.assigned_locations || 'Central Depot'}
              </span>
            </div>
          </div>

          {/* Loading or Error */}
          {loading ? (
            <div className="py-12 text-center text-xs text-slate-500">
              Loading orders for {selectedDate}...
            </div>
          ) : error ? (
            <div className="p-4 bg-amber-50 rounded-xl border border-amber-200 text-xs text-amber-900 flex items-center gap-2">
              <AlertCircle className="w-4 h-4 text-amber-700 shrink-0" />
              <span>{error}</span>
            </div>
          ) : orders.length === 0 ? (
            <div className="py-12 text-center text-xs text-slate-500 space-y-2 print:py-6">
              <Package className="w-8 h-8 text-slate-300 mx-auto" />
              <p className="font-semibold text-slate-700">No orders scheduled for collection on this day.</p>
              <p className="text-[11px] text-slate-400">
                Select another date using the date picker above.
              </p>
            </div>
          ) : (
            /* Orders List */
            <div className="space-y-6">
              {orders.map((ord, idx) => (
                <div
                  key={ord.id}
                  className="rounded-2xl border-2 border-slate-300 p-5 bg-white space-y-4 print:break-inside-avoid print:border-slate-400 print:p-4 print:rounded-lg"
                >
                  {/* Order Card Header */}
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between pb-3 border-b border-slate-200 gap-2">
                    <div>
                      <div className="flex items-center gap-2.5">
                        <span className="font-bold text-sm text-slate-950">
                          Order #{idx + 1}
                        </span>
                        <OrderStatusBadge status={ord.status} size="sm" />
                      </div>
                      <div className="text-xs font-bold text-slate-800 mt-1">
                        Chef: <span className="font-black text-slate-950">{ord.chef_name}</span> • Legion:{' '}
                        <span className="text-indigo-700 font-black">{ord.team_name}</span>
                      </div>
                    </div>

                    <div className="text-left sm:text-right text-xs">
                      <div className="text-slate-600">
                        Collection Day:{' '}
                        <strong className="text-slate-900 font-mono font-bold">
                          {ord.collection_date}
                        </strong>
                      </div>
                      <div className="text-[11px] text-slate-500">
                        Return: Open return (anytime)
                      </div>
                    </div>
                  </div>

                  {/* Items Packing Checklist */}
                  <div className="space-y-2">
                    <div className="text-[11px] font-bold uppercase tracking-wider text-slate-700 flex items-center justify-between">
                      <span>Materials Checklist:</span>
                      <span className="text-slate-400 font-normal">Check box upon packing [✓]</span>
                    </div>

                    <div className="border border-slate-200 rounded-xl overflow-hidden print:border-slate-300">
                      <table className="w-full text-xs text-left">
                        <thead className="bg-slate-100 text-[10px] uppercase font-bold text-slate-700 border-b border-slate-200 print:bg-slate-200">
                          <tr>
                            <th className="py-2 px-3 w-10 text-center">Pack</th>
                            <th className="py-2 px-3">Item Description</th>
                            <th className="py-2 px-3 w-20 text-center">Qty</th>
                            <th className="py-2 px-3 w-32">Depot Location</th>
                            <th className="py-2 px-3 w-24">Status</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-100">
                          {ord.items && ord.items.length > 0 ? (
                            ord.items.map((it) => (
                              <tr key={it.id} className="hover:bg-slate-50 print:hover:bg-white">
                                <td className="py-2.5 px-3 text-center">
                                  {/* Paper Checkbox */}
                                  <div className="w-4 h-4 border-2 border-slate-400 rounded mx-auto print:border-slate-950" />
                                </td>
                                <td className="py-2.5 px-3">
                                  <div className="font-bold text-slate-900">{it.material_name}</div>
                                  {it.notes && (
                                    <div className="text-[10px] text-slate-500 italic mt-0.5">
                                      Note: {it.notes}
                                    </div>
                                  )}
                                </td>
                                <td className="py-2.5 px-3 text-center font-bold text-slate-900 font-mono">
                                  {it.approved_qty || it.requested_qty}x
                                </td>
                                <td className="py-2.5 px-3 text-slate-600 text-[11px]">
                                  {it.storage_location || 'Central Depot'}
                                </td>
                                <td className="py-2.5 px-3 text-[10px] text-slate-500 uppercase font-semibold">
                                  {it.item_status || 'Approved'}
                                </td>
                              </tr>
                            ))
                          ) : (
                            <tr>
                              <td colSpan={5} className="py-3 px-3 text-slate-500 italic">
                                {ord.chef_notes || 'No items listed'}
                              </td>
                            </tr>
                          )}
                        </tbody>
                      </table>
                    </div>
                  </div>

                  {/* Chef Notes / Special Instructions */}
                  {ord.chef_notes && (
                    <div className="p-2.5 bg-slate-50 rounded-xl border border-slate-200 text-xs text-slate-700 print:bg-slate-100">
                      <strong className="text-slate-900">Chef's Notes & Instructions:</strong> {ord.chef_notes}
                    </div>
                  )}

                  {/* Handover & Sign-Off Section */}
                  <div className="pt-3 border-t border-slate-200 grid grid-cols-1 sm:grid-cols-2 gap-4 text-xs">
                    <div className="space-y-1">
                      <span className="text-[10px] uppercase font-bold text-slate-500 block">
                        Prepared by (Depot Staff):
                      </span>
                      <div className="border-b border-dashed border-slate-400 pt-5 text-slate-400 text-[11px]">
                        Signature & Date
                      </div>
                    </div>

                    <div className="space-y-1">
                      <span className="text-[10px] uppercase font-bold text-slate-500 block">
                        Collected by (Chef / Legion Leader):
                      </span>
                      <div className="border-b border-dashed border-slate-400 pt-5 text-slate-400 text-[11px]">
                        Signature: {ord.chef_name}
                      </div>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          )}

          {/* Print Footer */}
          <div className="pt-4 border-t border-slate-300 text-[10px] text-slate-500 text-center print:block">
            MEJ Materials Depot Management • #لو_عايز_عده_كلم_ولاد_الحتة • Total Orders: {orders.length}
          </div>
        </div>

        {/* Modal Bottom Footer (Hidden on print) */}
        <div className="px-6 py-3.5 bg-slate-100 border-t border-slate-200 flex items-center justify-between text-xs print:hidden">
          <span className="text-slate-600 font-medium">
            Found <strong>{orders.length}</strong> orders scheduled for {selectedDate}
          </span>
          <div className="flex items-center gap-2">
            <button
              onClick={onClose}
              className="px-4 py-2 rounded-xl text-slate-600 hover:bg-slate-200 font-semibold transition"
            >
              Close
            </button>
            <button
              onClick={handlePrint}
              disabled={orders.length === 0}
              className="px-5 py-2 bg-indigo-600 hover:bg-indigo-700 text-white rounded-xl font-bold transition flex items-center gap-1.5 shadow-xs disabled:opacity-50"
            >
              <Printer className="w-4 h-4" />
              <span>Print All Orders</span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
