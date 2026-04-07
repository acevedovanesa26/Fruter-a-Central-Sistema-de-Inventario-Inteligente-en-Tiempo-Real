import { useState, useEffect } from 'react';
import { collection, onSnapshot, addDoc, updateDoc, doc, deleteDoc } from 'firebase/firestore';
import { db } from '../firebase';
import { Product, UserProfile, Supplier } from '../types';
import { handleFirestoreError, OperationType } from '../lib/firestore-errors';
import { Plus, Search, Edit2, Trash2, Tag, DollarSign, Info, Truck } from 'lucide-react';
import { toast } from 'react-hot-toast';

interface ProductsProps {
  user: UserProfile;
}

export function Products({ user }: ProductsProps) {
  const [products, setProducts] = useState<Product[]>([]);
  const [suppliers, setSuppliers] = useState<Supplier[]>([]);
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [editingProduct, setEditingProduct] = useState<Product | null>(null);
  const [searchTerm, setSearchTerm] = useState('');
  const [formData, setFormData] = useState<Partial<Product>>({
    name: '',
    category: '',
    unit: 'kg',
    minStock: 10,
    shelfLifeDays: 7,
    priceCOP: 0,
    costCOP: 0,
    supplierId: '',
    supplierName: ''
  });

  useEffect(() => {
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
    return () => {
      unsubProducts();
      unsubSuppliers();
    };
  }, []);

  const formatCOP = (amount: number) => {
    return new Intl.NumberFormat('es-CO', {
      style: 'currency',
      currency: 'COP',
      minimumFractionDigits: 0
    }).format(amount);
  };

  const handleSubmit = async () => {
    if (!formData.name || !formData.category || formData.priceCOP === undefined) {
      toast.error('Nombre, categoría y precio son obligatorios');
      return;
    }

    try {
      if (editingProduct) {
        await updateDoc(doc(db, 'products', editingProduct.id!), formData);
        toast.success('Producto actualizado');
      } else {
        await addDoc(collection(db, 'products'), formData);
        toast.success('Producto creado exitosamente');
      }
      setIsModalOpen(false);
      setEditingProduct(null);
      setFormData({ name: '', category: '', unit: 'kg', minStock: 10, shelfLifeDays: 7, priceCOP: 0, costCOP: 0, supplierId: '', supplierName: '' });
    } catch (error) {
      handleFirestoreError(error, OperationType.WRITE, 'products');
    }
  };

  const handleDelete = async (id: string) => {
    // Using a simpler check since window.confirm can be problematic in some iframes
    try {
      await deleteDoc(doc(db, 'products', id));
      toast.success('Producto eliminado');
    } catch (error) {
      handleFirestoreError(error, OperationType.DELETE, `products/${id}`);
    }
  };

  const filteredProducts = products.filter(p => 
    p.name.toLowerCase().includes(searchTerm.toLowerCase()) ||
    p.category.toLowerCase().includes(searchTerm.toLowerCase())
  );

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">Catálogo Maestro</h1>
          <p className="text-sm text-slate-500">Gestión de precios y parámetros de stock</p>
        </div>
        <button
          onClick={() => {
            setEditingProduct(null);
            setFormData({ name: '', category: '', unit: 'kg', minStock: 10, shelfLifeDays: 7, priceCOP: 0, costCOP: 0 });
            setIsModalOpen(true);
          }}
          className="flex items-center gap-2 rounded-lg bg-emerald-600 px-4 py-2.5 text-sm font-medium text-white hover:bg-emerald-700 transition-all active:scale-95 shadow-sm"
        >
          <Plus className="h-4 w-4" />
          Nuevo Producto
        </button>
      </div>

      <div className="relative">
        <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
        <input
          type="text"
          placeholder="Buscar por nombre, categoría o SKU..."
          className="w-full rounded-xl border-slate-200 pl-10 shadow-sm focus:border-emerald-500 focus:ring-emerald-500 py-3"
          value={searchTerm}
          onChange={(e) => setSearchTerm(e.target.value)}
        />
      </div>

      {filteredProducts.length === 0 ? (
        <div className="flex flex-col items-center justify-center rounded-3xl border-2 border-dashed border-slate-200 bg-white p-12 text-center">
          <div className="mb-4 rounded-full bg-slate-50 p-4 text-slate-400">
            <Tag className="h-12 w-12" />
          </div>
          <h3 className="text-lg font-bold text-slate-900">No hay productos</h3>
          <p className="max-w-xs text-sm text-slate-500">
            Comience agregando productos al catálogo para poder gestionar el inventario y las ventas.
          </p>
          <button
            onClick={() => setIsModalOpen(true)}
            className="mt-6 rounded-xl bg-emerald-600 px-6 py-2 text-sm font-bold text-white hover:bg-emerald-700"
          >
            Agregar Primer Producto
          </button>
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-6 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
          {filteredProducts.map((product) => (
            <div key={product.id} className="group relative flex flex-col overflow-hidden rounded-2xl bg-white shadow-sm border border-slate-100 transition-all hover:shadow-lg hover:-translate-y-1">
              <div className="p-6">
                <div className="mb-4 flex items-start justify-between">
                  <div className="rounded-xl bg-emerald-50 p-3 text-emerald-600">
                    <Tag className="h-6 w-6" />
                  </div>
                  <div className="flex gap-1 opacity-0 transition-opacity group-hover:opacity-100">
                    <button
                      onClick={() => {
                        setEditingProduct(product);
                        setFormData(product);
                        setIsModalOpen(true);
                      }}
                      className="rounded-lg bg-slate-50 p-2 text-slate-400 hover:text-emerald-600"
                    >
                      <Edit2 className="h-4 w-4" />
                    </button>
                    <button
                      onClick={() => handleDelete(product.id!)}
                      className="rounded-lg bg-slate-50 p-2 text-slate-400 hover:text-red-600"
                    >
                      <Trash2 className="h-4 w-4" />
                    </button>
                  </div>
                </div>
                <h3 className="text-lg font-bold text-slate-900 leading-tight mb-1">{product.name}</h3>
                <div className="flex flex-wrap gap-1 mb-2">
                  <span className="inline-block rounded-full bg-slate-100 px-2.5 py-0.5 text-[10px] font-bold uppercase tracking-wider text-slate-500">
                    {product.category}
                  </span>
                  {product.supplierName && (
                    <span className="inline-flex items-center gap-1 rounded-full bg-emerald-50 px-2.5 py-0.5 text-[10px] font-bold uppercase tracking-wider text-emerald-600 border border-emerald-100">
                      <Truck className="h-2.5 w-2.5" /> {product.supplierName}
                    </span>
                  )}
                </div>
                
                <div className="mt-6 flex items-center justify-between border-t border-slate-50 pt-4">
                  <div>
                    <p className="text-[10px] text-slate-400 uppercase font-bold tracking-widest">Precio Venta</p>
                    <p className="text-lg font-black text-emerald-600">{formatCOP(product.priceCOP || 0)}</p>
                  </div>
                  <div className="text-right">
                    <p className="text-[10px] text-slate-400 uppercase font-bold tracking-widest">Unidad</p>
                    <p className="text-sm font-medium text-slate-700 capitalize">{product.unit}</p>
                  </div>
                </div>
              </div>
              
              <div className="bg-slate-50 px-6 py-3 flex items-center justify-between text-[11px] font-medium text-slate-500">
                <div className="flex items-center gap-1">
                  <Layers className="h-3 w-3" />
                  Min: {product.minStock}
                </div>
                <div className="flex items-center gap-1">
                  <Info className="h-3 w-3" />
                  Vida: {product.shelfLifeDays}d
                </div>
              </div>
            </div>
          ))}
        </div>
      )}

      {isModalOpen && (
        <div className="fixed inset-0 z-[60] flex items-center justify-center bg-slate-900/50 p-4 backdrop-blur-sm">
          <div className="w-full max-w-lg rounded-3xl bg-white p-8 shadow-2xl">
            <h3 className="mb-6 text-2xl font-bold text-slate-900">
              {editingProduct ? 'Editar Producto' : 'Nuevo Producto'}
            </h3>
            <div className="space-y-5">
              <div className="grid grid-cols-2 gap-4">
                <div className="col-span-2">
                  <label className="mb-1.5 block text-sm font-semibold text-slate-700">Proveedor</label>
                  <select
                    className="w-full rounded-xl border-slate-200 text-sm focus:ring-emerald-500 focus:border-emerald-500"
                    value={formData.supplierId || ''}
                    onChange={(e) => {
                      const s = suppliers.find(sup => sup.id === e.target.value);
                      setFormData({ ...formData, supplierId: e.target.value, supplierName: s?.name || '' });
                    }}
                  >
                    <option value="">Seleccionar proveedor...</option>
                    {suppliers.map(s => (
                      <option key={s.id} value={s.id}>{s.name}</option>
                    ))}
                  </select>
                </div>
                <div className="col-span-2">
                  <label className="mb-1.5 block text-sm font-semibold text-slate-700">Nombre del Producto</label>
                  <input
                    type="text"
                    placeholder="Ej: Manzana Roja Importada"
                    className="w-full rounded-xl border-slate-200 text-sm focus:ring-emerald-500 focus:border-emerald-500"
                    value={formData.name}
                    onChange={(e) => setFormData({ ...formData, name: e.target.value })}
                  />
                </div>
                <div>
                  <label className="mb-1.5 block text-sm font-semibold text-slate-700">Categoría</label>
                  <input
                    type="text"
                    placeholder="Ej: Frutas"
                    className="w-full rounded-xl border-slate-200 text-sm focus:ring-emerald-500 focus:border-emerald-500"
                    value={formData.category}
                    onChange={(e) => setFormData({ ...formData, category: e.target.value })}
                  />
                </div>
                <div>
                  <label className="mb-1.5 block text-sm font-semibold text-slate-700">Unidad de Medida</label>
                  <select
                    className="w-full rounded-xl border-slate-200 text-sm focus:ring-emerald-500 focus:border-emerald-500"
                    value={formData.unit}
                    onChange={(e) => setFormData({ ...formData, unit: e.target.value as any })}
                  >
                    <option value="kg">Kilogramos (kg)</option>
                    <option value="unit">Unidades (und)</option>
                    <option value="box">Cajas (box)</option>
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-4">
                <div>
                  <label className="mb-1.5 block text-sm font-semibold text-slate-700">Costo Adquisición (COP)</label>
                  <div className="relative">
                    <DollarSign className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                    <input
                      type="number"
                      className="w-full rounded-xl border-slate-200 pl-9 text-sm focus:ring-emerald-500 focus:border-emerald-500"
                      value={formData.costCOP}
                      onChange={(e) => setFormData({ ...formData, costCOP: Number(e.target.value) })}
                    />
                  </div>
                </div>
                <div>
                  <label className="mb-1.5 block text-sm font-semibold text-slate-700">Precio Venta (COP)</label>
                  <div className="relative">
                    <DollarSign className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-emerald-400" />
                    <input
                      type="number"
                      className="w-full rounded-xl border-slate-200 pl-9 text-sm focus:ring-emerald-500 focus:border-emerald-500"
                      value={formData.priceCOP}
                      onChange={(e) => setFormData({ ...formData, priceCOP: Number(e.target.value) })}
                    />
                  </div>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-4">
                <div>
                  <label className="mb-1.5 block text-sm font-semibold text-slate-700">Stock Mínimo</label>
                  <input
                    type="number"
                    className="w-full rounded-xl border-slate-200 text-sm focus:ring-emerald-500 focus:border-emerald-500"
                    value={formData.minStock}
                    onChange={(e) => setFormData({ ...formData, minStock: Number(e.target.value) })}
                  />
                </div>
                <div>
                  <label className="mb-1.5 block text-sm font-semibold text-slate-700">Vida Útil (Días)</label>
                  <input
                    type="number"
                    className="w-full rounded-xl border-slate-200 text-sm focus:ring-emerald-500 focus:border-emerald-500"
                    value={formData.shelfLifeDays}
                    onChange={(e) => setFormData({ ...formData, shelfLifeDays: Number(e.target.value) })}
                  />
                </div>
              </div>
            </div>
            
            <div className="mt-10 flex justify-end gap-3">
              <button
                onClick={() => setIsModalOpen(false)}
                className="rounded-xl px-6 py-2.5 text-sm font-bold text-slate-500 hover:bg-slate-50 transition-colors"
              >
                Cancelar
              </button>
              <button
                onClick={handleSubmit}
                className="rounded-xl bg-emerald-600 px-8 py-2.5 text-sm font-bold text-white hover:bg-emerald-700 transition-all shadow-lg shadow-emerald-200 active:scale-95"
              >
                {editingProduct ? 'Guardar Cambios' : 'Crear Producto'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

function Layers(props: any) {
  return (
    <svg
      {...props}
      xmlns="http://www.w3.org/2000/svg"
      width="24"
      height="24"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      <path d="m12.83 2.18a2 2 0 0 0-1.66 0L2.6 6.08a1 1 0 0 0 0 1.83l8.58 3.91a2 2 0 0 0 1.66 0l8.58-3.9a1 1 0 0 0 0-1.83Z" />
      <path d="m22 17.65-9.17 4.16a2 2 0 0 1-1.66 0L2 17.65" />
      <path d="m22 12.65-9.17 4.16a2 2 0 0 1-1.66 0L2 12.65" />
    </svg>
  );
}
