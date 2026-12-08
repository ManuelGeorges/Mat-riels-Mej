import React, { useState, useEffect } from 'react';
import { User, Order, MaterialSuggestion } from '../types';
import { api } from '../lib/api';
import {
  X,
  Calendar,
  AlertCircle,
  Package,
  CheckCircle2,
  Settings,
  Plus,
  RotateCcw,
  FileEdit,
} from 'lucide-react';

interface Props {
  isOpen: boolean;
  onClose: () => void;
  currentUser: User;
  onOrderCreated: (order: Order) => void;
  templateOrder?: Order | null;
}

/**
 * Parser: extracts item names and quantities from line-by-line input.
 * Strictly respects user format: (number  material Ex: 5 8era).
 * Supports materials beginning with numbers (e.g. "8era", "3M tape").
 */
export function parseOrderParagraph(text: string): { name: string; quantity: number }[] {
  if (!text || !text.trim()) return [];

  const rawLines = text.split('\n');
  const items: { name: string; quantity: number }[] = [];

  for (const rawLine of rawLines) {
    const trimmedLine = rawLine.trim();
    if (!trimmedLine) continue;

    // Support comma/semicolon separation if entered on a single line
    const segments = trimmedLine
      .split(/[,;]|(?:\s+and\s+)|\s+et\s+/i)
      .map((s) => s.trim())
      .filter(Boolean);

    for (let seg of segments) {
      // 1. Remove list bullets like '*', '-', '•', '+'
      seg = seg.replace(/^[\s*•\-–—+]+\s*/, '').trim();
      // 2. Remove list numbering ONLY if followed by '.' or ')' or '-' (e.g. "1. ", "2) ", "1 - ")
      // DO NOT strip plain numbers like "5 8era"!
      seg = seg.replace(/^\d+[\.\)]\s+/, '').trim();
      seg = seg.replace(/^\d+\s*[-–—]\s+/, '').trim();
      if (!seg) continue;

      let qty = 1;
      let name = seg;

      // Pattern: (number  material Ex: 5 8era)
      // 1) Leading quantity: [number] followed by optional separator ('x', '*', '-', ':') and whitespace, then material name
      const leadingQtyMatch = seg.match(/^(\d+)\s*(?:[xX×\*\-:]\s*)?\s+(.+)$/);
      // 2) Trailing quantity: [material name] followed by 'x 5', '(5)', ': 5', etc.
      const trailingQtyMatch = seg.match(/^(.+?)\s*(?:[xX×\*:]\s*|\(\s*)(\d+)\s*\)?$/);

      if (leadingQtyMatch) {
        qty = parseInt(leadingQtyMatch[1], 10) || 1;
        name = leadingQtyMatch[2].trim();
      } else if (trailingQtyMatch) {
        name = trailingQtyMatch[1].trim();
        qty = parseInt(trailingQtyMatch[2], 10) || 1;
      }

      // Strip polite filler prefixes
      name = name.replace(/^(we need|please provide|please send|can we get|can i have|need|des|un|une|le|la|les)\s+/i, '').trim();

      if (name.length > 0) {
        items.push({
          name: name,
          quantity: Math.max(1, qty),
        });
      }
    }
  }

  // Fallback if no specific segments were split
  if (items.length === 0 && text.trim().length > 0) {
    items.push({
      name: text.trim().slice(0, 80),
      quantity: 1,
    });
  }

  return items;
}

export const CreateOrderModal: React.FC<Props> = ({
  isOpen,
  onClose,
  currentUser,
  onOrderCreated,
  templateOrder,
}) => {
  const [isBlacklisted, setIsBlacklisted] = useState(false);
  const [blacklistReason, setBlacklistReason] = useState('');
  const [ordersFrozen, setOrdersFrozen] = useState(false);
  const [freezeReason, setFreezeReason] = useState('');

  // 1) Day chef will take the materials
  const [collectionDate, setCollectionDate] = useState('');

  // 2) Order items text (each item on its own line: 5 8era)
  const [orderParagraph, setOrderParagraph] = useState('');

  // 3) Chef special notes & instructions
  const [chefNotes, setChefNotes] = useState('');

  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Dynamic material suggestions state (managed exclusively via left panel)
  const [suggestions, setSuggestions] = useState<MaterialSuggestion[]>([]);

  const defaultMaterialNames = [
    'Photohall',
    'Patafix',
    'Mokas',
    'Col',
    'Aklam',
    'Sticky notes',
    'Mosadas shame3',
    'Alwan flomaster',
    'Kobayat plastic',
    'Kowar ping pong',
    'Dosiers',
    'Basama',
    'Scotch alwan',
    'ألوان مياه',
    'ألوان خشب',
    'Dbast 54b',
    'M4m3',
    'Wara2 Abyad',
    'Toothpicks',
    '8era',
  ];

  const fetchSuggestions = async () => {
    try {
      const res = await api.getMaterialSuggestions();
      if (res && res.suggestions) {
        setSuggestions(res.suggestions);
      }
    } catch (e) {
      console.error('Failed to load material suggestions', e);
    }
  };

  useEffect(() => {
    if (!isOpen) return;

    fetchSuggestions();

    // Check system settings (Freeze / Stop orders status)
    api
      .getSystemSettings()
      .then((s) => {
        setOrdersFrozen(Boolean(s.orders_frozen));
        setFreezeReason(s.orders_freeze_reason || '');
      })
      .catch(() => {});

    // Check blacklist status
    api.getBlacklists().then((res) => {
      const chefBl = res.blacklists.find((b) => b.chef_id === currentUser.id);
      if (chefBl && chefBl.is_blacklisted) {
        setIsBlacklisted(true);
        setBlacklistReason(chefBl.reason || 'Account restricted by materials responsable.');
      } else {
        setIsBlacklisted(false);
      }
    });

    // Populate from template or default tomorrow
    if (templateOrder) {
      setCollectionDate(templateOrder.collection_date?.split(' ')[0] || '');
      if (templateOrder.items && templateOrder.items.length > 0) {
        setOrderParagraph(
          templateOrder.items
            .map((it) => `${it.approved_qty || it.requested_qty} ${it.material_name}`)
            .join('\n')
        );
      }
      setChefNotes(templateOrder.chef_notes || '');
    } else {
      const tomorrow = new Date();
      tomorrow.setDate(tomorrow.getDate() + 1);
      setCollectionDate(tomorrow.toISOString().split('T')[0]);
      setOrderParagraph('');
      setChefNotes('');
    }
  }, [isOpen, templateOrder, currentUser.id]);

  /**
   * If the chef clicks a suggested material multiple times,
   * its quantity adds up (e.g. 1 Photohall -> 2 Photohall -> 3 Photohall).
   * If not in order yet, appends "1 [Material]".
   */
  const handleAddChipToOrder = (matName: string) => {
    setOrderParagraph((prev) => {
      const cleanTarget = matName.trim();
      const targetLower = cleanTarget.toLowerCase();

      if (!prev || !prev.trim()) {
        return `1 ${cleanTarget}`;
      }

      const lines = prev.split('\n');
      let matchedIndex = -1;
      let currentQty = 1;

      for (let i = 0; i < lines.length; i++) {
        const rawLine = lines[i].trim();
        if (!rawLine) continue;

        // 1. Exact match without quantity (e.g. "Photohall" or "8era")
        if (rawLine.toLowerCase() === targetLower) {
          matchedIndex = i;
          currentQty = 1;
          break;
        }

        // 2. Leading quantity (e.g. "5 8era", "2 Photohall", "1x Mokas", "3 - Col")
        const leadingMatch = rawLine.match(/^(\d+)\s*(?:[xX×\*\-:]\s*)?\s+(.+)$/);
        if (leadingMatch) {
          const parsedQty = parseInt(leadingMatch[1], 10);
          const parsedName = leadingMatch[2].trim().toLowerCase();
          if (parsedName === targetLower) {
            matchedIndex = i;
            currentQty = isNaN(parsedQty) ? 1 : parsedQty;
            break;
          }
        }

        // 3. Trailing quantity (e.g. "Photohall 2", "Photohall x 2", "Photohall (3)")
        const trailingMatch = rawLine.match(/^(.+?)\s*(?:[xX×\*:]\s*|\(\s*)(\d+)\s*\)?$/);
        if (trailingMatch) {
          const parsedName = trailingMatch[1].trim().toLowerCase();
          const parsedQty = parseInt(trailingMatch[2], 10);
          if (parsedName === targetLower) {
            matchedIndex = i;
            currentQty = isNaN(parsedQty) ? 1 : parsedQty;
            break;
          }
        }
      }

      if (matchedIndex !== -1) {
        // Increment quantity of existing line
        const newQty = currentQty + 1;
        lines[matchedIndex] = `${newQty} ${cleanTarget}`;
        return lines.join('\n');
      } else {
        // Material not yet in order: append new line with 1
        const trimmed = prev.trim();
        return `${trimmed}\n1 ${cleanTarget}`;
      }
    });
  };

  if (!isOpen) return null;

  // Live preview of parsed items
  const detectedItems = parseOrderParagraph(orderParagraph);

  const getMaterialQuantityInOrder = (name: string): number => {
    const target = name.trim().toLowerCase();
    const found = detectedItems.find((it) => it.name.trim().toLowerCase() === target);
    return found ? found.quantity : 0;
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (submitting) return;
    setError(null);

    if (isBlacklisted) {
      setError('Cannot submit order: Your account is blacklisted.');
      return;
    }

    if (!collectionDate) {
      setError('Please select the day you will take the materials.');
      return;
    }

    if (!orderParagraph.trim()) {
      setError('Please enter the materials you need.');
      return;
    }

    const items = detectedItems.length > 0 ? detectedItems : parseOrderParagraph(orderParagraph);

    if (items.length === 0) {
      setError('Please enter at least one item.');
      return;
    }

    setSubmitting(true);
    try {
      const payload = {
        intended_activity: 'Materials Order',
        purpose_details: '',
        required_date: collectionDate,
        collection_date: collectionDate,
        return_date: 'Open return',
        chef_notes: chefNotes.trim(),
        items: items.map((it) => ({
          custom_item_name: it.name,
          name: it.name,
          requested_qty: it.quantity,
        })),
      };

      const res = await api.createOrder(payload);
      onOrderCreated(res.order);
      onClose();
    } catch (err: any) {
      setError(err.message || 'Failed to submit order');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 overflow-y-auto bg-slate-950/80 backdrop-blur-xs flex items-center justify-center p-3 sm:p-4">
      <div className="bg-white rounded-2xl max-w-xl w-full shadow-2xl border border-slate-200 overflow-hidden flex flex-col max-h-[92vh]">
        {/* Header with MEJ Materials & Slogan */}
        <div className="px-6 py-4 bg-slate-900 text-white flex items-center justify-between">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-white p-1 flex items-center justify-center shrink-0 border border-slate-700/60 shadow-xs">
              <img src="/mej-logo.png" alt="MEJ Logo" className="w-full h-full object-contain" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h2 className="text-base font-bold text-white">Make a Materials Order</h2>
              </div>
              <p className="text-xs text-slate-400">
                Write what you need — (number material Ex: 5 8era)
              </p>
            </div>
          </div>
          <button
            onClick={onClose}
            className="p-1.5 rounded-lg text-slate-400 hover:text-white hover:bg-slate-800 transition cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Blacklist Alert */}
        {isBlacklisted && (
          <div className="p-4 bg-rose-50 border-b border-rose-200 flex items-start gap-3">
            <AlertCircle className="w-5 h-5 text-rose-600 shrink-0 mt-0.5" />
            <div>
              <h4 className="text-xs font-bold text-rose-900">Account Blacklisted</h4>
              <p className="text-xs text-rose-800 mt-0.5">{blacklistReason}</p>
            </div>
          </div>
        )}

        {/* Orders Frozen Alert */}
        {ordersFrozen && (
          <div className="p-4 bg-rose-50 border-b border-rose-300 flex items-start gap-3">
            <AlertCircle className="w-5 h-5 text-rose-600 shrink-0 mt-0.5" />
            <div>
              <h4 className="text-xs font-bold text-rose-900">New Order Submissions Paused</h4>
              <p className="text-xs text-rose-800 mt-0.5">
                {freezeReason || 'Administration has paused all new order submissions. All existing and past orders remain active for Salle Matériel pickup and returns.'}
              </p>
            </div>
          </div>
        )}

        {/* Error Alert */}
        {error && (
          <div className="p-3 bg-amber-50 border-b border-amber-200 flex items-center gap-2 text-xs text-amber-900">
            <AlertCircle className="w-4 h-4 text-amber-700 shrink-0" />
            <span>{error}</span>
          </div>
        )}

        {/* Form Body - Streamlined */}
        <form onSubmit={handleSubmit} className="flex-1 overflow-y-auto p-6 space-y-4 text-xs">
          {/* 1. Day chef takes it */}
          <div>
            <label className="block font-bold text-slate-900 mb-1 flex items-center gap-1.5">
              <Calendar className="w-4 h-4 text-rose-600" />
              <span>Day you will take the materials *</span>
            </label>
            <input
              type="date"
              value={collectionDate}
              onChange={(e) => setCollectionDate(e.target.value)}
              className="w-full text-xs rounded-xl border border-slate-300 p-2.5 bg-slate-50 focus:bg-white focus:border-rose-600 font-medium"
              required
            />
          </div>

          {/* 2. Order Input */}
          <div className="space-y-2">
            <label className="block font-bold text-slate-900">
              Order Items *
            </label>
            <textarea
              rows={6}
              placeholder={"2 Photohall\n1 Patafix\n3 Sticky notes\n1 Mosadas shame3\n4 Mokas"}
              value={orderParagraph}
              onChange={(e) => setOrderParagraph(e.target.value)}
              className="w-full text-xs font-mono rounded-xl border border-slate-300 p-3 leading-relaxed focus:border-rose-600 focus:ring-1 focus:ring-rose-600 bg-white"
              required
            />

            {/* Quick Material Chips (Chefs click to insert into order; clicking repeatedly adds up quantity) */}
            <div className="space-y-2 pt-1">
              <div className="flex items-center justify-between text-[11px]">
                <span className="font-bold text-slate-700 flex items-center gap-1.5">
                  <span>Quick Add Materials</span>
                  <span className="text-[10px] text-indigo-600 bg-indigo-50 font-semibold px-2 py-0.5 rounded-full border border-indigo-100">
                    Click repeatedly to add up quantity
                  </span>
                </span>
                <span className="text-[10px] text-slate-400">
                  +1 per click
                </span>
              </div>

              {/* Suggestions Chips List */}
              <div className="flex flex-wrap gap-1.5 max-h-36 overflow-y-auto p-1">
                {(suggestions.length > 0
                  ? suggestions
                  : defaultMaterialNames.map((name, i) => ({
                      id: -(i + 1),
                      name,
                      sort_order: i,
                      is_active: 1,
                      created_at: '',
                    }))
                ).map((sugg) => {
                  const qtyInOrder = getMaterialQuantityInOrder(sugg.name);
                  return (
                    <button
                      key={sugg.id}
                      type="button"
                      onClick={() => handleAddChipToOrder(sugg.name)}
                      className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg border text-xs font-medium transition cursor-pointer shadow-2xs ${
                        qtyInOrder > 0
                          ? 'bg-rose-600 text-white border-rose-700 hover:bg-rose-700 active:scale-95 shadow-xs'
                          : 'bg-rose-50 hover:bg-rose-100 active:bg-rose-200 border-rose-200 text-rose-800'
                      }`}
                      title={
                        qtyInOrder > 0
                          ? `${sugg.name} is currently ${qtyInOrder}x in order. Click to add +1 more (${qtyInOrder + 1}x)`
                          : `Click to add 1 ${sugg.name} to order`
                      }
                    >
                      <span className="font-bold">{qtyInOrder > 0 ? '+' : '+'}</span>
                      <span>{sugg.name}</span>
                      {qtyInOrder > 0 && (
                        <span className="px-1.5 py-0.2 rounded-full bg-white text-rose-900 font-bold text-[10px]">
                          {qtyInOrder}x
                        </span>
                      )}
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Live Detected Items Preview */}
            {detectedItems.length > 0 && (
              <div className="p-3 bg-slate-50 rounded-xl border border-slate-200 space-y-1.5">
                <span className="text-[10px] font-bold uppercase text-slate-500 block">
                  Items recognized ({detectedItems.length}):
                </span>
                <div className="flex flex-wrap gap-1.5">
                  {detectedItems.map((it, idx) => (
                    <span
                      key={idx}
                      className="inline-flex items-center gap-1 px-2.5 py-1 bg-white border border-slate-200 text-slate-800 rounded-lg text-xs font-medium shadow-2xs"
                    >
                      <span className="font-bold text-rose-700 bg-rose-50 px-1.5 py-0.2 rounded">
                        {it.quantity}x
                      </span>
                      <span>{it.name}</span>
                    </span>
                  ))}
                </div>
              </div>
            )}
          </div>

          {/* 3. Chef Notes / Special Instructions (Optional) */}
          <div className="space-y-1.5 pt-1">
            <div className="flex items-center justify-between">
              <label className="font-bold text-slate-900 text-xs flex items-center gap-1.5">
                <FileEdit className="w-4 h-4 text-rose-600" />
                <span>Chef's Order Notes & Instructions (Optional)</span>
              </label>
              <span className="text-[10px] text-slate-400">
                Printed on slip & visible to materials team
              </span>
            </div>
            <textarea
              rows={3}
              value={chefNotes}
              onChange={(e) => setChefNotes(e.target.value)}
              className="w-full text-xs rounded-xl border border-slate-300 p-2.5 focus:border-rose-600 focus:ring-1 focus:ring-rose-600 bg-white leading-relaxed"
            />
          </div>

          {/* Return Note */}
          <div className="flex items-center justify-between text-[11px] text-slate-500 pt-1">
            <span>MEJ Salle Matériel</span>
            <span>Return anytime after your activity</span>
          </div>

          {/* Submit Button */}
          <div className="pt-3 border-t border-slate-200 flex items-center justify-end gap-3">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 text-xs font-semibold text-slate-600 hover:bg-slate-100 rounded-xl cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={submitting || isBlacklisted || ordersFrozen || !orderParagraph.trim() || !collectionDate}
              className="px-6 py-2.5 rounded-xl text-xs font-bold bg-rose-600 hover:bg-rose-700 text-white shadow-md shadow-rose-600/30 transition flex items-center gap-2 disabled:opacity-50 cursor-pointer"
            >
              <CheckCircle2 className="w-4 h-4" />
              <span>{ordersFrozen ? 'Orders Paused by Admin' : submitting ? 'Submitting...' : 'Submit Order'}</span>
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
