import {
  env,
  getShopifyAdminToken,
  hasShopifyClientCredentials,
  isShopifyAdminConfigured,
  normalizeShopifyDomain,
} from '../config/env.js';
import { AppError } from '../utils/http.js';

interface AdminGraphQLResponse<T> {
  data?: T;
  errors?: Array<{ message: string }>;
}

let cachedClientToken: { token: string; expiresAtMs: number } | null = null;

/**
 * Resolves a Shopify Admin access token from either:
 * 1. Static token (SHOPIFY_ADMIN_ACCESS_TOKEN / SHOPIFY_API), or
 * 2. New Shopify Dev Dashboard OAuth Client Credentials grant (SHOPIFY_CLIENT_ID + SHOPIFY_CLIENT_SECRET).
 */
export async function resolveShopifyAdminAccessToken(): Promise<string> {
  const staticToken = getShopifyAdminToken();
  if (staticToken) return staticToken;

  if (!hasShopifyClientCredentials()) {
    throw AppError.unprocessable(
      'Shopify Admin API credentials are not configured. Set SHOPIFY_CLIENT_ID & SHOPIFY_CLIENT_SECRET (Dev Dashboard) or SHOPIFY_ADMIN_ACCESS_TOKEN.',
      { configured: false },
      'SHOPIFY_ADMIN_NOT_CONFIGURED'
    );
  }

  if (cachedClientToken && Date.now() < cachedClientToken.expiresAtMs - 60_000) {
    return cachedClientToken.token;
  }

  const domain = normalizeShopifyDomain(env.SHOPIFY_STORE_DOMAIN);
  const res = await fetch(`https://${domain}/admin/oauth/access_token`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      client_id: env.SHOPIFY_CLIENT_ID.trim(),
      client_secret: env.SHOPIFY_CLIENT_SECRET.trim(),
      grant_type: 'client_credentials',
    }),
  });

  if (!res.ok) {
    const text = await res.text().catch(() => '');
    throw AppError.unprocessable(
      `Failed to exchange Shopify Client Credentials for Admin token (HTTP ${res.status}). ${text.slice(0, 200)}`,
      undefined,
      'SHOPIFY_TOKEN_EXCHANGE_FAILED'
    );
  }

  const json = (await res.json()) as { access_token?: string; expires_in?: number };
  if (!json.access_token) {
    throw AppError.unprocessable('Shopify did not return an access_token.', undefined, 'SHOPIFY_TOKEN_EXCHANGE_FAILED');
  }

  const ttlSeconds = typeof json.expires_in === 'number' ? json.expires_in : 86_399;
  cachedClientToken = {
    token: json.access_token,
    expiresAtMs: Date.now() + ttlSeconds * 1000,
  };
  return json.access_token;
}

export async function shopifyAdminGraphQL<T>(
  query: string,
  variables: Record<string, unknown> = {}
): Promise<T> {
  if (!isShopifyAdminConfigured()) {
    throw AppError.unprocessable(
      'Shopify Admin API credentials are not configured. Set SHOPIFY_STORE_DOMAIN and SHOPIFY_CLIENT_ID/SHOPIFY_CLIENT_SECRET (or SHOPIFY_ADMIN_ACCESS_TOKEN).',
      { configured: false },
      'SHOPIFY_ADMIN_NOT_CONFIGURED'
    );
  }

  const domain = normalizeShopifyDomain(env.SHOPIFY_STORE_DOMAIN);
  const adminToken = await resolveShopifyAdminAccessToken();
  const endpoint = `https://${domain}/admin/api/${env.SHOPIFY_API_VERSION}/graphql.json`;
  const res = await fetch(endpoint, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'X-Shopify-Access-Token': adminToken,
    },
    body: JSON.stringify({ query, variables }),
  });

  if (!res.ok) {
    throw AppError.unprocessable(`Shopify Admin API HTTP ${res.status}`, undefined, 'SHOPIFY_ADMIN_HTTP_ERROR');
  }
  const json = (await res.json()) as AdminGraphQLResponse<T>;
  if (json.errors?.length) {
    throw AppError.unprocessable(json.errors[0].message, json.errors, 'SHOPIFY_ADMIN_GRAPHQL_ERROR');
  }
  return json.data as T;
}

export interface ShopifyAdminProductNode {
  id: string;
  title: string;
  handle: string;
  descriptionHtml: string;
  status: string;
  productType: string;
  tags: string[];
  images: { edges: Array<{ node: { id: string; url: string; altText: string | null } }> };
  variants: {
    edges: Array<{
      node: {
        id: string;
        title: string;
        sku: string | null;
        price: string;
        compareAtPrice: string | null;
        inventoryQuantity: number | null;
        availableForSale: boolean;
        inventoryItem: { id: string } | null;
      };
    }>;
  };
}

export async function fetchAllShopifyAdminProducts(cursor?: string) {
  const query = `
    query AdminProducts($first: Int!, $after: String) {
      products(first: $first, after: $after) {
        pageInfo { hasNextPage endCursor }
        edges {
          node {
            id
            title
            handle
            descriptionHtml
            status
            productType
            tags
            images(first: 10) {
              edges { node { id url altText } }
            }
            variants(first: 50) {
              edges {
                node {
                  id
                  title
                  sku
                  price
                  compareAtPrice
                  inventoryQuantity
                  availableForSale
                  inventoryItem { id }
                }
              }
            }
          }
        }
      }
    }
  `;
  return shopifyAdminGraphQL<{
    products: {
      pageInfo: { hasNextPage: boolean; endCursor: string | null };
      edges: Array<{ node: ShopifyAdminProductNode }>;
    };
  }>(query, { first: 50, after: cursor ?? null });
}

export async function fetchShopifyLocations() {
  const query = `
    query Locations {
      locations(first: 25) {
        edges {
          node { id name isActive fulfillsOnlineOrders }
        }
      }
    }
  `;
  const data = await shopifyAdminGraphQL<{
    locations: { edges: Array<{ node: { id: string; name: string; isActive: boolean; fulfillsOnlineOrders: boolean } }> };
  }>(query);
  return data.locations.edges.map((e) => e.node);
}

export async function setShopifyInventoryLevel(params: {
  inventoryItemId: string;
  locationId: string;
  availableQuantity: number;
}) {
  const mutation = `
    mutation SetInventory($input: InventorySetQuantitiesInput!) {
      inventorySetQuantities(input: $input) {
        userErrors { field message }
        inventoryAdjustmentGroup { reason }
      }
    }
  `;
  const data = await shopifyAdminGraphQL<{
    inventorySetQuantities: { userErrors: Array<{ field: string[]; message: string }> };
  }>(mutation, {
    input: {
      reason: 'correction',
      name: 'available',
      ignoreCompareQuantity: true,
      quantities: [
        {
          inventoryItemId: params.inventoryItemId,
          locationId: params.locationId,
          quantity: Math.max(0, Math.floor(params.availableQuantity)),
        },
      ],
    },
  });
  if (data.inventorySetQuantities.userErrors.length) {
    throw AppError.unprocessable(
      data.inventorySetQuantities.userErrors[0].message,
      data.inventorySetQuantities.userErrors
    );
  }
  return true;
}

export async function testShopifyAdminConnection() {
  const query = `query ShopInfo { shop { name myshopifyDomain currencyCode primaryDomain { url } plan { displayName } } }`;
  return shopifyAdminGraphQL<{
    shop: {
      name: string;
      myshopifyDomain: string;
      currencyCode: string;
      primaryDomain: { url: string };
      plan: { displayName: string };
    };
  }>(query);
}
