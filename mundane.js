/* ==========================================================================
   mundane.js — マンデン図（ネイタルなしの一重円）
   その瞬間の空を、選んだ場所を基準にしたハウスで見る。
   天体の位置は場所を変えても同じで、変わるのは AC・MC・ハウス。
   依存（index.html本体）：calcPlanet, calcHouses, planetHouse, drawChart, getAspect,
     findEphLunations, bindHold, posText, degToSDD, ltDirectionAt, circDiff, PLANETS ほか
   東洋の暦の計算は koyomi.js（Koyomi）、株価は market-data.js、ニュースは day-news.js。ここでは表示だけを行う
   ルーラーの計算は rulers.js、その画面は ruler-view.js、出来事の比較研究は research.js
   ========================================================================== */
const Mundane = (() => {
  const $ = id => document.getElementById(id);
  const KEY = 'hoshiyomi_mundane_v1';
  const MAX_LAT = 66; // これより極側はプラシダスのハウスが成り立たない

  // 場所の候補：[名前, 緯度, 経度, タイムゾーン]。追加はここに1行足すだけ
  const PLACES = {
    '日本': [
      ['東京',35.6762,139.6503,'Asia/Tokyo'],['札幌',43.0618,141.3545,'Asia/Tokyo'],['仙台',38.2682,140.8694,'Asia/Tokyo'],
      ['名古屋',35.1815,136.9066,'Asia/Tokyo'],['京都',35.0116,135.7681,'Asia/Tokyo'],['大阪',34.6937,135.5023,'Asia/Tokyo'],
      ['奈良',34.6851,135.8050,'Asia/Tokyo'],['広島',34.3853,132.4553,'Asia/Tokyo'],['福岡',33.5904,130.4017,'Asia/Tokyo'],['那覇',26.2124,127.6809,'Asia/Tokyo']],
    'アジア': [
      ['北京（中国）',39.9042,116.4074,'Asia/Shanghai'],['上海（中国）',31.2304,121.4737,'Asia/Shanghai'],['香港',22.3193,114.1694,'Asia/Hong_Kong'],
      ['台北（台湾）',25.0330,121.5654,'Asia/Taipei'],['ソウル（韓国）',37.5665,126.9780,'Asia/Seoul'],['平壌（北朝鮮）',39.0392,125.7625,'Asia/Pyongyang'],
      ['マニラ（フィリピン）',14.5995,120.9842,'Asia/Manila'],['ハノイ（ベトナム）',21.0278,105.8342,'Asia/Ho_Chi_Minh'],['バンコク（タイ）',13.7563,100.5018,'Asia/Bangkok'],
      ['シンガポール',1.3521,103.8198,'Asia/Singapore'],['ジャカルタ（インドネシア）',-6.2088,106.8456,'Asia/Jakarta'],['ニューデリー（インド）',28.6139,77.2090,'Asia/Kolkata']],
    '中東': [
      ['エルサレム',31.7683,35.2137,'Asia/Jerusalem'],['テヘラン（イラン）',35.6892,51.3890,'Asia/Tehran'],['リヤド（サウジアラビア）',24.7136,46.6753,'Asia/Riyadh'],
      ['ドバイ（UAE）',25.2048,55.2708,'Asia/Dubai'],['アンカラ（トルコ）',39.9334,32.8597,'Europe/Istanbul']],
    'ヨーロッパ・ロシア': [
      ['ロンドン（イギリス）',51.5074,-0.1278,'Europe/London'],['パリ（フランス）',48.8566,2.3522,'Europe/Paris'],['ベルリン（ドイツ）',52.5200,13.4050,'Europe/Berlin'],
      ['ブリュッセル（EU本部）',50.8503,4.3517,'Europe/Brussels'],['ローマ（イタリア）',41.9028,12.4964,'Europe/Rome'],['マドリード（スペイン）',40.4168,-3.7038,'Europe/Madrid'],
      ['チューリッヒ（スイス）',47.3769,8.5417,'Europe/Zurich'],['ジュネーブ（国連機関）',46.2044,6.1432,'Europe/Zurich'],['キーウ（ウクライナ）',50.4501,30.5234,'Europe/Kiev'],['モスクワ（ロシア）',55.7558,37.6173,'Europe/Moscow']],
    '南北アメリカ': [
      ['ワシントンD.C.（アメリカ）',38.9072,-77.0369,'America/New_York'],['ニューヨーク',40.7128,-74.0060,'America/New_York'],['シカゴ',41.8781,-87.6298,'America/Chicago'],
      ['ロサンゼルス',34.0522,-118.2437,'America/Los_Angeles'],['オタワ（カナダ）',45.4215,-75.6972,'America/Toronto'],['メキシコシティ',19.4326,-99.1332,'America/Mexico_City'],
      ['ブラジリア（ブラジル）',-15.7939,-47.8828,'America/Sao_Paulo'],['ブエノスアイレス（アルゼンチン）',-34.6037,-58.3816,'America/Argentina/Buenos_Aires']],
    'アフリカ・オセアニア': [
      ['カイロ（エジプト）',30.0444,31.2357,'Africa/Cairo'],['ナイロビ（ケニア）',-1.2921,36.8219,'Africa/Nairobi'],['プレトリア（南アフリカ）',-25.7479,28.2293,'Africa/Johannesburg'],
      ['キャンベラ（オーストラリア）',-35.2809,149.1300,'Australia/Sydney'],['シドニー',-33.8688,151.2093,'Australia/Sydney'],['ウェリントン（ニュージーランド）',-41.2866,174.7756,'Pacific/Auckland']],
  };
  const ALL = Object.values(PLACES).flat().map(([name,lat,lon,tz]) => ({name,lat,lon,tz}));

  // マンデン占星術でのハウスと天体の象意（文言はここを直接編集）
  const HOUSES = [
    ['国民と国の雰囲気','国全体の状態・世の中の空気・国民の気質'],
    ['経済と財政','国の収入・通貨・金融・国民の資産'],
    ['情報と交通','報道・通信・交通・教育・近隣の国'],
    ['国土と暮らし','土地・住宅・農業・天候・野党'],
    ['娯楽と投機','子ども・芸能・スポーツ・投機的な相場'],
    ['労働と健康','働く人・公衆衛生・公務・軍の実務'],
    ['外交と対立','条約・同盟相手・貿易交渉・戦争'],
    ['負債と再編','国債・税・保険・外国資本・死と再生'],
    ['海外と司法','貿易・外国・裁判・宗教・大学・航空'],
    ['政府と権力','首相や元首・政権・国の評価'],
    ['議会と仲間','国会・立法・友好国・団体'],
    ['隠れたもの','病院・収容施設・諜報・秘密・水面下の動き'],
  ];
  const BODY = {
    Sun:'元首・政府・権威',Moon:'国民・世論・生活必需品',Mercury:'報道・通信・商取引・若者',Venus:'文化・和平・お金の巡り',
    Mars:'軍事・争い・火災や事故',Jupiter:'拡大・好景気・司法・宗教',Saturn:'引き締め・不足・制度・高齢者',
    Uranus:'急変・技術革新・改革運動',Neptune:'石油・海・医薬・うわさや不透明さ',Pluto:'巨大な権力や資本・根本的な再編',
  };
  const AXES = [[0,'AC','国民の前面に出やすい'],[9,'MC','政府や国の顔として目立ちやすい'],[6,'DC','外交や対外関係に表れやすい'],[3,'IC','国土や暮らしの足もとに表れやすい']];
  const AXIS_ORB = 8;
  const SEASONS = [['mar_equinox','春分図'],['jun_solstice','夏至図'],['sep_equinox','秋分図'],['dec_solstice','冬至図']];

  const st = { t: Date.now(), basis: 'jst', place: ALL[0], label: '', sel: null, orb: 5, scheme: 'modern' };
  let cur = null, searchNo = 0;

  // ---- 時刻 ----
  const p2 = n => String(n).padStart(2,'0');
  const _fmt = {};
  // その瞬間の、そのタイムゾーンでの時差（ミリ秒。夏時間も反映）
  function offsetMs(t,tz){
    const f = _fmt[tz] || (_fmt[tz] = new Intl.DateTimeFormat('en-US',{timeZone:tz,hourCycle:'h23',year:'numeric',month:'numeric',day:'numeric',hour:'numeric',minute:'numeric',second:'numeric'}));
    const o = {}; f.formatToParts(t).forEach(x => o[x.type] = Number(x.value));
    return Date.UTC(o.year,o.month-1,o.day,o.hour,o.minute,o.second) - Math.floor(t/1000)*1000;
  }
  const offAt = (t,basis) => basis==='jst' ? 9*3600000 : offsetMs(t,st.place.tz);
  function partsAt(t,basis){
    const d = new Date(t+offAt(t,basis));
    return [d.getUTCFullYear(),d.getUTCMonth()+1,d.getUTCDate(),d.getUTCHours(),d.getUTCMinutes()];
  }
  // 入力した日時 → 瞬間。時差は求めた瞬間のものに合わせ直す
  function fromParts([y,mo,d,h,mi],basis){
    const w = Date.UTC(y,mo-1,d,h,mi);
    let t = w - offAt(w,basis);
    return w - offAt(t,basis);
  }
  const fmtParts = ([y,mo,d,h,mi]) => `${y}/${p2(mo)}/${p2(d)} ${p2(h)}:${p2(mi)}`;
  function offLabel(){
    const m = Math.round(offsetMs(st.t,st.place.tz)/60000), a = Math.abs(m);
    return `UTC${m<0?'−':'+'}${Math.floor(a/60)}${a%60?':'+p2(a%60):''}`;
  }

  function setTime(t,label=''){
    const y = new Date(t).getUTCFullYear();
    if(y<1800||y>2200){ render(); return; }
    st.t = t; st.label = label; render();
  }
  function shift(unit,n){
    if(unit==='Y'||unit==='M'){
      let [y,mo,d,h,mi] = partsAt(st.t,st.basis);
      const k = y*12+mo-1+(unit==='Y'?12*n:n);
      y = Math.floor(k/12); mo = k%12+1;
      setTime(fromParts([y,mo,Math.min(d,daysInMonth(y,mo)),h,mi],st.basis));
    }else setTime(st.t + n*{D:86400000,H:3600000,Min:60000}[unit]);
  }
  const UNITS = ['Y','M','D','H','Min'], F = UNITS.map(u => $('mf'+u));
  function commit(){
    const now = partsAt(st.t,st.basis), lim = [[1800,2200],[1,12],[1,31],[0,23],[0,59]];
    const v = F.map((el,i) => { const s = el.value.normalize('NFKC').trim(); return /^\d+$/.test(s) ? Math.min(lim[i][1],Math.max(lim[i][0],Number(s))) : now[i]; });
    v[2] = Math.min(v[2],daysInMonth(v[0],v[1]));
    if(v.some((x,i) => x!==now[i])) setTime(fromParts(v,st.basis)); else render();
  }

  // ---- 節目（四季図・新月・満月・食） ----
  const jdOf = t => t/86400000+2440587.5, tOf = jd => (jd-2440587.5)*86400000;
  function goSeason(i){
    const y = partsAt(st.t,st.basis)[0];
    // +1秒：計算の端数で太陽が前のサインの29°59'と表示されるのを防ぐ
    setTime(Astronomy.Seasons(y)[SEASONS[i][0]].date.getTime()+1000,`${y}年 ${SEASONS[i][1]}`);
  }
  function goLunation(kind,dir){
    const jd = jdOf(st.t), eps = 1/1440, span = kind==='ecl' ? 220 : 32;
    const hit = findEphLunations(dir>0?jd+eps:jd-span, dir>0?jd+span:jd-eps).filter(x => kind==='ecl' ? x.ecl : x.q===(kind==='new'?0:2));
    const e = dir>0 ? hit[0] : hit[hit.length-1];
    if(e) setTime(tOf(e.jd),(e.q===0?'新月図':'満月図')+(e.ecl?`（${e.ecl}）`:''));
  }

  // ---- 場所 ----
  const coordText = p => `${p.lat<0?'南緯':'北緯'}${Math.abs(p.lat).toFixed(2)}° ${p.lon<0?'西経':'東経'}${Math.abs(p.lon).toFixed(2)}°`;
  function msg(text,err){ const m = $('mPlaceMsg'); m.textContent = text; m.classList.toggle('err',!!err); }
  function nearest(lat,lon){
    const r = Math.PI/180, c = p => Math.sin(lat*r)*Math.sin(p.lat*r)+Math.cos(lat*r)*Math.cos(p.lat*r)*Math.cos((lon-p.lon)*r);
    return ALL.reduce((a,b) => c(b)>c(a) ? b : a);
  }
  function save(){ try{ localStorage.setItem(KEY,JSON.stringify({place:st.place,basis:st.basis,scheme:st.scheme})); }catch{} }
  function setPlace(p){ st.place = p; save(); render(); }
  function setCustom(name,lat,lon){
    if(!(Math.abs(lat)<=90&&Math.abs(lon)<=180)){ msg('緯度は−90〜90、経度は−180〜180の数字で入力してください。',true); return; }
    if(Math.abs(lat)>MAX_LAT){ msg(`緯度${MAX_LAT}°より極に近い場所は、プラシダスのハウスを計算できません。場所は変更していません。`,true); return; }
    const n = nearest(lat,lon);
    setPlace({name,lat,lon,tz:n.tz,tzFrom:n.name});
  }
  // 「37.29」「北緯37.29」「37.29N」「37.29, 136.96」（緯度の欄に両方を貼り付け）を読む。読めない時はNaN
  function readCoord(text,negative){
    const s = text.normalize('NFKC').replace(/[−ー–]/g,'-').trim(), m = s.match(/^[^\d.+-]*([+-]?(?:\d+\.?\d*|\.\d+))[^\d.]*$/);
    return m ? Number(m[1])*(negative.test(s)&&!m[1].startsWith('-')?-1:1) : NaN;
  }
  function applyCoords(){
    let a = $('mLat').value, b = $('mLon').value;
    const pair = a.normalize('NFKC').trim().split(/[,、\s]+/).filter(x => /\d/.test(x));
    if(pair.length===2) [a,b] = pair;
    const la = readCoord(a,/南緯|S/i), lo = readCoord(b,/西経|W/i);
    if(la===st.place.lat&&lo===st.place.lon){ render(); return; }
    searchNo++;
    setCustom(`指定地点（${la}, ${lo}）`,la,lo);
  }
  // 入力欄から離れた時も反映する（ボタンを押し忘れたまま日時を変えると、元の値に戻ってしまうため）
  function onLeave(id,fn){ const f = $(id); f.addEventListener('focusout',e => { if(!f.contains(e.relatedTarget)) fn(); }); }
  let searched = '';
  async function search(){
    const q = $('mSearch').value.trim(); searched = q; if(!q) return;
    const no = ++searchNo;
    const known = ALL.find(p => p.name.split('（')[0]===q);
    if(known){ setPlace(known); return; }
    const own = CITIES[q.toLowerCase()];
    if(own){ setCustom(q,own[0],own[1]); return; }
    msg(`「${q}」を探しています…`);
    try{
      const res = await fetch(`https://nominatim.openstreetmap.org/search?q=${encodeURIComponent(q)}&format=json&limit=1&accept-language=ja`);
      if(!res.ok) throw new Error(res.status);
      const d = await res.json();
      if(no!==searchNo) return;
      if(!d.length){ msg(`「${q}」は見つかりませんでした。別の書き方か、緯度・経度で指定してください。`,true); return; }
      setCustom(q,parseFloat(d[0].lat),parseFloat(d[0].lon));
    }catch(e){ if(no===searchNo) msg('地名検索につながりませんでした。緯度・経度でも指定できます。',true); }
  }

  // ---- 計算 ----
  function chartAt(t,place,orb=st.orb){
    const jd = jdOf(t), pos = {}, houses = calcHouses(jd,place.lat,place.lon);
    PLANETS.forEach(p => pos[p] = calcPlanet(p,jd));
    const aspects = [];
    PLANETS.forEach((a,i) => PLANETS.slice(i+1).forEach(b => { const x = getAspect(pos[a],pos[b]); if(x&&parseFloat(x.orb)<=orb) aspects.push({a,b,...x}); }));
    aspects.sort((x,y) => x.orb-y.orb);
    const angular = [];
    PLANETS.forEach(p => AXES.forEach(([i,ax,mean]) => { const o = Math.abs(circDiff(pos[p],houses[i])); if(o<=AXIS_ORB) angular.push({p,ax,mean,o}); }));
    angular.sort((x,y) => x.o-y.o);
    const inHouse = HOUSES.map((_,i) => PLANETS.filter(p => planetHouse(pos[p],houses)===i+1));
    return {jd,pos,houses,aspects,angular,inHouse,retro:p => ltDirectionAt(p,jd)==='R'};
  }

  // ---- 表示 ----
  const esc = s => s.replace(/[&<>"]/g,c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]));
  const sym = p => `${PSYM[p]}&#xFE0E; ${PNAMES[p]}`;
  const R = p => cur.retro(p) ? ' <span class="eph-r">R</span>' : '';
  const ruler = n => Rulers.rulerOf(degToSDD(cur.houses[n-1]).si,st.scheme);
  const rulerCtx = () => ({pos:cur.pos,houses:cur.houses,retro:cur.retro,scheme:st.scheme,sel:st.sel,HOUSES,BODY});

  function card(n){
    const [name,area] = HOUSES[n-1], rl = ruler(n), rh = planetHouse(cur.pos[rl],cur.houses), list = cur.inHouse[n-1];
    return `<div class="hcard"><h3>第${n}ハウス　${name}</h3><div class="hcard-area">${area}</div>
      <div>始まり：${posText(cur.houses[n-1])}</div>
      <div>支配星：${sym(rl)}（第${rh}ハウス「${HOUSES[rh-1][0]}」）</div>
      <h4>入っている天体</h4>${list.length?list.map(p => `<div class="hcard-p">${sym(p)}　${posText(cur.pos[p])}${R(p)}<small>${BODY[p]}</small></div>`).join(''):'<div class="hcard-p">なし</div>'}</div>`;
  }
  // 読みどころ：[見出し, 文の配列]
  function points(){
    const out = [];
    out.push(['軸に近い天体（8°以内）',cur.angular.length?cur.angular.map(x => `${PNAMES[x.p]}が${x.ax}から${x.o.toFixed(1)}°。「${BODY[x.p]}」のテーマが、${x.mean}配置とも読み取れます。`):['なし']]);
    const crowded = cur.inHouse.map((l,i) => [i,l]).filter(([,l]) => l.length>=3);
    if(crowded.length) out.push(['天体が集まるハウス',crowded.map(([i,l]) => `第${i+1}ハウス「${HOUSES[i][0]}」に${l.map(p => PNAMES[p]).join('・')}。`)]);
    out.push(['国民と政府の支配星',[1,10].map(n => { const r = ruler(n), h = planetHouse(cur.pos[r],cur.houses); return `第${n}ハウス「${HOUSES[n-1][0]}」の支配星は${PNAMES[r]}で、第${h}ハウス「${HOUSES[h-1][0]}」にあります。`; })]);
    return out;
  }
  function heading(){ return `${st.label||'マンデン図'}｜${st.place.name}`; }
  function timeLines(){
    const j = '日本時間 '+fmtParts(partsAt(st.t,'jst'));
    return st.place.tz==='Asia/Tokyo' ? [j] : [j,`現地時間 ${fmtParts(partsAt(st.t,'local'))}（${offLabel()}）`];
  }

  // ---- 東洋の暦（日付は、場所や入力の基準にかかわらず日本時間） ----
  const kDay = () => Koyomi.day(Koyomi.dayOf(st.t));
  // 節気などの時刻は分に四捨五入（国立天文台の発表と最大1分ほどの差）
  const hm = t => { const d = new Date(Math.round(t/60000)*60000+9*3600000); return `${d.getUTCHours()}:${p2(d.getUTCMinutes())}`; };
  const evText = e => e.name+(e.t?`（${hm(e.t)}）`:'');
  const isGood = m => Koyomi.GOOD.includes(m);
  const doyoText = d => `${d.season}の土用 ${d.no}日目（全${d.total}日）${d.mabi?'・間日':''}`;
  // 時刻はそのままで日付だけ移る。節気など瞬間が決まっているものは、その瞬間へ
  function goDay(n,t){
    if(t){ setTime(Math.max(Math.round(t/60000)*60000,t+1000)); return; }
    const p = partsAt(st.t,'jst'); setTime(fromParts([...Koyomi.ymd(n),p[3],p[4]],'jst'));
  }
  function renderKoyomi(){
    const k = kDay(), row = (h,l) => `<h4>${h}</h4>${l.map(([a,b]) => `<div class="hcard-p">${a}${b?`<small>${b}</small>`:''}</div>`).join('')}`;
    $('kLine').innerHTML = [[k.rokuyo,k.rokuyo==='大安'?'good':''],['旧暦 '+k.lunarText],[k.kanshi+'の日'],...k.events.map(e => [e.name]),
      ...(k.doyo?[[doyoText(k.doyo),'doyo']]:[]),...k.marks.map(m => [m,isGood(m)?'good':''])].map(([x,c]) => `<span class="${c||''}">${x}</span>`).join('');
    const sk = t => `${t.name} ${Koyomi.ymd(t.n).slice(1).join('/')} ${hm(t.t)}`;
    $('kDay').innerHTML = `<h3>${k.y}年${k.m}月${k.d}日（${k.yobi}）　${k.rokuyo}</h3><div class="hcard-area">旧暦 ${k.lunarText}</div><div>${k.rokuyoNote}</div>`
      + row('季節',[...k.events.map(e => [evText(e)]),[`いまの節気：${sk(k.sekki)}〜`],[`次の節気：${sk(k.next)}`],
        ...(k.doyo?[[doyoText(k.doyo),Koyomi.NOTE['土用']+(k.doyo.mabi?`。今日は間日で、${Koyomi.NOTE['土用の間日']}`:'')]]:[])])
      + row('吉日・凶日',k.marks.length?k.marks.map(m => [`<span class="k-tag ${isGood(m)?'good':''}">${m}</span>`,Koyomi.NOTE[m]]):[['特別な選日はありません']])
      + row('干支と暦注',[[`年 ${k.yearKanshi}　月 ${k.monthKanshi}　日 ${k.kanshi}`,'年は立春、月は節入りの日で切り替わります'],[`十二直「${k.choku}」　二十八宿「${k.shuku}」`]])
      + (k.y<1873?'<p class="m-msg">1872年までは旧暦が公式の暦でした。ここでは現在の決め方で計算しているため、当時の暦と日付や六曜が違うことがあります。</p>':'');
    // 月のカレンダー
    const a = Koyomi.dayNo(k.y,k.m,1), len = daysInMonth(k.y,k.m), pad = new Date(a*86400000).getUTCDay();
    $('kCalTitle').textContent = `${k.y}年${k.m}月の暦`;
    const cells = [...Array(pad).fill('<td></td>'),...Array.from({length:len},(_,i) => {
      const x = Koyomi.day(a+i), on = x.n===k.n;
      const ev = [...x.events.map(e => [e.name]),...(x.doyo&&x.doyo.mabi?[['間日']]:[]),...x.marks.filter(m => m==='天赦日'||m==='一粒万倍日').map(m => [m==='天赦日'?m:'一粒万倍','good'])];
      return `<td class="${x.doyo?'in-doyo':''} ${on?'on':''}"><button type="button" data-kday="${x.n}" ${on?'aria-current="date"':''}><b>${x.d}</b><small class="${x.rokuyo==='大安'?'taian':''}">${x.rokuyo}</small>${ev.map(([e,c]) => `<i class="${c||''}">${e}</i>`).join('')}</button></td>`;
    })];
    while(cells.length%7) cells.push('<td></td>');
    $('kCal').innerHTML = cells.map((c,i) => (i%7?'':'<tr>')+c+(i%7===6?'</tr>':'')).join('');
    $('kYearTitle').textContent = `${k.y}年の節気・土用・雑節・特別な吉日の一覧`;
    if($('kYear').open) renderYear(k.y);
  }
  let kYearShown = null;
  function renderYear(y){
    if(kYearShown===y) return; kYearShown = y;
    const list = Koyomi.yearEvents(y).map(e => ({n:e.n,t:e.t,name:evText(e)}));
    for(let n=Koyomi.dayNo(y,1,1);n<Koyomi.dayNo(y+1,1,1);n++){
      const x = Koyomi.day(n), g = x.marks.filter(isGood);
      if(g.includes('天赦日')||(g.includes('一粒万倍日')&&x.rokuyo==='大安')) list.push({n,good:true,name:[...(x.rokuyo==='大安'?['大安']:[]),...g].join('＋')});
    }
    $('kYearList').innerHTML = list.sort((a,b) => a.n-b.n).map(e => { const x = Koyomi.day(e.n); return `<button type="button" data-kday="${e.n}" data-kt="${e.t||''}"><span>${x.m}/${x.d}（${x.yobi}）</span><span class="${e.good?'k-tag good':''}" style="white-space:normal">${e.name}</span></button>`; }).join('');
  }
  // ---- その日の株価とニュース（日付は日本時間。読み込みは操作が止まってから） ----
  let newsDay = null, newsTimer = 0, newsNo = 0, newsLight = false, stocks = [];
  const num = v => v.toLocaleString('ja-JP',{minimumFractionDigits:2,maximumFractionDigits:2});
  const sign = v => (v>0?'+':v<0?'−':'±')+num(Math.abs(v));
  const md = s => s.split('-').slice(1).map(Number).join('/');
  const chg = x => x.diff===null ? '' : `${sign(x.diff)}（${sign(x.pct)}%）`;
  const STOCK_NOTE = {'オルカン':'全世界株ETF「ACWI」の価格（米ドル）。投資信託の基準価額とは別の数字です'};
  function renderNews(){
    const n = Koyomi.dayOf(st.t);
    if(n===newsDay) return;
    newsDay = n; stocks = []; const no = ++newsNo;
    clearTimeout(newsTimer);
    if(n>Koyomi.dayOf(Date.now())){ $('nStock').innerHTML = $('nNews').innerHTML = '<div class="hcard-p">まだ来ていない日付です。</div>'; return; }
    $('nStock').innerHTML = $('nNews').innerHTML = '<div class="hcard-p">読み込んでいます…</div>';
    newsTimer = setTimeout(() => { loadStock(n,no); loadNews(n,no); },350);
  }
  async function loadStock(n,no){
    const [y,m,d] = Koyomi.ymd(n), key = `${y}-${p2(m)}-${p2(d)}`, [list,day] = await Promise.all([MarketData.getCloses(key),MarketData.getDayStatus(key)]);
    if(no!==newsNo) return;
    stocks = list;
    const jst = t => fmtParts(partsAt(t,'jst')).slice(5);
    $('nStock').innerHTML = Object.entries(day).map(([name,s]) => {
      const x = list.find(v => v.name===name), src = `出典：<a href="${MarketData.SERIES[name].url}" target="_blank" rel="noopener noreferrer">Yahoo Finance</a>`;
      const state = x&&x.date===key ? '' : `<span class="k-tag r-${s.kind}">${m}/${d}は${esc(s.text)}</span>`;
      if(!x) return `<div class="n-item"><b>${esc(name)}</b>　${state}<small class="m-msg" style="display:block">値は未確認です。${src}</small></div>`;
      return `<div class="n-item"><b>${esc(name)}</b>　${num(x.close)}　<span class="${x.diff>0?'n-up':x.diff<0?'n-down':''}">${chg(x)}</span> <span class="k-tag">確定終値</span>${state}<small class="m-msg" style="display:block">基準：${md(x.date)}の取引終了（日本時間 ${jst(MarketData.closeAt(name,x.date))}ごろ）${x.prevDate?`。差は${md(x.prevDate)}の終値と比べたもの`:''}${STOCK_NOTE[name]?'。'+STOCK_NOTE[name]:''}。${src}</small></div>`;
    }).join('') + '<p class="m-msg">赤が上昇、青が下落です。日付は各市場の現地の日付です。ここに出すのは確定した終値だけで、取引中の速報値は出しません。記録は2026年1月2日からです。</p>';
  }
  async function loadNews(n,no){
    const [y,m,d] = Koyomi.ymd(n); let r = null, failed = false;
    try{ r = await DayNews.near(y,m,d); }catch(e){ failed = true; }
    if(no!==newsNo) return;
    if(failed) newsDay = null; // 次の操作でやり直す
    const link = (u,t) => `<a href="${esc(u)}" target="_blank" rel="noopener noreferrer">${esc(t)}</a>`;
    const more = `<p class="m-msg">この日の記事を探す（Googleニュース）：${['経済','国際','政治'].map(w => link(DayNews.searchUrl(w,y,m,d),w)).join('')}</p>`;
    if(!r){ $('nNews').innerHTML = `<div class="hcard-p">${failed?'ニュースを読み込めませんでした。通信を確認して、もう一度日付を動かしてください。':'この日の前後のニュースは登録されていません。'}</div>${more}`; return; }
    const draw = () => {
      const show = r.items.filter(x => newsLight||!x.light), hidden = r.items.some(x => x.light);
      $('nNews').innerHTML = (r.back?`<div class="hcard-area">${m}/${d}は登録がないため、${r.date[1]}/${r.date[2]}のニュースです</div>`:'')
        + (show.map(x => `<div class="n-item">${x.tags.map(t => `<span class="k-tag">${esc(t)}</span>`).join('')}${esc(x.text)}${x.links.map(l => link(l.url,l.name)).join('')}</div>`).join('')||'<div class="hcard-p">スポーツ・芸能・訃報のほかは登録されていません。</div>')
        + (hidden?`<label class="m-lbl" style="display:block;margin-top:8px"><input type="checkbox" id="nLight" ${newsLight?'checked':''}> スポーツ・芸能・訃報も表示</label>`:'')
        + more + `<p class="m-msg">出典：${link(DayNews.pageUrl(r.date[0],r.date[1]),'ウィキペディア「最近の出来事」')}（CC BY-SA 4.0）。有志の編集による一覧なので、記事に使う時は報道元を確かめてください。</p>`;
      const c = $('nLight'); if(c) c.addEventListener('change',() => { newsLight = c.checked; draw(); $('nLight').focus(); });
    };
    draw();
  }
  function stockText(){
    return stocks.length ? ['### 株価','','| 銘柄 | 終値 | 差 | 取引日 | 比べた日 |','| --- | --- | --- | --- | --- |',...stocks.map(x => `| ${x.name==='オルカン'?'全世界株ETF（ACWI・米ドル）':x.name} | ${num(x.close)} | ${chg(x)} | ${md(x.date)} | ${x.prevDate?md(x.prevDate):''} |`),''] : [];
  }
  function koyomiText(){
    const k = kDay();
    return [`- 暦 ${k.rokuyo}／旧暦${k.lunarText}／${k.kanshi}の日`,...(k.events.length?[`- 節目 ${k.events.map(evText).join('・')}`]:[]),
      ...(k.doyo?[`- 土用 ${doyoText(k.doyo)}`]:[]),...(k.marks.length?[`- 選日 ${k.marks.join('・')}`]:[])];
  }

  function drawWheel(){
    const w = $('mundaneView').clientWidth||680;
    const size = Math.max(280,Math.min(760,w>=880?w-366:w,Math.max(560,window.innerHeight-80)));
    drawChart($('mChart'),cur.pos,cur.houses,null,size,{jd:cur.jd,sel:st.sel,orb:st.orb,left:[st.label||'マンデン図',timeLines().map(s => s.replace(/（UTC.*/,''))],right:[st.place.name,coordText(st.place).split(' ')]});
  }
  function render(){
    if($('mundaneView').hidden) return;
    cur = chartAt(st.t,st.place);
    partsAt(st.t,st.basis).forEach((v,i) => F[i].value = i>2?p2(v):v);
    $('mBasis').value = st.basis;
    $('mOtherTime').textContent = timeLines().join(' ／ ');
    const i = ALL.findIndex(p => p.name===st.place.name&&p.lat===st.place.lat), custom = $('mPlace').querySelector('[value="custom"]');
    custom.hidden = i>=0; custom.textContent = st.place.name;
    $('mPlace').value = i>=0 ? String(i) : 'custom';
    $('mLat').value = st.place.lat; $('mLon').value = st.place.lon;
    msg(`${coordText(st.place)}${st.place.tzFrom?`／現地時間は、近い都市「${st.place.tzFrom}」の時差で表示しています`:''}`);
    $('mTitle').textContent = heading();
    renderKoyomi();
    renderNews();
    drawWheel();
    $('mTable').innerHTML = PLANETS.map(p => `<tr><td>${sym(p)}</td><td>${posText(cur.pos[p])}${R(p)}</td><td>${planetHouse(cur.pos[p],cur.houses)}</td></tr>`).join('')
      + [['AC',0],['MC',9]].map(([n,k]) => `<tr><td>${n}</td><td>${posText(cur.houses[k])}</td><td></td></tr>`).join('');
    $('mHousePick').innerHTML = HOUSES.map((x,k) => `<button type="button" data-house="${k+1}" class="${st.sel===k+1?'active':''}" aria-pressed="${st.sel===k+1}" aria-label="第${k+1}ハウス ${x[0]}">${k+1}</button>`).join('');
    $('mHouseDetail').innerHTML = st.sel ? card(st.sel) : '<p class="house-hint">番号か、図の中のハウスを押すと詳細が出ます。</p>';
    $('mPoints').innerHTML = points().map(([h,l]) => `<h4>${h}</h4>${l.map(s => `<div class="hcard-p">${s}</div>`).join('')}`).join('');
    $('mAspects').innerHTML = cur.aspects.map(x => `<tr><td>${sym(x.a)}</td><td>${sym(x.b)}</td><td><span class="abadge a-${x.cls}">${x.sym} ${x.name}</span></td><td>${x.orb}°</td></tr>`).join('')||'<tr><td colspan="4">このオーブではありません</td></tr>';
    $('mHouses').innerHTML = HOUSES.map((_,k) => card(k+1)).join('');
    RulerView.render(rulerCtx());
    Research.refresh();
  }

  // note用：Markdownの表
  function copyText(){
    const pt = d => { const s = degToSDD(d); return `${SIGNS[s.si]} ${s.d}°${p2(s.m)}'`; };
    return [`## ${heading()}`,'',...timeLines().map(s => '- '+s),`- 場所 ${st.place.name}（${coordText(st.place)}）`,...koyomiText(),'',
      '| 天体 | 位置 | ハウス | ハウスのテーマ |','| --- | --- | --- | --- |',
      ...PLANETS.map(p => { const h = planetHouse(cur.pos[p],cur.houses); return `| ${PNAMES[p]} | ${pt(cur.pos[p])}${cur.retro(p)?'（逆行）':''} | 第${h}ハウス | ${HOUSES[h-1][0]} |`; }),
      `| AC | ${pt(cur.houses[0])} | | |`,`| MC | ${pt(cur.houses[9])} | | |`,'',
      `### アスペクト（オーブ${st.orb}°以内）`,'','| 天体 | アスペクト | 天体 | オーブ |','| --- | --- | --- | --- |',
      ...cur.aspects.map(x => `| ${PNAMES[x.a]} | ${x.name} | ${PNAMES[x.b]} | ${x.orb}° |`),'',
      ...RulerView.text(rulerCtx()),...stockText(),'### 読みどころ','',...points().flatMap(([h,l]) => [`**${h}**`,...l.map(s => '- '+s),''])].join('\n');
  }

  // ---- 画面切り替え・操作 ----
  function setMode(mode){
    const m = mode==='mundane';
    $('mundaneView').hidden = !m; $('natalView').hidden = m;
    document.querySelectorAll('[data-mode]').forEach(b => { const on = b.dataset.mode===mode; b.classList.toggle('active',on); b.setAttribute('aria-pressed',on); });
    history.replaceState(null,'',m?'#mundane':location.pathname+location.search);
    if(m) render(); else if(CD) renderWheel(getTodayPos());
  }
  function selectHouse(n){ st.sel = st.sel===n ? null : n; render(); }
  function setScheme(s){ st.scheme = s; save(); render(); }
  // 保存した出来事の図を開く
  function openChart(t,place,label){ searchNo++; st.place = place; save(); setTime(t,label); }

  (function init(){
    try{
      const s = JSON.parse(localStorage.getItem(KEY)), p = s&&s.place;
      if(p&&typeof p.name==='string'&&Math.abs(p.lat)<=MAX_LAT&&Math.abs(p.lon)<=180){ offsetMs(0,p.tz); st.place = p; if(s.basis==='local') st.basis = 'local'; }
      if(s&&Rulers.SCHEMES[s.scheme]) st.scheme = s.scheme;
    }catch{}
    let k = 0;
    $('mPlace').innerHTML = Object.entries(PLACES).map(([g,l]) => `<optgroup label="${g}">${l.map(p => `<option value="${k++}">${esc(p[0])}</option>`).join('')}</optgroup>`).join('')+'<option value="custom" hidden></option>';
    document.querySelectorAll('[data-mode]').forEach(b => b.addEventListener('click',() => setMode(b.dataset.mode)));
    $('mPlace').addEventListener('change',e => { searchNo++; if(e.target.value!=='custom') setPlace(ALL[Number(e.target.value)]); });
    $('mSearchForm').addEventListener('submit',e => { e.preventDefault(); search(); });
    $('mCoordForm').addEventListener('submit',e => {
      e.preventDefault(); applyCoords();
    });
    onLeave('mCoordForm',() => { if($('mPlaceMsg').classList.contains('err')||$('mLat').value!==String(st.place.lat)||$('mLon').value!==String(st.place.lon)) applyCoords(); });
    onLeave('mSearchForm',() => { if($('mSearch').value.trim()!==searched) search(); });
    RulerView.init({onHouse:selectHouse,onScheme:setScheme});
    document.querySelectorAll('[data-jump]').forEach(b => b.addEventListener('click',() => $(b.dataset.jump).scrollIntoView({behavior:'smooth',block:'start'})));
    $('mBasis').addEventListener('change',e => { st.basis = e.target.value; save(); render(); });
    $('mNow').addEventListener('click',() => setTime(Date.now()));
    $('mOrb').addEventListener('change',e => { st.orb = Number(e.target.value); render(); });
    document.querySelectorAll('[data-mshift]').forEach(b => bindHold(b,() => shift(b.dataset.mshift,Number(b.dataset.n))));
    document.querySelectorAll('[data-season]').forEach(b => b.addEventListener('click',() => goSeason(Number(b.dataset.season))));
    document.querySelectorAll('[data-lun]').forEach(b => b.addEventListener('click',() => goLunation(b.dataset.lun,Number(b.dataset.dir))));
    F.forEach((el,i) => {
      el.addEventListener('focus',() => el.select());
      el.addEventListener('change',commit);
      el.addEventListener('keydown',e => {
        if(e.isComposing) return;
        if(e.key==='Enter') commit();
        else if(e.key==='ArrowUp'||e.key==='ArrowDown'){ e.preventDefault(); commit(); shift(UNITS[i],e.key==='ArrowUp'?1:-1); }
      });
    });
    $('kYear').addEventListener('toggle',() => { if($('kYear').open) renderYear(kDay().y); });
    [$('kCal'),$('kYearList')].forEach(box => box.addEventListener('click',e => {
      const b = e.target.closest('[data-kday]'); if(!b) return;
      const n = b.dataset.kday; goDay(Number(n),Number(b.dataset.kt)||0);
      const again = box.querySelector(`[data-kday="${n}"]`); if(again) again.focus({preventScroll:true});
    }));
    $('mHousePick').addEventListener('click',e => { const b = e.target.closest('[data-house]'); if(b){ const n = b.dataset.house; selectHouse(Number(n)); $('mHousePick').querySelector(`[data-house="${n}"]`).focus(); } });
    $('mChart').addEventListener('click',e => {
      const b = e.currentTarget.getBoundingClientRect(), x = (e.clientX-b.left)/b.width-0.5, y = (e.clientY-b.top)/b.height-0.5;
      if(Math.hypot(x,y)*800>304) return;
      selectHouse(planetHouse(((cur.houses[0]+180-Math.atan2(y,x)*180/Math.PI)%360+360)%360,cur.houses));
    });
    $('mSave').addEventListener('click',() => { const a = document.createElement('a'); a.download = `mundane-${partsAt(st.t,'jst').slice(0,3).map(p2).join('-')}-${st.place.name}.png`; a.href = $('mChart').toDataURL('image/png'); a.click(); });
    $('mCopy').addEventListener('click',async () => {
      try{ await navigator.clipboard.writeText(copyText()); $('mCopyMsg').textContent = 'コピーしました'; }
      catch{ $('mCopyMsg').textContent = 'コピーできませんでした。ブラウザのクリップボード許可を確認してください。'; }
      setTimeout(() => $('mCopyMsg').textContent = '',4000);
    });
    window.addEventListener('resize',() => { if(!$('mundaneView').hidden&&cur) drawWheel(); });
  })();

  return {setMode,setTime,setCustom,setPlace,openChart,setScheme,chartAt,coordText,copyText,PLACES:ALL,state:st,get chart(){return cur;}};
})();
// research.js が Mundane を参照するため、定義が終わってから開く
if(location.hash==='#mundane') Mundane.setMode('mundane');
