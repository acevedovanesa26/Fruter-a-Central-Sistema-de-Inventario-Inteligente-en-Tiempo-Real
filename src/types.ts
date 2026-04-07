export type UserRole = 'admin' | 'manager' | 'warehouse';

export interface UserProfile {
  uid: string;
  email: string;
  displayName?: string;
  role: UserRole;
  createdAt: string;
}

export interface Product {
  id?: string;
  name: string;
  category: string;
  unit: 'kg' | 'unit' | 'box';
  minStock: number;
  shelfLifeDays: number;
  sku?: string;
  imageUrl?: string;
  priceCOP: number; // Precio en Pesos Colombianos
  costCOP: number;  // Costo de adquisición
  supplierId?: string;
  supplierName?: string;
}

export interface InventoryItem {
  id?: string;
  productId: string;
  productName: string;
  quantity: number;
  entryDate: string;
  expiryDate: string;
  location: string;
  status: 'fresh' | 'near_expiry' | 'expired';
}

export interface Supplier {
  id?: string;
  name: string;
  contactName?: string;
  email: string;
  phone?: string;
  address?: string;
}

export interface OrderItem {
  productId: string;
  productName: string;
  quantity: number;
  price: number; // Costo unitario en COP
}

export interface Order {
  id?: string;
  supplierId: string;
  supplierName: string;
  items: OrderItem[];
  total: number;
  status: 'pending' | 'ordered' | 'received' | 'cancelled';
  orderDate: string;
  estimatedDelivery?: string;
  isAutomatic?: boolean; // Si fue generada automáticamente por stock bajo
}

export interface SaleItem {
  productId: string;
  productName: string;
  quantity: number;
  price: number; // Precio de venta en COP
}

export interface Sale {
  id?: string;
  items: SaleItem[];
  total: number;
  timestamp: string;
  userId: string;
  userName?: string;
}
