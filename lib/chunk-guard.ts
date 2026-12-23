import { GUARD_COPY } from './chunk-guard-copy.mjs';
import { GUARD_FONTS } from './chunk-guard-fonts';

/**
 * Never a blank page when one of the app's files fails to load (a deploy replaced it, the CDN served an old page, the
 * network dropped it): the first time, the page loads itself again past the CDN (`?_fresh=`); if that fails too, it
 * shows VINOM's "there's a new version" screen with a Reload button instead of a white screen.
 *
 * Inline in <head>, before any app file, so it must stand alone: the words (lib/chunk-guard-copy.mjs), VINOM's fonts
 * cut to those letters (lib/chunk-guard-fonts.ts, ~5 KB English / ~10 KB Arabic) and the mark all travel inside it.
 * Only the page's own language is inlined. Plain ES5 on purpose (old browsers, and it runs before the app's code).
 */
const MARK = '<svg viewBox="0 0 100 100" width="72" height="72" aria-hidden="true"><rect width="100" height="100" rx="24" fill="#FF4A1C"/><path d="M22 28 H38 L50 62 L62 28 H78 L58 82 H42 Z" fill="#0B0A0F"/><path d="M80 11 C80.968 19.58 82.42 21.032 91 22 C82.42 22.968 80.968 24.42 80 33 C79.032 24.42 77.58 22.968 69 22 C77.58 21.032 79.032 19.58 80 11 Z" fill="#0B0A0F"/></svg>';
const RELOAD = '<svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M21 12a9 9 0 1 1-2.64-6.36"/><path d="M21 3v6h-6"/></svg>';

function css(locale: 'ar' | 'en') {
  const ar = locale === 'ar';
  return `:host{all:initial;position:fixed;inset:0;z-index:2147483647;display:block}
.w{position:absolute;inset:0;display:flex;align-items:center;justify-content:center;padding:32px 24px;box-sizing:border-box;overflow:auto;
background:radial-gradient(70% 50% at 50% 0%,rgba(255,74,28,.20),transparent 70%),radial-gradient(50% 40% at 50% 100%,rgba(255,74,28,.08),transparent 70%),#0B0A0F;
outline:none;color:#F3EFE6;font-family:'VINOM Guard Body',system-ui,sans-serif;text-align:center;-webkit-font-smoothing:antialiased}
.c{max-width:520px;width:100%;display:flex;flex-direction:column;align-items:center}
.m{filter:drop-shadow(0 16px 48px rgba(255,74,28,.35));line-height:0}
h1{margin:32px 0 12px;text-wrap:balance;font:800 clamp(24px,6.2vw,34px)/${ar ? '1.45' : '1.15'} 'VINOM Guard Display',system-ui,sans-serif;letter-spacing:${ar ? '0' : '-.01em'};${ar ? '' : 'text-transform:uppercase;'}color:#F3EFE6}
p{margin:0;text-wrap:balance;font-size:17px;line-height:1.7;color:#A39DAE;max-width:400px}
button{margin-top:32px;display:inline-flex;align-items:center;justify-content:center;gap:10px;min-height:52px;padding:0 32px;border:0;border-radius:999px;
background:#FF4A1C;color:#0B0A0F;font:700 16px/1 'VINOM Guard Label',system-ui,sans-serif;cursor:pointer;box-shadow:0 10px 32px rgba(255,74,28,.30);transition:transform .15s,box-shadow .15s}
button:hover{transform:translateY(-1px);box-shadow:0 14px 40px rgba(255,74,28,.40)}
button:focus-visible,a:focus-visible{outline:2px solid #F3EFE6;outline-offset:3px}
button svg{flex:none}
a{margin-top:20px;display:inline-flex;align-items:center;min-height:44px;padding:0 8px;font-size:14px;color:#A39DAE;text-decoration:underline;text-underline-offset:4px;text-decoration-color:rgba(163,157,174,.45)}
a:hover{color:#F3EFE6}
@media (prefers-reduced-motion:no-preference){.c{animation:in .45s cubic-bezier(.2,.8,.2,1) both}}
@keyframes in{from{opacity:0;transform:translateY(8px)}to{opacity:1;transform:none}}`;
}

export function chunkGuardScript(locale: string): string {
  const l: 'ar' | 'en' = locale === 'ar' ? 'ar' : 'en';
  const c = GUARD_COPY[l];
  const f = GUARD_FONTS[l];
  const subject = l === 'ar' ? 'الصفحة ما اكتمل تحميلها' : 'A page did not finish loading';
  const fontFaces = `@font-face{font-family:'VINOM Guard Display';font-weight:800;font-display:block;src:url(data:font/woff2;base64,${f.display}) format('woff2')}@font-face{font-family:'VINOM Guard Label';font-weight:700;font-display:block;src:url(data:font/woff2;base64,${f.label}) format('woff2')}@font-face{font-family:'VINOM Guard Body';font-weight:400;font-display:block;src:url(data:font/woff2;base64,${f.body}) format('woff2')}`;
  const html = `<div class="w" tabindex="-1" role="alertdialog" aria-modal="true" aria-labelledby="t" aria-describedby="d" dir="${l === 'ar' ? 'rtl' : 'ltr'}" lang="${l}"><div class="c"><div class="m">${MARK}</div><h1 id="t">${c.title}</h1><p id="d">${c.body}</p><button type="button">${RELOAD}<span>${c.button}</span></button><a href="mailto:info@vinomai.com?subject=${encodeURIComponent(subject)}">${c.contact}</a></div></div>`;
  const J = JSON.stringify;
  return `(function(){try{
var K='vinom_reload:'+location.pathname,W=window,S=W.sessionStorage;
var u=new URL(location.href);if(u.searchParams.has('_fresh')){u.searchParams.delete('_fresh');history.replaceState(history.state,'',u.pathname+u.search+u.hash)}
function again(){var n=new URL(location.href);n.searchParams.set('_fresh',String(Date.now()));location.replace(n.toString())}
function show(){if(document.getElementById('vinom-load-failed'))return;
var st=document.createElement('style');st.textContent=${J(fontFaces)};document.head.appendChild(st);
var h=document.createElement('div');h.id='vinom-load-failed';(document.body||document.documentElement).appendChild(h);
var r=h.attachShadow?h.attachShadow({mode:'open'}):h;r.innerHTML='<style>'+${J(css(l))}+'</style>'+${J(html)};
var b=r.querySelector('button');b.onclick=function(){try{S.removeItem(K)}catch(e){}again()};try{r.querySelector('.w').focus()}catch(e){}}
function fail(){var t=0;try{t=Number(S.getItem(K)||0)}catch(e){}if(Date.now()-t>60000){try{S.setItem(K,String(Date.now()))}catch(e){}again()}else if(document.body)show();else W.addEventListener('DOMContentLoaded',show)}
W.__vinomChunkFail=fail;
W.addEventListener('error',function(e){var t=e.target;if(!t||t===W)return;var s=t.src||t.href||'';if((t.tagName==='SCRIPT'||(t.tagName==='LINK'&&t.rel==='stylesheet'))&&/\\/_next\\/static\\//.test(s))fail()},true);
W.addEventListener('unhandledrejection',function(e){var r=e.reason;var m=String(r&&(r.message||r)||'');if((r&&r.name==='ChunkLoadError')||/Loading (CSS )?chunk|dynamically imported module|Importing a module script failed/i.test(m))fail()});
W.addEventListener('load',function(){setTimeout(function(){try{S.removeItem(K)}catch(e){}},30000)});
}catch(e){}})();`;
}
