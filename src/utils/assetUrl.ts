/**
 * Resolves static asset URLs against Vite's BASE_URL so root-relative paths
 * like "/src/assets/images/..." work both at "/" and under subpath deployments
 * such as GitHub Pages ("https://<user>.github.io/<repo>/").
 */
export function resolveAssetUrl(
  url: string,
  baseUrl: string = (typeof import.meta !== 'undefined' && import.meta.env?.BASE_URL) || '/',
): string {
  if (!url) return url;

  if (
    url.startsWith('http://') ||
    url.startsWith('https://') ||
    url.startsWith('data:') ||
    url.startsWith('blob:') ||
    url.startsWith('//')
  ) {
    return url;
  }

  if (url.startsWith('/src/assets/')) {
    const normalizedBase = baseUrl.endsWith('/') ? baseUrl : `${baseUrl}/`;
    return `${normalizedBase}${url.slice(1)}`;
  }

  return url;
}
