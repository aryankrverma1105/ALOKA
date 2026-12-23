import React, { useState, useEffect } from 'react';
import { useParams, Link } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { ArrowLeft, Check, ShoppingBag } from 'lucide-react';
import { apiRequest, formatINR } from '../../lib/api';
import { useCart } from '../../context/CartContext';
import { inferLightingPresetFromCategory } from '@aloka/shared';
import { LightDimmer } from '../../components/LightDimmer';
import { Badge, Button } from '../../components/ui/Primitives';

interface ProductDetail {
  id: string;
  title: string;
  slug: string;
  subtitle?: string | null;
  description?: string | null;
  editorialNote?: string | null;
  designer?: string | null;
  material?: string | null;
  dimensions?: string | null;
  weightGrams?: number | null;
  wattage?: string | number | null;
  lumens?: number | null;
  cctKelvin?: number | null;
  cri?: number | null;
  bulbType?: string | null;
  ipRating?: string | null;
  leadTimeDays: number;
  warrantyYears: number;
  category?: { name: string; slug: string } | null;
  images: Array<{ id: string; url: string; altText?: string | null }>;
  dimmer?: {
    enabled: boolean;
    dayImageUrl?: string | null;
    nightImageUrl?: string | null;
    dayAltText?: string | null;
    nightAltText?: string | null;
    dayFocalPoint?: { x: number; y: number } | null;
    nightFocalPoint?: { x: number; y: number } | null;
    minVal: number;
    maxVal: number;
    initialVal: number;
    step: number;
  } | null;
  variants: Array<{
    id: string;
    sku: string;
    title: string;
    finish?: string | null;
    colorHex?: string | null;
    pricePaise: number;
    compareAtPricePaise?: number | null;
    availableForSale: boolean;
    shopifyInventoryQty: number;
    shopifyMapping?: { shopifyVariantId: string } | null;
  }>;
}

export function ProductDetailPage() {
  const { slug } = useParams();
  const { addItem } = useCart();
  const [selectedVariantId, setSelectedVariantId] = useState<string | null>(null);
  const [activeView, setActiveView] = useState<'dimmer' | 'gallery'>('dimmer');

  const { data: res, isLoading } = useQuery({
    queryKey: ['product', slug],
    queryFn: () => apiRequest<{ data: ProductDetail }>(`/products/${slug}`),
    enabled: Boolean(slug),
  });

  const product = res?.data;
  const hasExplicitDimmerPair = Boolean(product?.dimmer?.enabled && product?.dimmer?.dayImageUrl && product?.dimmer?.nightImageUrl);
  // Automatically enable LightDimmer on every product: Mode B if day+night pair exists, otherwise Mode A simulated lighting using the matching category preset!
  const hasDimmer = Boolean(product && (product.dimmer?.enabled !== false));

  useEffect(() => {
    if (product?.variants?.length && !selectedVariantId) {
      setSelectedVariantId(product.variants[0].id);
    }
  }, [product, selectedVariantId]);

  if (isLoading) {
    return (
      <div className="mx-auto max-w-[1440px] px-6 py-16 md:px-10">
        <div className="h-[520px] animate-pulse bg-paper-2" />
      </div>
    );
  }

  if (!product) {
    return (
      <div className="mx-auto max-w-[1440px] px-6 py-24 text-center">
        <h1 className="font-serif text-4xl">Luminaire not found</h1>
        <Link to="/shop"><Button className="mt-6">Return to Catalog</Button></Link>
      </div>
    );
  }

  const selectedVariant = product.variants.find((v) => v.id === selectedVariantId) || product.variants[0];
  const primaryImage = product.images[0]?.url || '/images/hero-aloka.jpg';

  const specs = [
    ['Designer', product.designer],
    ['Materials', product.material],
    ['Dimensions', product.dimensions],
    ['Weight', product.weightGrams ? `${(product.weightGrams / 1000).toFixed(2)} kg` : null],
    ['Power / Wattage', product.wattage ? `${product.wattage} W` : null],
    ['Luminous Output', product.lumens ? `${product.lumens} lm` : null],
    ['Color Temperature', product.cctKelvin ? `${product.cctKelvin} K` : null],
    ['Color Rendering (CRI)', product.cri ? `CRI ${product.cri}+` : null],
    ['Light Source', product.bulbType],
    ['Ingress Protection', product.ipRating],
    ['Lead Time', `${product.leadTimeDays} days`],
    ['Warranty', `${product.warrantyYears} years`],
  ].filter(([, v]) => Boolean(v));

  return (
    <div className="mx-auto max-w-[1440px] px-6 py-10 md:px-10 md:py-14">
      <Link to="/shop" className="mb-8 inline-flex items-center gap-2 text-xs uppercase tracking-[0.14em] text-ink-3 hover:text-ink">
        <ArrowLeft className="h-3.5 w-3.5" /> Back to Lighting
      </Link>

      <div className="grid gap-12 lg:grid-cols-12">
        {/* Visual / LightDimmer Stage (Auto-enabled on every product: Mode B crossfade or Mode A simulated glow) */}
        <div className="lg:col-span-7">
          {hasDimmer && activeView === 'dimmer' ? (
            <LightDimmer
              dayImage={hasExplicitDimmerPair ? product.dimmer!.dayImageUrl! : primaryImage}
              nightImage={hasExplicitDimmerPair ? product.dimmer!.nightImageUrl! : null}
              dayAlt={product.dimmer?.dayAltText || product.title}
              nightAlt={product.dimmer?.nightAltText || product.title}
              dayFocalPoint={product.dimmer?.dayFocalPoint || { x: 50, y: 50 }}
              nightFocalPoint={product.dimmer?.nightFocalPoint || { x: 50, y: 50 }}
              lighting={{
                preset: inferLightingPresetFromCategory(product.category?.slug || product.category?.name || product.title),
                intensity: 78,
                glowRadius: 58,
                glowWarmth: 70,
              }}
              min={product.dimmer?.minVal ?? 100}
              max={product.dimmer?.maxVal ?? 2000}
              initial={product.dimmer?.initialVal ?? 100}
              step={product.dimmer?.step ?? 1}
            />
          ) : (
            <div className="aspect-[4/3] overflow-hidden bg-paper-2">
              <img src={primaryImage} alt={product.title} className="h-full w-full object-cover" />
            </div>
          )}

          {hasDimmer && (
            <div className="mt-4 flex gap-3">
              <button
                type="button"
                onClick={() => setActiveView('dimmer')}
                className={`border px-4 py-2 text-[11px] uppercase tracking-[0.14em] ${
                  activeView === 'dimmer' ? 'border-ink bg-ink text-paper' : 'border-stone text-ink-2'
                }`}
              >
                Interactive Dimmer
              </button>
              <button
                type="button"
                onClick={() => setActiveView('gallery')}
                className={`border px-4 py-2 text-[11px] uppercase tracking-[0.14em] ${
                  activeView === 'gallery' ? 'border-ink bg-ink text-paper' : 'border-stone text-ink-2'
                }`}
              >
                Studio Photo
              </button>
            </div>
          )}

          {product.editorialNote && (
            <blockquote className="mt-10 border-l-2 border-glow pl-5 font-serif text-xl italic leading-relaxed text-ink-2">
              "{product.editorialNote}"
            </blockquote>
          )}
        </div>

        {/* Product Info & Variant Selector */}
        <div className="lg:col-span-5">
          <div className="flex items-center gap-3">
            {product.category && <Badge tone="neutral">{product.category.name}</Badge>}
            <Badge tone="glow">Made to Order & Small Batch</Badge>
          </div>

          <h1 className="mt-4 font-serif text-4xl text-ink md:text-5xl">{product.title}</h1>
          {product.subtitle && <p className="mt-2 text-base text-ink-2">{product.subtitle}</p>}

          {selectedVariant && (
            <div className="mt-6 flex items-baseline gap-3">
              <p className="font-serif text-3xl tabular-nums text-ink">{formatINR(selectedVariant.pricePaise)}</p>
              {selectedVariant.compareAtPricePaise && selectedVariant.compareAtPricePaise > selectedVariant.pricePaise && (
                <p className="text-sm tabular-nums text-ink-3 line-through">
                  {formatINR(selectedVariant.compareAtPricePaise)}
                </p>
              )}
              <span className="text-xs text-ink-3">Incl. GST</span>
            </div>
          )}

          {product.description && (
            <p className="mt-6 text-sm leading-relaxed text-ink-2">{product.description}</p>
          )}

          {/* Variants */}
          {product.variants.length > 0 && (
            <div className="mt-8">
              <p className="text-[11px] uppercase tracking-[0.15em] text-ink-3">
                Finish: <span className="text-ink">{selectedVariant?.title}</span>
              </p>
              <div className="mt-3 flex flex-wrap gap-2.5">
                {product.variants.map((v) => (
                  <button
                    key={v.id}
                    type="button"
                    onClick={() => setSelectedVariantId(v.id)}
                    className={`flex items-center gap-2.5 border px-3.5 py-2 text-xs transition ${
                      selectedVariant?.id === v.id ? 'border-ink bg-paper-2 text-ink' : 'border-stone text-ink-2 hover:border-ink'
                    }`}
                  >
                    <span
                      className="h-3.5 w-3.5 rounded-full border border-stone"
                      style={{ backgroundColor: v.colorHex || '#D9D1C5' }}
                    />
                    {v.title}
                  </button>
                ))}
              </div>
              <p className="mt-3 text-xs text-ink-3">
                SKU: {selectedVariant?.sku} · {selectedVariant?.shopifyInventoryQty > 0 ? `${selectedVariant.shopifyInventoryQty} ready to dispatch` : `Crafted in ${product.leadTimeDays} days`}
              </p>
            </div>
          )}

          <div className="mt-8 space-y-3">
            <Button
              size="lg"
              className="w-full"
              disabled={!selectedVariant}
              onClick={() =>
                selectedVariant &&
                addItem({
                  variantId: selectedVariant.id,
                  shopifyVariantId: selectedVariant.shopifyMapping?.shopifyVariantId ?? null,
                  productTitle: product.title,
                  variantTitle: selectedVariant.title,
                  sku: selectedVariant.sku,
                  pricePaise: selectedVariant.pricePaise,
                  imageUrl: primaryImage,
                })
              }
            >
              <ShoppingBag className="h-4 w-4" />
              Add to Bag
            </Button>
            <div className="flex flex-wrap gap-x-6 gap-y-2 pt-2 text-xs text-ink-2">
              <span className="flex items-center gap-1.5"><Check className="h-3.5 w-3.5 text-glow" /> BIS & IEC compliant drivers</span>
              <span className="flex items-center gap-1.5"><Check className="h-3.5 w-3.5 text-glow" /> {product.warrantyYears}-year atelier warranty</span>
            </div>
          </div>

          {/* Technical Specifications */}
          <div className="mt-12 border-t border-stone pt-8">
            <h2 className="font-serif text-2xl text-ink">Technical Specifications</h2>
            <dl className="mt-4 divide-y divide-stone/60">
              {specs.map(([label, val]) => (
                <div key={String(label)} className="grid grid-cols-5 gap-3 py-3 text-sm">
                  <dt className="col-span-2 text-ink-3">{label}</dt>
                  <dd className="col-span-3 text-ink">{val}</dd>
                </div>
              ))}
            </dl>
          </div>
        </div>
      </div>
    </div>
  );
}
