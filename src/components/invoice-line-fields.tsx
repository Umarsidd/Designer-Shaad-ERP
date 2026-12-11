"use client";

import { useState } from "react";
import { Plus, Trash2 } from "lucide-react";
type Line = { id: number };

export function InvoiceLineFields({ gst }: { gst: boolean }) {
  const [lines, setLines] = useState<Line[]>([{ id: 1 }]);
  return <div className="space-y-3 sm:col-span-2 lg:col-span-4">
    {lines.map((line, index) => <fieldset key={line.id} className="rounded-2xl border border-stone-200 p-4"><legend className="px-2 text-sm font-semibold">Item {index + 1}</legend><div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
      <label className="text-xs font-semibold text-stone-600 sm:col-span-2">Description<input name="item_description" className="field mt-1.5" required maxLength={200} placeholder="Garment or tailoring service"/></label>
      <label className="text-xs font-semibold text-stone-600">HSN/SAC <span className="font-normal">(if applicable)</span><input name="hsn_sac" className="field mt-1.5" maxLength={20}/></label>
      <label className="text-xs font-semibold text-stone-600">Quantity<input name="item_quantity" type="number" step="0.001" min="0.001" defaultValue="1" required className="field mt-1.5"/></label>
      <label className="text-xs font-semibold text-stone-600">Unit<input name="item_unit" className="field mt-1.5" defaultValue="pcs" maxLength={20}/></label>
      <label className="text-xs font-semibold text-stone-600">Rate (₹)<input name="item_rate" type="number" min="0" step="0.01" required className="field mt-1.5"/></label>
      <label className="text-xs font-semibold text-stone-600">Discount (₹)<input name="item_discount" type="number" min="0" step="0.01" defaultValue="0" className="field mt-1.5"/></label>
      {gst&&<label className="text-xs font-semibold text-stone-600">GST rate (%)<input name="item_tax_rate" type="number" min="0" max="100" step="0.01" defaultValue="0" className="field mt-1.5"/><span className="mt-1 block font-normal text-stone-400">Enter the rate configured for this item.</span></label>}
      {lines.length>1&&<div className="flex items-end"><button type="button" onClick={()=>setLines((items)=>items.filter((item)=>item.id!==line.id))} className="btn btn-secondary text-xs text-red-700"><Trash2 size={14}/> Remove</button></div>}
    </div></fieldset>)}
    <button type="button" disabled={lines.length>=50} onClick={()=>setLines((items)=>[...items,{id:Math.max(...items.map((i)=>i.id))+1}])} className="btn btn-secondary text-sm disabled:opacity-50"><Plus size={16}/> Add another item ({lines.length}/50)</button>
  </div>;
}
