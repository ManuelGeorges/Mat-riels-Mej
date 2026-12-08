import React, { useState, useEffect } from 'react';
import { User } from '../types';
import { api } from '../lib/api';
import {
  FileBarChart2,
  FileDown,
  TrendingUp,
  AlertTriangle,
  Package,
  Layers,
  Calendar,
  Trash2,
  CheckCircle2,
  X,
  AlertOctagon,
  FileSpreadsheet,
} from 'lucide-react';

interface Props {
  currentUser: User;
  onOpenSpreadsheetDb?: () => void;
}

export const ReportsView: React.FC<Props> = ({ currentUser, onOpenSpreadsheetDb }) => {
  const [popularMaterials, setPopularMaterials] = useState<any[]>([]);
  const [lossDamage, setLossDamage] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [showClearOrdersModal, setShowClearOrdersModal] = useState(false);
  const [clearing, setClearing] = useState(false);
  const [actionMessage, setActionMessage] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);

  const loadReports = () => {
    setLoading(true);
    Promise.all([api.getPopularMaterials(), api.getLossDamage()])
      .then(([popRes, lossRes]) => {
        setPopularMaterials(popRes.popular || []);
        setLossDamage(lossRes.lossDamage || []);
      })
      .catch(console.error)
      .finally(() => setLoading(false));
  };

  useEffect(() => {
    loadReports();
  }, []);

  const handleConfirmClearOrders = async () => {
    setClearing(true);
    setActionError(null);
    try {
      const res = await api.clearAllOrders();
      setActionMessage(res.message || 'Orders ledger cleared. Fresh state ready for new orders.');
      setShowClearOrdersModal(false);
      loadReports();
      setTimeout(() => setActionMessage(null), 6000);
    } catch (err: any) {
      setActionError(err.message || 'Failed to clear orders ledger.');
    } finally {
      setClearing(false);
    }
  };

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-xl font-bold text-slate-900">Analytics, Reporting & CSV Exports</h1>
          <p className="text-xs text-slate-500">
            Insights on popular equipment, loss rates, and data exports for financial accounting and replenishment
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => api.downloadDatabaseExcel().catch((err) => setActionError(err.message))}
            className="px-3.5 py-2 rounded-xl bg-teal-600 hover:bg-teal-700 text-white font-bold text-xs flex items-center gap-2 shadow-xs cursor-pointer"
          >
            <FileDown className="w-4 h-4" />
            <span>Download Full Excel (.xlsx)</span>
          </button>
          {onOpenSpreadsheetDb && (
            <button
              type="button"
              onClick={onOpenSpreadsheetDb}
              className="px-3.5 py-2 rounded-xl bg-emerald-50 hover:bg-emerald-100 text-emerald-800 border border-emerald-200 font-bold text-xs flex items-center gap-2 cursor-pointer"
            >
              <FileSpreadsheet className="w-4 h-4" />
              <span>Google Sheets DB</span>
            </button>
          )}
        </div>
      </div>

      {/* Notifications */}
      {actionMessage && (
        <div className="p-3 bg-emerald-50 border border-emerald-200 text-xs text-emerald-800 rounded-xl flex items-center justify-between shadow-xs">
          <div className="flex items-center gap-2">
            <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
            <span className="font-semibold">{actionMessage}</span>
          </div>
          <button onClick={() => setActionMessage(null)} className="text-emerald-700 hover:text-emerald-900">
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {/* Export Action Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        {/* Orders Ledger CSV Card */}
        <div className="p-4 bg-white rounded-2xl border border-slate-200 shadow-xs flex flex-col justify-between space-y-3">
          <div>
            <div className="flex items-center justify-between">
              <span className="font-bold text-sm text-slate-900 block">Orders Ledger CSV</span>
              <span className="px-2 py-0.5 rounded text-[10px] font-bold bg-slate-100 text-slate-600">
                Live Data
              </span>
            </div>
            <p className="text-xs text-slate-500 mt-1">
              Complete history of all requested, approved, and returned material orders with timestamps.
            </p>
          </div>
          <div className="space-y-2">
            <button
              onClick={() => api.downloadOrdersCsv()}
              className="w-full py-2 bg-indigo-50 hover:bg-indigo-100 text-indigo-700 font-bold text-xs rounded-xl border border-indigo-200 transition flex items-center justify-center gap-2"
            >
              <FileDown className="w-4 h-4" />
              <span>Download Orders CSV</span>
            </button>
            {currentUser.role === 'admin' && (
              <button
                onClick={() => setShowClearOrdersModal(true)}
                className="w-full py-1.5 bg-rose-50 hover:bg-rose-100 text-rose-700 font-bold text-[11px] rounded-xl border border-rose-200 transition flex items-center justify-center gap-1.5 cursor-pointer shadow-2xs"
                title="Wipe previous test orders and reset ledger for new live orders"
              >
                <Trash2 className="w-3.5 h-3.5" />
                <span>Clear All Orders</span>
              </button>
            )}
          </div>
        </div>

        {/* Inventory Catalog CSV Card */}
        <div className="p-4 bg-white rounded-2xl border border-slate-200 shadow-xs flex flex-col justify-between space-y-3">
          <div>
            <span className="font-bold text-sm text-slate-900 block">Inventory Catalog CSV</span>
            <p className="text-xs text-slate-500 mt-1">
              Current snapshot of total, available, borrowed, and damaged stocks with storage locations.
            </p>
          </div>
          <button
            onClick={() => api.downloadInventoryCsv()}
            className="w-full py-2 bg-teal-50 hover:bg-teal-100 text-teal-700 font-bold text-xs rounded-xl border border-teal-200 transition flex items-center justify-center gap-2"
          >
            <FileDown className="w-4 h-4" />
            <span>Download Inventory CSV</span>
          </button>
        </div>

        {/* Warnings & Infractions CSV Card */}
        <div className="p-4 bg-white rounded-2xl border border-slate-200 shadow-xs flex flex-col justify-between space-y-3">
          <div>
            <span className="font-bold text-sm text-slate-900 block">Warnings & Infractions CSV</span>
            <p className="text-xs text-slate-500 mt-1">
              Audit log of issued, disputed, and revoked material warnings and chef blacklist records.
            </p>
          </div>
          <button
            onClick={() => api.downloadWarningsCsv()}
            className="w-full py-2 bg-rose-50 hover:bg-rose-100 text-rose-700 font-bold text-xs rounded-xl border border-rose-200 transition flex items-center justify-center gap-2"
          >
            <FileDown className="w-4 h-4" />
            <span>Download Warnings CSV</span>
          </button>
        </div>
      </div>

      {/* Analytics Tables */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* Table 1: Most Frequently Requested Materials */}
        <div className="bg-white rounded-2xl border border-slate-200 shadow-xs p-5 space-y-4">
          <div className="flex items-center gap-2">
            <TrendingUp className="w-4 h-4 text-indigo-600" />
            <h2 className="text-xs font-bold uppercase tracking-wider text-slate-800">
              Most Frequently Requested Materials
            </h2>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs border-collapse">
              <thead className="bg-slate-50 text-slate-700 font-bold border-b border-slate-200">
                <tr>
                  <th className="p-2.5">Material</th>
                  <th className="p-2.5">Category</th>
                  <th className="p-2.5 text-center">Orders</th>
                  <th className="p-2.5 text-center">Total Units</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {popularMaterials.length === 0 ? (
                  <tr>
                    <td colSpan={4} className="p-8 text-center text-slate-500">
                      <div className="flex flex-col items-center justify-center gap-2 py-4">
                        <div className="w-10 h-10 rounded-full bg-slate-100 flex items-center justify-center text-slate-400">
                          <TrendingUp className="w-5 h-5" />
                        </div>
                        <span className="font-bold text-slate-800 text-sm">Ready for New Orders</span>
                        <p className="text-[11px] text-slate-500 max-w-sm text-center">
                          All previous orders have been cleared out. As new orders are submitted by chefs and approved, popular equipment analytics will populate here automatically.
                        </p>
                      </div>
                    </td>
                  </tr>
                ) : (
                  popularMaterials.slice(0, 7).map((m, idx) => (
                    <tr key={idx} className="hover:bg-slate-50">
                      <td className="p-2.5 font-semibold text-slate-900">
                        {m.name}{' '}
                        <span className="text-[10px] text-slate-400 font-mono">({m.item_code})</span>
                      </td>
                      <td className="p-2.5 text-slate-500">{m.category}</td>
                      <td className="p-2.5 text-center font-bold text-slate-800">{m.order_count}</td>
                      <td className="p-2.5 text-center font-bold text-indigo-700">
                        {m.total_approved_units || 0}
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>

        {/* Table 2: Loss & Damage Rate Report */}
        <div className="bg-white rounded-2xl border border-slate-200 shadow-xs p-5 space-y-4">
          <div className="flex items-center gap-2">
            <AlertTriangle className="w-4 h-4 text-rose-600" />
            <h2 className="text-xs font-bold uppercase tracking-wider text-slate-800">
              Loss, Damage & Attrition Analysis
            </h2>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs border-collapse">
              <thead className="bg-slate-50 text-slate-700 font-bold border-b border-slate-200">
                <tr>
                  <th className="p-2.5">Material</th>
                  <th className="p-2.5 text-center">Damaged Units</th>
                  <th className="p-2.5 text-center">Lost Units</th>
                  <th className="p-2.5 text-center">Current Total</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {lossDamage.length === 0 ? (
                  <tr>
                    <td colSpan={4} className="p-8 text-center text-slate-500">
                      <div className="flex flex-col items-center justify-center gap-2 py-4">
                        <div className="w-10 h-10 rounded-full bg-emerald-50 flex items-center justify-center text-emerald-600">
                          <CheckCircle2 className="w-5 h-5" />
                        </div>
                        <span className="font-bold text-slate-800 text-sm">All Inventory Intact</span>
                        <p className="text-[11px] text-slate-500 max-w-sm text-center">
                          No material damage or losses logged. All equipment intact across Salle Matériel locations.
                        </p>
                      </div>
                    </td>
                  </tr>
                ) : (
                  lossDamage.map((ld, idx) => (
                    <tr key={idx} className="hover:bg-slate-50">
                      <td className="p-2.5 font-semibold text-slate-900">{ld.name}</td>
                      <td className="p-2.5 text-center text-amber-700 font-bold">
                        {ld.recorded_damages || ld.damaged_stock || 0}
                      </td>
                      <td className="p-2.5 text-center text-rose-700 font-bold">
                        {ld.recorded_losses || 0}
                      </td>
                      <td className="p-2.5 text-center text-slate-700">{ld.total_stock}</td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      </div>

      {/* Clear All Orders Confirmation Modal */}
      {showClearOrdersModal && (
        <div className="fixed inset-0 z-50 overflow-y-auto bg-slate-950/80 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl max-w-md w-full shadow-2xl border border-slate-200 overflow-hidden">
            <div className="px-6 py-4 bg-rose-600 text-white flex items-center justify-between">
              <div className="flex items-center gap-2.5">
                <AlertOctagon className="w-5 h-5" />
                <h3 className="font-bold text-sm">Clear Orders Ledger for Publication</h3>
              </div>
              <button
                onClick={() => setShowClearOrdersModal(false)}
                className="text-rose-200 hover:text-white"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {actionError && (
              <div className="p-3 bg-rose-50 border-b border-rose-200 text-xs text-rose-800 flex items-center gap-2">
                <AlertTriangle className="w-4 h-4 text-rose-600 shrink-0" />
                <span>{actionError}</span>
              </div>
            )}

            <div className="p-6 space-y-4 text-xs">
              <p className="text-slate-700 leading-relaxed">
                Are you sure you want to <strong>clear all orders</strong>? This action will:
              </p>
              <ul className="list-disc list-inside space-y-1 text-slate-600 bg-slate-50 p-3 rounded-xl border border-slate-200">
                <li>Remove all orders, items, and status change history</li>
                <li>Reset all material stock reservations to 100% available</li>
                <li>Clear order-related notifications</li>
                <li>Log an administrative audit record for transparency</li>
              </ul>
              <p className="text-[11px] text-rose-700 font-semibold bg-rose-50 p-2.5 rounded-xl border border-rose-200">
                ✓ Equipment catalog, categories, user accounts, and MEJ legions will NOT be affected.
              </p>

              <div className="pt-2 flex items-center justify-end gap-3 border-t border-slate-200">
                <button
                  type="button"
                  onClick={() => setShowClearOrdersModal(false)}
                  disabled={clearing}
                  className="px-4 py-2 rounded-xl text-slate-600 hover:bg-slate-100 font-semibold text-xs transition"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  onClick={handleConfirmClearOrders}
                  disabled={clearing}
                  className="px-4 py-2 rounded-xl bg-rose-600 hover:bg-rose-700 text-white font-bold text-xs transition flex items-center gap-2 shadow-sm shadow-rose-600/30 disabled:opacity-50"
                >
                  <Trash2 className="w-4 h-4" />
                  <span>{clearing ? 'Clearing...' : 'Yes, Clear All Orders'}</span>
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
