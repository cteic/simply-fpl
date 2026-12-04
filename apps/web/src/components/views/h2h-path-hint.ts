/**
 * Set on `<html>` before the head-to-head body is parsed when the path carries
 * a usable pair of team ids. `globals.css` uses it to pick which of the two
 * server-rendered states stays on screen. See `head-to-head-view.tsx`.
 */
export const H2H_PAIR_HINT_ATTRIBUTE = 'data-h2h-pair';

/**
 * Inline script for the head-to-head route. It mirrors `readIdsFromLocation`
 * in `head-to-head-view.tsx`: two different positive integers in the path.
 *
 * `/h2h/<a>/<b>` is rewritten to the static `/h2h` shell by the middleware, so
 * the server never sees the ids and cannot choose a state itself.
 */
export const H2H_PAIR_HINT_SCRIPT = `try{var m=/^\\/h2h\\/([^/]+)\\/([^/]+)\\/?$/.exec(location.pathname);if(m){var a=parseInt(m[1],10),b=parseInt(m[2],10);if(a>0&&b>0&&a!==b)document.documentElement.setAttribute(${JSON.stringify(H2H_PAIR_HINT_ATTRIBUTE)},'')}}catch(e){}`;
