import React, { useState } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { apiRequest, formatINR, formatDate } from '../../lib/api';
import { Badge, Button, KpiStat, Modal, PageHeader, Input, Select, StatusBanner } from '../../components/ui/Primitives';

// 1. Raw Materials
export function AdminRawMaterialsPage() {
  const { data } = useQuery({
    queryKey: ['raw-materials'],
    queryFn: () =>
      apiRequest<{
        data: Array<{
          id: string;
          sku: string;
          name: string;
          unitCostPaise: number;
          reorderLevel: string | number;
          preferredSupplier?: string | null;
          totalOnHand: number;
          available: number;
          isLowStock: boolean;
          unit: { symbol: string };
          category?: { name: string } | null;
        }>;
      }>('/raw-materials?limit=100'),
  });

  return (
    <div>
      <PageHeader
        eyebrow="Manufacturing Inventory"
        title="Raw Materials"
        description="Track opening stock, receipts, issues, wastage, and reorder thresholds. Negative stock is strictly prevented by database transactions."
      />
      <div className="overflow-x-auto border border-stone bg-paper">
        <table className="w-full text-left text-sm">
          <thead className="border-b border-stone bg-paper-2 text-[11px] uppercase tracking-[0.12em] text-ink-3">
            <tr>
              <th className="px-5 py-3">SKU</th>
              <th className="px-5 py-3">Material</th>
              <th className="px-5 py-3">Category</th>
              <th className="px-5 py-3">Unit Cost</th>
              <th className="px-5 py-3">Available</th>
              <th className="px-5 py-3">Reorder</th>
              <th className="px-5 py-3">Status</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-stone/60">
            {(data?.data ?? []).map((rm) => (
              <tr key={rm.id}>
                <td className="px-5 py-3 font-mono text-xs">{rm.sku}</td>
                <td className="px-5 py-3 font-medium text-ink">
                  {rm.name}
                  <p className="text-xs font-normal text-ink-3">{rm.preferredSupplier || '—'}</p>
                </td>
                <td className="px-5 py-3 text-ink-2">{rm.category?.name || '—'}</td>
                <td className="px-5 py-3 tabular-nums">{formatINR(rm.unitCostPaise)}</td>
                <td className="px-5 py-3 tabular-nums font-medium">{rm.available} {rm.unit.symbol}</td>
                <td className="px-5 py-3 tabular-nums text-ink-3">{Number(rm.reorderLevel)} {rm.unit.symbol}</td>
                <td className="px-5 py-3">
                  <Badge tone={rm.isLowStock ? 'danger' : 'success'}>{rm.isLowStock ? 'Low Stock' : 'Healthy'}</Badge>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}

// 2. Bills of Materials (Versioned & Approval-Gated)
export function AdminBomPage() {
  const qc = useQueryClient();
  const { data } = useQuery({
    queryKey: ['boms'],
    queryFn: () =>
      apiRequest<{
        data: Array<{
          id: string;
          code: string;
          name: string;
          product: { title: string };
          variant?: { sku: string; title: string } | null;
          versions: Array<{
            id: string;
            versionNumber: number;
            label: string;
            status: string;
            laborCostPaise: number;
            overheadPaise: number;
            items: Array<{ id: string; quantity: string; wastagePercent: string; rawMaterial: { sku: string; name: string; unitCostPaise: number }; unit: { symbol: string } }>;
          }>;
        }>;
      }>('/bom'),
  });

  const approveMut = useMutation({
    mutationFn: (versionId: string) => apiRequest(`/bom/versions/${versionId}/approve`, { method: 'POST' }),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['boms'] }),
  });

  return (
    <div>
      <PageHeader
        eyebrow="Engineering"
        title="Bills of Materials"
        description="Only APPROVED BOM versions can be released into production work orders."
      />
      <div className="space-y-6">
        {(data?.data ?? []).map((bom) => (
          <div key={bom.id} className="border border-stone bg-paper">
            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-stone bg-paper-2/60 px-6 py-4">
              <div>
                <p className="text-[11px] uppercase tracking-[0.14em] text-ink-3">{bom.code}</p>
                <h2 className="font-serif text-2xl text-ink">{bom.name}</h2>
                <p className="text-xs text-ink-2">{bom.product.title} {bom.variant ? `· ${bom.variant.sku}` : ''}</p>
              </div>
            </div>
            {bom.versions.map((ver) => (
              <div key={ver.id} className="p-6">
                <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
                  <div className="flex items-center gap-3">
                    <span className="font-medium text-ink">v{ver.versionNumber} — {ver.label}</span>
                    <Badge tone={ver.status === 'APPROVED' ? 'success' : 'warning'}>{ver.status}</Badge>
                  </div>
                  <div className="flex items-center gap-4 text-xs text-ink-2">
                    <span>Labor: {formatINR(ver.laborCostPaise)}</span>
                    <span>Overhead: {formatINR(ver.overheadPaise)}</span>
                    {ver.status !== 'APPROVED' && (
                      <Button size="sm" onClick={() => approveMut.mutate(ver.id)}>Approve for Production</Button>
                    )}
                  </div>
                </div>
                <table className="w-full text-left text-xs">
                  <thead className="border-y border-stone/70 text-[10px] uppercase tracking-[0.12em] text-ink-3">
                    <tr>
                      <th className="py-2">Component</th>
                      <th className="py-2">SKU</th>
                      <th className="py-2">Qty</th>
                      <th className="py-2">Wastage</th>
                      <th className="py-2">Unit Cost</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-stone/40">
                    {ver.items.map((item) => (
                      <tr key={item.id}>
                        <td className="py-2.5 text-ink">{item.rawMaterial.name}</td>
                        <td className="py-2.5 font-mono text-ink-3">{item.rawMaterial.sku}</td>
                        <td className="py-2.5 tabular-nums">{Number(item.quantity)} {item.unit.symbol}</td>
                        <td className="py-2.5 tabular-nums">{Number(item.wastagePercent)}%</td>
                        <td className="py-2.5 tabular-nums">{formatINR(item.rawMaterial.unitCostPaise)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            ))}
          </div>
        ))}
      </div>
    </div>
  );
}

// 3. Warehouses
export function AdminWarehousesPage() {
  const { data } = useQuery({
    queryKey: ['warehouses'],
    queryFn: () =>
      apiRequest<{
        data: Array<{
          id: string;
          code: string;
          name: string;
          city?: string;
          state?: string;
          address?: string;
          isDefault: boolean;
          locations: Array<{ id: string; code: string; name: string; zone?: string }>;
          shopifyLocationMappings: Array<{ shopifyLocationName: string }>;
        }>;
      }>('/warehouses'),
  });
  return (
    <div>
      <PageHeader eyebrow="Storage Network" title="Warehouses & Locations" description="Manage factories, fulfillment hubs, bin locations, and explicit Shopify location mappings." />
      <div className="grid gap-5 md:grid-cols-2">
        {(data?.data ?? []).map((w) => (
          <div key={w.id} className="border border-stone bg-paper p-6">
            <div className="flex items-center justify-between">
              <Badge tone="neutral">{w.code}</Badge>
              {w.isDefault && <Badge tone="glow">Default Factory</Badge>}
            </div>
            <h2 className="mt-3 font-serif text-2xl">{w.name}</h2>
            <p className="mt-1 text-sm text-ink-2">{w.address || `${w.city}, ${w.state}`}</p>
            <div className="mt-5 border-t border-stone pt-4">
              <p className="mb-2 text-[11px] uppercase tracking-[0.12em] text-ink-3">Storage Bins</p>
              <div className="flex flex-wrap gap-2">
                {w.locations.map((loc) => (
                  <span key={loc.id} className="border border-stone bg-paper-2 px-2.5 py-1 text-xs">
                    {loc.code} · {loc.name}
                  </span>
                ))}
              </div>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}

// 4. Inventory & Movement Ledger
export function AdminInventoryPage({ mode = 'ALL' }: { mode?: 'ALL' | 'FINISHED_GOOD' }) {
  const qc = useQueryClient();
  const { data: balRes } = useQuery({
    queryKey: ['inventory-balances', mode],
    queryFn: () =>
      apiRequest<{
        data: Array<{
          id: string;
          itemType: string;
          onHandQty: number;
          reservedQty: number;
          quarantineQty: number;
          availableQty: number;
          warehouse: { code: string; name: string };
          rawMaterial?: { sku: string; name: string; unit: { symbol: string } } | null;
          variant?: { sku: string; title: string; product: { title: string } } | null;
        }>;
      }>(`/inventory/balances${mode === 'FINISHED_GOOD' ? '?itemType=FINISHED_GOOD' : ''}`),
  });
  const { data: movRes } = useQuery({
    queryKey: ['inventory-movements', mode],
    queryFn: () =>
      apiRequest<{
        data: Array<{
          id: string;
          movementType: string;
          quantity: string;
          balanceAfter: string;
          notes?: string;
          createdAt: string;
          warehouse: { code: string };
          rawMaterial?: { sku: string; name: string } | null;
          variant?: { sku: string } | null;
        }>;
      }>(`/inventory/movements?limit=30${mode === 'FINISHED_GOOD' ? '&itemType=FINISHED_GOOD' : ''}`),
  });

  const [adjustOpen, setAdjustOpen] = useState(false);
  const { data: whRes } = useQuery({ queryKey: ['warehouses'], queryFn: () => apiRequest<{ data: Array<{ id: string; name: string }> }>('/warehouses') });
  const { data: rmRes } = useQuery({ queryKey: ['raw-materials'], queryFn: () => apiRequest<{ data: Array<{ id: string; name: string; sku: string }> }>('/raw-materials?limit=100') });
  const [form, setForm] = useState({ warehouseId: '', rawMaterialId: '', movementType: 'RECEIPT', quantity: '10', notes: '' });
  const [err, setErr] = useState<string | null>(null);

  const adjustMut = useMutation({
    mutationFn: () =>
      apiRequest('/inventory/adjust', {
        method: 'POST',
        body: JSON.stringify({
          warehouseId: form.warehouseId,
          itemType: 'RAW_MATERIAL',
          rawMaterialId: form.rawMaterialId,
          movementType: form.movementType,
          quantity: Number(form.quantity),
          notes: form.notes,
        }),
      }),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['inventory-balances'] });
      qc.invalidateQueries({ queryKey: ['inventory-movements'] });
      qc.invalidateQueries({ queryKey: ['raw-materials'] });
      setAdjustOpen(false);
      setErr(null);
    },
    onError: (e: Error) => setErr(e.message),
  });

  return (
    <div>
      <PageHeader
        eyebrow={mode === 'FINISHED_GOOD' ? 'Sellable Stock' : 'Stock Ledger'}
        title={mode === 'FINISHED_GOOD' ? 'Finished Goods Inventory' : 'Inventory Balances & Movements'}
        description="Every stock mutation creates an immutable transaction ledger record. Defective units are never added to sellable inventory."
        actions={
          mode === 'ALL' && (
            <Button onClick={() => setAdjustOpen(true)}>Record Stock Movement</Button>
          )
        }
      />
      <div className="overflow-x-auto border border-stone bg-paper">
        <table className="w-full text-left text-sm">
          <thead className="border-b border-stone bg-paper-2 text-[11px] uppercase tracking-[0.12em] text-ink-3">
            <tr>
              <th className="px-5 py-3">Item</th>
              <th className="px-5 py-3">Type</th>
              <th className="px-5 py-3">Warehouse</th>
              <th className="px-5 py-3">On Hand</th>
              <th className="px-5 py-3">Reserved</th>
              <th className="px-5 py-3">Available</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-stone/60">
            {(balRes?.data ?? []).map((b) => (
              <tr key={b.id}>
                <td className="px-5 py-3">
                  <p className="font-medium text-ink">
                    {b.itemType === 'RAW_MATERIAL' ? b.rawMaterial?.name : `${b.variant?.product.title} — ${b.variant?.title}`}
                  </p>
                  <p className="font-mono text-[11px] text-ink-3">
                    {b.itemType === 'RAW_MATERIAL' ? b.rawMaterial?.sku : b.variant?.sku}
                  </p>
                </td>
                <td className="px-5 py-3"><Badge tone={b.itemType === 'FINISHED_GOOD' ? 'glow' : 'neutral'}>{b.itemType}</Badge></td>
                <td className="px-5 py-3 text-ink-2">{b.warehouse.code}</td>
                <td className="px-5 py-3 tabular-nums">{b.onHandQty}</td>
                <td className="px-5 py-3 tabular-nums text-amber-800">{b.reservedQty}</td>
                <td className="px-5 py-3 tabular-nums font-medium">{b.availableQty}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <h2 className="mb-4 mt-10 font-serif text-2xl">Recent Movement Ledger</h2>
      <div className="overflow-x-auto border border-stone bg-paper">
        <table className="w-full text-left text-xs">
          <thead className="border-b border-stone bg-paper-2 text-[10px] uppercase tracking-[0.12em] text-ink-3">
            <tr>
              <th className="px-4 py-2.5">Date</th>
              <th className="px-4 py-2.5">Movement</th>
              <th className="px-4 py-2.5">SKU</th>
              <th className="px-4 py-2.5">Qty</th>
              <th className="px-4 py-2.5">Balance After</th>
              <th className="px-4 py-2.5">Notes</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-stone/50">
            {(movRes?.data ?? []).map((m) => (
              <tr key={m.id}>
                <td className="px-4 py-2.5 text-ink-3">{formatDate(m.createdAt)}</td>
                <td className="px-4 py-2.5"><Badge tone="neutral">{m.movementType}</Badge></td>
                <td className="px-4 py-2.5 font-mono">{m.rawMaterial?.sku || m.variant?.sku}</td>
                <td className="px-4 py-2.5 tabular-nums">{Number(m.quantity)}</td>
                <td className="px-4 py-2.5 tabular-nums">{Number(m.balanceAfter)}</td>
                <td className="px-4 py-2.5 text-ink-2">{m.notes || '—'}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <Modal open={adjustOpen} onClose={() => setAdjustOpen(false)} title="Record Raw Material Movement">
        <form
          className="space-y-4"
          onSubmit={(e) => {
            e.preventDefault();
            adjustMut.mutate();
          }}
        >
          {err && <StatusBanner tone="danger">{err}</StatusBanner>}
          <div>
            <label className="mb-1 block text-xs uppercase tracking-[0.12em] text-ink-3">Warehouse</label>
            <Select required value={form.warehouseId} onChange={(e) => setForm({ ...form, warehouseId: e.target.value })}>
              <option value="">Select warehouse</option>
              {(whRes?.data ?? []).map((w) => <option key={w.id} value={w.id}>{w.name}</option>)}
            </Select>
          </div>
          <div>
            <label className="mb-1 block text-xs uppercase tracking-[0.12em] text-ink-3">Raw Material</label>
            <Select required value={form.rawMaterialId} onChange={(e) => setForm({ ...form, rawMaterialId: e.target.value })}>
              <option value="">Select material</option>
              {(rmRes?.data ?? []).map((r) => <option key={r.id} value={r.id}>{r.sku} — {r.name}</option>)}
            </Select>
          </div>
          <div className="grid grid-cols-2 gap-4">
            <div>
              <label className="mb-1 block text-xs uppercase tracking-[0.12em] text-ink-3">Type</label>
              <Select value={form.movementType} onChange={(e) => setForm({ ...form, movementType: e.target.value })}>
                <option value="RECEIPT">Receipt (+)</option>
                <option value="RETURN">Return (+)</option>
                <option value="ADJUSTMENT_IN">Adjustment In (+)</option>
                <option value="ISSUE">Issue (-)</option>
                <option value="WASTAGE">Wastage (-)</option>
                <option value="ADJUSTMENT_OUT">Adjustment Out (-)</option>
              </Select>
            </div>
            <div>
              <label className="mb-1 block text-xs uppercase tracking-[0.12em] text-ink-3">Quantity</label>
              <Input type="number" min="0.01" step="0.01" required value={form.quantity} onChange={(e) => setForm({ ...form, quantity: e.target.value })} />
            </div>
          </div>
          <div>
            <label className="mb-1 block text-xs uppercase tracking-[0.12em] text-ink-3">Notes</label>
            <Input value={form.notes} onChange={(e) => setForm({ ...form, notes: e.target.value })} placeholder="PO / challan reference..." />
          </div>
          <Button type="submit" disabled={adjustMut.isPending}>Commit Transaction</Button>
        </form>
      </Modal>
    </div>
  );
}

// 5. Production Plans
export function AdminProductionPlansPage() {
  const { data } = useQuery({
    queryKey: ['production-plans'],
    queryFn: () =>
      apiRequest<{
        data: Array<{
          id: string;
          planNumber: string;
          title: string;
          targetQuantity: number;
          plannedStart: string;
          plannedEnd: string;
          priority: string;
          status: string;
          materialReady: boolean;
          variant: { sku: string; product: { title: string } };
          _count: { workOrders: number };
        }>;
      }>('/production/plans'),
  });
  return (
    <div>
      <PageHeader eyebrow="Planning" title="Production Plans" description="Target quantities automatically verify material readiness against approved BOM versions." />
      <div className="overflow-x-auto border border-stone bg-paper">
        <table className="w-full text-left text-sm">
          <thead className="border-b border-stone bg-paper-2 text-[11px] uppercase tracking-[0.12em] text-ink-3">
            <tr>
              <th className="px-5 py-3">Plan #</th>
              <th className="px-5 py-3">Title & Product</th>
              <th className="px-5 py-3">Target Qty</th>
              <th className="px-5 py-3">Window</th>
              <th className="px-5 py-3">Materials</th>
              <th className="px-5 py-3">Status</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-stone/60">
            {(data?.data ?? []).map((p) => (
              <tr key={p.id}>
                <td className="px-5 py-3 font-mono text-xs">{p.planNumber}</td>
                <td className="px-5 py-3">
                  <p className="font-medium text-ink">{p.title}</p>
                  <p className="text-xs text-ink-3">{p.variant.product.title} · {p.variant.sku}</p>
                </td>
                <td className="px-5 py-3 tabular-nums">{p.targetQuantity}</td>
                <td className="px-5 py-3 text-xs text-ink-2">{formatDate(p.plannedStart)} → {formatDate(p.plannedEnd)}</td>
                <td className="px-5 py-3"><Badge tone={p.materialReady ? 'success' : 'warning'}>{p.materialReady ? 'Ready' : 'Shortage'}</Badge></td>
                <td className="px-5 py-3"><Badge tone="neutral">{p.status}</Badge></td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}

// 6. Work Orders & Floor Execution
export function WorkOrdersPage({ mineOnly = false }: { mineOnly?: boolean }) {
  const qc = useQueryClient();
  const { data } = useQuery({
    queryKey: ['work-orders', mineOnly],
    queryFn: () =>
      apiRequest<{
        data: Array<{
          id: string;
          workOrderNumber: string;
          plannedQuantity: number;
          authorizedQuantity: number;
          completedQuantity: number;
          rejectedQuantity: number;
          priority: string;
          status: string;
          plannedStart: string;
          plannedEnd: string;
          wipValuePaise: number;
          variant: { sku: string; title: string; product: { title: string } };
          workCenter?: { name: string; code: string } | null;
          assignedTo?: { name: string } | null;
        }>;
      }>(`/work-orders${mineOnly ? '?mine=true' : ''}`),
  });
  const [msg, setMsg] = useState<string | null>(null);

  const actionMut = useMutation({
    mutationFn: ({ id, action, body }: { id: string; action: string; body?: unknown }) =>
      apiRequest(`/work-orders/${id}/${action}`, { method: 'POST', body: body ? JSON.stringify(body) : undefined }),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['work-orders'] });
      qc.invalidateQueries({ queryKey: ['qc-inspections'] });
      setMsg('Work order updated.');
    },
    onError: (e: Error) => setMsg(e.message),
  });

  return (
    <div>
      <PageHeader
        eyebrow={mineOnly ? 'Shop Floor' : 'Execution'}
        title={mineOnly ? 'My Assigned Work Orders' : 'Production Work Orders'}
        description="Output recorded here enters quarantined production batches pending mandatory Quality Control approval."
      />
      {msg && <div className="mb-5"><StatusBanner tone="info">{msg}</StatusBanner></div>}
      <div className="space-y-4">
        {(data?.data ?? []).map((wo) => (
          <div key={wo.id} className="border border-stone bg-paper p-5">
            <div className="flex flex-wrap items-start justify-between gap-4">
              <div>
                <div className="flex items-center gap-2.5">
                  <span className="font-mono text-xs text-ink-3">{wo.workOrderNumber}</span>
                  <Badge tone={wo.status === 'IN_PROGRESS' ? 'glow' : wo.status === 'COMPLETED' ? 'success' : 'neutral'}>{wo.status}</Badge>
                  <Badge tone={wo.priority === 'HIGH' || wo.priority === 'URGENT' ? 'warning' : 'neutral'}>{wo.priority}</Badge>
                </div>
                <h3 className="mt-2 font-serif text-2xl text-ink">{wo.variant.product.title}</h3>
                <p className="text-xs text-ink-2">
                  {wo.variant.title} ({wo.variant.sku}) · {wo.workCenter?.name || 'Unassigned center'} · Lead: {wo.assignedTo?.name || 'Unassigned'}
                </p>
              </div>
              <div className="text-right">
                <p className="font-serif text-2xl tabular-nums text-ink">
                  {wo.completedQuantity} / {wo.plannedQuantity}
                </p>
                <p className="text-[11px] uppercase tracking-[0.12em] text-ink-3">Due {formatDate(wo.plannedEnd)}</p>
              </div>
            </div>
            <div className="mt-4 h-1.5 w-full bg-paper-2">
              <div
                className="h-full bg-glow transition-all"
                style={{ width: `${Math.min(100, Math.round((wo.completedQuantity / Math.max(1, wo.plannedQuantity)) * 100))}%` }}
              />
            </div>
            <div className="mt-4 flex flex-wrap gap-2">
              {wo.status === 'PLANNED' && (
                <Button size="sm" variant="secondary" onClick={() => actionMut.mutate({ id: wo.id, action: 'release' })}>Release to Floor</Button>
              )}
              {['RELEASED', 'ON_HOLD'].includes(wo.status) && (
                <Button size="sm" onClick={() => actionMut.mutate({ id: wo.id, action: 'start' })}>Start / Resume</Button>
              )}
              {wo.status === 'IN_PROGRESS' && (
                <>
                  <Button size="sm" variant="secondary" onClick={() => actionMut.mutate({ id: wo.id, action: 'pause', body: { reason: 'Shift pause' } })}>Pause</Button>
                  {wo.completedQuantity < wo.authorizedQuantity && (
                    <Button
                      size="sm"
                      variant="glow"
                      onClick={() => actionMut.mutate({ id: wo.id, action: 'output', body: { producedQuantity: 1, rejectedQuantity: 0 } })}
                    >
                      Log +1 Unit Output (→ QC)
                    </Button>
                  )}
                </>
              )}
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}

// 7. Production Scheduling Board
export function ScheduleBoardPage() {
  const { data } = useQuery({
    queryKey: ['work-centers'],
    queryFn: () =>
      apiRequest<{
        data: Array<{
          id: string;
          code: string;
          name: string;
          capacityPerDay: number;
          workOrders: Array<{ id: string; workOrderNumber: string; plannedQuantity: number; status: string; plannedEnd: string; priority: string; variant: { product: { title: string } } }>;
        }>;
      }>('/production/work-centers'),
  });
  return (
    <div>
      <PageHeader eyebrow="Capacity & Shifts" title="Production Scheduling Board" description="Visual work center load across metal fabrication, finishing, assembly, and optical QA." />
      <div className="grid gap-5 md:grid-cols-2 lg:grid-cols-4">
        {(data?.data ?? []).map((wc) => (
          <div key={wc.id} className="border border-stone bg-paper-2/50 p-4">
            <div className="mb-4 border-b border-stone pb-3">
              <p className="text-[10px] uppercase tracking-[0.14em] text-ink-3">{wc.code} · {wc.capacityPerDay}/day cap</p>
              <h2 className="mt-1 font-serif text-lg text-ink">{wc.name}</h2>
            </div>
            <div className="space-y-3">
              {wc.workOrders.length === 0 ? (
                <p className="py-6 text-center text-xs text-ink-3">No active jobs</p>
              ) : (
                wc.workOrders.map((wo) => (
                  <div key={wo.id} className="border border-stone bg-paper p-3">
                    <div className="flex items-center justify-between">
                      <span className="font-mono text-[10px] text-ink-3">{wo.workOrderNumber}</span>
                      <Badge tone={wo.status === 'IN_PROGRESS' ? 'glow' : 'neutral'}>{wo.status}</Badge>
                    </div>
                    <p className="mt-1.5 text-sm font-medium text-ink">{wo.variant.product.title}</p>
                    <p className="mt-1 text-xs text-ink-2">Qty {wo.plannedQuantity} · Due {formatDate(wo.plannedEnd)}</p>
                  </div>
                ))
              )}
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}

// 8. Quality Control & Batch Approval Gate
export function QualityControlPage() {
  const qc = useQueryClient();
  const { data } = useQuery({
    queryKey: ['qc-inspections'],
    queryFn: () =>
      apiRequest<{
        data: Array<{
          id: string;
          inspectionNumber: string;
          status: string;
          passedQuantity: number;
          failedQuantity: number;
          batch: {
            batchCode: string;
            producedQuantity: number;
            releasedToStock: boolean;
            variant: { sku: string; product: { title: string } };
            workOrder: { workOrderNumber: string };
          };
          checklistItems: Array<{ id: string; criterion: string; category: string; result: string }>;
        }>;
      }>('/quality/inspections'),
  });

  const approveMut = useMutation({
    mutationFn: ({ id, passedQty, status }: { id: string; passedQty: number; status: 'PASS' | 'FAIL' | 'REWORK' }) =>
      apiRequest(`/quality/inspections/${id}/approve`, {
        method: 'POST',
        body: JSON.stringify({
          status,
          passedQuantity: status === 'PASS' ? passedQty : 0,
          failedQuantity: status === 'FAIL' ? passedQty : 0,
          reworkQuantity: status === 'REWORK' ? passedQty : 0,
        }),
      }),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['qc-inspections'] });
      qc.invalidateQueries({ queryKey: ['inventory-balances'] });
    },
  });

  return (
    <div>
      <PageHeader
        eyebrow="Batch Protection"
        title="Quality Control Inspections"
        description="Defective or pending batches are strictly quarantined. Only approved passed units release into sellable Finished Goods and Shopify inventory."
      />
      <div className="space-y-5">
        {(data?.data ?? []).map((ins) => (
          <div key={ins.id} className="border border-stone bg-paper p-6">
            <div className="flex flex-wrap items-start justify-between gap-4">
              <div>
                <div className="flex items-center gap-2.5">
                  <span className="font-mono text-xs text-ink-3">{ins.inspectionNumber}</span>
                  <Badge tone={ins.status === 'PASS' ? 'success' : ins.status === 'FAIL' ? 'danger' : 'warning'}>{ins.status}</Badge>
                  {ins.batch.releasedToStock && <Badge tone="glow">Released to Stock</Badge>}
                </div>
                <h3 className="mt-2 font-serif text-2xl text-ink">{ins.batch.variant.product.title}</h3>
                <p className="text-xs text-ink-2">
                  Batch {ins.batch.batchCode} · WO {ins.batch.workOrder.workOrderNumber} · Qty: {ins.batch.producedQuantity}
                </p>
              </div>
              {!ins.batch.releasedToStock && (
                <div className="flex gap-2">
                  <Button size="sm" onClick={() => approveMut.mutate({ id: ins.id, passedQty: ins.batch.producedQuantity, status: 'PASS' })}>
                    Approve & Release Batch
                  </Button>
                  <Button size="sm" variant="secondary" onClick={() => approveMut.mutate({ id: ins.id, passedQty: ins.batch.producedQuantity, status: 'REWORK' })}>
                    Mark Rework
                  </Button>
                  <Button size="sm" variant="danger" onClick={() => approveMut.mutate({ id: ins.id, passedQty: ins.batch.producedQuantity, status: 'FAIL' })}>
                    Reject Batch
                  </Button>
                </div>
              )}
            </div>
            <div className="mt-5 grid gap-2 md:grid-cols-2">
              {ins.checklistItems.map((c) => (
                <div key={c.id} className="flex items-center justify-between border border-stone/60 bg-paper-2/40 px-3 py-2 text-xs">
                  <span>{c.criterion}</span>
                  <Badge tone={c.result === 'PASS' ? 'success' : c.result === 'FAIL' ? 'danger' : 'neutral'}>{c.result}</Badge>
                </div>
              ))}
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
