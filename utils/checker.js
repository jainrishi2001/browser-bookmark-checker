/**
 * Bookmark Checker Utility - MVP Edition
 *
 * Core logic for checking bookmark URLs with lenient handling
 * for SPAs and modern web apps (Netflix, ZEE5, Scrimba, etc.)
 */

/**
 * Strip hash fragments from URL
 * Hash fragments (#...) are client-side only and not sent to server
 * @param {string} url - The URL to clean
 * @returns {string} - URL without hash fragment
 */
function stripHashFragment(url) {
  try {
    const urlObj = new URL(url);
    urlObj.hash = ''; // Remove hash fragment
    return urlObj.toString();
  } catch (error) {
    // If URL parsing fails, return as-is
    return url;
  }
}

/**
 * Fetch a URL with a timeout using AbortController
 * Tries HEAD first for efficiency, falls back to GET if HEAD is blocked
 * @param {string} url - The URL to fetch
 * @param {number} timeoutMs - Timeout in milliseconds
 * @param {string} method - HTTP method ('HEAD' or 'GET')
 * @returns {Promise<Response>} - The fetch response
 * @throws {Error} - Throws on timeout or network error
 */
async function fetchWithTimeout(url, timeoutMs, method = 'HEAD') {
  const controller = new AbortController();
  const timeoutId = setTimeout(() => controller.abort(), timeoutMs);

  try {
    const response = await fetch(url, {
      signal: controller.signal,
      method: method,
      cache: 'no-cache',
      redirect: 'follow'
    });
    
    clearTimeout(timeoutId);
    return response;
  } catch (error) {
    clearTimeout(timeoutId);

    // Handle timeout errors
    if (
      error &&
      (error.name === 'AbortError' ||
        error.message === 'The user aborted a request.')
    ) {
      throw new Error('Request timeout');
    }

    // Re-throw other errors (network failures, DNS errors, etc.)
    if (error instanceof Error) throw error;
    throw new Error(String(error));
  }
}

/**
 * Check a bookmark URL and determine its status
 * MVP approach: Be lenient with SPAs and modern web apps
 * 
 * Strategy:
 * 1. Try HEAD request first (efficient, doesn't download page content)
 * 2. If HEAD fails or returns 405 (Method Not Allowed), retry with GET
 * 3. This handles sites that block HEAD requests correctly
 * 
 * Status Logic:
 * - 2xx → working
 * - 3xx → redirected
 * - 401, 402, 403 → paywalled (requires auth, NOT dead)
 * - Other 4xx/5xx → working (site responds, may be SPA route or bot protection)
 * - Network failure/timeout → dead (site truly unreachable)
 * 
 * @param {string} url - The bookmark URL to check
 * @returns {Promise<{status: string, httpStatus: number|null, finalUrl: string}>}
 */
async function checkBookmark(url) {
  const timeout = 10000; // 10 second timeout (increased for slow sites)

  try {
    // Strip hash fragments before fetching (they're client-side only)
    const cleanUrl = stripHashFragment(url);
    
    let response;
    
    try {
      // Step 1: Try HEAD request first (efficient, saves bandwidth)
      response = await fetchWithTimeout(cleanUrl, timeout, 'HEAD');
      
      // If HEAD returns 405 (Method Not Allowed) or 403, retry with GET
      if (response.status === 405 || response.status === 403) {
        console.log(`HEAD blocked for ${url}, retrying with GET`);
        response = await fetchWithTimeout(cleanUrl, timeout, 'GET');
      }
    } catch (headError) {
      // Step 2: If HEAD fails completely, fallback to GET
      console.log(`HEAD failed for ${url}, falling back to GET`);
      response = await fetchWithTimeout(cleanUrl, timeout, 'GET');
    }

    const httpStatus = response.status;
    const finalUrl = response.url || url;

    // Determine status based on HTTP response code
    if (httpStatus >= 200 && httpStatus < 300) {
      // Success: 2xx codes
      return { status: 'working', httpStatus, finalUrl };
    } else if (httpStatus >= 300 && httpStatus < 400) {
      // Redirect: 3xx codes
      return { status: 'redirected', httpStatus, finalUrl };
    } else if (httpStatus === 401 || httpStatus === 402 || httpStatus === 403) {
      // Authentication/paywall: 401, 402, 403
      // IMPORTANT: These are NOT dead links, site is reachable but requires auth
      return { status: 'paywalled', httpStatus, finalUrl };
    } else if (httpStatus >= 400) {
      // Other 4xx/5xx: Site responds but returns error
      // For SPAs and modern apps, this often means the site is working
      // but the specific route requires client-side handling or has bot protection
      // Mark as "working" to reduce false positives
      return { status: 'working', httpStatus, finalUrl };
    } else {
      // Unexpected status code (0, etc.)
      return { status: 'dead', httpStatus, finalUrl };
    }
  } catch (error) {
    // Network failure or timeout: Site is truly unreachable
    // This is the ONLY case we mark as "dead" in the MVP
    // Note: 401/402/403 responses will NOT reach this catch block
    return { status: 'dead', httpStatus: null, finalUrl: url };
  }
}

export { checkBookmark };
  