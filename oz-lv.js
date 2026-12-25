/* OhmZone like heart + view count (fallback loader for large pages via middleware).
   Same capsule as likes-views.mjs inline version; slug from URL, four languages share counts. */
(function(){try{
if(document.querySelector('.oz-lv'))return;
var m=location.pathname.match(/^\/(fr|zh|es)\/(.+)\.html$/)||location.pathname.match(/^\/(.+)\.html$/);
if(!m)return;
var lang=m.length===3?m[1]:'en',slug=m[m.length-1];
if(slug==='index'||slug.indexOf('category-')===0||['about','contact','privacy','terms','credibility','admin-stats','404'].indexOf(slug)>=0)return;
var S={en:{like:'Like this calculator',unlike:'Remove your like',views:'views'},
fr:{like:'Aimer ce calculateur',unlike:'Retirer votre mention J’aime',views:'vues'},
zh:{like:'喜欢这个计算器',unlike:'取消喜欢',views:'浏览量'},
es:{like:'Me gusta esta calculadora',unlike:'Quitar tu me gusta',views:'vistas'}}[lang];
var css=".oz-favbar{display:flex;flex-wrap:wrap;align-items:center;gap:8px}"
+".oz-lv{display:inline-flex;align-items:center;gap:10px;height:32px;padding:0 12px;border-radius:999px;background:rgba(255,255,255,.045);border:1px solid rgba(168,182,198,.22);box-shadow:0 1px 6px rgba(0,0,0,.18),inset 0 1px 0 rgba(255,255,255,.06);backdrop-filter:blur(6px);-webkit-backdrop-filter:blur(6px);font-family:'Inter',system-ui,sans-serif;font-size:12.5px;line-height:1;color:#a8b6c6}"
+".oz-lv-like{display:inline-flex;align-items:center;gap:6px;background:none;border:0;padding:4px 2px;margin:-4px -2px;cursor:pointer;color:inherit;font:inherit;border-radius:999px}"
+".oz-lv-like:focus-visible{outline:2px solid #5ec8c0;outline-offset:2px}"
+".oz-lv-heart{width:16px;height:16px;flex:none;fill:none;stroke:#a8b6c6;stroke-width:1.6;stroke-linejoin:round;transition:stroke .25s ease,filter .25s ease,transform .25s ease}"
+".oz-lv-like:hover .oz-lv-heart{stroke:#fb9aab;transform:scale(1.12)}"
+".oz-lv-like[aria-pressed=\"true\"] .oz-lv-heart{fill:url(#oz-lv-grad);stroke:#fb7185;filter:drop-shadow(0 0 5px rgba(244,63,94,.45))}"
+".oz-lv-like.oz-lv-pop .oz-lv-heart{animation:oz-lv-pop .45s cubic-bezier(.2,2.2,.4,1)}"
+"@keyframes oz-lv-pop{0%{transform:scale(.7)}55%{transform:scale(1.35)}100%{transform:scale(1)}}"
+"@media (prefers-reduced-motion:reduce){.oz-lv-like.oz-lv-pop .oz-lv-heart{animation:none}.oz-lv-heart{transition:none}}"
+".oz-lv-num{font-variant-numeric:tabular-nums;letter-spacing:.01em;min-width:1ch;opacity:0;transition:opacity .4s ease}"
+".oz-lv-num.oz-lv-on{opacity:1}.oz-lv-sep{width:1px;height:14px;background:rgba(168,182,198,.25)}"
+".oz-lv-views{display:inline-flex;align-items:center;gap:6px}"
+".oz-lv-eye{width:16px;height:16px;flex:none;fill:none;stroke:#8fa3bb;stroke-width:1.5;stroke-linecap:round;stroke-linejoin:round}"
+"@media (prefers-color-scheme:light){.oz-lv{background:rgba(15,40,70,.04);border-color:rgba(15,40,70,.14);color:#4b5b6e;box-shadow:0 1px 5px rgba(15,40,70,.08),inset 0 1px 0 rgba(255,255,255,.7)}.oz-lv-heart{stroke:#64798f}.oz-lv-eye{stroke:#64798f}.oz-lv-sep{background:rgba(15,40,70,.16)}}";
var st=document.createElement('style');st.textContent=css;document.head.appendChild(st);
var wrap=document.createElement('span');wrap.className='oz-lv';
wrap.innerHTML='<button type="button" class="oz-lv-like" aria-pressed="false" aria-label="'+S.like+'" title="'+S.like+'">'
+'<svg class="oz-lv-heart" viewBox="0 0 24 24" aria-hidden="true"><defs><linearGradient id="oz-lv-grad" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#fb9aab"/><stop offset=".55" stop-color="#f43f5e"/><stop offset="1" stop-color="#e11d48"/></linearGradient></defs>'
+'<path d="M12 20.7C6.4 16.9 3 13.6 3 9.9 3 7.2 5 5 7.6 5c1.7 0 3.3.9 4.4 2.4C13.1 5.9 14.7 5 16.4 5 19 5 21 7.2 21 9.9c0 3.7-3.4 7-9 10.8z"/></svg>'
+'<span class="oz-lv-num oz-lv-likes"></span></button><span class="oz-lv-sep" aria-hidden="true"></span>'
+'<span class="oz-lv-views" role="img" aria-label="'+S.views+'" title="'+S.views+'">'
+'<svg class="oz-lv-eye" viewBox="0 0 24 24" aria-hidden="true"><path d="M2.5 12S6 5.5 12 5.5 21.5 12 21.5 12 18 18.5 12 18.5 2.5 12 2.5 12z"/><circle cx="12" cy="12" r="3"/></svg>'
+'<span class="oz-lv-num oz-lv-viewnum"></span></span>';
var bar=document.querySelector('.oz-favbar');
if(bar)bar.appendChild(wrap);else{var h1=document.querySelector('h1');if(h1&&h1.parentElement)h1.after(wrap);else return;}
var NS='ohmzone-space',API='https://abacus.jasoncameron.dev';
var btn=wrap.querySelector('.oz-lv-like'),likeNum=wrap.querySelector('.oz-lv-likes'),
    viewNum=wrap.querySelector('.oz-lv-viewnum'),viewWrap=wrap.querySelector('.oz-lv-views');
function fmt(n){try{return new Intl.NumberFormat(document.documentElement.lang||undefined).format(n);}catch(e){return String(n);}}
function load(){try{var v=JSON.parse(localStorage.getItem('ohmzone-likes')||'[]');return Array.isArray(v)?v:[];}catch(e){return[];}}
function liked(){return load().indexOf(slug)>=0;}
function paint(){var on=liked();btn.setAttribute('aria-pressed',on?'true':'false');
  btn.setAttribute('aria-label',on?S.unlike:S.like);btn.title=on?S.unlike:S.like;}
function call(path){var c=('AbortController' in window)?new AbortController():null;
  var t=c?setTimeout(function(){c.abort();},4000):null;
  return fetch(API+path,{mode:'cors',cache:'no-store',signal:c?c.signal:undefined})
   .then(function(r){if(t)clearTimeout(t);if(r.status===404)return{value:0};if(!r.ok)throw 0;return r.json();})
   .then(function(j){return (j&&typeof j.value==='number')?j.value:null;})
   .catch(function(){if(t)clearTimeout(t);return null;});}
var net=null,busy=false;
function showLikes(){if(net===null)return;likeNum.textContent=fmt(Math.max(0,net));likeNum.classList.add('oz-lv-on');}
paint();
btn.addEventListener('click',function(){
  if(busy)return;busy=true;
  var on=liked(),list=load();
  if(on){list=list.filter(function(x){return x!==slug;});}else{list.push(slug);}
  try{localStorage.setItem('ohmzone-likes',JSON.stringify(list));}catch(e){}
  paint();
  if(!on){btn.classList.remove('oz-lv-pop');void btn.offsetWidth;btn.classList.add('oz-lv-pop');}
  if(net!==null){net+=on?-1:1;showLikes();}
  call('/hit/'+NS+'/'+slug+(on?'--unlikes':'--likes')).then(function(){busy=false;});
});
var bot=/bot|crawl|spider|slurp|headless/i.test(navigator.userAgent||'')||navigator.webdriver;
var counted=false;try{counted=!!sessionStorage.getItem('oz-viewed-'+slug);}catch(e){}
var viewCall=(!counted&&!bot)?call('/hit/'+NS+'/'+slug+'--views'):call('/get/'+NS+'/'+slug+'--views');
if(!counted&&!bot){try{sessionStorage.setItem('oz-viewed-'+slug,'1');}catch(e){}}
Promise.all([call('/get/'+NS+'/'+slug+'--likes'),call('/get/'+NS+'/'+slug+'--unlikes'),viewCall])
 .then(function(r){
   if(r[0]!==null&&r[1]!==null){net=r[0]-r[1];showLikes();}
   if(r[2]!==null){viewNum.textContent=fmt(r[2]);viewNum.classList.add('oz-lv-on');
     viewWrap.setAttribute('aria-label',fmt(r[2])+' '+S.views);viewWrap.title=fmt(r[2])+' '+S.views;}
   else{viewWrap.style.display='none';var sep=wrap.querySelector('.oz-lv-sep');if(sep)sep.style.display='none';}
 });
}catch(e){}})();
