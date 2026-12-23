/**
 * Never a blank page when one of the app's files fails to load (a deploy replaced it, the CDN served an old page, the
 * network dropped it): the first time, the page loads itself again past the CDN (`?_fresh=`); if that fails too, it
 * shows a short message with a "Reload" button instead of a white screen. Inline in <head>, before any app file.
 * Plain ES5 on purpose (it must run in old browsers and before the app's own code).
 */
export const CHUNK_GUARD_SCRIPT = `(function(){try{
var K='vinom_reload:'+location.pathname,W=window,S=W.sessionStorage;
var u=new URL(location.href);if(u.searchParams.has('_fresh')){u.searchParams.delete('_fresh');history.replaceState(history.state,'',u.pathname+u.search+u.hash)}
function again(){var n=new URL(location.href);n.searchParams.set('_fresh',String(Date.now()));location.replace(n.toString())}
function show(){if(document.getElementById('vinom-load-failed'))return;var ar=document.documentElement.lang==='ar';
var d=document.createElement('div');d.id='vinom-load-failed';d.setAttribute('role','alert');d.dir=ar?'rtl':'ltr';
d.style.cssText='position:fixed;inset:0;z-index:2147483647;display:grid;place-items:center;padding:24px;background:#0B0A0F;color:#F6F3EC;font:16px/1.5 system-ui,-apple-system,"Segoe UI",Tahoma,sans-serif;text-align:center';
d.innerHTML='<div><div style="width:56px;height:56px;border-radius:14px;background:#FF4A1C;margin:0 auto 20px;display:grid;place-items:center;color:#0B0A0F;font-weight:800;font-size:28px">V</div><h1 style="font-size:20px;margin:0 0 8px">'+(ar?'الصفحة ما اكتمل تحميلها':'This page did not finish loading')+'</h1><p style="opacity:.75;margin:0 0 20px">'+(ar?'غالباً بسبب تحديث جديد للموقع أو انقطاع في الاتصال.':'Usually a new version of the site or a dropped connection.')+'</p><button type="button" style="min-height:44px;background:#FF4A1C;color:#0B0A0F;border:0;border-radius:999px;padding:10px 22px;font:inherit;font-weight:700;cursor:pointer">'+(ar?'أعد التحميل':'Reload')+'</button></div>';
d.querySelector('button').onclick=function(){try{S.removeItem(K)}catch(e){}again()};(document.body||document.documentElement).appendChild(d)}
function fail(){var t=0;try{t=Number(S.getItem(K)||0)}catch(e){}if(Date.now()-t>60000){try{S.setItem(K,String(Date.now()))}catch(e){}again()}else if(document.body)show();else W.addEventListener('DOMContentLoaded',show)}
W.__vinomChunkFail=fail;
W.addEventListener('error',function(e){var t=e.target;if(!t||t===W)return;var s=t.src||t.href||'';if((t.tagName==='SCRIPT'||(t.tagName==='LINK'&&t.rel==='stylesheet'))&&/\\/_next\\/static\\//.test(s))fail()},true);
W.addEventListener('unhandledrejection',function(e){var r=e.reason;var m=String(r&&(r.message||r)||'');if((r&&r.name==='ChunkLoadError')||/Loading (CSS )?chunk|dynamically imported module|Importing a module script failed/i.test(m))fail()});
W.addEventListener('load',function(){setTimeout(function(){try{S.removeItem(K)}catch(e){}},30000)});
}catch(e){}})();`;
