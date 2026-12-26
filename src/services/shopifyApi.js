const SHOPIFY_DOMAIN = import.meta.env.VITE_SHOPIFY_STORE_DOMAIN || '71zrbc-w0.myshopify.com';
const STOREFRONT_TOKEN = import.meta.env.VITE_SHOPIFY_STOREFRONT_TOKEN || '';
const API_VERSION = '2025-01';

/**
 * Call Shopify Storefront GraphQL API.
 */
async function storefrontQuery(query, variables = {}) {
  if (!STOREFRONT_TOKEN) {
    throw new Error('Missing VITE_SHOPIFY_STOREFRONT_TOKEN');
  }
  const res = await fetch(`https://${SHOPIFY_DOMAIN}/api/${API_VERSION}/graphql.json`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'X-Shopify-Storefront-Access-Token': STOREFRONT_TOKEN,
    },
    body: JSON.stringify({ query, variables }),
  });
  const json = await res.json();
  if (json.errors?.length) {
    throw new Error(json.errors.map((e) => e.message).join('; '));
  }
  return json.data;
}

/**
 * Fetch variant GID for a fragrance handle via Storefront API (fallback if not in static map).
 */
export async function fetchShopifyVariantByHandle(handle, preferredTitle = '') {
  const data = await storefrontQuery(
    `query($handle: String!) {
      product(handle: $handle) {
        id
        title
        variants(first: 10) {
          edges {
            node {
              id
              title
              availableForSale
              price { amount currencyCode }
            }
          }
        }
      }
    }`,
    { handle }
  );
  const edges = data?.product?.variants?.edges || [];
  if (!edges.length) return null;
  const match = preferredTitle
    ? edges.find((e) => e.node.title.toLowerCase() === preferredTitle.toLowerCase())
    : null;
  return (match || edges[0]).node;
}

/**
 * Create a Shopify Cart and return { id, checkoutUrl } using Storefront API cartCreate.
 */
export async function createShopifyCheckout(items = []) {
  const lines = [];
  for (const item of items) {
    let gid = item.shopifyGid;
    if (!gid && item.fragranceId) {
      const v = await fetchShopifyVariantByHandle(item.fragranceId, item.size);
      gid = v?.id;
    }
    if (gid) {
      lines.push({
        merchandiseId: gid,
        quantity: Number(item.quantity || 1),
      });
    }
  }

  if (!lines.length) {
    throw new Error('No matching Shopify variants found for checkout.');
  }

  const data = await storefrontQuery(
    `mutation cartCreate($input: CartInput!) {
      cartCreate(input: $input) {
        cart {
          id
          checkoutUrl
        }
        userErrors {
          field
          message
        }
      }
    }`,
    {
      input: {
        lines,
        note: 'Order placed via FragFever Storefront',
        attributes: [{ key: 'source', value: 'fragfever_storefront' }],
      },
    }
  );

  const payload = data?.cartCreate;
  if (payload?.userErrors?.length) {
    throw new Error(payload.userErrors.map((e) => e.message).join('; '));
  }
  if (!payload?.cart?.checkoutUrl) {
    throw new Error('Shopify did not return a checkout URL.');
  }
  return payload.cart;
}
