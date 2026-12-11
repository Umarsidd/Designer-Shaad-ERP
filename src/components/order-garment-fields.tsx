"use client";

import { useState } from "react";
import { Plus, Trash2 } from "lucide-react";

type GarmentRow = { id: number };
const categories = ["Custom Made", "Stitching", "Alteration", "Suit", "Sherwani", "Kurta", "Blouse", "Dress", "Other"];

export function OrderGarmentFields() {
  const [rows, setRows] = useState<GarmentRow[]>([{ id: 1 }]);
  function addRow() { if (rows.length < 10) setRows((current) => [...current, { id: Math.max(...current.map((r) => r.id), 0) + 1 }]); }
  function removeRow(id: number) { if (rows.length > 1) setRows((current) => current.filter((row) => row.id !== id)); }
  return <div className="space-y-4 sm:col-span-2 lg:col-span-4">
    {rows.map((row, index) => <fieldset key={row.id} className="rounded-2xl border border-stone-200 p-4 sm:p-5"><legend className="px-2 text-sm font-semibold text-stone-700">Garment {index + 1}</legend>
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <label className="text-xs font-semibold text-stone-600">Garment name<input className="field mt-1.5" name="garment_name" required maxLength={160} placeholder="e.g. Custom sherwani"/></label>
        <label className="text-xs font-semibold text-stone-600">Service / category<select className="field mt-1.5" name="category" required defaultValue="Custom Made">{categories.map((category) => <option key={category}>{category}</option>)}</select></label>
        <label className="text-xs font-semibold text-stone-600">Quantity<input className="field mt-1.5" name="quantity" type="number" min={1} max={100} defaultValue={1} required/></label>
        <label className="text-xs font-semibold text-stone-600">Fabric details<input className="field mt-1.5" name="fabric_details" maxLength={500} placeholder="Customer fabric, lining, etc."/></label>
        <label className="text-xs font-semibold text-stone-600 sm:col-span-2">Measurements<textarea className="field mt-1.5 min-h-20" name="measurements" maxLength={600} placeholder={'Chest: 40\nWaist: 34\nSleeve: 24'}/></label>
        <label className="text-xs font-semibold text-stone-600 sm:col-span-2">Design instructions<textarea className="field mt-1.5 min-h-20" name="design_instructions" maxLength={1000} placeholder="Cut, style, collar or fitting notes"/></label>
        <label className="text-xs font-semibold text-stone-600 sm:col-span-2 lg:col-span-3">Special instructions<textarea className="field mt-1.5 min-h-16" name="special_instructions" maxLength={1000} placeholder="Any additional tailoring instructions"/></label>
        {rows.length > 1 && <div className="flex items-end"><button type="button" onClick={() => removeRow(row.id)} className="mb-1 inline-flex items-center gap-2 rounded-lg px-3 py-2 text-xs font-semibold text-red-700 hover:bg-red-50"><Trash2 size={14}/> Remove garment</button></div>}
      </div>
    </fieldset>)}
    <button type="button" onClick={addRow} disabled={rows.length >= 10} className="btn btn-secondary text-sm disabled:opacity-50"><Plus size={16}/> Add another garment <span className="text-stone-400">({rows.length}/10)</span></button>
  </div>;
}
