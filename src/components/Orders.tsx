import { useState, useEffect } from 'react';
import { collection, onSnapshot, addDoc, updateDoc, doc, query, orderBy, writeBatch } from 'firebase/firestore';
import { db } from '../firebase';
import { Order, Product, Supplier, UserProfile, InventoryItem } from '../types';
import { handleFirestoreError, OperationType } from '../lib/firestore-errors';
import { 
  Plus, 
  Search, 
  Truck, 
  Clock, 
  CheckCircle2, 
  XCircle, 
  ChevronRight, 
  ShoppingBag,
  Zap,
  Mail,
  Phone
} from 'lucide-react';
import { format, addDays } from 'date-fns';
import { toast } from 'react-hot-toast';

interface OrdersProps {
  user: UserProfile;
}

export function Orders({ user }: OrdersProps) {
  const [orders, setOrders] = useState<Order[]>([]);
  const [products, setProducts] = useState<Product[]>([]);
  const [suppliers, setSuppliers] = useState<Supplier[]>([]);
  const [inventory, setInventory] = useState<InventoryItem[]>([]);
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [searchTerm, setSearchTerm] = useState('');
  const [newOrder, setNewOrder] = useState<Partial<Order>>({
    items: [],
    status: 'pending',
    total: 0
  });

  useEffect(() => {
    const unsubOrders = onSnapshot(
      query(collection(db, 'orders'), orderBy('orderDate', 'desc')), 
      (snapshot) => {
        setOrders(snapshot.docs.map(doc => ({ id: doc.id, ...doc.data() } as Order)));
      },
      (error) => {
        handleFirestoreError(error, OperationType.GET, 'orders');
      }
    );
    const unsubProducts = onSnapshot(collection(db, 'products'), (snapshot) => {
      setProducts(snapshot.docs.map(doc => ({ id: doc.id, ...doc.data() } as Product)));
    }, (error) => {
      handleFirestoreError(error, OperationType.GET, 'products');
    });
    const unsubSuppliers = onSnapshot(collection(db, 'suppliers'), (snapshot) => {
      setSuppliers(snapshot.docs.map(doc => ({ id: doc.id, ...doc.data() } as Supplier)));
    }, (error) => {
      handleFirestoreError(error, OperationType.GET, 'suppliers');
    });
    const unsubInventory = onSnapshot(collection(db, 'inventory'), (snapshot) => {
      setInventory(snapshot.docs.map(doc => ({ id: doc.id, ...doc.data() } as InventoryItem)));
    }, (error) => {
      handleFirestoreError(error, OperationType.GET, 'inventory');
    });

    return () => {
      unsubOrders();
      unsubProducts();
      unsubSuppliers();
      unsubInventory();
    };
  }, []);

  const formatCOP = (amount: number) => {
    return new Intl.NumberFormat('es-CO', {
      style: 'currency',
      currency: 'COP',
      minimumFractionDigits: 0
    }).format(amount);
  };

  const generateAutoOrders = async () => {
    const lowStockProducts = products.filter(product => {
      const currentStock = inventory
        .filter(item => item.productId === product.id && item.status !== 'expired')
        .reduce((sum, item) => sum + item.quantity, 0);
      return currentStock < product.minStock;
    });

    if (lowStockProducts.length === 0) {
      toast('No hay productos con stock bajo actualmente', { icon: 'ℹ️' });
      return;
    }

    if (suppliers.length === 0) {
      toast.error('Debe registrar al menos un proveedor');
      return;
    }

    try {
      // Agrupar por proveedor (simulado: asignamos al primer proveedor por ahora)
      const supplier = suppliers[0];
      const orderItems = lowStockProducts.map(p => ({
        productId: p.id!,
        productName: p.name,
        quantity: p.minStock * 2, // Pedimos el doble del mínimo para reponer
        price: p.costCOP || 0
      }));

      const total = orderItems.reduce((sum, item) => sum + (item.price * item.quantity), 0);

      await addDoc(collection(db, 'orders'), {
        supplierId: supplier.id,
        supplierName: supplier.name,
        items: orderItems,
        total,
        status: 'ordered',
        orderDate: new Date().toISOString(),
        isAutomatic: true
      });

      toast.success(`Orden automática generada para ${supplier.name}`, { icon: '🤖' });
      // Simular comunicación con proveedor
      toast.success(`Notificación enviada a ${supplier.email}`, { icon: '📧' });
    } catch (error) {
      handleFirestoreError(error, OperationType.WRITE, 'orders');
    }
  };

  const handleCreateOrder = async () => {
    if (!newOrder.supplierId || !newOrder.items?.length) {
      toast.error('Seleccione un proveedor y al menos un producto');
      return;
    }

    try {
      await addDoc(collection(db, 'orders'), {
        ...newOrder,
        orderDate: new Date().toISOString()
      });
      setIsModalOpen(false);
      setNewOrder({ items: [], status: 'pending', total: 0 });
      toast.success('Orden de compra creada');
    } catch (error) {
      handleFirestoreError(error, OperationType.WRITE, 'orders');
    }
  };

  const updateOrderStatus = async (orderId: string, status: Order['status']) => {
    try {
      const order = orders.find(o => o.id === orderId);
      if (!order) return;

      if (status === 'received' && order.status !== 'received') {
        const batch = writeBatch(db);
        
        // 1. Update order status
        const orderRef = doc(db, 'orders', orderId);
        batch.update(orderRef, { status: 'received' });

        // 2. Add items to inventory
        for (const item of order.items) {
          const product = products.find(p => p.id === item.productId);
          const inventoryRef = doc(collection(db, 'inventory'));
          
          const entryDate = new Date().toISOString();
          // Calculate expiry date based on product shelf life
          const expiryDate = addDays(new Date(), product?.shelfLifeDays || 7).toISOString();

          batch.set(inventoryRef, {
            productId: item.productId,
            productName: item.productName,
            quantity: item.quantity,
            entryDate,
            expiryDate,
            location: 'Bodega Principal', // Default location
            status: 'fresh'
          });
        }

        await batch.commit();
        toast.success('Orden recibida e inventario actualizado', { icon: '📦' });
      } else {
        await updateDoc(doc(db, 'orders', orderId), { status });
        toast.success(`Orden marcada como ${status}`);
      }
    } catch (error) {
      handleFirestoreError(error, OperationType.UPDATE, `orders/${orderId}`);
    }
  };

  const getStatusIcon = (status: string) => {
    switch (status) {
      case 'pending': return <Clock className="h-4 w-4 text-amber-500" />;
      case 'ordered': return <Truck className="h-4 w-4 text-blue-500" />;
      case 'received': return <CheckCircle2 className="h-4 w-4 text-emerald-500" />;
      case 'cancelled': return <XCircle className="h-4 w-4 text-red-500" />;
      default: return null;
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">Órdenes de Compra</h1>
          <p className="text-sm text-slate-500">Gestión de abastecimiento y proveedores</p>
        </div>
        <div className="flex gap-2">
          <button
            onClick={generateAutoOrders}
            className="flex items-center gap-2 rounded-lg bg-slate-900 px-4 py-2.5 text-sm font-medium text-white hover:bg-slate-800 transition-all active:scale-95 shadow-sm"
          >
            <Zap className="h-4 w-4 text-amber-400" />
            Generación Inteligente
          </button>
          <button
            onClick={() => setIsModalOpen(true)}
            className="flex items-center gap-2 rounded-lg bg-emerald-600 px-4 py-2.5 text-sm font-medium text-white hover:bg-emerald-700 transition-all active:scale-95 shadow-sm"
          >
            <Plus className="h-4 w-4" />
            Nueva Orden
          </button>
        </div>
      </div>

      <div className="relative">
        <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
        <input
          type="text"
          placeholder="Buscar por proveedor o ID de orden..."
          className="w-full rounded-xl border-slate-200 pl-10 shadow-sm focus:border-emerald-500 focus:ring-emerald-500 py-3"
          value={searchTerm}
          onChange={(e) => setSearchTerm(e.target.value)}
        />
      </div>

      <div className="grid grid-cols-1 gap-4">
        {orders.map((order) => (
          <div key={order.id} className="group overflow-hidden rounded-2xl border border-slate-100 bg-white shadow-sm transition-all hover:shadow-md">
            <div className="flex flex-col sm:flex-row sm:items-center p-6 gap-6">
              <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-xl bg-slate-50 text-slate-400 group-hover:bg-emerald-50 group-hover:text-emerald-600 transition-colors">
                <ShoppingBag className="h-6 w-6" />
              </div>
              
              <div className="flex-1 space-y-1">
                <div className="flex items-center gap-2">
                  <h3 className="font-bold text-slate-900">{order.supplierName}</h3>
                  {order.isAutomatic && (
                    <span className="inline-flex items-center gap-1 rounded-full bg-amber-50 px-2 py-0.5 text-[10px] font-bold text-amber-700 uppercase tracking-wider border border-amber-100">
                      <Zap className="h-2.5 w-2.5" /> Auto
                    </span>
                  )}
                </div>
                <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-slate-500">
                  <span className="flex items-center gap-1">
                    <Clock className="h-3 w-3" />
                    {format(new Date(order.orderDate), 'dd MMM, yyyy HH:mm')}
                  </span>
                  <span>{order.items.length} productos</span>
                  <span className="font-bold text-slate-900">{formatCOP(order.total)}</span>
                </div>
              </div>

              <div className="flex items-center gap-3">
                <div className={`flex items-center gap-1.5 rounded-full px-3 py-1 text-xs font-bold uppercase tracking-wider ${
                  order.status === 'received' ? 'bg-emerald-50 text-emerald-700 border border-emerald-100' :
                  order.status === 'ordered' ? 'bg-blue-50 text-blue-700 border border-blue-100' :
                  order.status === 'cancelled' ? 'bg-red-50 text-red-700 border border-red-100' :
                  'bg-slate-50 text-slate-700 border border-slate-100'
                }`}>
                  {getStatusIcon(order.status)}
                  {order.status}
                </div>
                
                <div className="flex gap-1">
                  {order.status === 'ordered' && (
                    <button
                      onClick={() => updateOrderStatus(order.id!, 'received')}
                      className="rounded-lg bg-emerald-600 px-3 py-1.5 text-xs font-bold text-white hover:bg-emerald-700 transition-colors"
                    >
                      Recibir
                    </button>
                  )}
                  <button className="rounded-lg p-2 text-slate-400 hover:bg-slate-50 hover:text-slate-600">
                    <ChevronRight className="h-5 w-5" />
                  </button>
                </div>
              </div>
            </div>
            
            {/* Order Items Preview */}
            <div className="bg-slate-50/50 px-6 py-3 border-t border-slate-50 flex gap-4 overflow-x-auto">
              {order.items.map((item, idx) => (
                <div key={idx} className="flex items-center gap-2 whitespace-nowrap">
                  <span className="h-1.5 w-1.5 rounded-full bg-slate-300" />
                  <span className="text-[11px] font-medium text-slate-600">{item.productName} ({item.quantity})</span>
                </div>
              ))}
            </div>
          </div>
        ))}
      </div>

      {/* Manual Order Modal */}
      {isModalOpen && (
        <div className="fixed inset-0 z-[60] flex items-center justify-center bg-slate-900/50 p-4 backdrop-blur-sm">
          <div className="w-full max-w-2xl rounded-3xl bg-white p-8 shadow-2xl">
            <h3 className="mb-6 text-2xl font-bold text-slate-900">Nueva Orden de Compra</h3>
            <div className="space-y-6">
              <div>
                <label className="mb-1.5 block text-sm font-semibold text-slate-700">Proveedor</label>
                <select
                  className="w-full rounded-xl border-slate-200 text-sm focus:ring-emerald-500 focus:border-emerald-500"
                  value={newOrder.supplierId || ''}
                  onChange={(e) => {
                    const s = suppliers.find(sup => sup.id === e.target.value);
                    setNewOrder({ ...newOrder, supplierId: e.target.value, supplierName: s?.name });
                  }}
                >
                  <option value="">Seleccionar proveedor...</option>
                  {suppliers.map(s => (
                    <option key={s.id} value={s.id}>{s.name}</option>
                  ))}
                </select>
              </div>

              <div>
                <div className="mb-3 flex items-center justify-between">
                  <label className="text-sm font-semibold text-slate-700">Productos en la Orden</label>
                  <button
                    onClick={() => {
                      const items = [...(newOrder.items || []), { productId: '', productName: '', quantity: 1, price: 0 }];
                      setNewOrder({ ...newOrder, items });
                    }}
                    className="text-xs font-bold text-emerald-600 hover:text-emerald-700"
                  >
                    + Agregar Producto
                  </button>
                </div>
                <div className="max-h-60 space-y-3 overflow-y-auto pr-2">
                  {newOrder.items?.map((item, index) => (
                    <div key={index} className="grid grid-cols-12 gap-3 items-end bg-slate-50 p-3 rounded-xl border border-slate-100">
                      <div className="col-span-6">
                        <select
                          className="w-full rounded-lg border-slate-200 text-xs"
                          value={item.productId}
                          onChange={(e) => {
                            const p = products.find(prod => prod.id === e.target.value);
                            const items = [...(newOrder.items || [])];
                            items[index] = { ...items[index], productId: e.target.value, productName: p?.name || '', price: p?.costCOP || 0 };
                            setNewOrder({ ...newOrder, items, total: items.reduce((s, i) => s + (i.price * i.quantity), 0) });
                          }}
                        >
                          <option value="">Producto...</option>
                          {products.map(p => (
                            <option key={p.id} value={p.id}>{p.name}</option>
                          ))}
                        </select>
                      </div>
                      <div className="col-span-3">
                        <input
                          type="number"
                          placeholder="Cant"
                          className="w-full rounded-lg border-slate-200 text-xs"
                          value={item.quantity}
                          onChange={(e) => {
                            const items = [...(newOrder.items || [])];
                            items[index].quantity = Number(e.target.value);
                            setNewOrder({ ...newOrder, items, total: items.reduce((s, i) => s + (i.price * i.quantity), 0) });
                          }}
                        />
                      </div>
                      <div className="col-span-2 text-xs font-bold text-slate-600 py-2">
                        {formatCOP(item.price * item.quantity)}
                      </div>
                      <div className="col-span-1">
                        <button
                          onClick={() => {
                            const items = newOrder.items?.filter((_, i) => i !== index);
                            setNewOrder({ ...newOrder, items, total: items?.reduce((s, i) => s + (i.price * i.quantity), 0) });
                          }}
                          className="text-red-400 hover:text-red-600 p-1"
                        >
                          <XCircle className="h-4 w-4" />
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              </div>

              <div className="flex items-center justify-between border-t pt-6">
                <div>
                  <p className="text-xs text-slate-400 font-bold uppercase tracking-widest">Total Estimado</p>
                  <p className="text-2xl font-black text-slate-900">{formatCOP(newOrder.total || 0)}</p>
                </div>
                <div className="flex gap-3">
                  <button
                    onClick={() => setIsModalOpen(false)}
                    className="rounded-xl px-6 py-2.5 text-sm font-bold text-slate-500 hover:bg-slate-50"
                  >
                    Cancelar
                  </button>
                  <button
                    onClick={handleCreateOrder}
                    className="rounded-xl bg-emerald-600 px-8 py-2.5 text-sm font-bold text-white hover:bg-emerald-700 shadow-lg shadow-emerald-100 active:scale-95"
                  >
                    Confirmar Orden
                  </button>
                </div>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
