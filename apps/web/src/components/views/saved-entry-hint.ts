import { SAVED_ENTRY_ID_KEY } from '@/lib/saved-entry-key';

import { HERO_IMAGE } from './hero-image';

/**
 * Set on `<html>` before the home hero is parsed when a returning visitor has
 * a saved team. While it is set, `globals.css` removes the server-rendered hero
 * and shows the loading shell, so returning visitors never see the hero flash
 * before their dashboard.
 */
export const SAVED_ENTRY_HINT_ATTRIBUTE = 'data-saved-entry';

const API_BASE_URL = process.env['NEXT_PUBLIC_API_URL'] ?? 'http://localhost:8787';

/**
 * The requests the dashboard makes before it can draw a saved team. `{id}`
 * becomes the saved team id. Keep in step with `useLiveRankModel`: a path the
 * dashboard no longer asks for is fetched and thrown away.
 */
export const SAVED_ENTRY_PRELOAD_PATHS = [
  '/snapshot/entry/{id}',
  '/fpl/bootstrap-static-slim',
  '/fpl/fixtures-slim',
  '/fpl/entry/{id}/history/',
  '/fpl/rank-curve',
];

const HERO_PRELOAD = {
  rel: 'preload',
  as: 'image',
  imagesrcset: HERO_IMAGE.srcSet,
  imagesizes: HERO_IMAGE.sizes,
  fetchpriority: 'high',
};

/**
 * Inline script for the home route. It mirrors `resolveHomeChoice`: a saved
 * team wins unless the URL carries `?change=1` or `?clear=1`.
 *
 * A returning visitor gets the hint attribute and a preload for each dashboard
 * request, so the data downloads while the JavaScript does. Everyone else gets
 * a preload for the hero photograph, which the hidden hero would otherwise
 * make returning visitors download too.
 */
export const SAVED_ENTRY_HINT_SCRIPT = `(function(){var d=document,v=0;function h(a){try{var l=d.createElement('link');for(var k in a)l.setAttribute(k,a[k]);d.head.appendChild(l)}catch(e){}}try{var p=new URLSearchParams(location.search);if(p.get('change')!=='1'&&p.get('clear')!=='1'){var n=Number(localStorage.getItem(${JSON.stringify(SAVED_ENTRY_ID_KEY)}));if(Number.isInteger(n)&&n>0)v=n}}catch(e){}if(!v){h(${JSON.stringify(HERO_PRELOAD)});return}try{d.documentElement.setAttribute(${JSON.stringify(SAVED_ENTRY_HINT_ATTRIBUTE)},'')}catch(e){}${JSON.stringify(SAVED_ENTRY_PRELOAD_PATHS)}.forEach(function(x){h({rel:'preload',as:'fetch',crossorigin:'anonymous',href:${JSON.stringify(API_BASE_URL)}+x.replace('{id}',String(v))})})})()`;

/** Drops the hint once the client has decided to show the hero. */
export function clearSavedEntryHint(): void {
  if (typeof document === 'undefined') return;
  document.documentElement.removeAttribute(SAVED_ENTRY_HINT_ATTRIBUTE);
}
