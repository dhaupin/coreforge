/**
 * src/AppIslands.jsx
 * ==================
 * TEMPLATE FILE -- register your island components here.
 *
 * Each entry maps a data-pre-island name to a React component, or to a lazy
 * loader. The name must match exactly what you put in the HTML attribute.
 *
 * Island components:
 *   - Run only in the browser, never during SSR prerender.
 *   - Receive the JSON object in data-pre-props (empty when absent).
 *   - Replace any fallback content inside the <pre-island> element.
 *
 * Usage in your page JSX:
 *
 *   // eager (default) -- mounts immediately after hydration
 *   <pre-island data-pre-island="recently-viewed" />
 *
 *   // visible -- mounts when scrolled into viewport
 *   <pre-island data-pre-island="cart-widget" data-pre-load="visible">
 *     <span className="island-loading">Loading cart...</span>
 *   </pre-island>
 *
 *   // idle -- mounts during browser idle time
 *   <pre-island data-pre-island="promo-banner" data-pre-load="idle" />
 *
 *   // props -- serializable JSON only
 *   <pre-island data-pre-island="booking" data-pre-props='{"service":"cut"}' />
 *
 * Lazy registration keeps an island out of the page bundle:
 *
 *   export const islands = {
 *     booking: { load: () => import('./islands/Booking.jsx') },
 *   }
 *
 * Site-owned: `update` never overwrites this file.
 */

export const islands = {
  // 'your-island': YourIsland,
  // 'booking': { load: () => import('./islands/Booking.jsx') },
}
