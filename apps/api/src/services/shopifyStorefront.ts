import { env, isShopifyStorefrontConfigured, normalizeShopifyDomain } from '../config/env.js';
import { resolveShopifyAdminAccessToken } from './shopifyAdmin.js';
import { AppError } from '../utils/http.js';

interface GraphQLResponse<T> {
  data?: T;
  errors?: Array<{ message: string; extensions?: unknown }>;
}

let cachedProvisionedStorefrontToken: string | null = null;

/**
 * Matches the connection approach from the earlier ALOKA app:
 * Uses SHOPIFY_STOREFRONT_ACCESS_TOKEN when provided, or automatically looks up / creates
 * a Storefront access token via the Admin API using SHOPIFY_ADMIN_ACCESS_TOKEN (or SHOPIFY_API).
 */
async function resolveStorefrontAccessToken(domain: string): Promise<string> {
  if (env.SHOPIFY_STOREFRONT_ACCESS_TOKEN.trim()) {
    return env.SHOPIFY_STOREFRONT_ACCESS_TOKEN.trim();
  }
  if (cachedProvisionedStorefrontToken) {
    return cachedProvisionedStorefrontToken;
  }

  const adminToken = await resolveShopifyAdminAccessToken();

  const baseAdminUrl = `https://${domain}/admin/api/${env.SHOPIFY_API_VERSION}`;
  const listRes = await fetch(`${baseAdminUrl}/storefront_access_tokens.json`, {
    headers: { 'X-Shopify-Access-Token': adminToken, 'Content-Type': 'application/json' },
  });
  if (listRes.ok) {
    const listJson = (await listRes.json()) as {
      storefront_access_tokens?: Array<{ access_token?: string }>;
    };
    const existing = listJson.storefront_access_tokens?.find((t) => Boolean(t.access_token));
    if (existing?.access_token) {
      cachedProvisionedStorefrontToken = existing.access_token;
      return existing.access_token;
    }
  }

  const createRes = await fetch(`${baseAdminUrl}/storefront_access_tokens.json`, {
    method: 'POST',
    headers: { 'X-Shopify-Access-Token': adminToken, 'Content-Type': 'application/json' },
    body: JSON.stringify({ storefront_access_token: { title: 'ALOKA Headless Storefront' } }),
  });
  if (!createRes.ok) {
    throw AppError.unprocessable(
      `Unable to auto-provision Shopify Storefront token (HTTP ${createRes.status}). Provide SHOPIFY_STOREFRONT_ACCESS_TOKEN explicitly.`,
      undefined,
      'SHOPIFY_TOKEN_PROVISION_FAILED'
    );
  }
  const created = (await createRes.json()) as { storefront_access_token?: { access_token?: string } };
  const token = created.storefront_access_token?.access_token;
  if (!token) {
    throw AppError.unprocessable('Shopify did not return a storefront access token.', undefined, 'SHOPIFY_TOKEN_PROVISION_FAILED');
  }
  cachedProvisionedStorefrontToken = token;
  return token;
}

async function storefrontQuery<T>(query: string, variables: Record<string, unknown> = {}): Promise<T> {
  if (!isShopifyStorefrontConfigured()) {
    throw AppError.unprocessable(
      'Shopify credentials are not configured. Set SHOPIFY_STORE_DOMAIN and SHOPIFY_API (or SHOPIFY_STOREFRONT_ACCESS_TOKEN) in your .env.',
      { configured: false },
      'SHOPIFY_NOT_CONFIGURED'
    );
  }

  const domain = normalizeShopifyDomain(env.SHOPIFY_STORE_DOMAIN);
  const token = await resolveStorefrontAccessToken(domain);
  const endpoint = `https://${domain}/api/${env.SHOPIFY_API_VERSION}/graphql.json`;
  const authHeader: Record<string, string> = token.startsWith('shpat_')
    ? { 'Shopify-Storefront-Private-Token': token }
    : { 'X-Shopify-Storefront-Access-Token': token };

  const res = await fetch(endpoint, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      ...authHeader,
    },
    body: JSON.stringify({ query, variables }),
  });

  if (!res.ok) {
    throw AppError.unprocessable(`Shopify Storefront API HTTP ${res.status}`, undefined, 'SHOPIFY_HTTP_ERROR');
  }
  const json = (await res.json()) as GraphQLResponse<T>;
  if (json.errors?.length) {
    throw AppError.unprocessable(json.errors[0].message, json.errors, 'SHOPIFY_GRAPHQL_ERROR');
  }
  return json.data as T;
}

const CART_FRAGMENT = `
  id
  checkoutUrl
  totalQuantity
  cost {
    subtotalAmount { amount currencyCode }
    totalAmount { amount currencyCode }
  }
  discountCodes { code applicable }
  lines(first: 100) {
    edges {
      node {
        id
        quantity
        cost {
          totalAmount { amount currencyCode }
        }
        merchandise {
          ... on ProductVariant {
            id
            title
            sku
            price { amount currencyCode }
            product { id title handle featuredImage { url altText } }
          }
        }
      }
    }
  }
`;

export async function createShopifyCart(lines: Array<{ merchandiseId: string; quantity: number }>) {
  const query = `
    mutation CartCreate($input: CartInput!) {
      cartCreate(input: $input) {
        cart { ${CART_FRAGMENT} }
        userErrors { field message }
      }
    }
  `;
  const data = await storefrontQuery<{
    cartCreate: { cart: unknown; userErrors: Array<{ field: string[]; message: string }> };
  }>(query, { input: { lines } });
  if (data.cartCreate.userErrors.length) {
    throw AppError.badRequest(data.cartCreate.userErrors[0].message, data.cartCreate.userErrors);
  }
  return data.cartCreate.cart;
}

export async function getShopifyCart(cartId: string) {
  const query = `query GetCart($cartId: ID!) { cart(id: $cartId) { ${CART_FRAGMENT} } }`;
  const data = await storefrontQuery<{ cart: unknown }>(query, { cartId });
  return data.cart;
}

export async function addShopifyCartLines(
  cartId: string,
  lines: Array<{ merchandiseId: string; quantity: number }>
) {
  const query = `
    mutation CartLinesAdd($cartId: ID!, $lines: [CartLineInput!]!) {
      cartLinesAdd(cartId: $cartId, lines: $lines) {
        cart { ${CART_FRAGMENT} }
        userErrors { field message }
      }
    }
  `;
  const data = await storefrontQuery<{
    cartLinesAdd: { cart: unknown; userErrors: Array<{ field: string[]; message: string }> };
  }>(query, { cartId, lines });
  if (data.cartLinesAdd.userErrors.length) {
    throw AppError.badRequest(data.cartLinesAdd.userErrors[0].message, data.cartLinesAdd.userErrors);
  }
  return data.cartLinesAdd.cart;
}

export async function updateShopifyCartLines(
  cartId: string,
  lines: Array<{ id: string; quantity: number }>
) {
  const query = `
    mutation CartLinesUpdate($cartId: ID!, $lines: [CartLineUpdateInput!]!) {
      cartLinesUpdate(cartId: $cartId, lines: $lines) {
        cart { ${CART_FRAGMENT} }
        userErrors { field message }
      }
    }
  `;
  const data = await storefrontQuery<{
    cartLinesUpdate: { cart: unknown; userErrors: Array<{ field: string[]; message: string }> };
  }>(query, { cartId, lines });
  if (data.cartLinesUpdate.userErrors.length) {
    throw AppError.badRequest(data.cartLinesUpdate.userErrors[0].message, data.cartLinesUpdate.userErrors);
  }
  return data.cartLinesUpdate.cart;
}

export async function removeShopifyCartLines(cartId: string, lineIds: string[]) {
  const query = `
    mutation CartLinesRemove($cartId: ID!, $lineIds: [ID!]!) {
      cartLinesRemove(cartId: $cartId, lineIds: $lineIds) {
        cart { ${CART_FRAGMENT} }
        userErrors { field message }
      }
    }
  `;
  const data = await storefrontQuery<{
    cartLinesRemove: { cart: unknown; userErrors: Array<{ field: string[]; message: string }> };
  }>(query, { cartId, lineIds });
  if (data.cartLinesRemove.userErrors.length) {
    throw AppError.badRequest(data.cartLinesRemove.userErrors[0].message, data.cartLinesRemove.userErrors);
  }
  return data.cartLinesRemove.cart;
}

export async function applyShopifyCartDiscount(cartId: string, discountCodes: string[]) {
  const query = `
    mutation CartDiscount($cartId: ID!, $discountCodes: [String!]!) {
      cartDiscountCodesUpdate(cartId: $cartId, discountCodes: $discountCodes) {
        cart { ${CART_FRAGMENT} }
        userErrors { field message }
      }
    }
  `;
  const data = await storefrontQuery<{
    cartDiscountCodesUpdate: { cart: unknown; userErrors: Array<{ field: string[]; message: string }> };
  }>(query, { cartId, discountCodes });
  if (data.cartDiscountCodesUpdate.userErrors.length) {
    throw AppError.badRequest(
      data.cartDiscountCodesUpdate.userErrors[0].message,
      data.cartDiscountCodesUpdate.userErrors
    );
  }
  return data.cartDiscountCodesUpdate.cart;
}

export async function fetchStorefrontProducts(first = 24) {
  const query = `
    query Products($first: Int!) {
      products(first: $first) {
        edges {
          node {
            id
            handle
            title
            description
            availableForSale
            featuredImage { url altText }
            variants(first: 20) {
              edges {
                node {
                  id
                  title
                  sku
                  availableForSale
                  price { amount currencyCode }
                }
              }
            }
          }
        }
      }
    }
  `;
  return storefrontQuery<{ products: { edges: Array<{ node: unknown }> } }>(query, { first });
}
