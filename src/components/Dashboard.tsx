import { useState, useEffect } from 'react';
import { collection, onSnapshot } from 'firebase/firestore';
import { db } from '../firebase';
import { InventoryItem, Product, Sale, UserProfile } from '../types';
import { handleFirestoreError, OperationType } from '../lib/firestore-errors';
import { 
  TrendingUp, 
  AlertTriangle, 
  Package, 
  DollarSign,
  ArrowUpRight,
  ArrowDownRight,
  Clock,
  HelpCircle
} from 'lucide-react';
import { 
  BarChart, 
  Bar, 
  XAxis, 
  YAxis, 
  CartesianGrid, 
  Tooltip, 
  ResponsiveContainer,
  PieChart,
  Pie,
  Cell
} from 'recharts';

interface DashboardProps {
  user: UserProfile;
}

export function Dashboard({ user }: DashboardProps) {
  const [items, setItems] = useState<InventoryItem[]>([]);
  const [products, setProducts] = useState<Product[]>([]);
  const [sales, setSales] = useState<Sale[]>([]);

  useEffect(() => {
    const unsubItems = onSnapshot(collection(db, 'inventory'), (snapshot) => {
      setItems(snapshot.docs.map(doc => ({ id: doc.id, ...doc.data() } as InventoryItem)));
    }, (error) => {
      handleFirestoreError(error, OperationType.GET, 'inventory');
    });
    const unsubProducts = onSnapshot(collection(db, 'products'), (snapshot) => {
      setProducts(snapshot.docs.map(doc => ({ id: doc.id, ...doc.data() } as Product)));
    }, (error) => {
      handleFirestoreError(error, OperationType.GET, 'products');
    });
    const unsubSales = onSnapshot(collection(db, 'sales'), (snapshot) => {
      setSales(snapshot.docs.map(doc => ({ id: doc.id, ...doc.data() } as Sale)));
    }, (error) => {
      handleFirestoreError(error, OperationType.GET, 'sales');
    });

    return () => {
      unsubItems();
      unsubProducts();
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

  const stats = {
    totalStock: items.reduce((acc, item) => acc + item.quantity, 0),
    nearExpiry: items.filter(item => item.status === 'near_expiry').length,
    expired: items.filter(item => item.status === 'expired').length,
    lowStock: products.filter(p => {
      const stock = items.filter(i => i.productId === p.id && i.status !== 'expired').reduce((a, b) => a + b.quantity, 0);
      return stock < p.minStock;
    }).length,
    totalSales: sales.reduce((acc, sale) => acc + sale.total, 0)
  };

  const stockByProduct = products.map(p => ({
    name: p.name,
    stock: items.filter(i => i.productId === p.id && i.status !== 'expired').reduce((a, b) => a + b.quantity, 0)
  })).slice(0, 5);

  const statusData = [
    { name: 'Fresco', value: items.filter(i => i.status === 'fresh').length, color: '#10b981' },
    { name: 'Próximo', value: items.filter(i => i.status === 'near_expiry').length, color: '#f59e0b' },
    { name: 'Vencido', value: items.filter(i => i.status === 'expired').length, color: '#ef4444' },
  ];

  return (
    <div className="space-y-8">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">Panel de Control Gerencial</h1>
          <p className="text-sm text-slate-500">Monitoreo en tiempo real de la Frutería Central</p>
        </div>
        <div className="flex items-center gap-2 rounded-lg bg-white px-3 py-1.5 text-xs font-medium text-slate-500 border border-slate-100 shadow-sm">
          <Clock className="h-3.5 w-3.5" />
          Actualizado: Hoy, {new Date().toLocaleTimeString()}
        </div>
      </div>

      {/* KPI Cards */}
      <div className="grid grid-cols-1 gap-6 sm:grid-cols-2 lg:grid-cols-4">
        <div className="rounded-2xl bg-white p-6 shadow-sm border border-slate-100">
          <div className="flex items-center justify-between mb-4">
            <div className="rounded-xl bg-emerald-50 p-2.5 text-emerald-600">
              <DollarSign className="h-6 w-6" />
            </div>
            <span className="flex items-center gap-1 text-xs font-bold text-emerald-600 bg-emerald-50 px-2 py-1 rounded-lg">
              <ArrowUpRight className="h-3 w-3" /> 12%
            </span>
          </div>
          <p className="text-sm font-medium text-slate-500">Ventas Totales</p>
          <h3 className="text-2xl font-black text-slate-900 mt-1">{formatCOP(stats.totalSales)}</h3>
        </div>

        <div className="rounded-2xl bg-white p-6 shadow-sm border border-slate-100">
          <div className="flex items-center justify-between mb-4">
            <div className="rounded-xl bg-blue-50 p-2.5 text-blue-600">
              <Package className="h-6 w-6" />
            </div>
            <span className="flex items-center gap-1 text-xs font-bold text-slate-400 bg-slate-50 px-2 py-1 rounded-lg">
              Estable
            </span>
          </div>
          <p className="text-sm font-medium text-slate-500">Stock en Bodega</p>
          <h3 className="text-2xl font-black text-slate-900 mt-1">{stats.totalStock.toLocaleString()} <span className="text-sm font-normal text-slate-400">un/kg</span></h3>
        </div>

        <div className="rounded-2xl bg-white p-6 shadow-sm border border-slate-100">
          <div className="flex items-center justify-between mb-4">
            <div className="rounded-xl bg-amber-50 p-2.5 text-amber-600">
              <AlertTriangle className="h-6 w-6" />
            </div>
            <span className="flex items-center gap-1 text-xs font-bold text-red-600 bg-red-50 px-2 py-1 rounded-lg">
              Crítico
            </span>
          </div>
          <p className="text-sm font-medium text-slate-500">Stock Bajo</p>
          <h3 className="text-2xl font-black text-slate-900 mt-1">{stats.lowStock} <span className="text-sm font-normal text-slate-400">SKUs</span></h3>
        </div>

        <div className="rounded-2xl bg-white p-6 shadow-sm border border-slate-100">
          <div className="flex items-center justify-between mb-4">
            <div className="rounded-xl bg-red-50 p-2.5 text-red-600">
              <TrendingUp className="h-6 w-6" />
            </div>
            <span className="flex items-center gap-1 text-xs font-bold text-red-600 bg-red-50 px-2 py-1 rounded-lg">
              <ArrowDownRight className="h-3 w-3" /> 5%
            </span>
          </div>
          <p className="text-sm font-medium text-slate-500">Mermas (Vencidos)</p>
          <h3 className="text-2xl font-black text-slate-900 mt-1">{stats.expired} <span className="text-sm font-normal text-slate-400">Lotes</span></h3>
        </div>
      </div>

      {/* Charts Section */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        <div className="rounded-2xl bg-white p-6 shadow-sm border border-slate-100">
          <div className="mb-6 flex items-center justify-between">
            <h3 className="font-bold text-slate-900">Niveles de Stock por Producto</h3>
            <button className="text-slate-400 hover:text-slate-600">
              <HelpCircle className="h-4 w-4" />
            </button>
          </div>
          <div className="h-80">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={stockByProduct}>
                <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#f1f5f9" />
                <XAxis dataKey="name" axisLine={false} tickLine={false} tick={{ fill: '#64748b', fontSize: 12 }} />
                <YAxis axisLine={false} tickLine={false} tick={{ fill: '#64748b', fontSize: 12 }} />
                <Tooltip 
                  cursor={{ fill: '#f8fafc' }}
                  contentStyle={{ borderRadius: '12px', border: 'none', boxShadow: '0 10px 15px -3px rgb(0 0 0 / 0.1)' }}
                />
                <Bar dataKey="stock" fill="#10b981" radius={[4, 4, 0, 0]} barSize={40} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>

        <div className="rounded-2xl bg-white p-6 shadow-sm border border-slate-100">
          <div className="mb-6 flex items-center justify-between">
            <h3 className="font-bold text-slate-900">Estado de Frescura</h3>
            <div className="flex gap-2">
              {statusData.map((d) => (
                <div key={d.name} className="flex items-center gap-1 text-[10px] font-bold text-slate-400 uppercase">
                  <span className="h-2 w-2 rounded-full" style={{ backgroundColor: d.color }} />
                  {d.name}
                </div>
              ))}
            </div>
          </div>
          <div className="h-80">
            <ResponsiveContainer width="100%" height="100%">
              <PieChart>
                <Pie
                  data={statusData}
                  cx="50%"
                  cy="50%"
                  innerRadius={60}
                  outerRadius={100}
                  paddingAngle={5}
                  dataKey="value"
                >
                  {statusData.map((entry, index) => (
                    <Cell key={`cell-${index}`} fill={entry.color} />
                  ))}
                </Pie>
                <Tooltip 
                  contentStyle={{ borderRadius: '12px', border: 'none', boxShadow: '0 10px 15px -3px rgb(0 0 0 / 0.1)' }}
                />
              </PieChart>
            </ResponsiveContainer>
          </div>
        </div>
      </div>

      {/* Manager Training Hint */}
      <div className="rounded-2xl bg-slate-900 p-6 text-white flex flex-col sm:flex-row items-center gap-6">
        <div className="rounded-xl bg-white/10 p-4">
          <TrendingUp className="h-8 w-8 text-emerald-400" />
        </div>
        <div className="flex-1 text-center sm:text-left">
          <h4 className="text-lg font-bold">Análisis de Datos para Gerentes</h4>
          <p className="text-slate-400 text-sm mt-1">
            Utilice el dashboard para identificar patrones de merma. Si un producto aparece frecuentemente como "Vencido", considere reducir el volumen de pedidos automáticos.
          </p>
        </div>
        <button className="rounded-xl bg-emerald-500 px-6 py-2.5 text-sm font-bold hover:bg-emerald-600 transition-colors whitespace-nowrap">
          Ver Reporte Detallado
        </button>
      </div>
    </div>
  );
}
