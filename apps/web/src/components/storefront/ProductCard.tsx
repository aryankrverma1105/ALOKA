import React from 'react';
import { Link } from 'react-router-dom';
import { formatINR } from '../../lib/api';

export interface ProductCardData {
  id: string;
  slug: string;
  title: string;
  subtitle?: string | null;
  category?: { name: string; slug: string } | null;
  images: Array<{ url: string; altText?: string | null }>;
  variants: Array<{ pricePaise: number; compareAtPricePaise?: number | null; colorHex?: string | null; finish?: string | null; shopifyInventoryQty?: number }>;
  dimmer?: { enabled: boolean } | null;
}

export function ProductCard({ product }: { product: ProductCardData }) {
  const image = product.images[0]?.url || '/media/prod-surya.jpg';
  const minPrice = product.variants.length ? Math.min(...product.variants.map((v) => v.pricePaise)) : 0;
  const compareAt = product.variants[0]?.compareAtPricePaise ?? null;
  const hasDiscount = Boolean(compareAt && compareAt > minPrice);
  const inStock = product.variants.some((v) => (v.shopifyInventoryQty ?? 1) > 0);

  return (
    <Link to={`/products/${product.slug}`} className="group block space-y-3">
      <div className="relative aspect-[4/5] overflow-hidden rounded-[2px] border border-[var(--stone)]/40 bg-[var(--paper-2)]">
        <img
          src={image}
          alt={product.images[0]?.altText || product.title}
          loading="lazy"
          className="aloka-media-zoom h-full w-full object-cover"
        />
        <span className="absolute left-3 top-3 rounded-full bg-[var(--night)]/75 px-2.5 py-1 text-[10px] uppercase tracking-[0.14em] text-[var(--paper)] backdrop-blur-sm">
          Interactive Dimmer
        </span>
        {!inStock && (
          <span className="absolute right-3 top-3 rounded-full bg-[var(--paper)]/90 px-2.5 py-1 text-[10px] uppercase tracking-[0.14em] text-[var(--ink-2)]">
            Sold Out
          </span>
        )}
      </div>

      <div className="space-y-1">
        <div className="flex items-start justify-between gap-2">
          <h3 className="font-display text-base leading-snug text-[var(--ink)] transition-colors group-hover:text-[var(--ink-2)] md:text-lg">
            {product.title}
          </h3>
          <div className="shrink-0 text-right">
            <p className="text-sm font-medium text-[var(--ink)]">{minPrice > 0 ? formatINR(minPrice) : 'Inquiry'}</p>
            {hasDiscount && <p className="text-[11px] text-[var(--ink-3)] line-through">{formatINR(compareAt!)}</p>}
          </div>
        </div>

        <div className="flex items-center gap-1.5 pt-0.5">
          {product.variants.slice(0, 5).map((v, idx) => (
            <span
              key={idx}
              title={v.finish || ''}
              className="h-3 w-3 rounded-full border border-[var(--ink)]/20"
              style={{ backgroundColor: v.colorHex || '#D9D1C5' }}
            />
          ))}
          {product.category && <span className="ml-1 text-xs text-[var(--ink-3)]">{product.category.name}</span>}
        </div>
      </div>
    </Link>
  );
}
