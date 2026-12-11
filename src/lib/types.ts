export type Role = "admin" | "manager";
export type Profile = { id: string; full_name: string; role: Role; is_active: boolean };
export type Customer = { id: string; name: string; mobile: string; whatsapp: string | null; email: string | null; address: string | null; created_at: string };
export type Order = { id: string; order_number: string; tracking_id: string; customer_id: string; title: string; description: string | null; status: string; expected_delivery: string | null; booking_date: string; customer?: Pick<Customer, "name" | "mobile"> };
export const stages = ["Order Confirmed", "Material Pending", "Material Received", "Cutting Started", "Stitching Started", "Finishing Started", "Ironing Completed", "Quality Check", "Ready for Delivery", "Out for Delivery", "Delivered"];
