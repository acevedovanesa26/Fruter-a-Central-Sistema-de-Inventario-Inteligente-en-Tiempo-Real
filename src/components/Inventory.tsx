import { useState, useEffect } from 'react';
import { collection, onSnapshot, addDoc, query, orderBy, updateDoc, doc, deleteDoc } from 'firebase/firestore';
import { db } from '../firebase';
import { InventoryItem, Product, UserProfile } from '../types';
import { handleFirestoreError, OperationType } from '../lib/firestore-errors';
import { 
  Plus, 
  Search, 
  QrCode, 
  MoreVertical, 
  Filter,
  Calendar,
  MapPin,
  AlertCircle,
  CheckCircle2,
  XCircle,
  PackageCheck,
  Truck
} from 'lucide-react';
import { format, addDays, isBefore } from 'date-fns';
import { toast } from 'react-hot-toast';
import { Scanner } from '@yudiel/react-qr-scanner';

interface InventoryProps {
  user: UserProfile;
}

export function Inventory({ user }: InventoryProps) {
  const [items, setItems] = useState<InventoryItem[]>([]);
  const [products, setProducts] = useState<Product[]>([]);
  const [isScanning, setIsScanning] = useState(false);
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [editingItem, setEditingItem] = useState<InventoryItem | null>(null);
  const [searchTerm, setSearchTerm] = useState('');
  const [newItem, setNewItem] = useState<Partial<InventoryItem>>({
    quantity: 0,
    location: '',
    status: 'fresh'
  });

  useEffect(() => {
    const unsubItems = onSnapshot(
      query(collection(db, 'inventory'), orderBy('expiryDate', 'asc')), 
      (snapshot) => {
        setItems(snapshot.docs.map(doc => ({ id: doc.id, ...doc.data() } as InventoryItem)));
      },
      (error) => {
        handleFirestoreError(error, OperationType.GET, 'inventory');
      }
    );
    const unsubProducts = onSnapshot(collection(db, 'products'), (snapshot) => {
      setProducts(snapshot.docs.map(doc => ({ id: doc.id, ...doc.data() } as Product)));
    }, (error) => {
      handleFirestoreError(error, OperationType.GET, 'products');
    });
    return () => {
      unsubItems();
      unsubProducts();
    };
  }, []);

  const handleScan = (result: any) => {
    if (result && result[0]?.rawValue) {
      const scannedValue = result[0].rawValue;
      const product = products.find(p => p.sku === scannedValue || p.id === scannedValue);
      if (product) {
        setNewItem({
          ...newItem,
          productId: product.id,
          productName: product.name,
          entryDate: new Date().toISOString(),
          expiryDate: addDays(new Date(), product.shelfLifeDays).toISOString()
        });
        setIsScanning(false);
        setIsModalOpen(true);
        toast.success(`Producto detectado: ${product.name}`, { icon: '🍎' });
      } else {
        toast.error('Producto no reconocido en el catálogo');
      }
    }
  };

  const handleAddItem = async () => {
    const entryDate = newItem.entryDate || new Date().toISOString();
    const expiryDate = newItem.expiryDate;

    if (!newItem.productId || !newItem.quantity || !expiryDate) {
      toast.error('Complete todos los campos (Producto, Cantidad y Fechas)');
      return;
    }

    try {
      if (editingItem) {
        const itemRef = doc(db, 'inventory', editingItem.id!);
        await updateDoc(itemRef, {
          ...newItem,
          entryDate,
          expiryDate,
          status: isBefore(new Date(expiryDate), new Date()) ? 'expired' : 
                  isBefore(new Date(expiryDate), addDays(new Date(), 3)) ? 'near_expiry' : 'fresh'
        });
        toast.success('Lote actualizado');
      } else {
        await addDoc(collection(db, 'inventory'), {
          ...newItem,
          entryDate,
          expiryDate,
          status: isBefore(new Date(expiryDate), new Date()) ? 'expired' : 
                  isBefore(new Date(expiryDate), addDays(new Date(), 3)) ? 'near_expiry' : 'fresh'
        });
        toast.success('Lote registrado en bodega');
      }
      setIsModalOpen(false);
      setEditingItem(null);
      setNewItem({ quantity: 0, location: '', status: 'fresh' });
    } catch (error) {
      handleFirestoreError(error, editingItem ? OperationType.UPDATE : OperationType.WRITE, 'inventory');
    }
  };

  const handleDeleteItem = async (id: string) => {
    if (!window.confirm('¿Está seguro de eliminar este lote del inventario?')) return;
    try {
      await deleteDoc(doc(db, 'inventory', id));
      toast.success('Lote eliminado');
    } catch (error) {
      handleFirestoreError(error, OperationType.DELETE, `inventory/${id}`);
    }
  };

  const openEditModal = (item: InventoryItem) => {
    setEditingItem(item);
    setNewItem(item);
    setIsModalOpen(true);
  };

  const getStatusBadge = (status: string, expiryDate: string) => {
    const expiry = new Date(expiryDate);
    const isExpired = isBefore(expiry, new Date());
    const isNear = isBefore(expiry, addDays(new Date(), 3)) && !isExpired;

    if (isExpired) return <span className="inline-flex items-center gap-1 rounded-full bg-red-100 px-2.5 py-0.5 text-xs font-medium text-red-800"><XCircle className="h-3 w-3" /> Vencido</span>;
    if (isNear) return <span className="inline-flex items-center gap-1 rounded-full bg-amber-100 px-2.5 py-0.5 text-xs font-medium text-amber-800"><AlertCircle className="h-3 w-3" /> Próximo</span>;
    return <span className="inline-flex items-center gap-1 rounded-full bg-emerald-100 px-2.5 py-0.5 text-xs font-medium text-emerald-800"><CheckCircle2 className="h-3 w-3" /> Fresco</span>;
  };

  const filteredItems = items.filter(item => 
    item.productName.toLowerCase().includes(searchTerm.toLowerCase()) ||
    item.location.toLowerCase().includes(searchTerm.toLowerCase())
  );

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">App de Bodega - Inventario</h1>
          <p className="text-sm text-slate-500">Gestión de carga y recepción de productos</p>
        </div>
        <div className="flex gap-2">
          <button
            onClick={() => setIsScanning(true)}
            className="flex items-center gap-2 rounded-lg bg-slate-900 px-4 py-2.5 text-sm font-medium text-white transition-all hover:bg-slate-800 active:scale-95"
          >
            <QrCode className="h-4 w-4" />
            Escanear Carga
          </button>
          <button
            onClick={() => setIsModalOpen(true)}
            className="flex items-center gap-2 rounded-lg bg-emerald-600 px-4 py-2.5 text-sm font-medium text-white transition-all hover:bg-emerald-700 active:scale-95"
          >
            <Plus className="h-4 w-4" />
            Ingreso Manual
          </button>
        </div>
      </div>

      {/* Bodega Quick Stats */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
        <div className="rounded-xl bg-white p-4 border border-slate-100 shadow-sm flex items-center gap-4">
          <div className="rounded-lg bg-blue-50 p-2 text-blue-600">
            <Truck className="h-5 w-5" />
          </div>
          <div>
            <p className="text-xs text-slate-500 font-medium">Recibidos Hoy</p>
            <p className="text-lg font-bold text-slate-900">12 Lotes</p>
          </div>
        </div>
        <div className="rounded-xl bg-white p-4 border border-slate-100 shadow-sm flex items-center gap-4">
          <div className="rounded-lg bg-emerald-50 p-2 text-emerald-600">
            <PackageCheck className="h-5 w-5" />
          </div>
          <div>
            <p className="text-xs text-slate-500 font-medium">Stock Total</p>
            <p className="text-lg font-bold text-slate-900">{items.reduce((a, b) => a + b.quantity, 0)} kg/un</p>
          </div>
        </div>
        <div className="rounded-xl bg-white p-4 border border-slate-100 shadow-sm flex items-center gap-4">
          <div className="rounded-lg bg-red-50 p-2 text-red-600">
            <AlertCircle className="h-5 w-5" />
          </div>
          <div>
            <p className="text-xs text-slate-500 font-medium">Mermas Críticas</p>
            <p className="text-lg font-bold text-slate-900">{items.filter(i => i.status === 'expired').length}</p>
          </div>
        </div>
      </div>

      {/* Filters & Search */}
      <div className="flex items-center gap-4 rounded-xl bg-white p-4 shadow-sm border border-slate-100">
        <div className="relative flex-1">
          <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
          <input
            type="text"
            placeholder="Buscar por producto o ubicación..."
            className="w-full rounded-lg border-slate-200 pl-10 text-sm focus:border-emerald-500 focus:ring-emerald-500"
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
          />
        </div>
        <button className="flex items-center gap-2 rounded-lg border border-slate-200 px-3 py-2 text-sm font-medium text-slate-600 hover:bg-slate-50">
          <Filter className="h-4 w-4" />
          Filtros
        </button>
      </div>

      {/* Inventory Table */}
      <div className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-sm">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead className="bg-slate-50 text-slate-600">
              <tr>
                <th className="px-6 py-4 font-semibold">Producto</th>
                <th className="px-6 py-4 font-semibold">Cantidad</th>
                <th className="px-6 py-4 font-semibold">Ubicación</th>
                <th className="px-6 py-4 font-semibold">Ingreso</th>
                <th className="px-6 py-4 font-semibold">Vencimiento</th>
                <th className="px-6 py-4 font-semibold">Estado</th>
                <th className="px-6 py-4 font-semibold"></th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {filteredItems.map((item) => (
                <tr key={item.id} className="hover:bg-slate-50/50 transition-colors">
                  <td className="px-6 py-4 font-medium text-slate-900">{item.productName}</td>
                  <td className="px-6 py-4 text-slate-600 font-bold">{item.quantity}</td>
                  <td className="px-6 py-4 text-slate-600">
                    <div className="flex items-center gap-1">
                      <MapPin className="h-3 w-3" />
                      {item.location}
                    </div>
                  </td>
                  <td className="px-6 py-4 text-slate-600">{format(new Date(item.entryDate), 'dd/MM/yy')}</td>
                  <td className="px-6 py-4 text-slate-600">
                    <div className="flex items-center gap-1">
                      <Calendar className="h-3 w-3" />
                      {format(new Date(item.expiryDate), 'dd/MM/yy')}
                    </div>
                  </td>
                  <td className="px-6 py-4">
                    {getStatusBadge(item.status, item.expiryDate)}
                  </td>
                  <td className="px-6 py-4 text-right">
                    <div className="flex justify-end gap-2">
                      <button 
                        onClick={() => openEditModal(item)}
                        className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-emerald-600 transition-colors"
                        title="Editar lote"
                      >
                        <MoreVertical className="h-4 w-4" />
                      </button>
                      <button 
                        onClick={() => handleDeleteItem(item.id!)}
                        className="rounded-lg p-1.5 text-slate-400 hover:bg-red-50 hover:text-red-600 transition-colors"
                        title="Eliminar lote"
                      >
                        <XCircle className="h-4 w-4" />
                      </button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {/* Scanner Overlay */}
      {isScanning && (
        <div className="fixed inset-0 z-[60] flex items-center justify-center bg-black/90 p-4 backdrop-blur-md">
          <div className="relative w-full max-w-md overflow-hidden rounded-3xl bg-white shadow-2xl">
            <div className="p-5 border-b flex justify-between items-center bg-slate-50">
              <div>
                <h3 className="font-bold text-slate-900">Escáner de Bodega</h3>
                <p className="text-xs text-slate-500">Escanee el código del producto</p>
              </div>
              <button onClick={() => setIsScanning(false)} className="rounded-full bg-white p-2 shadow-sm text-slate-400 hover:text-slate-600">
                <XCircle className="h-6 w-6" />
              </button>
            </div>
            <div className="aspect-square relative">
              <Scanner
                onScan={handleScan}
                onError={(err) => toast.error('Error al iniciar cámara')}
              />
              <div className="absolute inset-0 border-[40px] border-black/20 pointer-events-none">
                <div className="w-full h-full border-2 border-emerald-500/50 rounded-lg animate-pulse" />
              </div>
            </div>
            <div className="p-6 text-center bg-slate-50">
              <p className="text-sm text-slate-600 font-medium">Recepción rápida de mercancía</p>
            </div>
          </div>
        </div>
      )}

      {/* Add/Edit Item Modal */}
      {isModalOpen && (
        <div className="fixed inset-0 z-[60] flex items-center justify-center bg-slate-900/50 p-4 backdrop-blur-sm">
          <div className="w-full max-w-lg rounded-2xl bg-white p-6 shadow-2xl">
            <h3 className="mb-6 text-xl font-bold text-slate-900">
              {editingItem ? 'Editar Lote' : 'Registrar Nuevo Lote'}
            </h3>
            <div className="space-y-4">
              <div>
                <label className="mb-1 block text-sm font-medium text-slate-700">Producto</label>
                <select
                  className="w-full rounded-lg border-slate-200 text-sm"
                  value={newItem.productId || ''}
                  onChange={(e) => {
                    const p = products.find(prod => prod.id === e.target.value);
                    setNewItem({ 
                      ...newItem, 
                      productId: e.target.value, 
                      productName: p?.name,
                      expiryDate: addDays(new Date(), p?.shelfLifeDays || 0).toISOString()
                    });
                  }}
                >
                  <option value="">Seleccionar producto...</option>
                  {products.map(p => (
                    <option key={p.id} value={p.id}>{p.name}</option>
                  ))}
                </select>
                {products.length === 0 && (
                  <p className="mt-1 text-[10px] text-red-500 font-medium">
                    * No hay productos en el catálogo. Vaya a "Productos" para agregar uno primero.
                  </p>
                )}
              </div>
              <div className="grid grid-cols-2 gap-4">
                <div>
                  <label className="mb-1 block text-sm font-medium text-slate-700">Cantidad</label>
                  <input
                    type="number"
                    className="w-full rounded-lg border-slate-200 text-sm"
                    value={newItem.quantity || ''}
                    onChange={(e) => setNewItem({ ...newItem, quantity: Number(e.target.value) })}
                  />
                </div>
                <div>
                  <label className="mb-1 block text-sm font-medium text-slate-700">Ubicación</label>
                  <input
                    type="text"
                    placeholder="Ej: Pasillo A-1"
                    className="w-full rounded-lg border-slate-200 text-sm"
                    value={newItem.location || ''}
                    onChange={(e) => setNewItem({ ...newItem, location: e.target.value })}
                  />
                </div>
              </div>
              <div className="grid grid-cols-2 gap-4">
                <div>
                  <label className="mb-1 block text-sm font-medium text-slate-700">Fecha Ingreso</label>
                  <input
                    type="date"
                    className="w-full rounded-lg border-slate-200 text-sm"
                    value={newItem.entryDate ? format(new Date(newItem.entryDate), 'yyyy-MM-dd') : ''}
                    onChange={(e) => setNewItem({ ...newItem, entryDate: new Date(e.target.value).toISOString() })}
                  />
                </div>
                <div>
                  <label className="mb-1 block text-sm font-medium text-slate-700">Fecha Vencimiento</label>
                  <input
                    type="date"
                    className="w-full rounded-lg border-slate-200 text-sm"
                    value={newItem.expiryDate ? format(new Date(newItem.expiryDate), 'yyyy-MM-dd') : ''}
                    onChange={(e) => setNewItem({ ...newItem, expiryDate: new Date(e.target.value).toISOString() })}
                  />
                </div>
              </div>
            </div>
            <div className="mt-8 flex justify-end gap-3">
              <button
                onClick={() => {
                  setIsModalOpen(false);
                  setEditingItem(null);
                  setNewItem({ quantity: 0, location: '', status: 'fresh' });
                }}
                className="rounded-lg px-4 py-2 text-sm font-medium text-slate-600 hover:bg-slate-100"
              >
                Cancelar
              </button>
              <button
                onClick={handleAddItem}
                className="rounded-lg bg-emerald-600 px-4 py-2 text-sm font-medium text-white hover:bg-emerald-700 shadow-lg shadow-emerald-100 active:scale-95 transition-all"
              >
                {editingItem ? 'Actualizar Lote' : 'Guardar Lote'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
