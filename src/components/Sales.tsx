import { useState, useEffect } from 'react';
import { collection, onSnapshot, addDoc, updateDoc, doc, query, orderBy, where, writeBatch, getDocs, deleteDoc } from 'firebase/firestore';
import { db } from '../firebase';
import { Product, InventoryItem, Sale, UserProfile, SaleItem, Supplier } from '../types';
import { handleFirestoreError, OperationType } from '../lib/firestore-errors';
import { 
  ShoppingCart, 
  Plus, 
  Minus, 
  Trash2, 
  DollarSign, 
  Search,
  CheckCircle2,
  Package,
  History,
  Calendar,
  User as UserIcon,
  ChevronRight,
  Edit2,
  X,
  BookOpen
} from 'lucide-react';
import { format } from 'date-fns';
import { toast } from 'react-hot-toast';
import { Products } from './Products';
import { Suppliers } from './Suppliers';

interface SalesProps {
  user: UserProfile;
}

export function Sales({ user }: SalesProps) {
  const [activeTab, setActiveTab] = useState<'pos' | 'history' | 'catalog'>('pos');
  const [products, setProducts] = useState<Product[]>([]);
  const [inventory, setInventory] = useState<InventoryItem[]>([]);
  const [sales, setSales] = useState<Sale[]>([]);
  const [cart, setCart] = useState<SaleItem[]>([]);
  const [searchTerm, setSearchTerm] = useState('');
  const [isProcessing, setIsProcessing] = useState(false);
  const [selectedSale, setSelectedSale] = useState<Sale | null>(null);

  useEffect(() => {
    const unsubProducts = onSnapshot(collection(db, 'products'), (snapshot) => {
      setProducts(snapshot.docs.map(doc => ({ id: doc.id, ...doc.data() } as Product)));
    }, (error) => {
      handleFirestoreError(error, OperationType.GET, 'products');
    });
    
    const unsubInventory = onSnapshot(
      query(collection(db, 'inventory'), where('status', '!=', 'expired')), 
      (snapshot) => {
        setInventory(snapshot.docs.map(doc => ({ id: doc.id, ...doc.data() } as InventoryItem)));
      },
      (error) => {
        handleFirestoreError(error, OperationType.GET, 'inventory');
      }
    );

    const unsubSales = onSnapshot(
      query(collection(db, 'sales'), orderBy('timestamp', 'desc')),
      (snapshot) => {
        setSales(snapshot.docs.map(doc => ({ id: doc.id, ...doc.data() } as Sale)));
      },
      (error) => {
        handleFirestoreError(error, OperationType.GET, 'sales');
      }
    );

    return () => {
      unsubProducts();
      unsubInventory();
      unsubSales();
    };
  }, []);

  const formatCOP = (amount: number) => {
    return new Intl.NumberFormat('es-CO', {
      style: 'currency',
      currency: 'COP',
      minimumFractionDigits: 0
    }).format(amount);
  };

  const addToCart = (product: Product) => {
    const availableStock = inventory
      .filter(i => i.productId === product.id && i.status !== 'expired')
      .reduce((acc, curr) => acc + curr.quantity, 0);

    const existingItem = cart.find(item => item.productId === product.id);
    const currentQty = existingItem ? existingItem.quantity : 0;

    if (currentQty + 1 > availableStock) {
      toast.error(`Stock insuficiente para ${product.name}. Disponible: ${availableStock}`);
      return;
    }

    if (existingItem) {
      setCart(cart.map(item => 
        item.productId === product.id 
          ? { ...item, quantity: item.quantity + 1 } 
          : item
      ));
    } else {
      setCart([...cart, {
        productId: product.id!,
        productName: product.name,
        quantity: 1,
        price: product.priceCOP
      }]);
    }
  };

  const removeFromCart = (productId: string) => {
    setCart(cart.filter(item => item.productId !== productId));
  };

  const updateQuantity = (productId: string, delta: number) => {
    const item = cart.find(i => i.productId === productId);
    if (!item) return;

    const product = products.find(p => p.id === productId);
    const availableStock = inventory
      .filter(i => i.productId === productId && i.status !== 'expired')
      .reduce((acc, curr) => acc + curr.quantity, 0);

    const newQty = item.quantity + delta;
    if (newQty <= 0) {
      removeFromCart(productId);
      return;
    }

    if (newQty > availableStock) {
      toast.error(`Stock insuficiente. Disponible: ${availableStock}`);
      return;
    }

    setCart(cart.map(i => i.productId === productId ? { ...i, quantity: newQty } : i));
  };

  const total = cart.reduce((acc, item) => acc + (item.price * item.quantity), 0);

  const handleSale = async () => {
    if (cart.length === 0) return;
    setIsProcessing(true);

    try {
      const batch = writeBatch(db);
      
      // 1. Create Sale Record
      const saleRef = doc(collection(db, 'sales'));
      batch.set(saleRef, {
        items: cart,
        total,
        timestamp: new Date().toISOString(),
        userId: user.uid,
        userName: user.displayName || user.email
      });

      // 2. Deduct from Inventory (FIFO - First In First Out based on expiry)
      for (const cartItem of cart) {
        let remainingToDeduct = cartItem.quantity;
        
        // Get batches for this product, sorted by expiry date (oldest/soonest to expire first)
        const productBatches = inventory
          .filter(i => i.productId === cartItem.productId && i.status !== 'expired')
          .sort((a, b) => new Date(a.expiryDate).getTime() - new Date(b.expiryDate).getTime());

        for (const batchItem of productBatches) {
          if (remainingToDeduct <= 0) break;

          const batchRef = doc(db, 'inventory', batchItem.id!);
          if (batchItem.quantity <= remainingToDeduct) {
            // Use up entire batch
            remainingToDeduct -= batchItem.quantity;
            batch.delete(batchRef); // Or update quantity to 0
          } else {
            // Deduct part of batch
            batch.update(batchRef, {
              quantity: batchItem.quantity - remainingToDeduct
            });
            remainingToDeduct = 0;
          }
        }

        if (remainingToDeduct > 0) {
          throw new Error(`Error crítico: No hay suficiente stock real para ${cartItem.productName}`);
        }
      }

      await batch.commit();
      setCart([]);
      toast.success('Venta realizada con éxito. Inventario actualizado.', { icon: '💰' });
    } catch (error) {
      handleFirestoreError(error, OperationType.WRITE, 'sales/inventory');
    } finally {
      setIsProcessing(false);
    }
  };

  const deleteSale = async (saleId: string) => {
    if (!window.confirm('¿Está seguro de eliminar esta venta? Esto no devolverá automáticamente el stock al inventario.')) return;
    
    try {
      await deleteDoc(doc(db, 'sales', saleId));
      toast.success('Venta eliminada');
    } catch (error) {
      handleFirestoreError(error, OperationType.DELETE, `sales/${saleId}`);
    }
  };

  const filteredProducts = products.filter(p => 
    p.name.toLowerCase().includes(searchTerm.toLowerCase()) ||
    p.category.toLowerCase().includes(searchTerm.toLowerCase())
  );

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">Ventas</h1>
          <p className="text-sm text-slate-500">Gestión de transacciones y punto de venta</p>
        </div>
        
        <div className="flex rounded-xl bg-slate-100 p-1 shadow-inner">
          <button
            onClick={() => setActiveTab('pos')}
            className={`flex items-center gap-2 rounded-lg px-4 py-2 text-sm font-bold transition-all ${
              activeTab === 'pos' ? 'bg-white text-emerald-600 shadow-sm' : 'text-slate-500 hover:text-slate-700'
            }`}
          >
            <ShoppingCart className="h-4 w-4" />
            Punto de Venta
          </button>
          <button
            onClick={() => setActiveTab('history')}
            className={`flex items-center gap-2 rounded-lg px-4 py-2 text-sm font-bold transition-all ${
              activeTab === 'history' ? 'bg-white text-emerald-600 shadow-sm' : 'text-slate-500 hover:text-slate-700'
            }`}
          >
            <History className="h-4 w-4" />
            Historial
          </button>
          <button
            onClick={() => setActiveTab('catalog')}
            className={`flex items-center gap-2 rounded-lg px-4 py-2 text-sm font-bold transition-all ${
              activeTab === 'catalog' ? 'bg-white text-emerald-600 shadow-sm' : 'text-slate-500 hover:text-slate-700'
            }`}
          >
            <BookOpen className="h-4 w-4" />
            Catálogo
          </button>
        </div>
      </div>

      {activeTab === 'pos' ? (
        <div className="grid grid-cols-1 gap-8 lg:grid-cols-3">
          {/* Product Selection */}
          <div className="lg:col-span-2 space-y-6">
            <div className="relative">
              <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
              <input
                type="text"
                placeholder="Buscar productos por nombre o categoría..."
                className="w-full rounded-xl border-slate-200 pl-10 shadow-sm focus:border-emerald-500 focus:ring-emerald-500 py-3"
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
              />
            </div>

            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              {filteredProducts.length === 0 ? (
                <div className="col-span-2 rounded-2xl border-2 border-dashed border-slate-200 p-8 text-center text-slate-500">
                  No se encontraron productos. Asegúrese de haberlos creado en el Catálogo Maestro.
                </div>
              ) : (
                filteredProducts.map((product) => {
                  const stock = inventory
                    .filter(i => i.productId === product.id && i.status !== 'expired')
                    .reduce((acc, curr) => acc + curr.quantity, 0);
                  
                  return (
                    <div
                      key={product.id}
                      className={`group relative flex flex-col rounded-2xl border p-4 text-left transition-all hover:shadow-md ${
                        stock <= 0 ? 'bg-slate-50 border-slate-100 opacity-60' : 'bg-white border-slate-100 hover:border-emerald-200'
                      }`}
                    >
                      <div className="flex items-center gap-4">
                        <div className={`rounded-xl p-3 ${stock <= 0 ? 'bg-slate-200 text-slate-400' : 'bg-emerald-50 text-emerald-600'}`}>
                          <Package className="h-6 w-6" />
                        </div>
                        <div className="flex-1">
                          <div className="flex items-center justify-between">
                            <h3 className="font-bold text-slate-900">{product.name}</h3>
                            <button 
                              onClick={() => setActiveTab('catalog')}
                              className="opacity-0 group-hover:opacity-100 transition-opacity p-1 text-slate-400 hover:text-emerald-600"
                              title="Editar producto"
                            >
                              <Edit2 className="h-4 w-4" />
                            </button>
                          </div>
                          <p className="text-xs text-slate-500 uppercase font-bold tracking-wider">{product.category}</p>
                        </div>
                      </div>
                      
                      <div className="mt-4 flex items-center justify-between">
                        <div>
                          <span className="text-lg font-black text-emerald-600">{formatCOP(product.priceCOP)}</span>
                          <p className="text-[10px] text-slate-400">por {product.unit}</p>
                        </div>
                        <div className="flex flex-col items-end gap-2">
                          <span className={`text-[10px] font-bold px-2 py-0.5 rounded-full ${
                            stock < product.minStock ? 'bg-amber-100 text-amber-700' : 'bg-slate-100 text-slate-600'
                          }`}>
                            Stock: {stock} {product.unit}
                          </span>
                          <button
                            onClick={() => addToCart(product)}
                            disabled={stock <= 0}
                            className="flex items-center gap-1 rounded-lg bg-emerald-600 px-3 py-1.5 text-xs font-bold text-white hover:bg-emerald-700 disabled:bg-slate-300 active:scale-95 transition-all"
                          >
                            <Plus className="h-3 w-3" />
                            Agregar
                          </button>
                        </div>
                      </div>
                    </div>
                  );
                })
              )}
            </div>
          </div>

          {/* Shopping Cart / Summary */}
          <div className="lg:col-span-1">
            <div className="sticky top-8 rounded-3xl bg-white p-6 shadow-xl border border-slate-100 flex flex-col h-[calc(100vh-12rem)]">
              <div className="flex items-center gap-2 mb-6">
                <ShoppingCart className="h-6 w-6 text-emerald-600" />
                <h2 className="text-xl font-bold text-slate-900">Orden Actual</h2>
              </div>

              <div className="flex-1 overflow-y-auto space-y-4 pr-2">
                {cart.length === 0 ? (
                  <div className="flex flex-col items-center justify-center h-full text-slate-400 space-y-2">
                    <ShoppingCart className="h-12 w-12 opacity-20" />
                    <p className="text-sm font-medium">El carrito está vacío</p>
                  </div>
                ) : (
                  cart.map((item) => (
                    <div key={item.productId} className="flex items-center gap-3 bg-slate-50 p-3 rounded-2xl border border-slate-100">
                      <div className="flex-1">
                        <h4 className="text-sm font-bold text-slate-900 leading-tight">{item.productName}</h4>
                        <p className="text-xs text-slate-500">{formatCOP(item.price)} / {products.find(p => p.id === item.productId)?.unit}</p>
                      </div>
                      <div className="flex items-center gap-2">
                        <button 
                          onClick={() => updateQuantity(item.productId, -1)}
                          className="rounded-lg bg-white p-1 text-slate-400 hover:text-slate-600 shadow-sm border border-slate-200"
                        >
                          <Minus className="h-3 w-3" />
                        </button>
                        <span className="text-sm font-bold w-6 text-center">{item.quantity}</span>
                        <button 
                          onClick={() => updateQuantity(item.productId, 1)}
                          className="rounded-lg bg-white p-1 text-slate-400 hover:text-slate-600 shadow-sm border border-slate-200"
                        >
                          <Plus className="h-3 w-3" />
                        </button>
                      </div>
                      <button 
                        onClick={() => removeFromCart(item.productId)}
                        className="text-slate-300 hover:text-red-500 transition-colors"
                      >
                        <Trash2 className="h-4 w-4" />
                      </button>
                    </div>
                  ))
                )}
              </div>

              <div className="mt-6 pt-6 border-t border-slate-100 space-y-4">
                <div className="flex items-center justify-between">
                  <span className="text-slate-500 font-medium">Subtotal</span>
                  <span className="text-slate-900 font-bold">{formatCOP(total)}</span>
                </div>
                <div className="flex items-center justify-between pt-2">
                  <span className="text-lg font-bold text-slate-900">Total</span>
                  <span className="text-2xl font-black text-emerald-600">{formatCOP(total)}</span>
                </div>

                <button
                  onClick={handleSale}
                  disabled={cart.length === 0 || isProcessing}
                  className="w-full flex items-center justify-center gap-2 rounded-2xl bg-emerald-600 py-4 text-lg font-bold text-white shadow-lg shadow-emerald-100 transition-all hover:bg-emerald-700 active:scale-95 disabled:opacity-50 disabled:cursor-not-allowed"
                >
                  {isProcessing ? (
                    <div className="h-6 w-6 animate-spin rounded-full border-2 border-white border-t-transparent" />
                  ) : (
                    <>
                      <CheckCircle2 className="h-6 w-6" />
                      Confirmar Venta
                    </>
                  )}
                </button>
              </div>
            </div>
          </div>
        </div>
      ) : activeTab === 'history' ? (
        <div className="space-y-4">
          {sales.length === 0 ? (
            <div className="rounded-3xl border-2 border-dashed border-slate-200 p-12 text-center text-slate-500 bg-white">
              No hay ventas registradas aún.
            </div>
          ) : (
            <div className="grid grid-cols-1 gap-4">
              {sales.map((sale) => (
                <div key={sale.id} className="group overflow-hidden rounded-2xl border border-slate-100 bg-white shadow-sm transition-all hover:shadow-md">
                  <div className="flex flex-col sm:flex-row sm:items-center p-6 gap-6">
                    <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-xl bg-slate-50 text-slate-400 group-hover:bg-emerald-50 group-hover:text-emerald-600 transition-colors">
                      <ShoppingCart className="h-6 w-6" />
                    </div>
                    
                    <div className="flex-1 space-y-1">
                      <div className="flex items-center gap-2">
                        <h3 className="font-bold text-slate-900">Venta #{sale.id?.slice(-6).toUpperCase()}</h3>
                        <span className="text-xs text-slate-400">por {sale.userName || 'Usuario'}</span>
                      </div>
                      <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-slate-500">
                        <span className="flex items-center gap-1">
                          <Calendar className="h-3 w-3" />
                          {format(new Date(sale.timestamp), 'dd MMM, yyyy HH:mm')}
                        </span>
                        <span>{sale.items.length} productos</span>
                        <span className="font-bold text-slate-900">{formatCOP(sale.total)}</span>
                      </div>
                    </div>

                    <div className="flex items-center gap-3">
                      <button
                        onClick={() => deleteSale(sale.id!)}
                        className="rounded-lg p-2 text-slate-300 hover:bg-red-50 hover:text-red-500 transition-all"
                      >
                        <Trash2 className="h-5 w-5" />
                      </button>
                      <button 
                        onClick={() => setSelectedSale(sale)}
                        className="rounded-lg p-2 text-slate-400 hover:bg-slate-50 hover:text-slate-600"
                      >
                        <ChevronRight className="h-5 w-5" />
                      </button>
                    </div>
                  </div>
                  
                  {/* Sale Items Preview */}
                  <div className="bg-slate-50/50 px-6 py-3 border-t border-slate-50 flex gap-4 overflow-x-auto">
                    {sale.items.map((item, idx) => (
                      <div key={idx} className="flex items-center gap-2 whitespace-nowrap">
                        <span className="h-1.5 w-1.5 rounded-full bg-slate-300" />
                        <span className="text-[11px] font-medium text-slate-600">{item.productName} ({item.quantity})</span>
                      </div>
                    ))}
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      ) : (
        <div className="space-y-8">
          <div className="rounded-2xl bg-white p-6 shadow-sm border border-slate-100">
            <h2 className="text-lg font-bold text-slate-900 mb-6 flex items-center gap-2">
              <Package className="h-5 w-5 text-emerald-600" />
              Gestión de Productos y Proveedores
            </h2>
            <div className="grid grid-cols-1 gap-8">
              <Products user={user} />
              <div className="border-t border-slate-100 pt-8">
                <Suppliers user={user} />
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Sale Detail Modal */}
      {selectedSale && (
        <div className="fixed inset-0 z-[70] flex items-center justify-center bg-slate-900/50 p-4 backdrop-blur-sm">
          <div className="w-full max-w-lg rounded-3xl bg-white shadow-2xl overflow-hidden">
            <div className="bg-emerald-600 p-6 text-white">
              <div className="flex items-center justify-between mb-4">
                <h3 className="text-xl font-bold">Detalle de Venta</h3>
                <button onClick={() => setSelectedSale(null)} className="rounded-full bg-white/20 p-1 hover:bg-white/30 transition-colors">
                  <X className="h-5 w-5" />
                </button>
              </div>
              <div className="flex items-center gap-4 text-emerald-50">
                <div className="flex items-center gap-1 text-sm">
                  <Calendar className="h-4 w-4" />
                  {format(new Date(selectedSale.timestamp), 'dd/MM/yyyy HH:mm')}
                </div>
                <div className="flex items-center gap-1 text-sm">
                  <UserIcon className="h-4 w-4" />
                  {selectedSale.userName}
                </div>
              </div>
            </div>
            
            <div className="p-6">
              <div className="space-y-4">
                <div className="flex items-center justify-between text-xs font-bold text-slate-400 uppercase tracking-widest border-b pb-2">
                  <span>Producto</span>
                  <div className="flex gap-8">
                    <span>Cant</span>
                    <span>Subtotal</span>
                  </div>
                </div>
                
                <div className="space-y-3 max-h-60 overflow-y-auto pr-2">
                  {selectedSale.items.map((item, idx) => (
                    <div key={idx} className="flex items-center justify-between text-sm">
                      <span className="font-medium text-slate-700">{item.productName}</span>
                      <div className="flex gap-8 items-center">
                        <span className="text-slate-500 w-8 text-center">{item.quantity}</span>
                        <span className="font-bold text-slate-900 w-24 text-right">{formatCOP(item.price * item.quantity)}</span>
                      </div>
                    </div>
                  ))}
                </div>
                
                <div className="border-t pt-4 mt-4 space-y-2">
                  <div className="flex items-center justify-between text-slate-500">
                    <span>Subtotal</span>
                    <span>{formatCOP(selectedSale.total)}</span>
                  </div>
                  <div className="flex items-center justify-between text-xl font-black text-slate-900">
                    <span>Total</span>
                    <span className="text-emerald-600">{formatCOP(selectedSale.total)}</span>
                  </div>
                </div>
              </div>
              
              <div className="mt-8 flex gap-3">
                <button
                  onClick={() => {
                    toast.success('Imprimiendo recibo...');
                  }}
                  className="flex-1 rounded-xl bg-slate-900 py-3 text-sm font-bold text-white hover:bg-slate-800 transition-all active:scale-95"
                >
                  Imprimir Recibo
                </button>
                <button
                  onClick={() => setSelectedSale(null)}
                  className="flex-1 rounded-xl bg-slate-100 py-3 text-sm font-bold text-slate-600 hover:bg-slate-200 transition-all"
                >
                  Cerrar
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
