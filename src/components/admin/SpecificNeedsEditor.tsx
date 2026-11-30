import { Plus, Trash2 } from "lucide-react";
import { formatPhp } from "../../lib/format";
import type { FamilyNeedItem } from "../../types";

function createNeedId() {
  return `need-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 7)}`;
}

export function SpecificNeedsEditor({
  items,
  onChange,
  title = "Specific needs",
}: {
  items: FamilyNeedItem[];
  onChange: (items: FamilyNeedItem[]) => void;
  title?: string;
}) {
  const total = items.reduce((sum, item) => sum + item.quantity * item.unitCostPhp, 0);
  const hasUnpricedItems = items.some((item) => item.unitCostPhp <= 0);

  function update(id: string, patch: Partial<FamilyNeedItem>) {
    onChange(items.map((item) => item.id === id ? { ...item, ...patch } : item));
  }

  function add() {
    onChange([...items, { id: createNeedId(), label: "", quantity: 1, unitCostPhp: 0 }]);
  }

  function remove(id: string) {
    if (items.length <= 1) return;
    onChange(items.filter((item) => item.id !== id));
  }

  return (
    <section>
      <div className="mb-2 flex items-center justify-between gap-2">
        <span className="text-xs font-medium text-ink-950">{title}</span>
        <button type="button" onClick={add} className="inline-flex items-center gap-1 text-xs font-semibold text-verified-600 hover:underline">
          <Plus className="h-3.5 w-3.5" /> Add need
        </button>
      </div>
      <div className="hidden gap-2 px-1 text-[10px] font-semibold uppercase tracking-wide text-khaki-700 sm:grid sm:grid-cols-[minmax(0,1fr)_100px_140px_76px]">
        <span>Specific Need / Relief Item</span>
        <span>Qty / Amount</span>
        <span>Unit Price (₱)</span>
        <span className="text-center">Action</span>
      </div>
      <div className="space-y-2">
        {items.map((item) => {
          const subtotal = item.quantity * item.unitCostPhp;
          return (
            <div key={item.id} className="grid min-w-0 grid-cols-2 items-end gap-2 rounded-lg border border-paper-200 p-2 sm:grid-cols-[minmax(0,1fr)_100px_140px_76px] sm:border-0 sm:p-0">
              <label className="col-span-2 min-w-0 text-[10px] font-medium text-khaki-700 sm:col-span-1">
                <span className="mb-1 block sm:hidden">Specific Need / Relief Item</span>
                <input
                  type="text"
                  value={item.label}
                  onChange={(event) => update(item.id, { label: event.target.value })}
                  required
                  placeholder="Need, e.g. CGI Roofing Sheets"
                  className="w-full min-w-0 rounded-lg border border-paper-300 bg-paper-50 px-3 py-2 text-xs"
                />
              </label>
              <label className="min-w-0 text-[10px] font-medium text-khaki-700">
                <span className="mb-1 block sm:hidden">Qty / Amount</span>
                <input
                  type="number"
                  min={1}
                  value={item.quantity}
                  onChange={(event) => update(item.id, { quantity: Math.max(1, Number(event.target.value) || 1) })}
                  aria-label="Quantity or amount of specific need"
                  className="w-full min-w-0 rounded-lg border border-paper-300 bg-paper-50 px-3 py-2 text-xs"
                />
              </label>
              <label className="min-w-0 text-[10px] font-medium text-khaki-700">
                <span className="mb-1 block sm:hidden">Unit Price (₱)</span>
                <span className="relative block">
                  <span aria-hidden="true" className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-xs text-khaki-600">₱</span>
                  <input
                    type="number"
                    min={0}
                    step="0.01"
                    value={item.unitCostPhp}
                    onChange={(event) => update(item.id, { unitCostPhp: Math.max(0, Number(event.target.value) || 0) })}
                    aria-label="Unit price in Philippine Pesos"
                    className="w-full min-w-0 rounded-lg border border-paper-300 bg-paper-50 py-2 pl-7 pr-2 text-xs"
                  />
                </span>
              </label>
              <button
                type="button"
                onClick={() => remove(item.id)}
                disabled={items.length <= 1}
                className="inline-flex h-9 items-center justify-center gap-1 rounded-lg px-2 text-xs font-medium text-alert-600 hover:bg-alert-500/10 disabled:opacity-30"
                aria-label={`Remove ${item.label || "specific need"}`}
              >
                <Trash2 className="h-3.5 w-3.5 sm:hidden" />
                <span>Remove</span>
              </button>
              <p className="col-span-2 text-right text-[10px] text-khaki-600 sm:col-span-4">
                Subtotal: {item.unitCostPhp === 0 ? "TBD" : formatPhp(subtotal)}
              </p>
            </div>
          );
        })}
      </div>
      <div className="mt-2 border-t border-paper-200 pt-2 text-right text-xs text-khaki-700">
        {total === 0 ? "Estimated total: " : hasUnpricedItems ? "Known-price subtotal: " : "Estimated total: "}
        <span className="font-semibold text-ink-950">{total === 0 ? "TBD" : formatPhp(total)}</span>
        {total > 0 && hasUnpricedItems && <span> · additional items TBD</span>}
      </div>
    </section>
  );
}
