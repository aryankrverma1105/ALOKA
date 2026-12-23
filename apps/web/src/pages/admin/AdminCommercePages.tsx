import React, { useState } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { RefreshCw, CheckCircle2, AlertTriangle } from 'lucide-react';
import { apiRequest, formatINR, formatDate } from '../../lib/api';
import { Badge, Button, KpiStat, PageHeader, StatusBanner, Modal, Input, Select } from '../../components/ui/Primitives';
import { ImageDropzone } from '../../components/ui/ImageDropzone';

// 1. Admin Executive Dashboard
export function AdminDashboardPage() {
  const { data: mfg } = useQuery({
    queryKey: ['mfg-dashboard'],
    queryFn: () =>
      apiRequest<{
        data: {
          kpis: {
            activeOrders: number;
            inProgressOrders: number;
            completedOrders: number;
            delayedOrders: number;
            rawMaterialShortageCount: number;
            finishedGoodsAvailable: number;
            productionEfficiency: number;
            wipValuePaise: number;
            openDemandCount: number;
          };
          shortages: Array<{ id: string; sku: string; name: string; available: number; reorderLevel: number; unitSymbol: string }>;
        };
      }>('/manufacturing/dashboard'),
  });

  const { data: report } = useQuery({
    queryKey: ['reports-overview'],
    queryFn: () =>
      apiRequest<{
        data: {
          productsCount: number;
          ordersCount: number;
          grossOrdersValuePaise: number;
          rawMaterialValuePaise: number;
          finishedGoodsRetailValuePaise: number;
        };
      }>('/reports/overview'),
  });

  const kpis = mfg?.data.kpis;
  const rpt = report?.data;

  return (
    <div>
      <PageHeader
        eyebrow="Executive Overview"
        title="ALOKA Operations"
        description="Live PostgreSQL metrics spanning Shopify Headless Commerce, inventory valuation, and Bengaluru manufacturing."
      />

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <KpiStat label="Catalog Products" value={rpt?.productsCount ?? '—'} hint="Synchronized & local" />
        <KpiStat label="Shopify Orders" value={rpt?.ordersCount ?? '—'} hint={rpt ? formatINR(rpt.grossOrdersValuePaise) : ''} />
        <KpiStat label="Active Work Orders" value={kpis?.activeOrders ?? '—'} hint={`${kpis?.inProgressOrders ?? 0} in progress · ${kpis?.delayedOrders ?? 0} delayed`} accent />
        <KpiStat label="Finished Goods Avail." value={kpis?.finishedGoodsAvailable ?? '—'} hint="QC-approved sellable units" />
        <KpiStat label="Raw Material Value" value={rpt ? formatINR(rpt.rawMaterialValuePaise) : '—'} />
        <KpiStat label="FG Retail Value" value={rpt ? formatINR(rpt.finishedGoodsRetailValuePaise) : '—'} />
        <KpiStat label="WIP Valuation" value={kpis ? formatINR(kpis.wipValuePaise) : '—'} hint={`${kpis?.productionEfficiency ?? 0}% efficiency`} />
        <KpiStat label="Material Shortages" value={kpis?.rawMaterialShortageCount ?? '—'} hint="At or below reorder level" />
      </div>

      {mfg?.data.shortages && mfg.data.shortages.length > 0 && (
        <div className="mt-8 border border-amber-200 bg-amber-50/50 p-6">
          <div className="mb-3 flex items-center gap-2 text-amber-900">
            <AlertTriangle className="h-4 w-4" />
            <h2 className="font-serif text-xl">Raw Material Shortage Alerts</h2>
          </div>
          <div className="grid gap-3 md:grid-cols-2 lg:grid-cols-3">
            {mfg.data.shortages.map((s) => (
              <div key={s.id} className="border border-amber-200 bg-paper p-3 text-sm">
                <p className="font-medium text-ink">{s.name}</p>
                <p className="mt-0.5 text-xs text-ink-3">{s.sku}</p>
                <p className="mt-2 text-xs text-amber-900">
                  Available: <strong>{s.available} {s.unitSymbol}</strong> · Reorder: {s.reorderLevel} {s.unitSymbol}
                </p>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}

// 2. Shopify Connection & Synchronization
export function AdminShopifyPage() {
  const qc = useQueryClient();
  const { data } = useQuery({
    queryKey: ['shopify-status'],
    queryFn: () =>
      apiRequest<{
        data: {
          storeDomain: string | null;
          apiVersion: string;
          storefrontConfigured: boolean;
          adminConfigured: boolean;
          webhookSecretConfigured: boolean;
          inventorySyncEnabled: boolean;
          cloudinaryConfigured: boolean;
          counts: { mappedProducts: number; mappedVariants: number; mappedLocations: number; webhookCount: number; failedWebhooks: number };
          recentLogs: Array<{ id: string; syncType: string; status: string; itemsProcessed: number; itemsFailed: number; startedAt: string; errorMessage?: string | null }>;
        };
      }>('/shopify/status'),
  });

  const [msg, setMsg] = useState<string | null>(null);
  const testMut = useMutation({
    mutationFn: () => apiRequest('/shopify/test-connection', { method: 'POST' }),
    onSuccess: (r: unknown) => setMsg(`Connected: ${JSON.stringify((r as { data: unknown }).data)}`),
    onError: (e: Error) => setMsg(e.message),
  });
  const syncMut = useMutation({
    mutationFn: () => apiRequest('/shopify/sync/products', { method: 'POST' }),
    onSuccess: () => {
      setMsg('Product synchronization completed.');
      qc.invalidateQueries({ queryKey: ['shopify-status'] });
    },
    onError: (e: Error) => setMsg(e.message),
  });

  const s = data?.data;

  return (
    <div>
      <PageHeader
        eyebrow="Headless Commerce"
        title="Shopify Connection & Sync"
        description="Shopify is authoritative for commerce, prices, carts, checkout, and orders. PostgreSQL is authoritative for manufacturing and ERP."
        actions={
          <>
            <Button variant="secondary" onClick={() => testMut.mutate()} disabled={testMut.isPending}>
              Test Connection
            </Button>
            <Button onClick={() => syncMut.mutate()} disabled={syncMut.isPending}>
              <RefreshCw className={`h-3.5 w-3.5 ${syncMut.isPending ? 'animate-spin' : ''}`} />
              Sync Products Now
            </Button>
          </>
        }
      />

      {msg && <div className="mb-6"><StatusBanner tone="info">{msg}</StatusBanner></div>}

      {s && !s.adminConfigured && (
        <div className="mb-6">
          <StatusBanner tone="warning">
            Shopify API credentials are not yet set in <code>.env</code>. Add <code>SHOPIFY_STORE_DOMAIN</code>, <code>SHOPIFY_STOREFRONT_ACCESS_TOKEN</code>, <code>SHOPIFY_ADMIN_ACCESS_TOKEN</code>, and <code>SHOPIFY_WEBHOOK_SECRET</code> to enable live sync.
          </StatusBanner>
        </div>
      )}

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <KpiStat label="Storefront API" value={s?.storefrontConfigured ? 'Configured' : 'Pending'} hint={s?.apiVersion} />
        <KpiStat label="Admin GraphQL" value={s?.adminConfigured ? 'Configured' : 'Pending'} hint={s?.storeDomain || 'No domain set'} />
        <KpiStat label="Webhook HMAC" value={s?.webhookSecretConfigured ? 'Armed' : 'Pending'} hint={`${s?.counts.webhookCount ?? 0} received`} />
        <KpiStat label="Cloudinary Media" value={s?.cloudinaryConfigured ? 'Ready' : 'Pending'} hint="Signed uploads" />
      </div>

      <div className="mt-8 border border-stone bg-paper">
        <div className="border-b border-stone px-5 py-4">
          <h2 className="font-serif text-xl">Recent Synchronization Logs</h2>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead className="border-b border-stone bg-paper-2 text-[11px] uppercase tracking-[0.12em] text-ink-3">
              <tr>
                <th className="px-5 py-3">Type</th>
                <th className="px-5 py-3">Status</th>
                <th className="px-5 py-3">Processed</th>
                <th className="px-5 py-3">Failed</th>
                <th className="px-5 py-3">Started</th>
                <th className="px-5 py-3">Error</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-stone/60">
              {(s?.recentLogs ?? []).length === 0 ? (
                <tr><td colSpan={6} className="px-5 py-8 text-center text-ink-3">No synchronization runs recorded yet.</td></tr>
              ) : (
                s!.recentLogs.map((l) => (
                  <tr key={l.id}>
                    <td className="px-5 py-3 font-medium">{l.syncType}</td>
                    <td className="px-5 py-3"><Badge tone={l.status === 'SYNCED' ? 'success' : l.status === 'FAILED' ? 'danger' : 'warning'}>{l.status}</Badge></td>
                    <td className="px-5 py-3 tabular-nums">{l.itemsProcessed}</td>
                    <td className="px-5 py-3 tabular-nums">{l.itemsFailed}</td>
                    <td className="px-5 py-3 text-ink-2">{formatDate(l.startedAt)}</td>
                    <td className="px-5 py-3 text-xs text-red-700">{l.errorMessage || '—'}</td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}

// 3. Products & Categories & Collections & Dimmer Manager
interface AdminProductItem {
  id: string;
  title: string;
  slug: string;
  subtitle?: string | null;
  description?: string | null;
  editorialNote?: string | null;
  categoryId?: string | null;
  designer?: string | null;
  material?: string | null;
  dimensions?: string | null;
  wattage?: string | number | null;
  lumens?: number | null;
  cctKelvin?: number | null;
  cri?: number | null;
  leadTimeDays?: number;
  warrantyYears?: number;
  source: string;
  isPublished: boolean;
  isFeatured: boolean;
  category?: { id: string; name: string } | null;
  images?: Array<{ id: string; url: string }>;
  dimmer?: { enabled: boolean; dayImageUrl?: string | null; nightImageUrl?: string | null } | null;
  variants: Array<{ id: string; sku: string; title: string; finish?: string | null; pricePaise: number; shopifyInventoryQty: number }>;
}

export function AdminProductsPage() {
  const qc = useQueryClient();
  const { data } = useQuery({
    queryKey: ['admin-products'],
    queryFn: () => apiRequest<{ data: AdminProductItem[] }>('/products?includeUnpublished=true&limit=100'),
  });
  const { data: catRes } = useQuery({
    queryKey: ['categories'],
    queryFn: () => apiRequest<{ data: Array<{ id: string; name: string }> }>('/categories'),
  });

  const [addOpen, setAddOpen] = useState(false);
  const [formErr, setFormErr] = useState<string | null>(null);
  const [form, setForm] = useState({
    title: '',
    subtitle: '',
    categoryId: '',
    sku: '',
    finish: 'Brushed Brass',
    priceRupees: '18500',
    imageUrl: '/media/prod-surya.jpg',
    nightImageUrl: '',
    description: '',
    isPublished: true,
    isFeatured: false,
  });

  const [editing, setEditing] = useState<{
    id: string;
    source: string;
    title: string;
    subtitle: string;
    categoryId: string;
    description: string;
    editorialNote: string;
    designer: string;
    material: string;
    dimensions: string;
    wattage: string;
    lumens: string;
    cctKelvin: string;
    cri: string;
    leadTimeDays: string;
    warrantyYears: string;
    imageUrl: string;
    nightImageUrl: string;
    dimmerEnabled: boolean;
    isPublished: boolean;
    isFeatured: boolean;
    variantId: string;
    sku: string;
    finish: string;
    priceRupees: string;
    stockQty: string;
  } | null>(null);
  const [editErr, setEditErr] = useState<string | null>(null);

  const openEdit = (p: AdminProductItem) => {
    const v = p.variants[0];
    setEditErr(null);
    setEditing({
      id: p.id,
      source: p.source,
      title: p.title,
      subtitle: p.subtitle || '',
      categoryId: p.categoryId || p.category?.id || '',
      description: p.description || '',
      editorialNote: p.editorialNote || '',
      designer: p.designer || '',
      material: p.material || '',
      dimensions: p.dimensions || '',
      wattage: p.wattage !== null && p.wattage !== undefined ? String(p.wattage) : '',
      lumens: p.lumens !== null && p.lumens !== undefined ? String(p.lumens) : '',
      cctKelvin: p.cctKelvin !== null && p.cctKelvin !== undefined ? String(p.cctKelvin) : '',
      cri: p.cri !== null && p.cri !== undefined ? String(p.cri) : '',
      leadTimeDays: String(p.leadTimeDays ?? 14),
      warrantyYears: String(p.warrantyYears ?? 3),
      imageUrl: p.images?.[0]?.url || p.dimmer?.dayImageUrl || '',
      nightImageUrl: p.dimmer?.nightImageUrl || '',
      dimmerEnabled: p.dimmer?.enabled ?? true,
      isPublished: p.isPublished,
      isFeatured: p.isFeatured,
      variantId: v?.id || '',
      sku: v?.sku || '',
      finish: v?.finish || v?.title || '',
      priceRupees: v ? String(Math.round(v.pricePaise / 100)) : '0',
      stockQty: v ? String(v.shopifyInventoryQty ?? 0) : '0',
    });
  };

  const invalidateAll = () => {
    qc.invalidateQueries({ queryKey: ['admin-products'] });
    qc.invalidateQueries({ queryKey: ['storefront-products-featured'] });
    qc.invalidateQueries({ queryKey: ['catalog'] });
  };

  const createMut = useMutation({
    mutationFn: () => {
      const slug = form.title
        .trim()
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, '-')
        .replace(/^-+|-+$/g, '');
      return apiRequest('/products', {
        method: 'POST',
        body: JSON.stringify({
          title: form.title.trim(),
          slug,
          subtitle: form.subtitle.trim() || null,
          categoryId: form.categoryId || null,
          description: form.description.trim() || null,
          imageUrl: form.imageUrl.trim() || null,
          nightImageUrl: form.nightImageUrl.trim() || null,
          isPublished: form.isPublished,
          isFeatured: form.isFeatured,
          variants: [
            {
              sku: form.sku.trim().toUpperCase(),
              title: form.finish.trim() || 'Default Finish',
              finish: form.finish.trim() || 'Default Finish',
              colorHex: '#B6945A',
              pricePaise: Math.round(Number(form.priceRupees || 0) * 100),
            },
          ],
        }),
      });
    },
    onSuccess: () => {
      invalidateAll();
      setAddOpen(false);
      setFormErr(null);
      setForm({
        title: '',
        subtitle: '',
        categoryId: '',
        sku: '',
        finish: 'Brushed Brass',
        priceRupees: '18500',
        imageUrl: '/media/prod-surya.jpg',
        nightImageUrl: '',
        description: '',
        isPublished: true,
        isFeatured: false,
      });
    },
    onError: (e: Error) => setFormErr(e.message),
  });

  const updateMut = useMutation({
    mutationFn: () => {
      if (!editing) throw new Error('No product selected');
      return apiRequest(`/products/${editing.id}`, {
        method: 'PATCH',
        body: JSON.stringify({
          title: editing.title.trim(),
          subtitle: editing.subtitle.trim() || null,
          categoryId: editing.categoryId || null,
          description: editing.description.trim() || null,
          editorialNote: editing.editorialNote.trim() || null,
          designer: editing.designer.trim() || null,
          material: editing.material.trim() || null,
          dimensions: editing.dimensions.trim() || null,
          wattage: editing.wattage ? Number(editing.wattage) : null,
          lumens: editing.lumens ? Math.round(Number(editing.lumens)) : null,
          cctKelvin: editing.cctKelvin ? Math.round(Number(editing.cctKelvin)) : null,
          cri: editing.cri ? Math.round(Number(editing.cri)) : null,
          leadTimeDays: Number(editing.leadTimeDays || 14),
          warrantyYears: Number(editing.warrantyYears || 3),
          imageUrl: editing.imageUrl.trim() || null,
          nightImageUrl: editing.nightImageUrl.trim() || null,
          dimmerEnabled: editing.dimmerEnabled,
          isPublished: editing.isPublished,
          isFeatured: editing.isFeatured,
          ...(editing.source !== 'SHOPIFY' && editing.variantId
            ? {
                primaryVariant: {
                  id: editing.variantId,
                  sku: editing.sku.trim().toUpperCase(),
                  title: editing.finish.trim() || 'Default Finish',
                  finish: editing.finish.trim() || 'Default Finish',
                  pricePaise: Math.round(Number(editing.priceRupees || 0) * 100),
                  shopifyInventoryQty: Math.max(0, Math.round(Number(editing.stockQty || 0))),
                },
              }
            : {}),
        }),
      });
    },
    onSuccess: () => {
      invalidateAll();
      setEditing(null);
      setEditErr(null);
    },
    onError: (e: Error) => setEditErr(e.message),
  });

  const archiveMut = useMutation({
    mutationFn: (id: string) => apiRequest(`/products/${id}`, { method: 'DELETE' }),
    onSuccess: () => {
      invalidateAll();
      setEditing(null);
    },
    onError: (e: Error) => setEditErr(e.message),
  });

  const products = data?.data ?? [];

  return (
    <div>
      <PageHeader
        eyebrow="Catalog"
        title="Products & Variants"
        description="Click Edit on any product to update details, technical specs, pricing, or drag-and-drop new daylight/night photos."
        actions={<Button onClick={() => setAddOpen(true)}>+ Add Product</Button>}
      />
      <div className="overflow-x-auto border border-stone bg-paper">
        <table className="w-full text-left text-sm">
          <thead className="border-b border-stone bg-paper-2 text-[11px] uppercase tracking-[0.12em] text-ink-3">
            <tr>
              <th className="px-5 py-3">Product</th>
              <th className="px-5 py-3">Category</th>
              <th className="px-5 py-3">Price</th>
              <th className="px-5 py-3">Source</th>
              <th className="px-5 py-3">Dimmer</th>
              <th className="px-5 py-3">Status</th>
              <th className="px-5 py-3 text-right">Actions</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-stone/60">
            {products.map((p) => (
              <tr key={p.id} className="hover:bg-paper-2/40">
                <td className="px-5 py-3.5">
                  <div className="flex items-center gap-3">
                    {p.images?.[0]?.url && (
                      <img src={p.images[0].url} alt={p.title} className="h-12 w-10 shrink-0 border border-stone object-cover" />
                    )}
                    <div>
                      <p className="font-serif text-base text-ink">{p.title}</p>
                      <p className="text-xs text-ink-3">{p.variants[0]?.sku || p.slug}</p>
                    </div>
                  </div>
                </td>
                <td className="px-5 py-3.5 text-ink-2">{p.category?.name || 'Unassigned'}</td>
                <td className="px-5 py-3.5 tabular-nums text-ink">{p.variants[0] ? formatINR(p.variants[0].pricePaise) : '—'}</td>
                <td className="px-5 py-3.5"><Badge tone={p.source === 'SHOPIFY' ? 'success' : 'neutral'}>{p.source}</Badge></td>
                <td className="px-5 py-3.5">
                  <Badge tone="glow">{p.dimmer?.nightImageUrl ? 'Photo Pair' : 'Auto Sim'}</Badge>
                </td>
                <td className="px-5 py-3.5"><Badge tone={p.isPublished ? 'success' : 'warning'}>{p.isPublished ? 'Published' : 'Draft'}</Badge></td>
                <td className="px-5 py-3.5 text-right">
                  <div className="inline-flex items-center gap-2">
                    <Button variant="secondary" size="sm" onClick={() => openEdit(p)}>Edit</Button>
                    <a
                      href={`/products/${p.slug}`}
                      target="_blank"
                      rel="noreferrer"
                      className="px-2 py-1 text-[11px] uppercase tracking-[0.12em] text-ink-3 hover:text-ink"
                    >
                      View
                    </a>
                  </div>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {/* Add Product Modal */}
      <Modal open={addOpen} onClose={() => setAddOpen(false)} title="Add New Luminaire">
        <form
          className="space-y-4"
          onSubmit={(e) => {
            e.preventDefault();
            createMut.mutate();
          }}
        >
          {formErr && <StatusBanner tone="danger">{formErr}</StatusBanner>}
          <div>
            <label className="mb-1 block text-xs uppercase tracking-[0.12em] text-ink-3">Product Title</label>
            <Input required value={form.title} onChange={(e) => setForm({ ...form, title: e.target.value })} placeholder="e.g. Agni Brass Table Lamp" />
          </div>
          <div className="grid grid-cols-2 gap-4">
            <div>
              <label className="mb-1 block text-xs uppercase tracking-[0.12em] text-ink-3">Category</label>
              <Select value={form.categoryId} onChange={(e) => setForm({ ...form, categoryId: e.target.value })}>
                <option value="">Select category...</option>
                {(catRes?.data ?? []).map((c) => (
                  <option key={c.id} value={c.id}>{c.name}</option>
                ))}
              </Select>
            </div>
            <div>
              <label className="mb-1 block text-xs uppercase tracking-[0.12em] text-ink-3">SKU</label>
              <Input required value={form.sku} onChange={(e) => setForm({ ...form, sku: e.target.value })} placeholder="ALK-TBL-AGN-BRS" />
            </div>
          </div>
          <div className="grid grid-cols-2 gap-4">
            <div>
              <label className="mb-1 block text-xs uppercase tracking-[0.12em] text-ink-3">Finish Name</label>
              <Input required value={form.finish} onChange={(e) => setForm({ ...form, finish: e.target.value })} />
            </div>
            <div>
              <label className="mb-1 block text-xs uppercase tracking-[0.12em] text-ink-3">Price (₹ INR)</label>
              <Input required type="number" min="0" value={form.priceRupees} onChange={(e) => setForm({ ...form, priceRupees: e.target.value })} />
            </div>
          </div>
          <ImageDropzone
            label="Primary / Daylight Image"
            value={form.imageUrl}
            onChange={(url) => setForm({ ...form, imageUrl: url })}
            hint="Drag your lamp photo here — works with Auto Day/Night Dimmer immediately."
          />
          <ImageDropzone
            label="Night Illuminated Image"
            optional
            value={form.nightImageUrl}
            onChange={(url) => setForm({ ...form, nightImageUrl: url })}
            hint="Leave empty for automatic simulated glow, or drop a matching night photo."
          />
          <div>
            <label className="mb-1 block text-xs uppercase tracking-[0.12em] text-ink-3">Description</label>
            <textarea
              rows={2}
              className="w-full border border-stone bg-paper px-3 py-2 text-sm"
              value={form.description}
              onChange={(e) => setForm({ ...form, description: e.target.value })}
              placeholder="Warm architectural description..."
            />
          </div>
          <div className="flex items-center gap-6 text-xs text-ink">
            <label className="flex items-center gap-2">
              <input type="checkbox" checked={form.isPublished} onChange={(e) => setForm({ ...form, isPublished: e.target.checked })} />
              Publish on storefront
            </label>
            <label className="flex items-center gap-2">
              <input type="checkbox" checked={form.isFeatured} onChange={(e) => setForm({ ...form, isFeatured: e.target.checked })} />
              Feature on homepage
            </label>
          </div>
          <Button type="submit" disabled={createMut.isPending} className="w-full">
            {createMut.isPending ? 'Saving...' : 'Create Product (Auto-Dimmer Enabled)'}
          </Button>
        </form>
      </Modal>

      {/* Edit Product Details Modal */}
      <Modal open={Boolean(editing)} onClose={() => setEditing(null)} title="Edit Product Details">
        {editing && (
          <form
            className="space-y-4"
            onSubmit={(e) => {
              e.preventDefault();
              updateMut.mutate();
            }}
          >
            {editErr && <StatusBanner tone="danger">{editErr}</StatusBanner>}
            {editing.source === 'SHOPIFY' && (
              <StatusBanner tone="info">
                This product syncs from Shopify. Title, description, publish state, and variant price are managed in Shopify; images, dimmer, category, and technical specs are editable here.
              </StatusBanner>
            )}

            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div className="sm:col-span-2">
                <label className="mb-1 block text-xs uppercase tracking-[0.12em] text-ink-3">Product Title</label>
                <Input
                  required
                  disabled={editing.source === 'SHOPIFY'}
                  value={editing.title}
                  onChange={(e) => setEditing({ ...editing, title: e.target.value })}
                />
              </div>
              <div>
                <label className="mb-1 block text-xs uppercase tracking-[0.12em] text-ink-3">Subtitle</label>
                <Input value={editing.subtitle} onChange={(e) => setEditing({ ...editing, subtitle: e.target.value })} placeholder="e.g. Fluted ceramic & brushed brass" />
              </div>
              <div>
                <label className="mb-1 block text-xs uppercase tracking-[0.12em] text-ink-3">Category</label>
                <Select value={editing.categoryId} onChange={(e) => setEditing({ ...editing, categoryId: e.target.value })}>
                  <option value="">Unassigned</option>
                  {(catRes?.data ?? []).map((c) => (
                    <option key={c.id} value={c.id}>{c.name}</option>
                  ))}
                </Select>
              </div>
            </div>

            {editing.source !== 'SHOPIFY' && editing.variantId && (
              <div className="grid grid-cols-2 gap-4 border-y border-stone/60 py-4 sm:grid-cols-4">
                <div>
                  <label className="mb-1 block text-[10px] uppercase tracking-[0.12em] text-ink-3">SKU</label>
                  <Input value={editing.sku} onChange={(e) => setEditing({ ...editing, sku: e.target.value })} />
                </div>
                <div>
                  <label className="mb-1 block text-[10px] uppercase tracking-[0.12em] text-ink-3">Finish</label>
                  <Input value={editing.finish} onChange={(e) => setEditing({ ...editing, finish: e.target.value })} />
                </div>
                <div>
                  <label className="mb-1 block text-[10px] uppercase tracking-[0.12em] text-ink-3">Price (₹)</label>
                  <Input type="number" min="0" value={editing.priceRupees} onChange={(e) => setEditing({ ...editing, priceRupees: e.target.value })} />
                </div>
                <div>
                  <label className="mb-1 block text-[10px] uppercase tracking-[0.12em] text-ink-3">Stock Qty</label>
                  <Input type="number" min="0" value={editing.stockQty} onChange={(e) => setEditing({ ...editing, stockQty: e.target.value })} />
                </div>
              </div>
            )}

            <ImageDropzone
              label="Primary / Daylight Image"
              value={editing.imageUrl}
              onChange={(url) => setEditing({ ...editing, imageUrl: url })}
            />
            <ImageDropzone
              label="Night Illuminated Image"
              optional
              value={editing.nightImageUrl}
              onChange={(url) => setEditing({ ...editing, nightImageUrl: url })}
              hint="Leave empty for Auto Simulated Glow, or drop a matching night photo."
            />

            <div>
              <label className="mb-1 block text-xs uppercase tracking-[0.12em] text-ink-3">Description</label>
              <textarea
                rows={3}
                disabled={editing.source === 'SHOPIFY'}
                className="w-full border border-stone bg-paper px-3 py-2 text-sm disabled:opacity-60"
                value={editing.description}
                onChange={(e) => setEditing({ ...editing, description: e.target.value })}
              />
            </div>

            <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
              <div>
                <label className="mb-1 block text-[10px] uppercase tracking-[0.12em] text-ink-3">Material</label>
                <Input value={editing.material} onChange={(e) => setEditing({ ...editing, material: e.target.value })} />
              </div>
              <div>
                <label className="mb-1 block text-[10px] uppercase tracking-[0.12em] text-ink-3">Dimensions</label>
                <Input value={editing.dimensions} onChange={(e) => setEditing({ ...editing, dimensions: e.target.value })} />
              </div>
              <div>
                <label className="mb-1 block text-[10px] uppercase tracking-[0.12em] text-ink-3">Designer</label>
                <Input value={editing.designer} onChange={(e) => setEditing({ ...editing, designer: e.target.value })} />
              </div>
              <div>
                <label className="mb-1 block text-[10px] uppercase tracking-[0.12em] text-ink-3">Wattage (W)</label>
                <Input type="number" step="0.1" value={editing.wattage} onChange={(e) => setEditing({ ...editing, wattage: e.target.value })} />
              </div>
              <div>
                <label className="mb-1 block text-[10px] uppercase tracking-[0.12em] text-ink-3">Lumens</label>
                <Input type="number" value={editing.lumens} onChange={(e) => setEditing({ ...editing, lumens: e.target.value })} />
              </div>
              <div>
                <label className="mb-1 block text-[10px] uppercase tracking-[0.12em] text-ink-3">CCT (K)</label>
                <Input type="number" value={editing.cctKelvin} onChange={(e) => setEditing({ ...editing, cctKelvin: e.target.value })} />
              </div>
              <div>
                <label className="mb-1 block text-[10px] uppercase tracking-[0.12em] text-ink-3">CRI</label>
                <Input type="number" value={editing.cri} onChange={(e) => setEditing({ ...editing, cri: e.target.value })} />
              </div>
              <div>
                <label className="mb-1 block text-[10px] uppercase tracking-[0.12em] text-ink-3">Lead Time (Days)</label>
                <Input type="number" value={editing.leadTimeDays} onChange={(e) => setEditing({ ...editing, leadTimeDays: e.target.value })} />
              </div>
              <div>
                <label className="mb-1 block text-[10px] uppercase tracking-[0.12em] text-ink-3">Warranty (Years)</label>
                <Input type="number" value={editing.warrantyYears} onChange={(e) => setEditing({ ...editing, warrantyYears: e.target.value })} />
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-5 pt-2 text-xs text-ink">
              <label className="flex items-center gap-2">
                <input type="checkbox" disabled={editing.source === 'SHOPIFY'} checked={editing.isPublished} onChange={(e) => setEditing({ ...editing, isPublished: e.target.checked })} />
                Published
              </label>
              <label className="flex items-center gap-2">
                <input type="checkbox" checked={editing.isFeatured} onChange={(e) => setEditing({ ...editing, isFeatured: e.target.checked })} />
                Featured
              </label>
              <label className="flex items-center gap-2">
                <input type="checkbox" checked={editing.dimmerEnabled} onChange={(e) => setEditing({ ...editing, dimmerEnabled: e.target.checked })} />
                Enable LightDimmer
              </label>
            </div>

            <div className="flex items-center justify-between gap-3 border-t border-stone pt-4">
              <Button
                type="button"
                variant="danger"
                size="sm"
                disabled={archiveMut.isPending}
                onClick={() => {
                  if (window.confirm(`Archive "${editing.title}" from the storefront?`)) {
                    archiveMut.mutate(editing.id);
                  }
                }}
              >
                Archive Product
              </Button>
              <div className="flex items-center gap-2">
                <Button type="button" variant="secondary" onClick={() => setEditing(null)}>Cancel</Button>
                <Button type="submit" disabled={updateMut.isPending}>
                  {updateMut.isPending ? 'Saving...' : 'Save Changes'}
                </Button>
              </div>
            </div>
          </form>
        )}
      </Modal>
    </div>
  );
}

export function AdminCategoriesPage() {
  const qc = useQueryClient();
  const { data } = useQuery({
    queryKey: ['categories'],
    queryFn: () =>
      apiRequest<{
        data: Array<{ id: string; code: string; name: string; slug: string; description?: string; isCoreSixSlot: boolean; _count: { products: number } }>;
      }>('/categories'),
  });
  const [editing, setEditing] = useState<{ id: string; name: string; description: string } | null>(null);

  const saveMut = useMutation({
    mutationFn: (payload: { id: string; name: string; description: string }) =>
      apiRequest(`/categories/${payload.id}`, {
        method: 'PATCH',
        body: JSON.stringify({ name: payload.name, description: payload.description }),
      }),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['categories'] });
      setEditing(null);
    },
  });

  return (
    <div>
      <PageHeader
        eyebrow="Preserved Taxonomy"
        title="Six Core Categories"
        description="ALOKA preserves the six original category slots. Edit final names and descriptions here without removing or merging categories."
      />
      <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
        {(data?.data ?? []).map((c) => (
          <div key={c.id} className="border border-stone bg-paper p-5">
            <div className="flex items-center justify-between">
              <Badge tone="neutral">{c.code}</Badge>
              <span className="text-xs text-ink-3">{c._count.products} products</span>
            </div>
            <h3 className="mt-3 font-serif text-2xl text-ink">{c.name}</h3>
            <p className="mt-1.5 text-sm text-ink-2">{c.description || 'No description yet.'}</p>
            <Button variant="secondary" size="sm" className="mt-4" onClick={() => setEditing({ id: c.id, name: c.name, description: c.description || '' })}>
              Edit Label & Copy
            </Button>
          </div>
        ))}
      </div>
      <Modal open={Boolean(editing)} onClose={() => setEditing(null)} title="Edit Category Slot">
        {editing && (
          <form
            className="space-y-4"
            onSubmit={(e) => {
              e.preventDefault();
              saveMut.mutate(editing);
            }}
          >
            <div>
              <label className="mb-1 block text-xs uppercase tracking-[0.12em] text-ink-3">Category Name</label>
              <Input value={editing.name} onChange={(e) => setEditing({ ...editing, name: e.target.value })} required />
            </div>
            <div>
              <label className="mb-1 block text-xs uppercase tracking-[0.12em] text-ink-3">Description</label>
              <textarea
                rows={3}
                className="w-full border border-stone bg-paper px-3 py-2 text-sm"
                value={editing.description}
                onChange={(e) => setEditing({ ...editing, description: e.target.value })}
              />
            </div>
            <Button type="submit" disabled={saveMut.isPending}>Save Changes</Button>
          </form>
        )}
      </Modal>
    </div>
  );
}

export function AdminCollectionsPage() {
  const { data } = useQuery({
    queryKey: ['collections'],
    queryFn: () =>
      apiRequest<{ data: Array<{ id: string; title: string; slug: string; isFeatured: boolean; _count: { products: number } }> }>('/collections'),
  });
  return (
    <div>
      <PageHeader eyebrow="Merchandising" title="Collections" description="Editorial product groupings synchronized with storefront browsing." />
      <div className="grid gap-4 md:grid-cols-3">
        {(data?.data ?? []).map((c) => (
          <div key={c.id} className="border border-stone bg-paper p-5">
            <div className="flex items-center justify-between">
              <h3 className="font-serif text-xl">{c.title}</h3>
              {c.isFeatured && <Badge tone="glow">Featured</Badge>}
            </div>
            <p className="mt-2 text-xs text-ink-3">/{c.slug} · {c._count.products} products</p>
          </div>
        ))}
      </div>
    </div>
  );
}

export function AdminDimmerPage() {
  const qc = useQueryClient();
  const { data } = useQuery({
    queryKey: ['admin-products'],
    queryFn: () =>
      apiRequest<{
        data: Array<{
          id: string;
          title: string;
          dimmer?: { enabled: boolean; dayImageUrl?: string; nightImageUrl?: string } | null;
        }>;
      }>('/products?includeUnpublished=true&limit=100'),
  });
  const [selectedId, setSelectedId] = useState('');
  const [dayUrl, setDayUrl] = useState('/images/dimmer-day.jpg');
  const [nightUrl, setNightUrl] = useState('/images/dimmer-night.jpg');
  const [enabled, setEnabled] = useState(true);

  const saveMut = useMutation({
    mutationFn: () =>
      apiRequest(`/products/${selectedId}/dimmer`, {
        method: 'PUT',
        body: JSON.stringify({ enabled, dayImageUrl: dayUrl, nightImageUrl: nightUrl, minVal: 100, maxVal: 2000, initialVal: 100, step: 1 }),
      }),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['admin-products'] }),
  });

  return (
    <div>
      <PageHeader eyebrow="Signature Feature" title="LightDimmer Manager" description="Configure daylight and night room photographs for interactive crossfade dimming on product detail pages." />
      <div className="grid gap-6 lg:grid-cols-2">
        <div className="space-y-4 border border-stone bg-paper p-6">
          <div>
            <label className="mb-1 block text-xs uppercase tracking-[0.12em] text-ink-3">Product</label>
            <Select value={selectedId} onChange={(e) => setSelectedId(e.target.value)}>
              <option value="">Select a product...</option>
              {(data?.data ?? []).map((p) => (
                <option key={p.id} value={p.id}>
                  {p.title} {p.dimmer?.enabled ? '(Configured)' : ''}
                </option>
              ))}
            </Select>
          </div>
          <ImageDropzone
            label="Daylight Image"
            value={dayUrl}
            onChange={setDayUrl}
            hint="Drop the daytime photograph of the luminaire/room."
          />
          <ImageDropzone
            label="Night Illuminated Image"
            optional
            value={nightUrl}
            onChange={setNightUrl}
            hint="Drop the matching illuminated night photograph (or clear for Auto Simulated Glow)."
          />
          <label className="flex items-center gap-2 text-sm text-ink">
            <input type="checkbox" checked={enabled} onChange={(e) => setEnabled(e.target.checked)} />
            Enable interactive LightDimmer on storefront
          </label>
          <Button disabled={!selectedId || saveMut.isPending} onClick={() => saveMut.mutate()}>
            {saveMut.isPending ? 'Saving...' : 'Save Dimmer Configuration'}
          </Button>
          {saveMut.isSuccess && (
            <p className="flex items-center gap-1.5 text-xs text-emerald-700"><CheckCircle2 className="h-3.5 w-3.5" /> Saved to PostgreSQL.</p>
          )}
        </div>
        <div className="border border-stone bg-paper p-6">
          <p className="mb-3 text-[11px] uppercase tracking-[0.14em] text-ink-3">Preview Pairs</p>
          <div className="grid grid-cols-2 gap-4">
            <div>
              <img src={dayUrl} alt="Daylight preview" className="aspect-[16/9] w-full bg-paper-2 object-cover" />
              <p className="mt-2 text-xs text-ink-2">Daylight (100)</p>
            </div>
            <div>
              <img src={nightUrl} alt="Night preview" className="aspect-[16/9] w-full bg-night object-cover" />
              <p className="mt-2 text-xs text-ink-2">Night Illuminated (2000)</p>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
