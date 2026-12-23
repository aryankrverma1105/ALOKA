/**
 * Pure, testable ERP calculation engine for multi-level BOM material requirements,
 * wastage adjustments, cost rollups (in integer paise), and shortage analysis.
 */

export interface BomLineInput {
  rawMaterialId: string;
  rawMaterialSku: string;
  rawMaterialName: string;
  quantity: number;
  wastagePercent: number;
  unitCostPaise: number;
  unitSymbol: string;
}

export interface MaterialRequirementResult {
  rawMaterialId: string;
  rawMaterialSku: string;
  rawMaterialName: string;
  unitSymbol: string;
  baseQty: number;
  wastagePercent: number;
  requiredQty: number;
  availableQty: number;
  shortageQty: number;
  unitCostPaise: number;
  estimatedCostPaise: number;
}

export function roundQty(value: number, decimals = 4): number {
  const factor = 10 ** decimals;
  return Math.round((value + Number.EPSILON) * factor) / factor;
}

export function calculateBomRequirements(params: {
  items: BomLineInput[];
  targetQuantity: number;
  yieldQuantity: number;
  availableStockByMaterial: Map<string, number>;
  laborCostPaise?: number;
  overheadPaise?: number;
}) {
  const { items, targetQuantity, yieldQuantity, availableStockByMaterial, laborCostPaise = 0, overheadPaise = 0 } = params;
  if (targetQuantity <= 0) {
    throw new Error('Target quantity must be positive');
  }
  const safeYield = yieldQuantity > 0 ? yieldQuantity : 1;
  const multiplier = targetQuantity / safeYield;

  let materialCostPaise = 0;
  let hasShortage = false;

  const requirements: MaterialRequirementResult[] = items.map((item) => {
    const baseQty = roundQty(item.quantity * multiplier);
    const wastageFactor = 1 + Math.max(0, item.wastagePercent) / 100;
    const requiredQty = roundQty(baseQty * wastageFactor);
    const availableQty = roundQty(availableStockByMaterial.get(item.rawMaterialId) ?? 0);
    const shortageQty = roundQty(Math.max(0, requiredQty - availableQty));
    const estimatedCostPaise = Math.round(requiredQty * item.unitCostPaise);

    materialCostPaise += estimatedCostPaise;
    if (shortageQty > 0) hasShortage = true;

    return {
      rawMaterialId: item.rawMaterialId,
      rawMaterialSku: item.rawMaterialSku,
      rawMaterialName: item.rawMaterialName,
      unitSymbol: item.unitSymbol,
      baseQty,
      wastagePercent: item.wastagePercent,
      requiredQty,
      availableQty,
      shortageQty,
      unitCostPaise: item.unitCostPaise,
      estimatedCostPaise,
    };
  });

  const totalLaborPaise = Math.round(laborCostPaise * multiplier);
  const totalOverheadPaise = Math.round(overheadPaise * multiplier);
  const totalEstimatedCostPaise = materialCostPaise + totalLaborPaise + totalOverheadPaise;
  const unitCostEstimatePaise = Math.round(totalEstimatedCostPaise / targetQuantity);

  return {
    requirements,
    hasShortage,
    materialReady: !hasShortage,
    materialCostPaise,
    totalLaborPaise,
    totalOverheadPaise,
    totalEstimatedCostPaise,
    unitCostEstimatePaise,
  };
}

export function isStockDecreaseMovement(movementType: string): boolean {
  return ['ISSUE', 'ADJUSTMENT_OUT', 'WASTAGE', 'TRANSFER_OUT', 'ORDER_FULFILLMENT'].includes(movementType);
}
