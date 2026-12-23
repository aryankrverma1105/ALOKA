import React from 'react';
import { Link } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { apiRequest } from '../../lib/api';
import { PageHeader, Button, Input } from '../../components/ui/Primitives';

export function CollectionsPage() {
  const { data } = useQuery({
    queryKey: ['collections'],
    queryFn: () =>
      apiRequest<{
        data: Array<{ id: string; title: string; slug: string; description?: string; imageUrl?: string; _count: { products: number } }>;
      }>('/collections'),
  });
  const collections = data?.data ?? [];

  return (
    <div className="mx-auto max-w-[1440px] px-6 py-12 md:px-10">
      <PageHeader
        eyebrow="Curated Families"
        title="Collections"
        description="Material stories uniting ceramic, spun aluminium, alabaster, and aged brass."
      />
      <div className="grid gap-8 md:grid-cols-3">
        {collections.map((c) => (
          <Link key={c.id} to={`/shop?collection=${c.slug}`} className="group block border border-stone bg-paper p-4">
            <div className="aspect-[4/3] overflow-hidden bg-paper-2">
              <img
                src={c.imageUrl || '/images/hero-aloka.jpg'}
                alt={c.title}
                className="h-full w-full object-cover transition duration-700 group-hover:scale-105"
              />
            </div>
            <p className="mt-4 text-[10px] uppercase tracking-[0.14em] text-ink-3">{c._count.products} luminaires</p>
            <h2 className="mt-1 font-serif text-2xl text-ink">{c.title}</h2>
            <p className="mt-2 text-sm text-ink-2">{c.description}</p>
          </Link>
        ))}
      </div>
    </div>
  );
}

export function StoryPage() {
  return (
    <div className="mx-auto max-w-5xl px-6 py-16 md:px-10">
      <p className="text-[11px] uppercase tracking-[0.22em] text-ink-3">About ALOKA</p>
      <h1 className="mt-4 font-serif text-5xl leading-tight text-ink md:text-6xl">
        Light, radiance, and architectural clarity.
      </h1>
      <div className="mt-10 aspect-[16/9] overflow-hidden bg-paper-2">
        <img src="/images/dimmer-night.jpg" alt="ALOKA warm evening ambiance" className="h-full w-full object-cover" />
      </div>
      <div className="mt-12 grid gap-10 md:grid-cols-2">
        <p className="text-base leading-relaxed text-ink-2">
          ALOKA was founded with a singular conviction: lighting in Indian homes deserves the same material honesty as stone, teak, and hand-trowelled lime plaster. Instead of cold disposable fixtures, we engineer enduring architectural luminaires meant to age gracefully over decades.
        </p>
        <p className="text-base leading-relaxed text-ink-2">
          Every lamp, pendant, and sconce moves through our integrated Bengaluru manufacturing workflow — governed by approved Bills of Materials, traceable raw material lots, multi-stage assembly, and mandatory photometric and dielectric quality sign-off before reaching our storefront.
        </p>
      </div>
    </div>
  );
}

export function ContactPage() {
  const [sent, setSent] = React.useState(false);
  return (
    <div className="mx-auto max-w-4xl px-6 py-14 md:px-10">
      <PageHeader
        eyebrow="Trade & Private Clients"
        title="Contact Studio"
        description="Speak with our architectural lighting team for specifications, hospitality runs, or residential consultations."
      />
      {sent ? (
        <div className="border border-stone bg-paper-2 p-8 text-center">
          <h2 className="font-serif text-2xl text-ink">Thank you for reaching out.</h2>
          <p className="mt-2 text-sm text-ink-2">Our Bengaluru lighting specialists respond within one business day.</p>
        </div>
      ) : (
        <form
          onSubmit={(e) => {
            e.preventDefault();
            setSent(true);
          }}
          className="grid gap-5 border border-stone bg-paper p-8 md:grid-cols-2"
        >
          <div>
            <label className="mb-1.5 block text-xs uppercase tracking-[0.12em] text-ink-3">Name</label>
            <Input required placeholder="Your name" />
          </div>
          <div>
            <label className="mb-1.5 block text-xs uppercase tracking-[0.12em] text-ink-3">Email</label>
            <Input required type="email" placeholder="you@studio.in" />
          </div>
          <div className="md:col-span-2">
            <label className="mb-1.5 block text-xs uppercase tracking-[0.12em] text-ink-3">Project Notes</label>
            <textarea
              required
              rows={4}
              placeholder="Tell us about your architectural space, timeline, and luminaire requirements..."
              className="w-full border border-stone bg-paper px-3.5 py-2.5 text-sm text-ink placeholder:text-ink-3 focus:border-ink focus:outline-none"
            />
          </div>
          <div className="md:col-span-2">
            <Button type="submit" size="lg">Send Inquiry</Button>
          </div>
        </form>
      )}
    </div>
  );
}
