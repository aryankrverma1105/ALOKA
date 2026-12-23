import 'dotenv/config';
import bcrypt from 'bcryptjs';
import {
  PrismaClient,
  UserType,
  ProductSource,
  InventoryItemType,
  InventoryMovementType,
  BomStatus,
  ProductionPlanStatus,
  WorkOrderStatus,
  PriorityLevel,
  QualityStatus,
  DemandStatus,
  CmsPageStatus,
} from '@prisma/client';
import { PERMISSIONS, SYSTEM_ROLES, DEFAULT_SIX_CATEGORIES } from '@aloka/shared';

const prisma = new PrismaClient();

async function main() {
  console.log('Seeding ALOKA PostgreSQL database (idempotent)...');

  const bcryptRounds = Number(process.env.BCRYPT_ROUNDS || 12);
  const adminEmail = (process.env.SEED_ADMIN_EMAIL || 'admin@aloka.in').toLowerCase();
  const adminPassword = process.env.SEED_ADMIN_PASSWORD || 'AlokaAdmin#2026!';
  const staffDefaultPassword = process.env.SEED_STAFF_DEFAULT_PASSWORD || 'AlokaTemp#2026!';

  // 1. Permissions
  const permissionMap = new Map<string, string>();
  for (const perm of PERMISSIONS) {
    const row = await prisma.permission.upsert({
      where: { code: perm.code },
      update: { module: perm.module, description: perm.description },
      create: { code: perm.code, module: perm.module, description: perm.description },
    });
    permissionMap.set(perm.code, row.id);
  }
  console.log(`  ✓ ${permissionMap.size} permissions synced`);

  // 2. System Roles & RolePermission mappings
  const roleMap = new Map<string, string>();
  for (const roleDef of SYSTEM_ROLES) {
    const role = await prisma.role.upsert({
      where: { slug: roleDef.slug },
      update: { name: roleDef.name, description: roleDef.description, isSystem: true },
      create: { name: roleDef.name, slug: roleDef.slug, description: roleDef.description, isSystem: true },
    });
    roleMap.set(roleDef.slug, role.id);

    for (const permCode of roleDef.permissions) {
      const permissionId = permissionMap.get(permCode);
      if (!permissionId) continue;
      await prisma.rolePermission.upsert({
        where: { roleId_permissionId: { roleId: role.id, permissionId } },
        update: {},
        create: { roleId: role.id, permissionId },
      });
    }
  }
  console.log(`  ✓ ${roleMap.size} system roles synced`);

  // 3. Admin User
  const adminHash = await bcrypt.hash(adminPassword, bcryptRounds);
  const adminUser = await prisma.user.upsert({
    where: { email: adminEmail },
    update: { name: 'ALOKA Administrator', userType: UserType.ADMIN, isActive: true },
    create: {
      email: adminEmail,
      name: 'ALOKA Administrator',
      passwordHash: adminHash,
      userType: UserType.ADMIN,
      isActive: true,
      mustChangePassword: false,
    },
  });
  console.log(`  ✓ Admin account ready (${adminUser.email})`);

  // 4. Work Centers
  const workCenterDefs = [
    { code: 'WC-FAB', name: 'Metal Spinning & Fabrication', capacityPerDay: 20, description: 'CNC spinning, turning, brass bending, and structural mounting.' },
    { code: 'WC-FIN', name: 'Surface Finishing & Anodizing', capacityPerDay: 25, description: 'Powder coating, limewash ceramic glaze inspection, and brushed brass treatment.' },
    { code: 'WC-ASM', name: 'Electrical Assembly & Wiring', capacityPerDay: 30, description: 'LED engine mounting, driver pairing, braided linen cable termination.' },
    { code: 'WC-QC', name: 'Optical Testing & Final Packing', capacityPerDay: 40, description: 'Photometric CCT/CRI check, insulation hi-pot test, and bespoke crate packing.' },
  ];
  const workCenterMap = new Map<string, string>();
  for (const wc of workCenterDefs) {
    const row = await prisma.workCenter.upsert({
      where: { code: wc.code },
      update: { name: wc.name, capacityPerDay: wc.capacityPerDay, description: wc.description },
      create: {
        ...wc,
        shiftCalendar: { days: ['MON', 'TUE', 'WED', 'THU', 'FRI', 'SAT'], hours: '09:00-18:00' },
      },
    });
    workCenterMap.set(wc.code, row.id);
  }
  console.log(`  ✓ ${workCenterMap.size} work centers synced`);

  // 5. Initial Staff Users
  const staffHash = await bcrypt.hash(staffDefaultPassword, bcryptRounds);
  const staffSeeds = [
    {
      email: 'manufacturing@aloka.in',
      name: 'Rohan Kulkarni',
      code: 'EMP-101',
      department: 'Production',
      designation: 'Manufacturing Manager',
      roleSlug: 'manufacturing-manager',
      workCenterCode: 'WC-ASM',
    },
    {
      email: 'supervisor@aloka.in',
      name: 'Ananya Nair',
      code: 'EMP-102',
      department: 'Shop Floor',
      designation: 'Production Supervisor',
      roleSlug: 'production-supervisor',
      workCenterCode: 'WC-FAB',
    },
    {
      email: 'quality@aloka.in',
      name: 'Vikram Deshmukh',
      code: 'EMP-103',
      department: 'Quality Assurance',
      designation: 'Lead Quality Inspector',
      roleSlug: 'quality-inspector',
      workCenterCode: 'WC-QC',
    },
    {
      email: 'inventory@aloka.in',
      name: 'Meera Iyer',
      code: 'EMP-104',
      department: 'Supply Chain',
      designation: 'Inventory Manager',
      roleSlug: 'inventory-manager',
      workCenterCode: null,
    },
  ];
  const staffUserMap = new Map<string, string>();
  for (const s of staffSeeds) {
    const user = await prisma.user.upsert({
      where: { email: s.email },
      update: { name: s.name, userType: UserType.STAFF, isActive: true },
      create: {
        email: s.email,
        name: s.name,
        passwordHash: staffHash,
        userType: UserType.STAFF,
        isActive: true,
        mustChangePassword: false,
      },
    });
    staffUserMap.set(s.code, user.id);

    const roleId = roleMap.get(s.roleSlug)!;
    const workCenterId = s.workCenterCode ? workCenterMap.get(s.workCenterCode) || null : null;
    await prisma.staffProfile.upsert({
      where: { userId: user.id },
      update: { employeeCode: s.code, department: s.department, designation: s.designation, roleId, workCenterId },
      create: {
        userId: user.id,
        employeeCode: s.code,
        department: s.department,
        designation: s.designation,
        roleId,
        workCenterId,
      },
    });
  }
  console.log(`  ✓ ${staffUserMap.size} staff accounts ready`);

  // 6. Units of Measure
  const uomDefs = [
    { code: 'PCS', name: 'Pieces', symbol: 'pcs' },
    { code: 'M', name: 'Meters', symbol: 'm' },
    { code: 'KG', name: 'Kilograms', symbol: 'kg' },
    { code: 'G', name: 'Grams', symbol: 'g' },
    { code: 'SET', name: 'Sets', symbol: 'set' },
    { code: 'BOX', name: 'Boxes', symbol: 'box' },
  ];
  const uomMap = new Map<string, string>();
  for (const u of uomDefs) {
    const row = await prisma.unitOfMeasure.upsert({
      where: { code: u.code },
      update: { name: u.name, symbol: u.symbol },
      create: u,
    });
    uomMap.set(u.code, row.id);
  }

  // 7. Preserved Six Categories (Editable via Admin)
  const categoryImages = [
    '/images/hero-aloka.jpg',
    '/images/product-floor.jpg',
    '/images/product-pendant.jpg',
    '/images/product-sconce.jpg',
    '/images/dimmer-day.jpg',
    '/images/dimmer-night.jpg',
  ];
  const categoryMap = new Map<string, string>();
  for (let i = 0; i < DEFAULT_SIX_CATEGORIES.length; i++) {
    const c = DEFAULT_SIX_CATEGORIES[i];
    const row = await prisma.category.upsert({
      where: { code: c.code },
      update: { isCoreSixSlot: true, sortOrder: c.sortOrder },
      create: {
        code: c.code,
        name: c.name,
        slug: c.slug,
        description: c.description,
        imageUrl: categoryImages[i],
        sortOrder: c.sortOrder,
        isCoreSixSlot: true,
        isActive: true,
      },
    });
    categoryMap.set(c.slug, row.id);
  }
  console.log(`  ✓ 6 core ALOKA category slots synced (editable in Admin)`);

  // 8. Collections
  const collectionDefs = [
    { title: 'Quiet Editions', slug: 'quiet-editions', description: 'Warm diffused luminaires calibrated for 2700K evening calm.', imageUrl: '/images/dimmer-night.jpg', isFeatured: true, sortOrder: 1 },
    { title: 'Monolith Brass', slug: 'monolith-brass', description: 'Hand-brushed architectural brass paired with mouth-blown opal glass.', imageUrl: '/images/product-floor.jpg', isFeatured: true, sortOrder: 2 },
    { title: 'Plaster & Stone', slug: 'plaster-stone', description: 'Tactile ceramic and alabaster silhouettes designed to disappear into architecture.', imageUrl: '/images/product-sconce.jpg', isFeatured: true, sortOrder: 3 },
  ];
  const collectionMap = new Map<string, string>();
  for (const col of collectionDefs) {
    const row = await prisma.collection.upsert({
      where: { slug: col.slug },
      update: { title: col.title, description: col.description, isFeatured: col.isFeatured },
      create: col,
    });
    collectionMap.set(col.slug, row.id);
  }

  // 9. Products & Variants (Local catalog synchronized structure — Shopify remains commerce authoritative)
  const productSeeds = [
    {
      slug: 'surya-dome-table-lamp',
      title: 'Surya Dome Table Lamp',
      subtitle: 'Fluted ceramic & brushed brass',
      categorySlug: 'table-lamps',
      collectionSlugs: ['quiet-editions'],
      designer: 'Arjun Mehta Studio',
      material: 'Hand-thrown stoneware, solid brushed brass, opal diffuser',
      dimensions: 'Ø 280 mm × H 360 mm',
      weightGrams: 2400,
      wattage: 9.5,
      lumens: 780,
      cctKelvin: 2700,
      cri: 95,
      bulbType: 'Integrated LED Engine (Dim-to-Warm)',
      ipRating: 'IP20',
      leadTimeDays: 10,
      isFeatured: true,
      description: 'A quiet dome of warm architectural radiance. Engineered with a museum-grade 95+ CRI LED module and continuous brass rotary dimming for effortless transition from afternoon clarity to amber dusk.',
      editorialNote: 'Conceived for limewash walls and travertine plinths in Indian homes, Surya balances sculptural weight with paper-soft diffusion.',
      primaryImage: '/images/hero-aloka.jpg',
      dimmer: {
        dayImageUrl: '/images/dimmer-day.jpg',
        dayAltText: 'Surya Dome Table Lamp resting on a pale oak credenza in bright morning daylight',
        nightImageUrl: '/images/dimmer-night.jpg',
        nightAltText: 'Surya Dome Table Lamp illuminated at 2700K warm amber in a quiet twilight room',
      },
      variants: [
        { sku: 'ALK-TBL-SRY-TER', title: 'Warm Terracotta / Brass', finish: 'Terracotta', colorHex: '#B66A4B', pricePaise: 1850000, compareAtPricePaise: 2100000, qty: 18 },
        { sku: 'ALK-TBL-SRY-OAT', title: 'Oat Limewash / Brass', finish: 'Oat Limewash', colorHex: '#DDD4C6', pricePaise: 1850000, qty: 12 },
        { sku: 'ALK-TBL-SRY-OBS', title: 'Obsidian Matte / Bronze', finish: 'Obsidian', colorHex: '#25211E', pricePaise: 1950000, qty: 7 },
      ],
    },
    {
      slug: 'vayu-arc-pendant',
      title: 'Vayu Arc Pendant',
      subtitle: 'Spun aluminium & aged bronze',
      categorySlug: 'pendant-lights',
      collectionSlugs: ['quiet-editions', 'monolith-brass'],
      designer: 'Neha Rao',
      material: 'Spun architectural aluminium, aged bronze hardware, braided linen cord',
      dimensions: 'Ø 420 mm × H 210 mm',
      weightGrams: 1850,
      wattage: 14.0,
      lumens: 1180,
      cctKelvin: 2700,
      cri: 94,
      bulbType: 'Integrated LED Engine (TRIAC Dimmable)',
      ipRating: 'IP20',
      leadTimeDays: 12,
      isFeatured: true,
      description: 'Suspended like a calibrated shadow over dining tables and architectural counters. Precision-spun aluminium shell directs glare-free pools of warm downlight while eliminating visual clutter.',
      editorialNote: 'Each canopy is hand-finished in our Bengaluru atelier and paired with 2 meters of woven flax suspension cable.',
      primaryImage: '/images/product-pendant.jpg',
      dimmer: null,
      variants: [
        { sku: 'ALK-PND-VYU-CRM', title: 'Warm Cream / Bronze', finish: 'Warm Cream', colorHex: '#E6DED2', pricePaise: 2450000, qty: 14 },
        { sku: 'ALK-PND-VYU-BRZ', title: 'Aged Bronze / Brass', finish: 'Aged Bronze', colorHex: '#6E5844', pricePaise: 2650000, qty: 9 },
      ],
    },
    {
      slug: 'kiran-monolith-floor-lamp',
      title: 'Kiran Monolith Floor Lamp',
      subtitle: 'Blackened bronze & frosted opal glass',
      categorySlug: 'floor-lamps',
      collectionSlugs: ['monolith-brass'],
      designer: 'Arjun Mehta Studio',
      material: 'Blackened architectural bronze, mouth-blown frosted opal sphere',
      dimensions: 'Ø 260 mm base × H 1580 mm',
      weightGrams: 5400,
      wattage: 12.0,
      lumens: 980,
      cctKelvin: 2700,
      cri: 95,
      bulbType: 'Integrated LED (Foot Dimmer)',
      ipRating: 'IP20',
      leadTimeDays: 14,
      isFeatured: true,
      description: 'A slender vertical line suspending a luminous glass orb. Kiran anchors quiet corners and reading lounges with omnidirectional softness and commanding architectural poise.',
      editorialNote: 'Weighted with solid cast iron beneath brushed brass felt pads for effortless stability on stone and hardwood.',
      primaryImage: '/images/product-floor.jpg',
      dimmer: null,
      variants: [
        { sku: 'ALK-FLR-KRN-BLK', title: 'Blackened Bronze / Opal', finish: 'Blackened Bronze', colorHex: '#2C2723', pricePaise: 3650000, qty: 6 },
        { sku: 'ALK-FLR-KRN-BRS', title: 'Brushed Brass / Opal', finish: 'Brushed Brass', colorHex: '#B6945A', pricePaise: 3950000, qty: 4 },
      ],
    },
    {
      slug: 'chandra-alabaster-sconce',
      title: 'Chandra Alabaster Sconce',
      subtitle: 'Honed alabaster & solid brass',
      categorySlug: 'wall-sconces',
      collectionSlugs: ['plaster-stone'],
      designer: 'Devika Menon',
      material: 'Natural honed alabaster, unlacquered aged brass backplate',
      dimensions: 'W 150 mm × H 320 mm × D 95 mm',
      weightGrams: 1650,
      wattage: 8.0,
      lumens: 620,
      cctKelvin: 2700,
      cri: 93,
      bulbType: 'Integrated Warm LED',
      ipRating: 'IP44',
      leadTimeDays: 16,
      isFeatured: true,
      description: 'Carved mineral translucency that casts gentle upward and downward halos across textured plaster walls. Rated IP44 for serene corridors, living walls, and spa-like bathrooms.',
      editorialNote: 'No two alabaster slabs share the same veining — every fixture carries a unique mineral signature.',
      primaryImage: '/images/product-sconce.jpg',
      dimmer: null,
      variants: [
        { sku: 'ALK-SCN-CHN-ALB', title: 'Natural Alabaster / Aged Brass', finish: 'Alabaster', colorHex: '#EAE3D7', pricePaise: 1580000, qty: 20 },
        { sku: 'ALK-SCN-CHN-SMK', title: 'Smoked Travertine / Bronze', finish: 'Travertine', colorHex: '#A79986', pricePaise: 1720000, qty: 8 },
      ],
    },
    {
      slug: 'tara-flush-ceiling-light',
      title: 'Tara Flush Ceiling Light',
      subtitle: 'Diffused opal disc & sand-cast rim',
      categorySlug: 'ceiling-lights',
      collectionSlugs: ['plaster-stone', 'quiet-editions'],
      designer: 'Neha Rao',
      material: 'Acid-etched opal glass, sand-cast aluminium collar',
      dimensions: 'Ø 380 mm × H 85 mm',
      weightGrams: 2100,
      wattage: 18.0,
      lumens: 1520,
      cctKelvin: 3000,
      cri: 92,
      bulbType: 'Integrated LED Array',
      ipRating: 'IP44',
      leadTimeDays: 10,
      isFeatured: false,
      description: 'Ultra-low profile surface luminaire engineered for contemporary Indian ceiling heights. Floods bedrooms and galleries with uniform, shadow-free illumination.',
      editorialNote: 'Twist-lock service ring enables tool-free driver maintenance decades after installation.',
      primaryImage: '/images/dimmer-day.jpg',
      dimmer: null,
      variants: [
        { sku: 'ALK-CLG-TRA-CHM', title: 'Chalk Matte', finish: 'Chalk Matte', colorHex: '#F0ECE4', pricePaise: 1680000, qty: 15 },
      ],
    },
    {
      slug: 'rekh-linear-bar',
      title: 'Rekh Architectural Linear Bar',
      subtitle: 'Precision extruded brass & micro-louvre optics',
      categorySlug: 'linear-architectural',
      collectionSlugs: ['monolith-brass'],
      designer: 'ALOKA Optical Lab',
      material: 'Anodized extruded aluminium, low-glare optical PMMA lens',
      dimensions: 'L 1200 mm × W 38 mm × H 54 mm',
      weightGrams: 2950,
      wattage: 24.0,
      lumens: 2150,
      cctKelvin: 3000,
      cri: 96,
      bulbType: 'Integrated Linear LED (0-10V / DALI)',
      ipRating: 'IP20',
      leadTimeDays: 18,
      isFeatured: false,
      description: 'Razor-clean suspended beam built for architectural studios, long dining spans, and boutique hospitality. CRI 96 ensures textiles, teak, and stone read with true daylight fidelity.',
      editorialNote: 'Modular joining kits available upon architectural specification request.',
      primaryImage: '/images/product-pendant.jpg',
      dimmer: null,
      variants: [
        { sku: 'ALK-LIN-RKH-120', title: '1200mm / Champagne Bronze', finish: 'Champagne Bronze', colorHex: '#9C8364', pricePaise: 4200000, qty: 5 },
      ],
    },
  ];

  const variantMap = new Map<string, string>();
  const productMap = new Map<string, string>();

  for (const p of productSeeds) {
    const product = await prisma.product.upsert({
      where: { slug: p.slug },
      update: {
        title: p.title,
        subtitle: p.subtitle,
        description: p.description,
        editorialNote: p.editorialNote,
        isFeatured: p.isFeatured,
        categoryId: categoryMap.get(p.categorySlug)!,
      },
      create: {
        slug: p.slug,
        title: p.title,
        subtitle: p.subtitle,
        description: p.description,
        editorialNote: p.editorialNote,
        categoryId: categoryMap.get(p.categorySlug)!,
        source: ProductSource.LOCAL_DRAFT,
        designer: p.designer,
        material: p.material,
        dimensions: p.dimensions,
        weightGrams: p.weightGrams,
        wattage: p.wattage,
        lumens: p.lumens,
        cctKelvin: p.cctKelvin,
        cri: p.cri,
        bulbType: p.bulbType,
        ipRating: p.ipRating,
        leadTimeDays: p.leadTimeDays,
        isPublished: true,
        isFeatured: p.isFeatured,
        tags: [p.categorySlug, 'made-in-india', 'architectural'],
      },
    });
    productMap.set(p.slug, product.id);

    // Ensure primary image
    const existingImages = await prisma.productImage.count({ where: { productId: product.id } });
    if (existingImages === 0) {
      await prisma.productImage.create({
        data: {
          productId: product.id,
          url: p.primaryImage,
          altText: `${p.title} — ${p.subtitle}`,
          isPrimary: true,
          sortOrder: 0,
        },
      });
    }

    // LightDimmer configuration
    if (p.dimmer) {
      await prisma.productDimmer.upsert({
        where: { productId: product.id },
        update: {
          enabled: true,
          dayImageUrl: p.dimmer.dayImageUrl,
          dayAltText: p.dimmer.dayAltText,
          nightImageUrl: p.dimmer.nightImageUrl,
          nightAltText: p.dimmer.nightAltText,
        },
        create: {
          productId: product.id,
          enabled: true,
          dayImageUrl: p.dimmer.dayImageUrl,
          dayAltText: p.dimmer.dayAltText,
          dayFocalPoint: { x: 50, y: 50 },
          nightImageUrl: p.dimmer.nightImageUrl,
          nightAltText: p.dimmer.nightAltText,
          nightFocalPoint: { x: 50, y: 50 },
          minVal: 100,
          maxVal: 2000,
          initialVal: 100,
          step: 1,
        },
      });
    }

    // Collections
    for (const cSlug of p.collectionSlugs) {
      const collectionId = collectionMap.get(cSlug);
      if (collectionId) {
        await prisma.collectionProduct.upsert({
          where: { collectionId_productId: { collectionId, productId: product.id } },
          update: {},
          create: { collectionId, productId: product.id },
        });
      }
    }

    // Variants
    for (const v of p.variants) {
      const variant = await prisma.productVariant.upsert({
        where: { sku: v.sku },
        update: {
          title: v.title,
          finish: v.finish,
          colorHex: v.colorHex,
          pricePaise: v.pricePaise,
          compareAtPricePaise: v.compareAtPricePaise ?? null,
          shopifyInventoryQty: v.qty,
        },
        create: {
          productId: product.id,
          sku: v.sku,
          title: v.title,
          finish: v.finish,
          colorHex: v.colorHex,
          pricePaise: v.pricePaise,
          compareAtPricePaise: v.compareAtPricePaise ?? null,
          shopifyInventoryQty: v.qty,
          availableForSale: true,
        },
      });
      variantMap.set(v.sku, variant.id);
    }
  }
  console.log(`  ✓ ${productMap.size} lighting products & ${variantMap.size} variants synced`);

  // 10. Warehouses & Storage Locations
  const whBlr = await prisma.warehouse.upsert({
    where: { code: 'WH-BLR-01' },
    update: { name: 'Bengaluru Atelier & Factory', isDefault: true },
    create: {
      code: 'WH-BLR-01',
      name: 'Bengaluru Atelier & Factory',
      city: 'Bengaluru',
      state: 'Karnataka',
      address: 'Indiranagar Industrial Estate, Phase II, Bengaluru 560038',
      isDefault: true,
    },
  });
  const whMum = await prisma.warehouse.upsert({
    where: { code: 'WH-MUM-01' },
    update: { name: 'Mumbai Fulfillment Hub' },
    create: {
      code: 'WH-MUM-01',
      name: 'Mumbai Fulfillment Hub',
      city: 'Mumbai',
      state: 'Maharashtra',
      address: 'Lower Parel Design District, Mumbai 400013',
      isDefault: false,
    },
  });

  await prisma.warehouseLocation.upsert({
    where: { warehouseId_code: { warehouseId: whBlr.id, code: 'RM-A1' } },
    update: {},
    create: { warehouseId: whBlr.id, code: 'RM-A1', name: 'Raw Materials Rack A1', zone: 'RAW', binType: 'RACK' },
  });
  await prisma.warehouseLocation.upsert({
    where: { warehouseId_code: { warehouseId: whBlr.id, code: 'FG-B1' } },
    update: {},
    create: { warehouseId: whBlr.id, code: 'FG-B1', name: 'Finished Goods Bay B1', zone: 'FINISHED', binType: 'PALLET' },
  });
  await prisma.warehouseLocation.upsert({
    where: { warehouseId_code: { warehouseId: whMum.id, code: 'FG-M1' } },
    update: {},
    create: { warehouseId: whMum.id, code: 'FG-M1', name: 'Mumbai Dispatch Zone', zone: 'FINISHED', binType: 'SHELF' },
  });

  // 11. Raw Material Categories & Raw Materials
  const rmCatDefs = [
    { name: 'Metalwork & Bodies', slug: 'metalwork-bodies' },
    { name: 'Optics & Glass', slug: 'optics-glass' },
    { name: 'Electrical & LED', slug: 'electrical-led' },
    { name: 'Cables & Hardware', slug: 'cables-hardware' },
    { name: 'Packaging', slug: 'packaging' },
  ];
  const rmCatMap = new Map<string, string>();
  for (const rc of rmCatDefs) {
    const row = await prisma.rawMaterialCategory.upsert({
      where: { slug: rc.slug },
      update: { name: rc.name },
      create: rc,
    });
    rmCatMap.set(rc.slug, row.id);
  }

  const rmSeeds = [
    { sku: 'RM-ALU-420', name: 'Spun Aluminium Shade Body 420mm', cat: 'metalwork-bodies', unit: 'PCS', costPaise: 145000, reorder: 20, supplier: 'Kaveri Metalworks', stock: 58 },
    { sku: 'RM-BRS-STM', name: 'Solid Brushed Brass Stem', cat: 'metalwork-bodies', unit: 'PCS', costPaise: 98000, reorder: 25, supplier: 'Jaipur Brass Foundry', stock: 42 },
    { sku: 'RM-CER-DOM', name: 'Fluted Stoneware Dome Body', cat: 'metalwork-bodies', unit: 'PCS', costPaise: 165000, reorder: 15, supplier: 'Channapatna Ceramics', stock: 12 },
    { sku: 'RM-GLS-OPL', name: 'Mouth-Blown Opal Glass Diffuser', cat: 'optics-glass', unit: 'PCS', costPaise: 120000, reorder: 15, supplier: 'Firozabad Glass Co.', stock: 34 },
    { sku: 'RM-LED-27K', name: 'LED Module CRI95 2700K 12W', cat: 'electrical-led', unit: 'PCS', costPaise: 62000, reorder: 40, supplier: 'LumenCore India', stock: 110 },
    { sku: 'RM-DRV-12W', name: 'Constant Current Dimming Driver 12W', cat: 'electrical-led', unit: 'PCS', costPaise: 48000, reorder: 35, supplier: 'MeanWell Authorized', stock: 85 },
    { sku: 'RM-DIM-BRS', name: 'Rotary Brass Dimmer Switch', cat: 'electrical-led', unit: 'PCS', costPaise: 32000, reorder: 30, supplier: 'Atelier Switchgear', stock: 64 },
    { sku: 'RM-CBL-FLX', name: 'Braided Flax Electrical Cable', cat: 'cables-hardware', unit: 'M', costPaise: 14500, reorder: 50, supplier: 'Dakshina Textiles', stock: 180 },
    { sku: 'RM-HWK-MNT', name: 'Ceiling Canopy & Mounting Hardware Kit', cat: 'cables-hardware', unit: 'SET', costPaise: 22000, reorder: 30, supplier: 'Precision Fasteners', stock: 95 },
    { sku: 'RM-PKG-CRT', name: 'ALOKA Moulded Pulp Gift Box', cat: 'packaging', unit: 'BOX', costPaise: 38000, reorder: 25, supplier: 'EcoPack Bengaluru', stock: 18 },
  ];

  const rmMap = new Map<string, string>();
  for (const r of rmSeeds) {
    const rm = await prisma.rawMaterial.upsert({
      where: { sku: r.sku },
      update: { name: r.name, unitCostPaise: r.costPaise, reorderLevel: r.reorder },
      create: {
        sku: r.sku,
        name: r.name,
        categoryId: rmCatMap.get(r.cat)!,
        unitId: uomMap.get(r.unit)!,
        unitCostPaise: r.costPaise,
        reorderLevel: r.reorder,
        preferredSupplier: r.supplier,
      },
    });
    rmMap.set(r.sku, rm.id);

    const existingBal = await prisma.inventoryBalance.findFirst({
      where: { warehouseId: whBlr.id, itemType: InventoryItemType.RAW_MATERIAL, rawMaterialId: rm.id, variantId: null },
    });
    if (!existingBal) {
      await prisma.inventoryBalance.create({
        data: {
          warehouseId: whBlr.id,
          itemType: InventoryItemType.RAW_MATERIAL,
          rawMaterialId: rm.id,
          onHandQty: r.stock,
          reservedQty: 0,
        },
      });
      await prisma.inventoryMovement.create({
        data: {
          warehouseId: whBlr.id,
          itemType: InventoryItemType.RAW_MATERIAL,
          rawMaterialId: rm.id,
          movementType: InventoryMovementType.OPENING,
          quantity: r.stock,
          balanceAfter: r.stock,
          unitCostPaise: r.costPaise,
          referenceType: 'SEED',
          notes: 'Initial opening raw material balance',
          actorUserId: adminUser.id,
        },
      });
    }
  }

  // Opening Finished Goods Balances
  for (const [sku, variantId] of variantMap.entries()) {
    const existingFg = await prisma.inventoryBalance.findFirst({
      where: { warehouseId: whBlr.id, itemType: InventoryItemType.FINISHED_GOOD, variantId, rawMaterialId: null },
    });
    if (!existingFg) {
      const variant = await prisma.productVariant.findUnique({ where: { id: variantId } });
      const qty = variant?.shopifyInventoryQty ?? 5;
      await prisma.inventoryBalance.create({
        data: {
          warehouseId: whBlr.id,
          itemType: InventoryItemType.FINISHED_GOOD,
          variantId,
          onHandQty: qty,
          reservedQty: 0,
        },
      });
      await prisma.inventoryMovement.create({
        data: {
          warehouseId: whBlr.id,
          itemType: InventoryItemType.FINISHED_GOOD,
          variantId,
          movementType: InventoryMovementType.OPENING,
          quantity: qty,
          balanceAfter: qty,
          referenceType: 'SEED',
          notes: `Opening finished goods balance for ${sku}`,
          actorUserId: adminUser.id,
        },
      });
    }
  }
  console.log(`  ✓ Warehouses, raw materials, and opening balances ready`);

  // 12. Bills of Materials (Approved v1)
  const bomVayu = await prisma.billOfMaterial.upsert({
    where: { code: 'BOM-VYU-PND' },
    update: {},
    create: {
      code: 'BOM-VYU-PND',
      name: 'Vayu Arc Pendant — Master BOM',
      productId: productMap.get('vayu-arc-pendant')!,
      variantId: variantMap.get('ALK-PND-VYU-CRM')!,
      description: 'Complete manufacturing bill for Vayu Arc Pendant Light',
    },
  });

  const existingBomVerVayu = await prisma.bomVersion.findUnique({
    where: { bomId_versionNumber: { bomId: bomVayu.id, versionNumber: 1 } },
  });
  const bomVersionVayu =
    existingBomVerVayu ||
    (await prisma.bomVersion.create({
      data: {
        bomId: bomVayu.id,
        versionNumber: 1,
        label: 'v1.0 — Production Release',
        status: BomStatus.APPROVED,
        yieldQuantity: 1,
        laborCostPaise: 125000,
        overheadPaise: 45000,
        approvedByUserId: adminUser.id,
        approvedAt: new Date(),
        effectiveFrom: new Date(),
        items: {
          create: [
            { rawMaterialId: rmMap.get('RM-ALU-420')!, quantity: 1, unitId: uomMap.get('PCS')!, wastagePercent: 2, sortOrder: 1 },
            { rawMaterialId: rmMap.get('RM-LED-27K')!, quantity: 1, unitId: uomMap.get('PCS')!, wastagePercent: 1, sortOrder: 2 },
            { rawMaterialId: rmMap.get('RM-DRV-12W')!, quantity: 1, unitId: uomMap.get('PCS')!, wastagePercent: 0, sortOrder: 3 },
            { rawMaterialId: rmMap.get('RM-CBL-FLX')!, quantity: 2.2, unitId: uomMap.get('M')!, wastagePercent: 5, sortOrder: 4 },
            { rawMaterialId: rmMap.get('RM-HWK-MNT')!, quantity: 1, unitId: uomMap.get('SET')!, wastagePercent: 0, sortOrder: 5 },
            { rawMaterialId: rmMap.get('RM-PKG-CRT')!, quantity: 1, unitId: uomMap.get('BOX')!, wastagePercent: 2, sortOrder: 6 },
          ],
        },
      },
    }));

  const bomSurya = await prisma.billOfMaterial.upsert({
    where: { code: 'BOM-SRY-TBL' },
    update: {},
    create: {
      code: 'BOM-SRY-TBL',
      name: 'Surya Dome Table Lamp — Master BOM',
      productId: productMap.get('surya-dome-table-lamp')!,
      variantId: variantMap.get('ALK-TBL-SRY-TER')!,
      description: 'Complete manufacturing bill for Surya Dome Table Lamp',
    },
  });

  const existingBomVerSurya = await prisma.bomVersion.findUnique({
    where: { bomId_versionNumber: { bomId: bomSurya.id, versionNumber: 1 } },
  });
  const bomVersionSurya =
    existingBomVerSurya ||
    (await prisma.bomVersion.create({
      data: {
        bomId: bomSurya.id,
        versionNumber: 1,
        label: 'v1.0 — Production Release',
        status: BomStatus.APPROVED,
        yieldQuantity: 1,
        laborCostPaise: 145000,
        overheadPaise: 50000,
        approvedByUserId: adminUser.id,
        approvedAt: new Date(),
        effectiveFrom: new Date(),
        items: {
          create: [
            { rawMaterialId: rmMap.get('RM-CER-DOM')!, quantity: 1, unitId: uomMap.get('PCS')!, wastagePercent: 4, sortOrder: 1 },
            { rawMaterialId: rmMap.get('RM-BRS-STM')!, quantity: 1, unitId: uomMap.get('PCS')!, wastagePercent: 1, sortOrder: 2 },
            { rawMaterialId: rmMap.get('RM-GLS-OPL')!, quantity: 1, unitId: uomMap.get('PCS')!, wastagePercent: 3, sortOrder: 3 },
            { rawMaterialId: rmMap.get('RM-LED-27K')!, quantity: 1, unitId: uomMap.get('PCS')!, wastagePercent: 1, sortOrder: 4 },
            { rawMaterialId: rmMap.get('RM-DIM-BRS')!, quantity: 1, unitId: uomMap.get('PCS')!, wastagePercent: 0, sortOrder: 5 },
            { rawMaterialId: rmMap.get('RM-CBL-FLX')!, quantity: 1.8, unitId: uomMap.get('M')!, wastagePercent: 4, sortOrder: 6 },
            { rawMaterialId: rmMap.get('RM-PKG-CRT')!, quantity: 1, unitId: uomMap.get('BOX')!, wastagePercent: 2, sortOrder: 7 },
          ],
        },
      },
    }));

  // 13. Production Plans, Work Orders, Batches & QC Inspections
  const now = new Date();
  const inDays = (d: number) => new Date(now.getTime() + d * 86400000);

  const plan1 = await prisma.productionPlan.upsert({
    where: { planNumber: 'PP-2026-001' },
    update: {},
    create: {
      planNumber: 'PP-2026-001',
      title: 'Q4 Vayu Pendant Replenishment Run',
      variantId: variantMap.get('ALK-PND-VYU-CRM')!,
      targetQuantity: 15,
      plannedStart: inDays(-2),
      plannedEnd: inDays(6),
      priority: PriorityLevel.HIGH,
      status: ProductionPlanStatus.IN_PROGRESS,
      materialReady: true,
    },
  });

  const wo1 = await prisma.workOrder.upsert({
    where: { workOrderNumber: 'WO-2026-001' },
    update: {},
    create: {
      workOrderNumber: 'WO-2026-001',
      productionPlanId: plan1.id,
      variantId: variantMap.get('ALK-PND-VYU-CRM')!,
      bomVersionId: bomVersionVayu.id,
      warehouseId: whBlr.id,
      workCenterId: workCenterMap.get('WC-ASM')!,
      assignedToUserId: staffUserMap.get('EMP-102')!,
      createdByUserId: adminUser.id,
      plannedQuantity: 10,
      authorizedQuantity: 10,
      completedQuantity: 6,
      rejectedQuantity: 0,
      priority: PriorityLevel.HIGH,
      status: WorkOrderStatus.IN_PROGRESS,
      plannedStart: inDays(-2),
      plannedEnd: inDays(4),
      actualStart: inDays(-1),
      wipValuePaise: 3250000,
      notes: 'Priority architectural studio order batch.',
    },
  });

  const wo2 = await prisma.workOrder.upsert({
    where: { workOrderNumber: 'WO-2026-002' },
    update: {},
    create: {
      workOrderNumber: 'WO-2026-002',
      variantId: variantMap.get('ALK-TBL-SRY-TER')!,
      bomVersionId: bomVersionSurya.id,
      warehouseId: whBlr.id,
      workCenterId: workCenterMap.get('WC-FAB')!,
      assignedToUserId: staffUserMap.get('EMP-102')!,
      createdByUserId: adminUser.id,
      plannedQuantity: 12,
      authorizedQuantity: 12,
      completedQuantity: 0,
      priority: PriorityLevel.NORMAL,
      status: WorkOrderStatus.RELEASED,
      plannedStart: inDays(1),
      plannedEnd: inDays(8),
      wipValuePaise: 0,
      notes: 'Wait for ceramic dome glaze receipt if qty exceeds 12.',
    },
  });

  // Production Batch & Pending Quality Inspection
  const batch1 = await prisma.productionBatch.upsert({
    where: { batchCode: 'BCH-2026-001' },
    update: {},
    create: {
      batchCode: 'BCH-2026-001',
      workOrderId: wo1.id,
      variantId: variantMap.get('ALK-PND-VYU-CRM')!,
      producedQuantity: 6,
      approvedQuantity: 0,
      rejectedQuantity: 0,
      qualityStatus: QualityStatus.PENDING,
      releasedToStock: false,
    },
  });

  const existingQc = await prisma.qualityInspection.findUnique({ where: { inspectionNumber: 'QC-2026-001' } });
  if (!existingQc) {
    await prisma.qualityInspection.create({
      data: {
        inspectionNumber: 'QC-2026-001',
        batchId: batch1.id,
        inspectorUserId: staffUserMap.get('EMP-103')!,
        status: QualityStatus.PENDING,
        notes: 'Final photometric and dielectric safety test scheduled.',
        checklistItems: {
          create: [
            { criterion: 'Dielectric Hi-Pot Insulation Test (1.5kV)', category: 'SAFETY', result: 'PASS', measuredVal: '1.5kV OK', sortOrder: 1 },
            { criterion: 'CCT & CRI Photometric Calibration (2700K ± 100K)', category: 'OPTICAL', result: 'PENDING', sortOrder: 2 },
            { criterion: 'Surface Finish & Powder Coat Inspection', category: 'COSMETIC', result: 'PASS', measuredVal: 'Zero blemish', sortOrder: 3 },
            { criterion: 'Braided Cable Strain Relief & Earthing Continuity', category: 'SAFETY', result: 'PENDING', sortOrder: 4 },
            { criterion: 'Dimming Smoothness (100% to 1% Flicker-Free)', category: 'OPTICAL', result: 'PENDING', sortOrder: 5 },
          ],
        },
      },
    });
  }
  // Ensure workOrderMaterial records exist for wo1 and wo2
  const wo1MatCount = await prisma.workOrderMaterial.count({ where: { workOrderId: wo1.id } });
  if (wo1MatCount === 0) {
    const items = await prisma.bomItem.findMany({ where: { bomVersionId: bomVersionVayu.id }, include: { rawMaterial: true } });
    for (const item of items) {
      const req = Number(item.quantity) * (1 + Number(item.wastagePercent) / 100) * wo1.plannedQuantity;
      await prisma.workOrderMaterial.create({
        data: {
          workOrderId: wo1.id,
          rawMaterialId: item.rawMaterialId,
          requiredQty: Number(req.toFixed(4)),
          issuedQty: Number((req * 0.6).toFixed(4)),
          consumedQty: Number((req * 0.6).toFixed(4)),
          wastageQty: 0,
          unitCostPaise: item.rawMaterial.unitCostPaise,
        },
      });
    }
  }
  const wo2MatCount = await prisma.workOrderMaterial.count({ where: { workOrderId: wo2.id } });
  if (wo2MatCount === 0) {
    const items = await prisma.bomItem.findMany({ where: { bomVersionId: bomVersionSurya.id }, include: { rawMaterial: true } });
    for (const item of items) {
      const req = Number(item.quantity) * (1 + Number(item.wastagePercent) / 100) * wo2.plannedQuantity;
      await prisma.workOrderMaterial.create({
        data: {
          workOrderId: wo2.id,
          rawMaterialId: item.rawMaterialId,
          requiredQty: Number(req.toFixed(4)),
          issuedQty: 0,
          consumedQty: 0,
          wastageQty: 0,
          unitCostPaise: item.rawMaterial.unitCostPaise,
        },
      });
    }
  }

  // Sample Shopify Order Mapping (demonstrating demand integration)
  const ord1 = await prisma.shopifyOrderMapping.upsert({
    where: { shopifyOrderId: 'gid://shopify/Order/sample-1001' },
    update: {},
    create: {
      shopifyOrderId: 'gid://shopify/Order/sample-1001',
      orderNumber: '#ALK-1001',
      customerEmail: 'studio@vermaarchitects.in',
      customerName: 'Verma Architects',
      financialStatus: 'PAID',
      fulfillmentStatus: 'UNFULFILLED',
      totalPricePaise: 5900000,
      currency: 'INR',
      lineItems: [
        { lineItemId: 'li-1001-1', sku: 'ALK-TBL-SRY-TER', title: 'Surya Dome Table Lamp — Warm Terracotta', quantity: 2, pricePaise: 1850000 },
        { lineItemId: 'li-1001-2', sku: 'ALK-PND-VYU-CRM', title: 'Vayu Arc Pendant — Warm Cream', quantity: 1, pricePaise: 2200000 },
      ],
      shippingAddress: { city: 'Mumbai', state: 'Maharashtra', country: 'IN' },
      orderCreatedAt: inDays(-1),
    },
  });

  await prisma.manufacturingDemand.upsert({
    where: {
      shopifyOrderMapId_shopifyLineItemId: {
        shopifyOrderMapId: ord1.id,
        shopifyLineItemId: 'li-1001-1',
      },
    },
    update: {},
    create: {
      shopifyOrderMapId: ord1.id,
      shopifyLineItemId: 'li-1001-1',
      variantId: variantMap.get('ALK-TBL-SRY-TER')!,
      requestedQty: 2,
      allocatedQty: 2,
      shortageQty: 0,
      status: DemandStatus.ALLOCATED,
      notes: 'Seeded architectural studio demand',
    },
  });

  // 14. CMS Pages, Navigation, Testimonials, Site Settings
  const homePage = await prisma.cmsPage.upsert({
    where: { slug: 'home' },
    update: {},
    create: {
      slug: 'home',
      title: 'ALOKA — Architectural Lighting',
      summary: 'Warm, minimal architectural lighting crafted in India.',
      status: CmsPageStatus.PUBLISHED,
      publishedAt: new Date(),
    },
  });
  await prisma.cmsSection.upsert({
    where: { pageId_sectionKey: { pageId: homePage.id, sectionKey: 'hero' } },
    update: {},
    create: {
      pageId: homePage.id,
      sectionKey: 'hero',
      heading: 'Sculpted light for quiet architecture.',
      subheading: 'Hand-assembled in Bengaluru with museum-grade CRI 95+ optics and warm 2700K amber dimming.',
      mediaUrl: '/images/hero-aloka.jpg',
      sortOrder: 1,
    },
  });

  const navCount = await prisma.navigationItem.count();
  if (navCount === 0) {
    await prisma.navigationItem.createMany({
      data: [
        { location: 'HEADER', label: 'Lighting', href: '/shop', sortOrder: 1 },
        { location: 'HEADER', label: 'Collections', href: '/collections', sortOrder: 2 },
        { location: 'HEADER', label: 'Light Dimmer', href: '/#dimmer', sortOrder: 3 },
        { location: 'HEADER', label: 'Our Craft', href: '/story', sortOrder: 4 },
        { location: 'FOOTER', label: 'Contact Studio', href: '/contact', sortOrder: 1 },
        { location: 'FOOTER', label: 'Admin Portal', href: '/admin', sortOrder: 2 },
        { location: 'FOOTER', label: 'Staff Portal', href: '/staff', sortOrder: 3 },
      ],
    });
  }

  const testimonialCount = await prisma.testimonial.count();
  if (testimonialCount === 0) {
    await prisma.testimonial.createMany({
      data: [
        {
          authorName: 'Kavita Srinivasan',
          authorRole: 'Principal Architect',
          city: 'Bengaluru',
          quote: 'ALOKA fixtures carry the restraint of architectural hardware with the unmistakable warmth of evening sunlight on lime plaster.',
          rating: 5,
          sortOrder: 1,
        },
        {
          authorName: 'Siddharth Malhotra',
          authorRole: 'Interior Director',
          city: 'Mumbai',
          quote: 'Their CRI 95 optics make natural teak, travertine, and raw linen come alive without a hint of glare.',
          rating: 5,
          sortOrder: 2,
        },
      ],
    });
  }

  const settings = [
    { key: 'brand.name', value: 'ALOKA', group: 'GENERAL', description: 'Brand display name' },
    { key: 'brand.tagline', value: 'Light, radiance and clarity.', group: 'GENERAL', description: 'Primary brand tagline' },
    { key: 'commerce.source_of_truth', value: 'SHOPIFY_COMMERCE_ALOKA_ERP', group: 'SHOPIFY', description: 'Shopify authoritative for prices/orders/checkout; PostgreSQL authoritative for manufacturing/ERP' },
    { key: 'inventory.shopify_auto_sync', value: false, group: 'SHOPIFY', description: 'Automatically push approved finished goods stock to Shopify mapped locations' },
    { key: 'manufacturing.auto_start_production', value: false, group: 'MANUFACTURING', description: 'Require manual approval before starting work orders from order demand' },
  ];
  for (const s of settings) {
    await prisma.siteSetting.upsert({
      where: { key: s.key },
      update: { description: s.description },
      create: s,
    });
  }

  console.log('\n✅ ALOKA seed completed successfully.');
  console.log(`   Admin login: ${adminEmail}`);
  console.log(`   Staff sample: manufacturing@aloka.in / supervisor@aloka.in / quality@aloka.in / inventory@aloka.in`);
}

main()
  .catch((err) => {
    console.error('Seed failed:', err);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
