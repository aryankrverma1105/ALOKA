export const PERMISSIONS = [
  // Products & Catalog
  { code: 'products.view', module: 'products', description: 'View products, variants, and technical specifications' },
  { code: 'products.edit', module: 'products', description: 'Edit local ALOKA product specifications and metadata' },
  { code: 'products.dimmer.edit', module: 'products', description: 'Configure and manage LightDimmer images and settings' },
  { code: 'categories.manage', module: 'products', description: 'Edit category names, descriptions, and imagery' },
  { code: 'collections.manage', module: 'products', description: 'Manage curated collections and product assignments' },

  // Inventory & Warehouses
  { code: 'inventory.view', module: 'inventory', description: 'View raw material and finished goods inventory balances' },
  { code: 'inventory.adjust', module: 'inventory', description: 'Perform stock receipts, issues, returns, and adjustments' },
  { code: 'inventory.transfer', module: 'inventory', description: 'Create and execute warehouse stock transfers' },
  { code: 'warehouses.manage', module: 'inventory', description: 'Create and configure warehouses and storage locations' },
  { code: 'raw_materials.manage', module: 'inventory', description: 'Create and update raw material records and reorder levels' },

  // Manufacturing & BOM
  { code: 'manufacturing.view', module: 'manufacturing', description: 'View manufacturing dashboards and operational metrics' },
  { code: 'bom.view', module: 'manufacturing', description: 'View Bills of Materials and version histories' },
  { code: 'bom.edit', module: 'manufacturing', description: 'Create and edit draft BOM versions and line items' },
  { code: 'bom.approve', module: 'manufacturing', description: 'Approve BOM versions for production release' },

  // Production Planning & Execution
  { code: 'production.view', module: 'production', description: 'View production plans, work centers, and schedules' },
  { code: 'production.plan', module: 'production', description: 'Create and update production plans and scheduling' },
  { code: 'work_orders.create', module: 'production', description: 'Create draft and planned work orders' },
  { code: 'work_orders.release', module: 'production', description: 'Release work orders to the production floor' },
  { code: 'work_orders.execute', module: 'production', description: 'Start, pause, resume, log output, consume material, and complete work orders' },
  { code: 'work_orders.adjust', module: 'production', description: 'Authorize production output exceeding planned quantity' },

  // Quality Control
  { code: 'quality.view', module: 'quality', description: 'View quality inspections, checklists, and defect records' },
  { code: 'quality.inspect', module: 'quality', description: 'Perform quality inspections and record defects or rework' },
  { code: 'quality.approve', module: 'quality', description: 'Approve finished goods batches for sellable inventory' },

  // Shopify Commerce Integration
  { code: 'shopify.orders.view', module: 'shopify', description: 'View synchronized Shopify orders and manufacturing demands' },
  { code: 'shopify.customers.view', module: 'shopify', description: 'View customer records linked to Shopify orders' },
  { code: 'shopify.sync.manage', module: 'shopify', description: 'Trigger product/inventory sync, mappings, and webhook retries' },

  // CMS & Content
  { code: 'cms.view', module: 'cms', description: 'View CMS pages, banners, navigation, and testimonials' },
  { code: 'cms.manage', module: 'cms', description: 'Edit and publish CMS pages, banners, and editorial sections' },

  // Reports
  { code: 'reports.view', module: 'reports', description: 'View operational manufacturing and inventory reports' },
  { code: 'reports.financial', module: 'reports', description: 'View financial, WIP valuation, and costing reports' },

  // Administration & Security
  { code: 'staff.view', module: 'staff', description: 'View staff directory and profiles' },
  { code: 'staff.manage', module: 'staff', description: 'Create, edit, deactivate staff and assign permission overrides' },
  { code: 'roles.manage', module: 'staff', description: 'Manage roles and role permission matrices' },
  { code: 'audit_logs.view', module: 'security', description: 'View system audit logs and activity history' },
  { code: 'settings.manage', module: 'security', description: 'Modify platform and integration settings' },
] as const;

export type PermissionCode = (typeof PERMISSIONS)[number]['code'];

export const SYSTEM_ROLES: Array<{
  name: string;
  slug: string;
  description: string;
  permissions: PermissionCode[];
}> = [
  {
    name: 'Order Manager',
    slug: 'order-manager',
    description: 'Manages synchronized Shopify orders, customer order inquiries, and demand allocations.',
    permissions: [
      'products.view',
      'inventory.view',
      'shopify.orders.view',
      'shopify.customers.view',
      'reports.view',
    ],
  },
  {
    name: 'Inventory Manager',
    slug: 'inventory-manager',
    description: 'Oversees raw materials, finished goods stock, warehouses, transfers, and Shopify stock reconciliation.',
    permissions: [
      'products.view',
      'inventory.view',
      'inventory.adjust',
      'inventory.transfer',
      'warehouses.manage',
      'raw_materials.manage',
      'manufacturing.view',
      'bom.view',
      'shopify.sync.manage',
      'reports.view',
    ],
  },
  {
    name: 'Manufacturing Manager',
    slug: 'manufacturing-manager',
    description: 'Leads BOM approvals, production planning, scheduling, work orders, and manufacturing performance.',
    permissions: [
      'products.view',
      'inventory.view',
      'inventory.adjust',
      'manufacturing.view',
      'bom.view',
      'bom.edit',
      'bom.approve',
      'production.view',
      'production.plan',
      'work_orders.create',
      'work_orders.release',
      'work_orders.execute',
      'work_orders.adjust',
      'quality.view',
      'shopify.orders.view',
      'reports.view',
      'reports.financial',
    ],
  },
  {
    name: 'Production Supervisor',
    slug: 'production-supervisor',
    description: 'Executes assigned floor work orders, tracks consumption, output, wastage, and defects.',
    permissions: [
      'products.view',
      'inventory.view',
      'manufacturing.view',
      'bom.view',
      'production.view',
      'work_orders.execute',
      'quality.view',
    ],
  },
  {
    name: 'Quality Inspector',
    slug: 'quality-inspector',
    description: 'Inspects completed production batches, records defects, and approves sellable finished goods.',
    permissions: [
      'products.view',
      'inventory.view',
      'manufacturing.view',
      'production.view',
      'quality.view',
      'quality.inspect',
      'quality.approve',
      'reports.view',
    ],
  },
  {
    name: 'Warehouse Operator',
    slug: 'warehouse-operator',
    description: 'Executes warehouse stock receipts, issues, picks, and inter-warehouse transfers.',
    permissions: [
      'products.view',
      'inventory.view',
      'inventory.adjust',
      'inventory.transfer',
      'production.view',
    ],
  },
  {
    name: 'Content Editor',
    slug: 'content-editor',
    description: 'Curates ALOKA editorial content, LightDimmer photography, collections, and category copy.',
    permissions: [
      'products.view',
      'products.edit',
      'products.dimmer.edit',
      'categories.manage',
      'collections.manage',
      'cms.view',
      'cms.manage',
    ],
  },
  {
    name: 'Customer Support',
    slug: 'customer-support',
    description: 'Supports customers with order status, product technical specifications, and inquiries.',
    permissions: [
      'products.view',
      'shopify.orders.view',
      'shopify.customers.view',
    ],
  },
];
