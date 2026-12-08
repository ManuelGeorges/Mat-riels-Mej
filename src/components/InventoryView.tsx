import React, { useState, useEffect } from 'react';
import { Material, MaterialCategory, User, StockMovement } from '../types';
import { api } from '../lib/api';
import {
  Package,
  Search,
  Plus,
  ArrowUpDown,
  AlertTriangle,
  FileDown,
  Layers,
  History,
  CheckCircle2,
  FileEdit,
} from 'lucide-react';

interface Props {
  currentUser: User;
  onOpenCreateMaterial: () => void;
  onEditMaterial: (material: Material) => void;
}

export const InventoryView: React.FC<Props> = ({
  currentUser,
  onOpenCreateMaterial,
  onEditMaterial,
}) => {
  const [materials, setMaterials] = useState<Material[]>([]);
  const [movements, setMovements] = useState<StockMovement[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [selectedCategory, setSelectedCategory] = useState<string>('all');
  const [lowStockFilter, setLowStockFilter] = useState(false);
  const [activeTab, setActiveTab] = useState<'catalog' | 'movements'>('catalog');

  const isResponsableOrAdmin = currentUser.role === 'admin' || currentUser.role === 'materials_responsable';

  const loadData = () => {
    setLoading(true);
    Promise.all([
      api.getMaterials({
        category: selectedCategory !== 'all' ? selectedCategory : undefined,
        search: search.trim() || undefined,
        lowStock: lowStockFilter,
      }),
      isResponsableOrAdmin ? api.getStockMovements() : Promise.resolve({ movements: [] }),
    ])
      .then(([matRes, movRes]) => {
        setMaterials(matRes.materials);
        setMovements(movRes.movements);
      })
      .catch(console.error)
      .finally(() => setLoading(false));
  };

  useEffect(() => {
    loadData();
  }, [selectedCategory, search, lowStockFilter]);

  const categories = [
    'all',
    'Games and sports equipment',
    'Craft supplies',
    'Stationery',
    'Audio and visual equipment',
    'Camp equipment',
    'Decorations',
    'Prayer and activity materials',
    'Miscellaneous',
  ];

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-xl font-bold text-slate-900">MEJ Equipment Directory</h1>
          <p className="text-xs text-slate-500">
            Reference list of equipment used for MEJ activities. Chefs write what they need freely without stock limits.
          </p>
        </div>

        <div className="flex items-center gap-2">
          {isResponsableOrAdmin && (
            <>
              <button
                onClick={() => api.downloadInventoryCsv()}
                className="px-3 py-2 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-xl text-xs font-semibold flex items-center gap-1.5 transition"
                title="Export equipment list to CSV"
              >
                <FileDown className="w-3.5 h-3.5 text-slate-600" />
                <span>Export CSV</span>
              </button>

              <button
                onClick={onOpenCreateMaterial}
                className="px-4 py-2 bg-indigo-600 hover:bg-indigo-700 text-white rounded-xl text-xs font-bold transition flex items-center gap-1.5 shadow-xs"
              >
                <Plus className="w-4 h-4" />
                <span>Add Equipment</span>
              </button>
            </>
          )}
        </div>
      </div>

      {/* Tabs for Responsables: Catalog vs Stock Movements */}
      {isResponsableOrAdmin && (
        <div className="flex border-b border-slate-200 bg-white px-4 rounded-t-2xl">
          <button
            onClick={() => setActiveTab('catalog')}
            className={`py-3 px-3 text-xs font-bold border-b-2 transition flex items-center gap-1.5 ${
              activeTab === 'catalog'
                ? 'border-indigo-600 text-indigo-600'
                : 'border-transparent text-slate-500 hover:text-slate-800'
            }`}
          >
            <Package className="w-4 h-4" />
            <span>Materials Catalog ({materials.length})</span>
          </button>

          <button
            onClick={() => setActiveTab('movements')}
            className={`py-3 px-3 text-xs font-bold border-b-2 transition flex items-center gap-1.5 ${
              activeTab === 'movements'
                ? 'border-indigo-600 text-indigo-600'
                : 'border-transparent text-slate-500 hover:text-slate-800'
            }`}
          >
            <History className="w-4 h-4" />
            <span>Stock Movements Log ({movements.length})</span>
          </button>
        </div>
      )}

      {/* Search & Category Pills */}
      {activeTab === 'catalog' && (
        <>
          <div className="bg-white p-4 rounded-2xl border border-slate-200 shadow-xs flex flex-col md:flex-row gap-3">
            <div className="relative flex-1">
              <Search className="w-4 h-4 text-slate-400 absolute left-3 top-2.5" />
              <input
                type="text"
                placeholder="Search catalog by material name, item ID, or storage location..."
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                className="w-full pl-9 pr-3 py-2 text-xs rounded-xl border border-slate-300 focus:border-indigo-600"
              />
            </div>

            <div className="flex items-center gap-3">
              <label className="flex items-center gap-1.5 text-xs text-slate-700 cursor-pointer">
                <input
                  type="checkbox"
                  checked={lowStockFilter}
                  onChange={(e) => setLowStockFilter(e.target.checked)}
                  className="rounded text-indigo-600 focus:ring-indigo-500"
                />
                <span className="font-semibold text-rose-700">Low Stock Only</span>
              </label>
            </div>
          </div>

          {/* Category Tabs */}
          <div className="flex gap-1.5 overflow-x-auto pb-1 text-xs">
            {categories.map((c) => (
              <button
                key={c}
                onClick={() => setSelectedCategory(c)}
                className={`px-3 py-1.5 rounded-full whitespace-nowrap transition font-medium ${
                  selectedCategory === c
                    ? 'bg-indigo-600 text-white shadow-xs'
                    : 'bg-white text-slate-700 hover:bg-slate-100 border border-slate-200'
                }`}
              >
                {c === 'all' ? 'All Materials' : c}
              </button>
            ))}
          </div>

          {/* Materials Catalog Grid */}
          {loading ? (
            <div className="p-12 text-center text-xs text-slate-500 bg-white rounded-2xl border">
              Loading inventory catalog...
            </div>
          ) : materials.length === 0 ? (
            <div className="p-12 text-center text-xs text-slate-500 bg-white rounded-2xl border">
              No materials match your filter criteria.
            </div>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-4">
              {materials.map((mat) => {
                const isLow = mat.available_stock <= mat.min_stock_alert;

                return (
                  <div
                    key={mat.id}
                    className="bg-white rounded-2xl border border-slate-200 hover:border-indigo-300 shadow-xs hover:shadow-md transition p-4 flex flex-col justify-between"
                  >
                    <div>
                      <div className="flex items-start justify-between gap-1">
                        <span className="px-2 py-0.5 rounded text-[10px] font-mono font-bold bg-slate-100 text-slate-700">
                          {mat.item_code}
                        </span>
                        <span className="text-[10px] font-semibold text-indigo-700 bg-indigo-50 px-2 py-0.5 rounded-full border border-indigo-100">
                          {mat.category}
                        </span>
                      </div>

                      <h3 className="font-bold text-slate-900 text-sm mt-2 line-clamp-1">{mat.name}</h3>
                      <p className="text-slate-600 text-xs mt-1 line-clamp-2">
                        {mat.description || 'No specific description provided.'}
                      </p>

                      <div className="mt-2.5 text-[11px] text-slate-500">
                        📍 Location: <strong className="text-slate-800">{mat.storage_location}</strong>
                      </div>
                    </div>

                    <div className="mt-4 pt-3 border-t border-slate-100 space-y-2">
                      {isResponsableOrAdmin ? (
                        <div className="grid grid-cols-3 gap-1 text-center bg-slate-50 p-2 rounded-xl text-xs">
                          <div>
                            <span className="text-[9px] uppercase font-bold text-slate-400 block">Total</span>
                            <strong className="text-slate-900">{mat.total_stock}</strong>
                          </div>
                          <div>
                            <span className="text-[9px] uppercase font-bold text-slate-400 block">Avail</span>
                            <strong className="text-emerald-700">{mat.available_stock}</strong>
                          </div>
                          <div>
                            <span className="text-[9px] uppercase font-bold text-slate-400 block">Borrowed</span>
                            <strong className="text-indigo-700">{mat.borrowed_stock}</strong>
                          </div>
                        </div>
                      ) : (
                        <div className="bg-indigo-50/50 p-2 rounded-xl text-[11px] text-indigo-900 flex items-center justify-between">
                          <span>{mat.is_consumable ? 'Consumable material' : 'Returnable equipment'}</span>
                          <span className="font-semibold">{mat.condition}</span>
                        </div>
                      )}

                      <div className="flex items-center justify-between text-[11px]">
                        <span className="text-slate-500">
                          {mat.is_consumable ? 'Consumable' : 'Returnable'} • {mat.condition}
                        </span>

                        {isResponsableOrAdmin && (
                          <button
                            onClick={() => onEditMaterial(mat)}
                            className="px-2.5 py-1 text-xs font-semibold text-indigo-700 hover:bg-indigo-50 rounded-lg transition"
                          >
                            Edit / Adjust
                          </button>
                        )}
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </>
      )}

      {/* TAB 2: Stock Movements Audit */}
      {activeTab === 'movements' && (
        <div className="bg-white rounded-2xl border border-slate-200 shadow-xs overflow-hidden">
          <div className="p-4 border-b border-slate-200 flex items-center justify-between">
            <h3 className="text-xs font-bold uppercase tracking-wider text-slate-800">
              Stock Movements & Audit Log ({movements.length} records)
            </h3>
            <span className="text-[11px] text-slate-500">
              Every checkout, return, purchase, and damage adjustment is logged with reasons
            </span>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs border-collapse">
              <thead className="bg-slate-50 text-slate-700 font-bold border-b border-slate-200">
                <tr>
                  <th className="p-3">Material</th>
                  <th className="p-3">Movement Type</th>
                  <th className="p-3 text-center">Quantity</th>
                  <th className="p-3 text-center">Stock Shift</th>
                  <th className="p-3">Reason / Description</th>
                  <th className="p-3">Recorded By</th>
                  <th className="p-3">Date</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {movements.map((sm) => (
                  <tr key={sm.id} className="hover:bg-slate-50 transition">
                    <td className="p-3 font-semibold text-slate-900">{sm.material_name}</td>
                    <td className="p-3">
                      <span className="px-2 py-0.5 rounded-full text-[10px] font-bold uppercase bg-slate-100 text-slate-700 border border-slate-200">
                        {sm.type}
                      </span>
                    </td>
                    <td className="p-3 text-center font-bold text-slate-900">{sm.quantity}</td>
                    <td className="p-3 text-center font-mono text-[11px] text-slate-600">
                      {sm.previous_stock} → {sm.new_stock}
                    </td>
                    <td className="p-3 text-slate-700 max-w-xs truncate">{sm.reason}</td>
                    <td className="p-3 text-slate-600">{sm.created_by_name}</td>
                    <td className="p-3 text-slate-400 whitespace-nowrap">
                      {new Date(sm.created_at).toLocaleString()}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
};
