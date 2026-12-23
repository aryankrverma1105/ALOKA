import React, { useState, type FormEvent } from 'react';
import { Link } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { Check } from 'lucide-react';
import { apiRequest } from '../../lib/api';
import { LightDimmer } from '../../components/LightDimmer';
import { ProductCard, type ProductCardData } from '../../components/storefront/ProductCard';
import { PillButton, PillLink } from '../../components/ui/PillButton';
import { EditorialReveal } from '../../components/ui/Motion';

const EDITORIAL_CATEGORIES = [
  { id: 'c1', name: 'Table Lamps', slug: 'table-lamps', imageUrl: '/media/cat-table.jpg' },
  { id: 'c2', name: 'Floor Lamps', slug: 'floor-lamps', imageUrl: '/media/cat-floor.jpg' },
  { id: 'c3', name: 'Pendant Lights', slug: 'pendant-lights', imageUrl: '/media/cat-pendant.jpg' },
  { id: 'c4', name: 'Wall Sconces', slug: 'wall-sconces', imageUrl: '/media/cat-sconce.jpg' },
  { id: 'c5', name: 'Chandeliers', slug: 'ceiling-lights', imageUrl: '/media/cat-chandelier.jpg' },
  { id: 'c6', name: 'Portable Lamps', slug: 'linear-architectural', imageUrl: '/media/cat-portable.jpg' },
];

const EDITORIAL_PRODUCTS_PREVIEW: ProductCardData[] = [
  { id: 'p1', slug: 'surya-dome-table-lamp', title: 'Surya Table Lamp', category: { name: 'Table Lamps', slug: 'table-lamps' }, images: [{ url: '/media/prod-surya.jpg' }], variants: [{ pricePaise: 1850000, colorHex: '#B66A4B', finish: 'Terracotta' }, { pricePaise: 1850000, colorHex: '#DDD4C6', finish: 'Oat' }] },
  { id: 'p2', slug: 'vayu-arc-pendant', title: 'Vayu Wall Sconce', category: { name: 'Wall Sconces', slug: 'wall-sconces' }, images: [{ url: '/media/prod-vayu.jpg' }], variants: [{ pricePaise: 1580000, colorHex: '#EAE3D7', finish: 'Alabaster' }, { pricePaise: 1720000, colorHex: '#6E5844', finish: 'Bronze' }] },
  { id: 'p3', slug: 'kiran-monolith-floor-lamp', title: 'Chandra Floor Lamp', category: { name: 'Floor Lamps', slug: 'floor-lamps' }, images: [{ url: '/media/prod-chandra.jpg' }], variants: [{ pricePaise: 3650000, colorHex: '#2C2723', finish: 'Bronze' }, { pricePaise: 3950000, colorHex: '#B6945A', finish: 'Brass' }] },
  { id: 'p4', slug: 'chandra-alabaster-sconce', title: 'Kaveri Pendant', category: { name: 'Pendant Lights', slug: 'pendant-lights' }, images: [{ url: '/media/prod-kaveri.jpg' }], variants: [{ pricePaise: 2450000, colorHex: '#E6DED2', finish: 'Cream' }, { pricePaise: 2650000, colorHex: '#6E5844', finish: 'Bronze' }] },
];

const TESTIMONIALS = [
  { quote: 'ALOKA fixtures carry the restraint of architectural hardware with the unmistakable warmth of evening sunlight on lime plaster.', authorName: 'Kavita Srinivasan', authorRole: 'Principal Architect', location: 'Bengaluru' },
  { quote: 'Their CRI 95 optics make natural teak, travertine, and raw linen come alive without a hint of harsh glare.', authorName: 'Siddharth Malhotra', authorRole: 'Interior Director', location: 'Mumbai' },
  { quote: 'Every luminaire arrived impeccably finished, with dimming that genuinely transforms our evenings.', authorName: 'Anjali Deshmukh', authorRole: 'Homeowner', location: 'Pune' },
];

export function HomePage() {
  const [email, setEmail] = useState('');
  const [subDone, setSubDone] = useState(false);

  const { data: productsRes } = useQuery({
    queryKey: ['storefront-products-featured'],
    queryFn: () => apiRequest<{ data: ProductCardData[] }>('/products?featured=true&limit=4'),
    retry: false,
  });
  const { data: categoriesRes } = useQuery({
    queryKey: ['categories'],
    queryFn: () => apiRequest<{ data: Array<{ id: string; name: string; slug: string; imageUrl?: string | null }> }>('/categories'),
    retry: false,
  });

  const categories = categoriesRes?.data?.length ? categoriesRes.data : EDITORIAL_CATEGORIES;
  const products = productsRes?.data?.length ? productsRes.data : EDITORIAL_PRODUCTS_PREVIEW;

  const onSubscribe = (e: FormEvent) => {
    e.preventDefault();
    setSubDone(true);
    setEmail('');
  };

  return (
    <div>
      {/* 1. Full-Bleed Dark Editorial Hero (88dvh — exact port from E:\Lighting Website Chatgpt) */}
      <section className="relative flex min-h-[88dvh] items-end overflow-hidden bg-[var(--night)] text-[var(--paper)]">
        <img
          src="/media/hero-room.jpg"
          alt="ALOKA architectural living room bathed in warm evening light"
          className="absolute inset-0 h-full w-full object-cover opacity-80"
        />
        <div className="absolute inset-0 bg-gradient-to-t from-[var(--night)] via-[var(--night)]/35 to-transparent" />
        <div className="aloka-container relative z-10 max-w-4xl space-y-6 py-16 md:py-24">
          <p className="text-xs uppercase tracking-[0.22em] text-[var(--glow)]">ALOKA Studio · Crafted in India</p>
          <h1 className="font-display text-4xl leading-[1.06] tracking-tight sm:text-5xl md:text-7xl">
            Architectural light for quiet interiors.
          </h1>
          <p className="max-w-2xl text-base leading-relaxed text-[var(--stone)] md:text-lg">
            Hand-finished brass, honed alabaster, and museum-grade CRI 95+ optics designed to move seamlessly from crisp morning clarity to warm 2700K evening calm.
          </p>
          <div className="flex flex-wrap gap-4 pt-2">
            <PillLink to="/shop" variant="light">Explore Luminaires</PillLink>
            <PillLink
              to="/story"
              variant="secondary"
              className="border-white/35 text-[var(--paper)] hover:bg-white/10 hover:text-white"
            >
              Our Craft
            </PillLink>
          </div>
        </div>
      </section>

      {/* 2. Six-Category Portrait Gallery */}
      <section className="bg-[var(--paper)] py-20 md:py-28">
        <div className="aloka-container space-y-10">
          <div className="flex flex-col justify-between gap-4 md:flex-row md:items-end">
            <div className="max-w-xl space-y-3">
              <p className="text-xs uppercase tracking-[0.2em] text-[var(--ink-2)]">By Typology</p>
              <h2 className="font-display text-3xl md:text-4xl">Six Essential Forms</h2>
              <p className="text-sm text-[var(--ink-2)]">
                Sculptural silhouettes calibrated for residences, architectural studios, and boutique hospitality.
              </p>
            </div>
            <PillLink to="/shop" variant="secondary">View All Luminaires</PillLink>
          </div>

          <div className="grid grid-cols-2 gap-5 md:grid-cols-3 lg:grid-cols-6">
            {categories.slice(0, 6).map((cat) => (
              <Link key={cat.id} to={`/shop?category=${cat.slug}`} className="group block space-y-3">
                <div className="aspect-[4/5] overflow-hidden rounded-[2px] border border-[var(--stone)]/40 bg-[var(--paper-2)]">
                  <img src={cat.imageUrl || '/media/cat-table.jpg'} alt={cat.name} loading="lazy" className="aloka-media-zoom h-full w-full object-cover" />
                </div>
                <p className="font-display text-base group-hover:text-[var(--ink-2)]">{cat.name}</p>
              </Link>
            ))}
          </div>
        </div>
      </section>

      {/* 3. Signature Interactive Mood Dimmer Showcase (--night) */}
      <section id="mood-dimmer" className="bg-[var(--night)] py-20 text-[var(--paper)] md:py-28">
        <div className="aloka-container space-y-10">
          <div className="mx-auto max-w-2xl space-y-4 text-center">
            <p className="text-xs uppercase tracking-[0.2em] text-[var(--glow)]">Interactive LightDimmer</p>
            <h2 className="font-display text-3xl leading-tight md:text-5xl">Daylight to evening warmth, in one gesture.</h2>
            <p className="text-sm opacity-80 md:text-base">
              Drag the floating glass dimmer control to feel how ALOKA transforms calm plaster interiors at dusk.
            </p>
          </div>

          <div className="mx-auto max-w-5xl">
            <LightDimmer
              dayImage="/media/dimmer-day.jpg"
              nightImage="/media/dimmer-night.jpg"
              dayAlt="ALOKA reading corner in bright natural daylight"
              nightAlt="ALOKA reading corner illuminated warmly at night"
              min={100}
              max={2000}
              initial={100}
              step={1}
              label="Interactive room lighting dimmer"
            />
          </div>

          <div className="text-center">
            <PillLink to="/shop" variant="light">Shop All Lighting</PillLink>
          </div>
        </div>
      </section>

      {/* 4. Featured Luminaires Row */}
      <section className="bg-[var(--paper)] py-20 md:py-28">
        <div className="aloka-container space-y-10">
          <div className="flex flex-col justify-between gap-4 md:flex-row md:items-end">
            <div className="space-y-2">
              <p className="text-xs uppercase tracking-[0.2em] text-[var(--ink-2)]">Bestsellers</p>
              <h2 className="font-display text-3xl md:text-4xl">Featured Luminaires</h2>
            </div>
            <PillLink to="/shop" variant="secondary">Browse Entire Catalog</PillLink>
          </div>
          <div className="grid grid-cols-2 gap-5 md:grid-cols-3 md:gap-7 lg:grid-cols-4">
            {products.slice(0, 4).map((prod) => (
              <ProductCard key={prod.id} product={prod} />
            ))}
          </div>
        </div>
      </section>

      {/* 5. Editorial Split — Brand Story & Manufacturing */}
      <section className="bg-[var(--paper-2)] py-20 md:py-28">
        <EditorialReveal className="aloka-container grid grid-cols-1 items-center gap-10 lg:grid-cols-12 lg:gap-16">
          <div className="lg:col-span-6">
            <div className="aspect-[4/3] overflow-hidden rounded-[2px] bg-[var(--stone)]/40">
              <img src="/media/brand-story.jpg" alt="ALOKA craftsmanship and materials studio" loading="lazy" className="h-full w-full object-cover" />
            </div>
          </div>
          <div className="space-y-6 lg:col-span-6">
            <p className="text-xs uppercase tracking-[0.2em] text-[var(--ink-2)]">Our Atelier</p>
            <h2 className="font-display text-3xl leading-[1.12] md:text-5xl">Crafted with architectural discipline.</h2>
            <p className="text-base leading-relaxed text-[var(--ink-2)]">
              Every ALOKA fixture is built in Bengaluru under versioned Bills of Materials, traceable raw material lots, and mandatory optical & dielectric safety checks before it is released into sellable inventory.
            </p>
            <div className="grid grid-cols-1 gap-6 border-t border-[var(--stone)] pt-4 sm:grid-cols-3">
              <div className="space-y-1">
                <p className="font-display text-xl text-[var(--glow)]">CRI 95+</p>
                <p className="text-sm font-medium">True Materiality</p>
                <p className="text-xs leading-relaxed text-[var(--ink-2)]">Calibrated for stone, limewash, and timber.</p>
              </div>
              <div className="space-y-1">
                <p className="font-display text-xl text-[var(--glow)]">2700K</p>
                <p className="text-sm font-medium">Flicker-Free</p>
                <p className="text-xs leading-relaxed text-[var(--ink-2)]">Smooth architectural dimming drivers.</p>
              </div>
              <div className="space-y-1">
                <p className="font-display text-xl text-[var(--glow)]">3 Years</p>
                <p className="text-sm font-medium">Atelier Warranty</p>
                <p className="text-xs leading-relaxed text-[var(--ink-2)]">Serviceable modular LED engines.</p>
              </div>
            </div>
            <div className="pt-2">
              <PillLink to="/story" variant="primary">Read Our Story</PillLink>
            </div>
          </div>
        </EditorialReveal>
      </section>

      {/* 6. Quote Banner */}
      <section className="bg-[var(--stone)]/45 py-24 md:py-32">
        <EditorialReveal className="aloka-container max-w-4xl space-y-6 text-center">
          <blockquote className="font-display text-2xl italic leading-[1.2] sm:text-4xl md:text-5xl">
            “Good lighting never announces itself. It simply lets stone, linen, and shadow speak at their quietest.”
          </blockquote>
          <p className="text-xs uppercase tracking-[0.2em] text-[var(--ink-2)]">ALOKA Design Studio · Bengaluru</p>
        </EditorialReveal>
      </section>

      {/* 7. Testimonials */}
      <section className="bg-[var(--paper)] py-20 md:py-28">
        <div className="aloka-container space-y-12">
          <div className="mx-auto max-w-2xl space-y-3 text-center">
            <p className="text-xs uppercase tracking-[0.2em] text-[var(--ink-2)]">Voices</p>
            <h2 className="font-display text-3xl md:text-4xl">From Architects & Homes</h2>
          </div>
          <div className="grid grid-cols-1 gap-8 md:grid-cols-3">
            {TESTIMONIALS.map((t) => (
              <article key={t.authorName} className="flex flex-col justify-between gap-6 rounded-[2px] border border-[var(--stone)] bg-[var(--paper)] p-8">
                <p className="font-display text-lg leading-relaxed">“{t.quote}”</p>
                <div className="space-y-0.5 text-xs text-[var(--ink-2)]">
                  <p className="font-medium text-[var(--ink)]">{t.authorName}</p>
                  <p>{t.authorRole} · {t.location}</p>
                </div>
              </article>
            ))}
          </div>
        </div>
      </section>

      {/* 8. Newsletter (--night) */}
      <section className="bg-[var(--night)] py-24 text-[var(--paper)] md:py-32">
        <div className="aloka-container max-w-2xl space-y-6 text-center">
          <p className="text-xs uppercase tracking-[0.2em] text-[var(--glow)]">Private Dispatches</p>
          <h2 className="font-display text-3xl leading-tight md:text-5xl">Quiet releases, never noise.</h2>
          <p className="text-sm leading-relaxed opacity-80 md:text-base">
            Receive invitations to new architectural editions, studio open houses, and trade catalogues.
          </p>
          {subDone ? (
            <div className="inline-flex items-center gap-2 rounded-full border border-[var(--glow)]/50 px-5 py-3 text-sm">
              <Check className="h-4 w-4 text-[var(--glow)]" />
              <span>You are subscribed to private dispatches.</span>
            </div>
          ) : (
            <form onSubmit={onSubscribe} className="mx-auto flex max-w-lg flex-col gap-3 pt-2 sm:flex-row">
              <input
                type="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="Enter your email address"
                aria-label="Email address for newsletter"
                className="h-12 flex-1 rounded-full border border-white/25 bg-white/10 px-5 text-sm placeholder:text-white/50 focus:border-[var(--glow)] focus:outline-none"
              />
              <PillButton type="submit" variant="light">Subscribe</PillButton>
            </form>
          )}
        </div>
      </section>
    </div>
  );
}
