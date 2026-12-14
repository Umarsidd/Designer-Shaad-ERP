export type Role = "admin" | "manager";
export type Profile = { id: string; full_name: string; role: Role; is_active: boolean };

export type Customer = {
  id: string;
  name: string;
  mobile: string;
  whatsapp: string | null;
  alternate_mobile?: string | null;
  preferred_language?: string;
  email: string | null;
  address: string | null;
  created_at: string;
};

export type OrderType = "Custom Made" | "Customer Fabric Stitching" | "Alteration";
export type UrgencyLevel = "Normal" | "Urgent" | "Bridal / Event";

export type Order = {
  id: string;
  order_number: string;
  tracking_id: string;
  customer_id: string;
  title: string;
  description: string | null;
  order_type?: OrderType;
  status: string;
  expected_delivery: string | null;
  booking_date: string;
  total_amount?: number;
  discount_amount?: number;
  tax_amount?: number;
  advance_paid?: number;
  balance_due?: number;
  payment_mode?: string | null;
  urgency?: UrgencyLevel;
  event_date?: string | null;
  material_checklist?: Record<string, boolean | string>;
  customer?: Pick<Customer, "name" | "mobile">;
};

export const DEFAULT_STAGES = [
  "Order Received",
  "Design Finalized",
  "Material Ready",
  "Cutting",
  "Stitching",
  "Finishing",
  "Ironing",
  "Quality Check",
  "Ready for Delivery",
  "Delivered",
] as const;

export const STAGE_CUSTOMER_MESSAGES: Record<string, string> = {
  "Order Received": "Your order has been booked successfully.",
  "Design Finalized": "Your design and measurements have been confirmed.",
  "Material Ready": "Material preparation for your garment is in progress.",
  "Cutting": "Your garment has moved to the cutting stage.",
  "Stitching": "Your garment is currently being stitched.",
  "Finishing": "Your garment is in the finishing stage.",
  "Ironing": "Your garment is being ironed and prepared.",
  "Quality Check": "Your garment is undergoing its final quality check.",
  "Ready for Delivery": "Good news! Your garment is ready for delivery.",
  "Delivered": "Your order has been marked as delivered. Thank you.",
};

// Keep `stages` exported for backward compatibility with existing components
export const stages: string[] = [...DEFAULT_STAGES];

export type VoiceExtractedGarment = {
  garment_name: string;
  category: string;
  quantity: number;
  colour: string;
  fabric_details: string;
  design_instructions: string;
  measurements: Record<string, string>;
  item_price: number | null;
};

export type VoiceExtractedOrder = {
  customer_name: string;
  mobile: string;
  whatsapp: string;
  preferred_language: "Hindi" | "Hinglish" | "English";
  order_type: OrderType;
  garments: VoiceExtractedGarment[];
  expected_delivery: string;
  urgency: UrgencyLevel;
  total_amount: number | null;
  discount_amount: number | null;
  advance_paid: number | null;
  payment_mode: string;
  balance_due: number | null;
  material_checklist: {
    fabric_source: "Customer Provided" | "Shop Provided" | "Mixed" | "";
    lining: boolean;
    buttons: boolean;
    zip: boolean;
    thread: boolean;
    embroidery: boolean;
    notes: string;
  };
  notes: string;
  uncertain_fields: string[];
  follow_up_questions: string[];
  extraction_engine?: "gemini" | "openai" | "hinglish-rule-engine";
};

export function singleRel<T>(value: T | T[] | null | undefined): T | null {
  return Array.isArray(value) ? (value[0] ?? null) : (value ?? null);
}
