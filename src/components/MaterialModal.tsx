import React, { useState, useEffect } from 'react';
import { Material, MaterialCategory, User } from '../types';
import { api } from '../lib/api';
import { Package, X, CheckCircle2, AlertTriangle, ArrowUpDown } from 'lucide-react';

interface Props {
  isOpen: boolean;
  onClose: () => void;
  materialToEdit?: Material | null;
  onSaved: () => void;
}

export const MaterialModal: React.FC<Props> = ({
  isOpen,
  onClose,
  materialToEdit,
  onSaved,
}) => {
  const [mode, setMode] = useState<'details' | 'adjustment'>('details');

  // Material fields
  const [itemCode, setItemCode] = useState('');
  const [name, setName] = useState('');
  const [category, setCategory] = useState<MaterialCategory>('Games and sports equipment');
  const [description, setDescription] = useState('');
  const [totalStock, setTotalStock] = useState(1);
  const [storageLocation, setStorageLocation] = useState('');
  const [condition, setCondition] = useState('Good');
  const [isConsumable, setIsConsumable] = useState(false);
  const [minStockAlert, setMinStockAlert] = useState(2);
  const [notes, setNotes] = useState('');

  // Adjustment fields
  const [adjType, setAdjType] = useState<'purchase' | 'donation' | 'damaged' | 'lost' | 'adjustment'>('purchase');
  const [adjQuantity, setAdjQuantity] = useState(1);
  const [adjReason, setAdjReason] = useState('');

  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!isOpen) return;

    if (materialToEdit) {
      setItemCode(materialToEdit.item_code);
      setName(materialToEdit.name);
      setCategory(materialToEdit.category);
      setDescription(materialToEdit.description || '');
      setTotalStock(materialToEdit.total_stock);
      setStorageLocation(materialToEdit.storage_location);
      setCondition(materialToEdit.condition || 'Good');
      setIsConsumable(Boolean(materialToEdit.is_consumable));
      setMinStockAlert(materialToEdit.min_stock_alert);
      setNotes(materialToEdit.notes || '');
    } else {
      setItemCode(`MAT-${Math.floor(100 + Math.random() * 900)}`);
      setName('');
      setCategory('Games and sports equipment');
      setDescription('');
      setTotalStock(5);
      setStorageLocation('Salle Matériel Principale');
      setCondition('Good');
      setIsConsumable(false);
      setMinStockAlert(2);
      setNotes('');
    }
  }, [isOpen, materialToEdit]);

  if (!isOpen) return null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setSubmitting(true);

    try {
      if (mode === 'details') {
        if (materialToEdit) {
          await api.updateMaterial(materialToEdit.id, {
            name,
            category,
            description,
            storage_location: storageLocation,
            condition,
            is_consumable: isConsumable,
            min_stock_alert: minStockAlert,
            notes,
          });
        } else {
          await api.createMaterial({
            item_code: itemCode,
            name,
            category,
            description,
            total_stock: totalStock,
            storage_location: storageLocation,
            condition,
            is_consumable: isConsumable,
            min_stock_alert: minStockAlert,
            notes,
          });
        }
      } else {
        // Stock adjustment
        if (!materialToEdit) return;
        await api.adjustStock(materialToEdit.id, {
          type: adjType,
          quantity: adjQuantity,
          reason: adjReason,
        });
      }

      onSaved();
      onClose();
    } catch (err: any) {
      setError(err.message || 'Operation failed');
    } finally {
      setSubmitting(false);
    }
  };

  const categories: MaterialCategory[] = [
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
    <div className="fixed inset-0 z-50 overflow-y-auto bg-slate-950/80 backdrop-blur-xs flex items-center justify-center p-3 sm:p-4">
      <div className="bg-white rounded-2xl max-w-xl w-full shadow-2xl border border-slate-200 overflow-hidden">
        {/* Header */}
        <div className="px-6 py-4 bg-slate-900 text-white flex items-center justify-between">
          <div className="flex items-center gap-3">
            <div className="p-2 bg-indigo-600 rounded-lg">
              <Package className="w-5 h-5 text-white" />
            </div>
            <div>
              <h2 className="text-base font-bold">
                {materialToEdit ? `Edit Material: ${materialToEdit.name}` : 'Add New MEJ Material'}
              </h2>
              <p className="text-xs text-slate-400">Inventory Catalog & Stock Tracking</p>
            </div>
          </div>
          <button onClick={onClose} className="p-1.5 rounded-lg text-slate-400 hover:text-white">
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Tab switch if editing existing */}
        {materialToEdit && (
          <div className="flex border-b border-slate-200 bg-slate-50 px-6">
            <button
              type="button"
              onClick={() => setMode('details')}
              className={`py-3 text-xs font-bold border-b-2 mr-6 transition ${
                mode === 'details' ? 'border-indigo-600 text-indigo-600' : 'border-transparent text-slate-500'
              }`}
            >
              Material Properties
            </button>
            <button
              type="button"
              onClick={() => setMode('adjustment')}
              className={`py-3 text-xs font-bold border-b-2 transition flex items-center gap-1.5 ${
                mode === 'adjustment' ? 'border-indigo-600 text-indigo-600' : 'border-transparent text-slate-500'
              }`}
            >
              <ArrowUpDown className="w-3.5 h-3.5" />
              <span>Record Stock Movement / Adjustment</span>
            </button>
          </div>
        )}

        {error && (
          <div className="p-3 bg-amber-50 border-b border-amber-200 text-xs text-amber-900 flex items-center gap-2">
            <AlertTriangle className="w-4 h-4 text-amber-700 shrink-0" />
            <span>{error}</span>
          </div>
        )}

        <form onSubmit={handleSubmit} className="p-6 space-y-4 text-xs">
          {mode === 'details' ? (
            <>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div>
                  <label className="block font-bold uppercase text-slate-700 mb-1">Item Code *</label>
                  <input
                    type="text"
                    value={itemCode}
                    onChange={(e) => setItemCode(e.target.value)}
                    disabled={Boolean(materialToEdit)}
                    className="w-full p-2.5 rounded-xl border border-slate-300 font-mono text-xs uppercase"
                    required
                  />
                </div>

                <div className="sm:col-span-2">
                  <label className="block font-bold uppercase text-slate-700 mb-1">Material Name *</label>
                  <input
                    type="text"
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    className="w-full p-2.5 rounded-xl border border-slate-300 text-xs"
                    required
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block font-bold uppercase text-slate-700 mb-1">Category *</label>
                  <select
                    value={category}
                    onChange={(e) => setCategory(e.target.value as MaterialCategory)}
                    className="w-full p-2.5 rounded-xl border border-slate-300 text-xs"
                  >
                    {categories.map((c) => (
                      <option key={c} value={c}>
                        {c}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block font-bold uppercase text-slate-700 mb-1">Storage Location *</label>
                  <input
                    type="text"
                    value={storageLocation}
                    onChange={(e) => setStorageLocation(e.target.value)}
                    placeholder="e.g. Cabinet A-1, Camp Shed Shelf 2"
                    className="w-full p-2.5 rounded-xl border border-slate-300 text-xs"
                    required
                  />
                </div>
              </div>

              {!materialToEdit && (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block font-bold uppercase text-slate-700 mb-1">Initial Total Stock *</label>
                    <input
                      type="number"
                      min="0"
                      value={totalStock}
                      onChange={(e) => setTotalStock(parseInt(e.target.value) || 0)}
                      className="w-full p-2.5 rounded-xl border border-slate-300 text-xs"
                      required
                    />
                  </div>

                  <div>
                    <label className="block font-bold uppercase text-slate-700 mb-1">Min Stock Alert Level</label>
                    <input
                      type="number"
                      min="1"
                      value={minStockAlert}
                      onChange={(e) => setMinStockAlert(parseInt(e.target.value) || 1)}
                      className="w-full p-2.5 rounded-xl border border-slate-300 text-xs"
                    />
                  </div>
                </div>
              )}

              <div>
                <label className="block font-bold uppercase text-slate-700 mb-1">Description</label>
                <textarea
                  rows={2}
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                  placeholder="Usage instructions, accessories included, dimensions..."
                  className="w-full p-2.5 rounded-xl border border-slate-300 text-xs"
                />
              </div>

              <div className="p-3 bg-slate-50 rounded-xl border border-slate-200 flex items-center gap-3">
                <input
                  type="checkbox"
                  id="consumable"
                  checked={isConsumable}
                  onChange={(e) => setIsConsumable(e.target.checked)}
                  className="rounded text-indigo-600 focus:ring-indigo-500 w-4 h-4"
                />
                <label htmlFor="consumable" className="text-xs text-slate-700 font-medium">
                  <strong>Consumable item:</strong> Permanently consumed upon handover (e.g., paint, paper, glue sticks). Does not require return check-in.
                </label>
              </div>
            </>
          ) : (
            // Adjustment mode
            <div className="space-y-4">
              <div className="p-3 bg-indigo-50 rounded-xl border border-indigo-200 text-indigo-900 text-xs">
                Current Stock for <strong>{materialToEdit?.name}</strong>: Total: {materialToEdit?.total_stock} | Available: {materialToEdit?.available_stock} | Borrowed: {materialToEdit?.borrowed_stock}
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block font-bold uppercase text-slate-700 mb-1">Movement Type *</label>
                  <select
                    value={adjType}
                    onChange={(e) => setAdjType(e.target.value as any)}
                    className="w-full p-2.5 rounded-xl border border-slate-300 text-xs"
                  >
                    <option value="purchase">New Purchase (+ stock)</option>
                    <option value="donation">Donation Received (+ stock)</option>
                    <option value="damaged">Mark Damaged (- available)</option>
                    <option value="lost">Mark Lost (- total & available)</option>
                    <option value="adjustment">Stock Reconciliation</option>
                  </select>
                </div>

                <div>
                  <label className="block font-bold uppercase text-slate-700 mb-1">Quantity *</label>
                  <input
                    type="number"
                    min="1"
                    value={adjQuantity}
                    onChange={(e) => setAdjQuantity(parseInt(e.target.value) || 1)}
                    className="w-full p-2.5 rounded-xl border border-slate-300 text-xs"
                    required
                  />
                </div>
              </div>

              <div>
                <label className="block font-bold uppercase text-slate-700 mb-1">Reason for Adjustment *</label>
                <textarea
                  rows={2}
                  value={adjReason}
                  onChange={(e) => setAdjReason(e.target.value)}
                  placeholder="e.g. Received new donation of 5 dodgeballs from alumni, or damaged in transit..."
                  className="w-full p-2.5 rounded-xl border border-slate-300 text-xs"
                  required
                />
              </div>
            </div>
          )}

          <div className="pt-3 border-t border-slate-200 flex items-center justify-end gap-3">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 rounded-xl text-xs font-semibold text-slate-600 hover:bg-slate-100"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={submitting}
              className="px-5 py-2.5 rounded-xl text-xs font-bold bg-indigo-600 hover:bg-indigo-700 text-white shadow-md shadow-indigo-600/30 transition flex items-center gap-2"
            >
              <CheckCircle2 className="w-4 h-4" />
              <span>{submitting ? 'Saving...' : 'Save Material'}</span>
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
