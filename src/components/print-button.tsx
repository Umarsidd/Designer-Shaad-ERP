"use client";
import { Printer } from "lucide-react";
export function PrintButton() { return <button type="button" onClick={()=>window.print()} className="btn btn-primary print:hidden"><Printer size={16}/> Print / Save PDF</button>; }
