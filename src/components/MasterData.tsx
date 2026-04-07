import { useState } from 'react';
import { Products } from './Products';
import { Suppliers } from './Suppliers';
import { UserProfile } from '../types';
import { Package, Truck } from 'lucide-react';

interface MasterDataProps {
  user: UserProfile;
}

export function MasterData({ user }: MasterDataProps) {
  const [activeTab, setActiveTab] = useState<'products' | 'suppliers'>('products');

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">Datos Maestros</h1>
          <p className="text-sm text-slate-500">Gestión de productos y proveedores de la frutería</p>
        </div>
        
        <div className="flex rounded-xl bg-slate-100 p-1 shadow-inner">
          <button
            onClick={() => setActiveTab('products')}
            className={`flex items-center gap-2 rounded-lg px-4 py-2 text-sm font-bold transition-all ${
              activeTab === 'products' ? 'bg-white text-emerald-600 shadow-sm' : 'text-slate-500 hover:text-slate-700'
            }`}
          >
            <Package className="h-4 w-4" />
            Productos
          </button>
          <button
            onClick={() => setActiveTab('suppliers')}
            className={`flex items-center gap-2 rounded-lg px-4 py-2 text-sm font-bold transition-all ${
              activeTab === 'suppliers' ? 'bg-white text-emerald-600 shadow-sm' : 'text-slate-500 hover:text-slate-700'
            }`}
          >
            <Truck className="h-4 w-4" />
            Proveedores
          </button>
        </div>
      </div>

      <div className="mt-6">
        {activeTab === 'products' ? (
          <Products user={user} />
        ) : (
          <Suppliers user={user} />
        )}
      </div>
    </div>
  );
}
