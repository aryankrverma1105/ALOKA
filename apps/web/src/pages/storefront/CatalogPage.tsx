import React, { useMemo, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { SlidersHorizontal } from 'lucide-react';
import { apiRequest } from '../../lib/api';
import { ProductCard, type ProductCardData } from '../../components/storefront/ProductCard';
import { PillButton } from '../../components/ui/PillButton';

interface Category {
  id: string;
  name: string;
  slug: string;
  description?: string | null;
}

const PREVIEW_CATALOG: ProductCardData[] = [
  { id: 'p1', slug: 'surya-dome-table-lamp', title: 'Surya Table Lamp', category: { name: 'Table Lamps', slug: 'table-lamps' }, images: [{ url: '/media/prod-surya.jpg' }], variants: [{ pricePaise: 1850000, colorHex: '#B66A4B', finish: 'Terracotta' }, { pricePaise: 1850000, colorHex: '#DDD4C6', finish: 'Oat' }] },
  { id: 'p2', slug: 'vayu-arc-pendant', title: 'Vayu Wall Sconce', category: { name: 'Wall Sconces', slug: 'wall-sconces' }, images: [{ url: '/media/prod-vayu.jpg' }], variants: [{ pricePaise: 1580000, colorHex: '#EAE3D7', finish: 'Alabaster' }, { pricePaise: 1720000, colorHex: '#6E5844', finish: 'Bronze' }] },
  { id: 'p3', slug: 'kiran-monolith-floor-lamp', title: 'Chandra Floor Lamp', category: { name: 'Floor Lamps', slug: 'floor-lamps' }, images: [{ url: '/media/prod-chandra.jpg' }], variants: [{ pricePaise: 3650000, colorHex: '#2C2723', finish: 'Bronze' }, { pricePaise: 3950000, colorHex: '#B6945A', finish: 'Brass' }] },
  { id: 'p4', slug: 'chandra-alabaster-sconce', title: 'Kaveri Pendant', category: { name: 'Pendant Lights', slug: 'pendant-lights' }, images: [{ url: '/media/prod-kaveri.jpg' }], variants: [{ pricePaise: 2450000, colorHex: '#E6DED2', finish: 'Cream' }, { pricePaise: 2650000, colorHex: '#6E5844', finish: 'Bronze' }] },
  { id: 'p5', slug: 'tara-flush-ceiling-light', title: 'Tara Table Lamp', category: { name: 'Table Lamps', slug: 'table-lamps' }, images: [{ url: '/media/prod-tara.jpg' }], variants: [{ pricePaise: 1680000, colorHex: '#F0ECE4', finish: 'Chalk' }] },
  { id: 'p6', slug: 'rekh-linear-bar', title: 'Deepa Portable Lamp', category: { name: 'Portable Lamps', slug: 'linear-architectural' }, images: [{ url: '/media/prod-deepa.jpg' }], variants: [{ pricePaise: 1290000, colorHex: '#9C8364', finish: 'Bronze' }] },
  { id: 'p7', slug: 'aarav-floor-lamp', title: 'Aarav Floor Lamp', category: { name: 'Floor Lamps', slug: 'floor-lamps' }, images: [{ url: '/media/prod-aarav.jpg' }], variants: [{ pricePaise: 4200000, colorHex: '#2C2723', finish: 'Espresso' }] },
  { id: 'p8', slug: 'nila-chandelier', title: 'Nila Chandelier', category: { name: 'Chandeliers', slug: 'ceiling-lights' }, images: [{ url: '/media/prod-nila.jpg' }], variants: [{ pricePaise: 6850000, colorHex: '#B6945A', finish: 'Brass' }] },
];

export function CatalogPage() {
  const [params, setParams] = useSearchParams();
  const activeCategory = params.get('category') || '';
  const activeCollection = params.get('collection') || '';
  const activeSearch = params.get('search') || '';
  const [sort, setSort] = useState('newest');
  const [material, setMaterial] = useState('');
  const [finish, setFinish] = useState('');

  const { data: categoriesRes } = useQuery({
    queryKey: ['categories'],
    queryFn: () => apiRequest<{ data: Category[] }>('/categories'),
    retry: false,
  });

  const queryString = useMemo(() => {
    const qs = new URLSearchParams();
    if (activeCategory) qs.set('category', activeCategory);
    if (activeCollection) qs.set('collection', activeCollection);
    if (activeSearch) qs.set('search', activeSearch);
    qs.set('limit', '48');
    return qs.toString();
  }, [activeCategory, activeCollection, activeSearch]);

  const { data: productsRes, isLoading, isError } = useQuery({
    queryKey: ['catalog', queryString],
    queryFn: () => apiRequest<{ data: ProductCardData[] }>(`/products?${queryString}`),
    retry: false,
  });

  const categories = categoriesRes?.data ?? [
    { id: 'c1', name: 'Table Lamps', slug: 'table-lamps' },
    { id: 'c2', name: 'Floor Lamps', slug: 'floor-lamps' },
    { id: 'c3', name: 'Pendant Lights', slug: 'pendant-lights' },
    { id: 'c4', name: 'Wall Sconces', slug: 'wall-sconces' },
    { id: 'c5', name: 'Chandeliers', slug: 'ceiling-lights' },
    { id: 'c6', name: 'Portable Lamps', slug: 'linear-architectural' },
  ];

  const baseProducts = productsRes?.data?.length ? productsRes.data : isError ? PREVIEW_CATALOG : [];
  const filtered = baseProducts
    .filter((p) => !activeCategory || p.category?.slug === activeCategory)
    .filter((p) => !activeSearch || p.title.toLowerCase().includes(activeSearch.toLowerCase()))
    .filter((p) => !finish || p.variants.some((v) => (v.finish || '').toLowerCase().includes(finish.toLowerCase())))
    .sort((a, b) => {
      const pa = a.variants[0]?.pricePaise ?? 0;
      const pb = b.variants[0]?.pricePaise ?? 0;
      if (sort === 'price_asc') return pa - pb;
      if (sort === 'price_desc') return pb - pa;
      return 0;
    });

  const updateFilter = (key: string, value: string) => {
    const next = new URLSearchParams(params);
    if (value) next.set(key, value);
    else next.delete(key);
    setParams(next);
  };

  return (
    <div className="aloka-container space-y-10 py-12 md:py-20">
      <header className="space-y-3 border-b border-[var(--stone)] pb-8">
        <p className="text-xs uppercase tracking-[0.2em] text-[var(--ink-2)]">
          {activeCategory ? 'Category' : 'Architectural Lighting Catalog'}
        </p>
        <h1 className="font-display text-4xl md:text-5xl">
          {activeCategory
            ? categories.find((c) => c.slug === activeCategory)?.name || 'Luminaires'
            : activeSearch
              ? `Search: “${activeSearch}”`
              : 'All Luminaires'}
        </h1>
        {isError && (
          <p className="text-xs text-amber-800">
            Showing curated studio preview while PostgreSQL is offline. Start Docker/PostgreSQL to load live database & Shopify records.
          </p>
        )}
      </header>

      {/* Pill Filter Toolbar (exact port from E:\Lighting Website Chatgpt) */}
      <section aria-label="Catalog Filters" className="flex flex-wrap items-center justify-between gap-4">
        <div className="flex flex-wrap items-center gap-2">
          <span className="mr-2 inline-flex items-center gap-1.5 text-xs uppercase tracking-[0.14em] text-[var(--ink-2)]">
            <SlidersHorizontal className="h-3.5 w-3.5" /> Filters
          </span>
          <select
            aria-label="Filter by category"
            value={activeCategory}
            onChange={(e) => updateFilter('category', e.target.value)}
            className="min-h-[40px] rounded-full border border-[var(--stone)] bg-white/80 px-3.5 text-xs"
          >
            <option value="">All Categories</option>
            {categories.map((c) => <option key={c.id} value={c.slug}>{c.name}</option>)}
          </select>
          <select
            aria-label="Filter by material"
            value={material}
            onChange={(e) => setMaterial(e.target.value)}
            className="min-h-[40px] rounded-full border border-[var(--stone)] bg-white/80 px-3.5 text-xs"
          >
            <option value="">All Materials</option>
            <option value="Brass">Solid Brass</option>
            <option value="Alabaster">Alabaster</option>
            <option value="Glass">Opal Glass</option>
          </select>
          <select
            aria-label="Filter by finish"
            value={finish}
            onChange={(e) => setFinish(e.target.value)}
            className="min-h-[40px] rounded-full border border-[var(--stone)] bg-white/80 px-3.5 text-xs"
          >
            <option value="">All Finishes</option>
            <option value="Brass">Brass</option>
            <option value="Bronze">Bronze</option>
            <option value="Alabaster">Alabaster</option>
            <option value="Terracotta">Terracotta</option>
          </select>
          {(activeCategory || activeSearch || material || finish) && (
            <button
              type="button"
              onClick={() => { setParams({}); setMaterial(''); setFinish(''); }}
              className="cursor-pointer px-2 text-xs text-[var(--ink-2)] underline hover:text-[var(--ink)]"
            >
              Reset
            </button>
          )}
        </div>

        <div className="flex items-center gap-3">
          <span className="text-xs text-[var(--ink-2)]">{filtered.length} luminaires</span>
          <select
            aria-label="Sort products"
            value={sort}
            onChange={(e) => setSort(e.target.value)}
            className="min-h-[40px] rounded-full border border-[var(--stone)] bg-white/80 px-4 text-xs font-medium"
          >
            <option value="newest">Newest</option>
            <option value="price_asc">Price: Low to High</option>
            <option value="price_desc">Price: High to Low</option>
          </select>
        </div>
      </section>

      {isLoading ? (
        <div className="grid grid-cols-2 gap-5 md:grid-cols-3 md:gap-7 lg:grid-cols-4">
          {[1, 2, 3, 4].map((i) => <div key={i} className="aspect-[4/5] animate-pulse bg-[var(--paper-2)]" />)}
        </div>
      ) : filtered.length === 0 ? (
        <div className="space-y-4 rounded-[2px] border border-[var(--stone)] bg-[var(--paper-2)]/50 py-20 text-center">
          <p className="font-display text-2xl">No luminaires match your selection.</p>
          <PillButton variant="secondary" onClick={() => { setParams({}); setMaterial(''); setFinish(''); }}>Clear All Filters</PillButton>
        </div>
      ) : (
        <div className="grid grid-cols-2 gap-5 md:grid-cols-3 md:gap-7 lg:grid-cols-4">
          {filtered.map((product) => <ProductCard key={product.id} product={product} />)}
        </div>
      )}
    </div>
  );
}
