/* ==========================================================================
   research.js — 過去の出来事との比較研究（マンデン図の中）
   ・いま表示中の日時・場所を「出来事」として、名前・出典・気づきと一緒に保存する
   ・選んだ出来事の天体配置・ルーラー・暦・ニュース・経済指標を横に並べて比べる
   保存：localStorage の hoshiyomi_research_v1（この端末・このブラウザの中だけ。書き出し・読み込みができる）
   値が取れないものは「未確認」と出し、推測で埋めない。
   依存：mundane.js（Mundane）、rulers.js、ruler-view.js、koyomi.js、market-data.js、day-news.js、index.html本体
   ========================================================================== */
const Research = (() => {
  const $ = id => document.getElementById(id);
  const KEY = 'hoshiyomi_research_v1', MAX = 6, KINDS = ['確定終値','速報値','取引途中の値','参考レート','そのほか'];
  const esc = s => String(s).replace(/[&<>"']/g,c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  const p2 = n => String(n).padStart(2,'0');
  const jst = t => new Date(t+9*3600000);
  const dateOf = t => { const d = jst(t); return `${d.getUTCFullYear()}/${d.getUTCMonth()+1}/${d.getUTCDate()}`; };
  const timeOf = t => { const d = jst(t); return `${p2(d.getUTCHours())}:${p2(d.getUTCMinutes())}`; };
  const okUrl = u => /^https?:\/\/\S+$/i.test(u);
  const link = (u,t) => `<a href="${esc(u)}" target="_blank" rel="noopener noreferrer">${esc(t)}</a>`;
  const num = v => v.toLocaleString('ja-JP',{minimumFractionDigits:2,maximumFractionDigits:2});

  // ---- 保存 ----
  // events：[{id, title, t, place:{name,lat,lon,tz}, timeKnown, url, note, econ:[{name,value,kind,at,url}], at:更新時刻}]
  // 時刻が分からない出来事は、その日の正午（日本時間）を t にする
  const str = (v,n) => typeof v==='string' ? v.slice(0,n) : '';
  function clean(e){
    if(!e||typeof e!=='object'||typeof e.id!=='string'||!str(e.title,1)||!Number.isFinite(e.t)) return null;
    const y = new Date(e.t).getUTCFullYear(), p = e.place;
    if(!(y>=1800&&y<=2200)||!p||!Number.isFinite(p.lat)||!Number.isFinite(p.lon)||Math.abs(p.lat)>66||Math.abs(p.lon)>180) return null;
    try{ new Intl.DateTimeFormat('en-US',{timeZone:p.tz}); }catch{ return null; }
    if(typeof p.tz!=='string') return null;
    const place = {name:str(p.name,80)||'場所',lat:p.lat,lon:p.lon,tz:p.tz}; if(typeof p.tzFrom==='string') place.tzFrom = str(p.tzFrom,80);
    return {id:e.id.slice(0,40),title:str(e.title,100),t:e.t,place,timeKnown:e.timeKnown!==false,url:okUrl(str(e.url,1000))?str(e.url,1000):'',note:str(e.note,20000),
      econ:(Array.isArray(e.econ)?e.econ:[]).filter(x => x&&str(x.name,1)).slice(0,20).map(x => ({name:str(x.name,60),value:str(x.value,60),kind:KINDS.includes(x.kind)?x.kind:'そのほか',at:str(x.at,60),url:okUrl(str(x.url,1000))?str(x.url,1000):''})),at:Number(e.at)||0};
  }
  let D = {events:[],pick:[],cur:true}, undo = null, editing = null, broken = false;
  function load(){
    try{
      const s = localStorage.getItem(KEY); if(!s) return;
      const o = JSON.parse(s); D = {events:(o.events||[]).map(clean).filter(Boolean),pick:Array.isArray(o.pick)?o.pick:[],cur:o.cur!==false};
      D.pick = D.pick.filter(id => D.events.some(e => e.id===id));
      if(D.events.length!==(o.events||[]).length) broken = true; // 読めない記録が混ざっている
    }catch{ broken = true; }
  }
  function store(){
    try{
      // 読めない記録が残っている時は、上書きする前に別の名前で控えを残す
      if(broken){ localStorage.setItem(KEY+'_backup',localStorage.getItem(KEY)); broken = false; }
      localStorage.setItem(KEY,JSON.stringify({v:1,...D})); return true;
    }catch{ msg('この端末に保存できませんでした。ブラウザの保存容量や設定を確認してください。',true); return false; }
  }
  function msg(t,err,canUndo){ const m = $('sMsg'); m.textContent = t; m.classList.toggle('err',!!err); $('sUndo').hidden = !canUndo; }

  // ---- 1件分の計算 ----
  const cache = new Map();
  function snap(c){
    const S = Mundane.state, key = [c.t,c.place.lat,c.place.lon,S.scheme,S.orb,c.timeKnown].join();
    if(cache.has(key)) return cache.get(key);
    const ch = Mundane.chartAt(c.t,c.place,S.orb), bodies = c.timeKnown ? PLANETS : PLANETS.filter(p => p!=='Moon');
    const s = {ch,retro:Object.fromEntries(PLANETS.map(p => [p,ch.retro(p)])),asp:ch.aspects.filter(a => bodies.includes(a.a)&&bodies.includes(a.b)),pat:Rulers.patterns(ch.pos,bodies),
      r:c.timeKnown?Rulers.houses(ch.pos,ch.houses,S.scheme):null,d:Rulers.dispositor(ch.pos,S.scheme),k:Koyomi.day(Koyomi.dayOf(c.t))};
    if(cache.size>200) cache.clear();
    cache.set(key,s); return s;
  }
  const MAJOR = [0,60,90,120,180], si = (s,p) => Rulers.signOf(s.ch.pos[p]);
  const EL = ['火','地','風','水'], MO = ['活動','不動','柔軟'];
  const names = l => l.map(p => PNAMES[p]).join('・');
  const aspText = a => `${PNAMES[a.a]} ${a.sym} ${PNAMES[a.b]}`;
  const patText = f => `${Rulers.PATTERNS[f.kind][0]}${f.sign!==undefined?`（${SIGNS[f.sign]}）`:''}：${names(f.bodies)}${f.apex&&f.kind!=='kite'?`（頂点 ${PNAMES[f.apex]}）`:''}`;
  const L = (h,c='') => `<div class="c-l ${c}">${h}</div>`;
  const NO_TIME = L('時刻が分からないため出しません','none');
  const kList = k => [k.rokuyo,...k.events.map(e => e.name),...(k.doyo?[`${k.doyo.season}の土用`]:[]),...k.marks];

  // 比べる項目：[見出し, 補足, セルの中身を返す関数]。並び順はここで決まる
  const ROWS = [
    ['天体配置と逆行','Rは逆行',(s,c) => PLANETS.map(p => L(`${PSYM[p]}&#xFE0E; ${PNAMES[p]} ${posText(s.ch.pos[p])}${s.retro[p]?' <span class="eph-r">R</span>':''}${c.timeKnown?`<small>第${planetHouse(s.ch.pos[p],s.ch.houses)}ハウス</small>`:''}`)).join('')+(c.timeKnown?'':L('正午の位置。月は前後に最大7°ほど違うことがあります','none'))],
    ['エレメント','10天体の数',s => EL.map((n,i) => { const l = PLANETS.filter(p => si(s,p)%4===i); return L(`<b class="${ELEMENT_CLS[i]}">${n} ${l.length}</b><small>${names(l)||'なし'}</small>`); }).join('')],
    ['三区分','10天体の数',s => MO.map((n,i) => { const l = PLANETS.filter(p => si(s,p)%3===i); return L(`<b>${n} ${l.length}</b><small>${names(l)||'なし'}</small>`); }).join('')],
    ['主要アスペクト','0・60・90・120・180°',s => s.asp.filter(a => MAJOR.includes(a.ang)).map(a => L(`${aspText(a)}<small>${a.name} ${a.orb}°</small>`)).join('')||L('このオーブではありません','none')],
    ['特殊アスペクト','3天体以上の形と、45・150°',s => (s.pat.map(f => L(esc(patText(f)))).join('')+s.asp.filter(a => !MAJOR.includes(a.ang)).map(a => L(`${aspText(a)}<small>${a.name} ${a.orb}°</small>`)).join(''))||L('ありません','none')],
    ['ハウスのルーラー','ハウス→滞在先',s => s.r ? s.r.links.map(l => L(`第${l.house} → <b>第${l.to}</b><small>${SIGNS[l.si]}の${PNAMES[l.ruler]}</small>`)).join('') : NO_TIME],
    ['ルーラー集中度','いちばん多いハウス',s => s.r ? L(`ルーラー：<b>${RulerView.topText(s.r.rulers)}</b>`)+L(`実際の天体：<b>${RulerView.topText(s.r.planets)}</b>`) : NO_TIME],
    ['ディスポジター','行き着く先',(s,c) => s.d.mutual.map(r => L(`相互支配 ${r.map(p => PNAMES[p]).join('⇄')}`)).join('')+s.d.loops.map(r => L(`循環 ${[...r,r[0]].map(p => PNAMES[p]).join('→')}`)).join('')+(s.d.domicile.length?L(`自己支配 ${names(s.d.domicile)}`):'')+L(`ファイナル ${s.d.final?PNAMES[s.d.final]:'なし'}`)+(c.timeKnown?'':L('月は正午のサインで計算','none'))],
    ['東洋の暦','日本時間の日付',s => L(`${s.k.rokuyo}・旧暦${s.k.lunarText}`)+L(`${s.k.kanshi}の日（年 ${s.k.yearKanshi}・月 ${s.k.monthKanshi}）`)+L(`節気「${s.k.sekki.name}」の期間`)+kList(s.k).slice(1).map(x => L(esc(x))).join('')],
    ['社会的な出来事','ウィキペディアより',(s,c) => `<div data-load="news" data-t="${c.t}">${done('news',c.t)||L('読み込んでいます…','none')}</div>`,1],
    ['経済指数と為替','出来事の直前と直後',(s,c) => `<div data-load="econ" data-t="${c.t}">${done('econ',c.t)||L('読み込んでいます…','none')}</div>`+((c.rec&&c.rec.econ||[]).map(x => L(`<b>${esc(x.name)}</b> ${esc(x.value)||'未確認'} <span class="k-tag">手入力・${esc(x.kind)}</span><small>基準日時：${esc(x.at)||'未記入'}　出典：${x.url?link(x.url,'開く'):'未記入'}</small>`)).join(''))],
    ['研究メモ','自分の記録',(s,c) => c.rec ? L(c.rec.note?`<span class="pre">${esc(c.rec.note)}</span>`:'まだありません',c.rec.note?'':'none')+(c.rec.url?L(`出典：${link(c.rec.url,'開く')}`):'') : L('保存していない図です','none')],
  ];

  // ---- ニュースと経済指標（あとから届くもの） ----
  const got = new Map(), done = (kind,t) => got.get(kind+t);
  const MISS = '<span class="k-tag r-unknown">未確認</span>';
  async function newsHtml(t){
    if(t>Date.now()) return [L(`${MISS} まだ来ていない日時です`),false];
    const d = jst(t), a = [d.getUTCFullYear(),d.getUTCMonth()+1,d.getUTCDate()]; let r;
    try{ r = await DayNews.near(...a); }catch{ return [L(`${MISS} ニュースを読み込めませんでした`),false]; }
    if(!r) return [L(`${MISS} この日の前後は登録がありません`)+L(`記事を探す：${link(DayNews.searchUrl('',...a),'Googleニュース')}`),true];
    const list = r.items.filter(x => !x.light), item = x => L(`${x.tags.map(g => `<span class="k-tag">${esc(g)}</span>`).join('')}${esc(x.text)}${x.links.map(l => ' '+link(l.url,l.name)).join('')}`);
    return [`<div class="no-copy">${(r.back?L(`${a[1]}/${a[2]}は登録がないため、${r.date[1]}/${r.date[2]}の分です`,'none'):'')+(list.slice(0,4).map(item).join('')||L('スポーツ・芸能・訃報のほかは登録がありません','none'))
      +(list.length>4?`<details><summary>ほか${list.length-4}件</summary>${list.slice(4).map(item).join('')}</details>`:'')}<small>基準：${r.date.join('/')}の項目（${dateOf(Date.now())} ${timeOf(Date.now())}に読み込み）　出典：${link(DayNews.pageUrl(r.date[0],r.date[1]),'最近の出来事')}（CC BY-SA 4.0）</small></div>`,true];
  }
  async function econHtml(t){
    let ok = true, fx = [];
    const st = await MarketData.getAround(t);
    if(!st.some(x => x.before||x.after)&&!Object.keys(await MarketData.load()).length) ok = false;
    try{ fx = await MarketData.getFx(t); }catch{ ok = false; }
    const LABEL = {'オルカン':'全世界株ETF（ACWI）'};
    const pt = (h,x,v) => L(`${h} ${v?`<b>${num(v.value)}${x.unit}</b><small>${x.kind}・現地${v.date.slice(5).split('-').map(Number).join('/')}分（日本時間 ${dateOf(v.at)} ${timeOf(v.at)}ごろ）${v.gap?'。間の取引日の値は未確認':''}</small>`:MISS}`);
    const html = [...st,...fx].map(x => {
      const {before:b,after:a} = x, p = b&&a&&!b.gap&&!a.gap ? (a.value/b.value-1)*100 : null;
      return `<div class="c-g">${L(`<b>${LABEL[x.name]||x.name}</b>${x.per?`<small>${x.per}あたり</small>`:''}`)}${L(`当日の市場：<span class="k-tag r-${x.day.kind}">${x.day.text}</span>`)}`
        +(b||a ? pt('直前',x,b)+pt('直後',x,a)+(p===null?'':L(`直前→直後 <span class="${p>0?'n-up':p<0?'n-down':''}">${p>0?'+':p<0?'−':'±'}${num(Math.abs(p))}%</span>`)) : L(`値 ${MISS}`))+`<small>出典：${link(x.url,x.source)}</small></div>`;
    }).join('');
    return [html+(fx.length?'':L(`為替 ${MISS} 読み込めませんでした`)),ok];
  }
  let timer = 0;
  function fill(){
    clearTimeout(timer);
    timer = setTimeout(() => $('sTable').querySelectorAll('[data-load]').forEach(async el => {
      const kind = el.dataset.load, t = Number(el.dataset.t), k = kind+t;
      if(got.has(k)) return;
      const [html,ok] = await (kind==='news'?newsHtml:econHtml)(t).catch(() => [L(`${MISS} 読み込めませんでした`),false]);
      if(ok&&t<Date.now()-15*86400000) got.set(k,html); // 最近の日付は値が増えるので、毎回取り直す
      $('sTable').querySelectorAll(`[data-load="${kind}"][data-t="${t}"]`).forEach(x => x.innerHTML = html);
    }),400);
  }

  // ---- 共通点 ----
  const SLOW = ['Jupiter','Saturn','Uranus','Neptune','Pluto'];
  function features(c,s){
    const f = [];
    PLANETS.forEach(p => { if(p!=='Moon'||c.timeKnown) f.push(['天体のサイン',`${PNAMES[p]} ${SIGNS[si(s,p)]}`,SLOW.includes(p)]); if(s.retro[p]) f.push(['逆行',PNAMES[p],SLOW.includes(p)]); });
    s.asp.forEach(a => f.push([MAJOR.includes(a.ang)?'主要アスペクト':'特殊アスペクト',aspText(a),SLOW.includes(a.a)&&SLOW.includes(a.b)]));
    s.pat.forEach(x => f.push(['特殊アスペクト',patText(x)]));
    if(s.r){
      s.r.links.forEach(l => f.push(['ハウスのルーラー',`第${l.house} → 第${l.to}`]));
      const m = Math.max(...s.r.rulers.map(l => l.length)); s.r.rulers.forEach((l,i) => { if(l.length===m) f.push(['ルーラーの集中',`第${i+1}ハウス`]); });
    }
    s.d.mutual.forEach(r => f.push(['ディスポジター',`相互支配 ${r.map(p => PNAMES[p]).join('⇄')}`]));
    s.d.loops.forEach(r => f.push(['ディスポジター',`循環 ${r.map(p => PNAMES[p]).join('→')}`]));
    s.d.domicile.forEach(p => f.push(['ディスポジター',`自己支配 ${PNAMES[p]}`]));
    if(s.d.final) f.push(['ディスポジター',`ファイナル ${PNAMES[s.d.final]}`]);
    [...kList(s.k),`節気 ${s.k.sekki.name}`].forEach(x => f.push(['東洋の暦',x]));
    return f;
  }
  function common(cols){
    const m = new Map();
    cols.forEach(c => new Map(features(c,snap(c)).map(x => [x[0]+x[1],x])).forEach((x,k) => { if(!m.has(k)) m.set(k,{g:x[0],text:x[1],slow:x[2],n:0}); m.get(k).n++; }));
    const g = new Map();
    [...m.values()].filter(x => x.n>=2).sort((a,b) => b.n-a.n).forEach(x => { if(!g.has(x.g)) g.set(x.g,[]); g.get(x.g).push(x); });
    return g;
  }

  // ---- 表示 ----
  const curCol = () => { const S = Mundane.state; return {id:'cur',title:'いま表示中の図',t:S.t,place:S.place,timeKnown:true}; };
  const columns = () => [...(D.cur?[curCol()]:[]),...D.events.filter(e => D.pick.includes(e.id)).map(e => ({id:e.id,title:e.title,t:e.t,place:e.place,timeKnown:e.timeKnown,rec:e}))].slice(0,MAX);
  function renderList(){
    $('sList').innerHTML = [...D.events].sort((a,b) => a.t-b.t).map(e => { const on = D.pick.includes(e.id); return `<div class="s-item ${editing===e.id?'on':''}"><label><input type="checkbox" data-pick="${esc(e.id)}" ${on?'checked':''}><span><b>${esc(e.title)}</b><small>${dateOf(e.t)} ${e.timeKnown?timeOf(e.t):'時刻不明'}　${esc(e.place.name)}</small></span></label><div class="s-btns"><button type="button" class="nav-btn" data-open="${esc(e.id)}">図を開く</button><button type="button" class="nav-btn" data-edit="${esc(e.id)}">直す・メモ</button><button type="button" class="nav-btn" data-del="${esc(e.id)}">削除</button></div></div>`; }).join('')
      || '<p class="house-hint">まだ出来事がありません。上の日時と場所を出来事に合わせてから、下の「いまの図を保存」で追加してください。</p>';
    $('sSample').hidden = D.events.some(e => e.id==='sample-noto');
    $('sCur').checked = D.cur;
  }
  function renderTable(){
    const cols = columns();
    if(cols.length<2){ $('sTable').innerHTML = `<p class="house-hint">比べる図を2つ以上選ぶと、ここに並びます（最大${MAX}つ）。</p>`; $('sCommon').innerHTML = ''; $('sCopy').hidden = true; return; }
    $('sCopy').hidden = false;
    const s = cols.map(snap), left = $('sTable').scrollLeft;
    $('sTable').innerHTML = `<table class="s-table" style="min-width:${84+cols.length*200}px"><thead><tr><th scope="col">項目</th>${cols.map(c => `<th scope="col">${esc(c.title)}<small>${dateOf(c.t)} ${c.timeKnown?timeOf(c.t):'時刻不明'}（日本時間）<br>${esc(c.place.name)}<br>${Mundane.coordText(c.place)}</small></th>`).join('')}</tr></thead><tbody>${ROWS.map(([h,sub,f]) => `<tr><th scope="row">${h}<small>${sub}</small></th>${cols.map((c,i) => `<td>${f(s[i],c)}</td>`).join('')}</tr>`).join('')}</tbody></table>`;
    $('sTable').scrollLeft = left;
    const g = common(cols);
    $('sCommon').innerHTML = `<h4 class="m-h">共通している配置</h4><div class="hcard">${[...g].map(([k,l]) => `<div class="c-l"><b>${k}</b>　${l.map(x => `<span class="k-tag ${x.slow?'slow':''}">${esc(x.text)}${cols.length>2?` ${x.n}/${cols.length}`:''}</span>`).join(' ')}</div>`).join('')||'2つ以上に共通する配置はありません。'}
      <p class="m-msg">灰色は、動きの遅い天体（木星〜冥王星）だけでできている共通点です。時期が近ければ同じになるのがふつうです。比べる件数が少ないうちは、偶然の一致も多く含まれます。共通点は「なぜ似ているのか」を考える入口で、出来事の原因や、次に起きることを示すものではありません。</p></div>`;
    fill();
  }
  function renderForm(){
    const e = editing&&D.events.find(x => x.id===editing), S = Mundane.state;
    $('sFormTitle').textContent = e ? `「${e.title}」を直す` : 'いまの図を保存';
    $('sWhen').textContent = `${e?'いま表示中の図：':''}${dateOf(S.t)} ${timeOf(S.t)}（日本時間）　${S.place.name}`;
    $('sMoveBox').hidden = !e; $('sCancel').hidden = !e; $('sSave').textContent = e ? '直した内容を保存' : '出来事を保存';
  }
  // マンデン図の日時・場所・方式が変わるたびに mundane.js から呼ばれる
  function refresh(){ renderForm(); renderTable(); }
  function all(){ renderList(); refresh(); }

  // ---- 入力 ----
  const econRow = (x={}) => { const d = document.createElement('div'); d.className = 's-econ'; d.innerHTML = `<input class="form-input" data-f="name" placeholder="指標（例：日経平均）" aria-label="指標の名前" value="${esc(x.name||'')}"><input class="form-input" data-f="value" placeholder="値" aria-label="値" value="${esc(x.value||'')}"><select class="form-input" data-f="kind" aria-label="値の種類">${KINDS.map(k => `<option ${x.kind===k?'selected':''}>${k}</option>`).join('')}</select><input class="form-input" data-f="at" placeholder="基準日時" aria-label="基準日時" value="${esc(x.at||'')}"><input class="form-input" data-f="url" type="url" placeholder="出典URL" aria-label="出典URL" value="${esc(x.url||'')}"><button type="button" class="nav-btn" data-econdel>この行を消す</button>`; $('sEcon').append(d); };
  function reset(e){
    editing = e ? e.id : null;
    $('sTitle').value = e?e.title:''; $('sUrl').value = e?e.url:''; $('sNote').value = e?e.note:''; $('sNoTime').checked = !!e&&!e.timeKnown; $('sMove').checked = false;
    $('sEcon').innerHTML = ''; (e?e.econ:[]).forEach(econRow); $('sEconBox').open = !!(e&&e.econ.length);
    renderForm();
  }
  function submit(){
    const v = id => $(id).value.trim(), S = Mundane.state, old = editing&&D.events.find(x => x.id===editing), url = v('sUrl');
    if(!v('sTitle')){ msg('出来事の名前を入れてください。',true); $('sTitle').focus(); return; }
    const econ = [...$('sEcon').children].map(r => Object.fromEntries([...r.querySelectorAll('[data-f]')].map(i => [i.dataset.f,i.value.trim()]))).filter(x => x.name||x.value);
    if(econ.some(x => !x.name)){ msg('経済指標の名前を入れてください。',true); return; }
    if([url,...econ.map(x => x.url)].some(u => u&&!okUrl(u))){ msg('出典URLは https:// から始まる形で入れてください。',true); return; }
    const timeKnown = !$('sNoTime').checked, here = !old||$('sMove').checked;
    let t = here ? S.t : old.t; const place = here ? {...S.place} : old.place;
    if(!timeKnown) t = Koyomi.dayOf(t)*86400000+3*3600000; // その日の正午（日本時間）
    const e = clean({id:old?old.id:'r'+Date.now().toString(36)+Math.random().toString(36).slice(2,6),title:v('sTitle'),t,place,timeKnown,url,note:$('sNote').value.trim(),econ,at:Date.now()});
    if(!e){ msg('保存できない内容がありました。日時と場所を確認してください。',true); return; }
    const before = D;
    D = {...D,events:old?D.events.map(x => x.id===e.id?e:x):[...D.events,e]};
    const room = columns().length<MAX; if(!old&&room) D.pick = [...D.pick,e.id];
    if(!store()){ D = before; return; }
    reset(null); msg(`「${e.title}」を保存しました。${!old&&!room?`比較は最大${MAX}つなので、比べる時は選び直してください。`:''}`); all();
  }
  function copy(){
    const cols = columns(), out = ['## 過去の出来事との比較','',...cols.map((c,i) => `${i+1}. ${c.title}｜${dateOf(c.t)} ${c.timeKnown?timeOf(c.t):'時刻不明'}（日本時間）｜${c.place.name}`),`- 支配星の方式：${Rulers.SCHEMES[Mundane.state.scheme].name}／オーブ${Mundane.state.orb}°以内`,''];
    const plain = el => { const x = el.cloneNode(true); x.querySelectorAll('a').forEach(a => { if(a.textContent==='開く') a.textContent = a.href; }); x.querySelectorAll('small').forEach(s => s.textContent = `（${s.textContent}）`); return x.textContent.replace(/\uFE0E/g,'').replace(/\s*\n\s*/g,' ').trim(); };
    $('sTable').querySelectorAll('tbody tr').forEach((tr,r) => {
      if(ROWS[r][3]) return; // ニュースの本文は他サイトの文章なので入れない
      out.push(`### ${ROWS[r][0]}`,''); [...tr.querySelectorAll('td')].forEach((td,i) => out.push(`**${cols[i].title}**`,...[...td.querySelectorAll('.c-l')].map(x => '- '+plain(x)),''));
    });
    out.push('### 共通している配置','',...[...common(cols)].map(([k,l]) => `- ${k}：${l.map(x => x.text+(cols.length>2?`（${x.n}/${cols.length}）`:'')).join('、')}`),'');
    return out.join('\n');
  }
  function exportFile(){
    const a = document.createElement('a'), u = URL.createObjectURL(new Blob([JSON.stringify({v:1,events:D.events},null,1)],{type:'application/json'}));
    a.href = u; a.download = `hoshiyomi-research-${dateOf(Date.now()).split('/').map(p2).join('-')}.json`; a.click(); setTimeout(() => URL.revokeObjectURL(u),1000);
  }
  async function importFile(f){
    try{
      const list = (JSON.parse(await f.text()).events||[]), good = list.map(clean).filter(Boolean), m = new Map(D.events.map(e => [e.id,e])), before = D; let n = 0;
      good.forEach(e => { const o = m.get(e.id); if(!o||e.at>o.at){ m.set(e.id,e); n++; } }); // 同じ記録は新しいほうを残す
      D = {...D,events:[...m.values()]}; if(!store()){ D = before; return; }
      msg(`${n}件を読み込みました。${good.length-n?`${good.length-n}件は、すでに同じか新しい記録があります。`:''}${list.length-good.length?`${list.length-good.length}件は読み取れませんでした。`:''}`); all();
    }catch{ msg('読み込めませんでした。このアプリで書き出したファイルを選んでください。',true); }
  }

  (function init(){
    load();
    $('sForm').addEventListener('submit',e => { e.preventDefault(); submit(); });
    $('sCancel').addEventListener('click',() => { reset(null); msg(''); renderList(); });
    $('sEconAdd').addEventListener('click',() => econRow());
    $('sEcon').addEventListener('click',e => { if(e.target.closest('[data-econdel]')) e.target.closest('.s-econ').remove(); });
    $('sCur').addEventListener('change',e => { if(e.target.checked&&D.pick.length>=MAX){ e.target.checked = false; msg(`比べられるのは${MAX}つまでです。`,true); return; } D.cur = e.target.checked; store(); renderTable(); });
    $('sList').addEventListener('change',e => {
      const id = e.target.dataset.pick; if(!id) return;
      if(e.target.checked&&columns().length>=MAX){ e.target.checked = false; msg(`比べられるのは${MAX}つまでです。どれかを外してください。`,true); return; }
      D.pick = e.target.checked ? [...D.pick,id] : D.pick.filter(x => x!==id); msg(''); store(); renderTable();
    });
    $('sList').addEventListener('click',e => {
      const b = e.target.closest('button'); if(!b) return;
      const x = D.events.find(v => v.id===(b.dataset.open||b.dataset.edit||b.dataset.del)); if(!x) return;
      if(b.dataset.open){ Mundane.openChart(x.t,x.place,x.title); $('mTitle').scrollIntoView({behavior:'smooth',block:'center'}); }
      else if(b.dataset.edit){ reset(x); renderList(); msg(''); $('sForm').scrollIntoView({behavior:'smooth',block:'center'}); $('sTitle').focus({preventScroll:true}); }
      else { const old = D; D = {...D,events:D.events.filter(v => v!==x),pick:D.pick.filter(v => v!==x.id)}; if(!store()){ D = old; return; } undo = {e:x,picked:old.pick.includes(x.id)}; if(editing===x.id) reset(null); msg(`「${x.title}」を削除しました。`,false,true); all(); }
    });
    $('sUndo').addEventListener('click',() => { if(!undo) return; D = {...D,events:[...D.events,undo.e],pick:undo.picked?[...D.pick,undo.e.id]:D.pick}; undo = null; if(store()) msg('元に戻しました。'); all(); });
    $('sSample').addEventListener('click',() => {
      D = {...D,events:[...D.events,clean({id:'sample-noto',title:'能登半島地震',t:Date.UTC(2024,0,1,7,10),place:{name:'石川県能登',lat:37.29,lon:136.96,tz:'Asia/Tokyo'},timeKnown:true,url:'https://ja.wikipedia.org/wiki/'+encodeURIComponent('能登半島地震_(2024年)'),note:'',econ:[],at:Date.now()})]};
      if(columns().length<MAX) D.pick = [...D.pick,'sample-noto']; if(store()) msg('例を追加しました。'); all();
    });
    $('sExport').addEventListener('click',exportFile);
    $('sImport').addEventListener('change',e => { const f = e.target.files[0]; if(f) importFile(f); e.target.value = ''; });
    $('sCopy').addEventListener('click',async () => { try{ await navigator.clipboard.writeText(copy()); msg('比較の内容をコピーしました。'); }catch{ msg('コピーできませんでした。ブラウザのクリップボード許可を確認してください。',true); } });
    if(broken) msg('保存した記録を読み取れませんでした。元のデータは消していません。',true);
    renderList();
  })();
  return {refresh,copy,get data(){ return D; }};
})();
