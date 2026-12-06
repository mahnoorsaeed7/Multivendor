export interface Vendor {
  id: string;
  name: string;
  origin?: string;
  biography?: string;
  rating?: number;
  reviewCount?: number;
}

export interface Product {
  _id: string;
  seller: string | Vendor;
  title: string;
  description: string;
  price: number;
  inventory: number;
  category: string;
  status: "active" | "archived";
}

export interface Review {
  id: string;
  buyerId: string;
  productId: string;
  rating: number;
  comment: string;
  createdAt?: string;
}

export interface CartItem {
  product: Product;
  quantity: number;
}

export interface OrderItem {
  product?: string;
  seller: string;
  title: string;
  unitPrice: number;
  quantity: number;
  lineTotal: number;
}

export interface Order {
  _id: string;
  buyer: string;
  items: OrderItem[];
  subtotal: number;
  total: number;
  currency: "PKR";
  orderStatus:
    | "pending_payment"
    | "confirmed"
    | "processing"
    | "shipped"
    | "delivered"
    | "cancelled";
  paymentStatus:
    | "unpaid"
    | "pending"
    | "paid"
    | "failed"
    | "refunded";
  createdAt: string;
  paidAt?: string | null;
}

export interface ApiResponse<T> {
  success: boolean;
  message?: string;
  data: T;
}