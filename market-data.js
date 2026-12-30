/* ==========================================================================
   market-data.js — market-oracle（別プロジェクト）が収集した日経平均・
   S&P500・オルカンの実測値を読み込み、天空イベントの検証記録に自動表示する。

   データソース：./data/market-data.json（market-oracleのexport_astrology_app_data.py
   が毎朝7時の自動収集ジョブから書き出す。{"YYYY-MM-DD": {"日経平均":..,"S&P500":..,"オルカン":..}}）
   ローカルにファイルが無い場合（fetch失敗）は機能しないだけで、他の機能には影響しない。
   ========================================================================== */
const MarketData = (() => {
  let cache = null;
  let loadPromise = null;

  async function load(){
    if(cache) return cache;
    if(!loadPromise){
      loadPromise = fetch('./data/market-data.json')
        .then(r => { if(!r.ok) throw new Error('HTTP '+r.status); return r.json(); })
        .then(data => { cache = data; return data; })
        .catch(err => {
          console.warn('[MarketData] market-data.jsonの読み込みに失敗しました。天空イベントの検証記録は手動入力のみになります。', err);
          loadPromise = null; // 失敗はキャッシュせず、次回呼び出しで再試行できるようにする
          return {};
        });
    }
    return loadPromise;
  }

  // dateStr: 'YYYY-MM-DD'。当日データが無い場合は直近後方向（最大7日）に遡って探す
  // （祝日・休場日でも直前の終値を参考表示できるようにするため）
  async function getNear(dateStr){
    const data = await load();
    let d = new Date(dateStr + 'T00:00:00Z');
    for(let i=0;i<7;i++){
      const key = d.toISOString().slice(0,10);
      if(data[key]) return {date:key, ...data[key]};
      d.setUTCDate(d.getUTCDate()-1);
    }
    return null;
  }

  // 銘柄ごとの、その日以前でいちばん新しい終値とその1つ前の記録との差（最大7日さかのぼる）
  // 収集が抜けた日があるため、1つ前の記録が前の取引日とは限らない。画面には必ず prevDate を添える
  // 日付は各市場の現地の取引日。戻り値：[{name, date, close, prevDate, diff, pct}]
  async function getCloses(dateStr){
    const data = await load(), days = Object.keys(data).filter(d => d<=dateStr).sort().reverse();
    const from = new Date(Date.parse(dateStr+'T00:00:00Z')-7*86400000).toISOString().slice(0,10);
    return ['日経平均','S&P500','オルカン'].flatMap(name => {
      const [a,b] = days.filter(d => typeof data[d][name]==='number');
      if(!a||a<from) return [];
      const close = data[a][name], prev = b ? data[b][name] : null;
      return [{name,date:a,close,prevDate:b||null,diff:prev===null?null:close-prev,pct:prev===null?null:(close/prev-1)*100}];
    });
  }

  // ---- 出来事の前後の値と、休場・確定・未確認の区別（マンデン図の株価欄と比較研究で使う） ----
  // 記録しているのは確定した終値だけ（market-oracleが、取引中の途中の値を保存しないため）
  const DAY = 86400000, MAX_GAP = 11; // これより離れた日の値は「前後の値」として出さない（大型連休を考えた日数）
  const YAHOO = s => `https://finance.yahoo.com/quote/${s}/history/`;
  const SERIES = {
    '日経平均':{tz:'Asia/Tokyo',close:d => d<'2024-11-05'?[15,0]:[15,30],unit:'円',url:YAHOO('%5EN225'),satFrom:'1989-02-04',
      holiday:d => /-(12-31|01-0[123])$/.test(d)?'年末年始':''},
    'S&P500':{tz:'America/New_York',close:() => [16,0],unit:'',url:YAHOO('%5EGSPC'),satFrom:'1952-10-04',
      holiday:d => /-01-01$/.test(d)?'元日':/-12-25$/.test(d)?'クリスマス':''},
    'オルカン':{tz:'America/New_York',close:() => [16,0],unit:'ドル',url:YAHOO('ACWI'),satFrom:'1952-10-04',
      holiday:d => /-01-01$/.test(d)?'元日':/-12-25$/.test(d)?'クリスマス':''},
  };
  const FX_URL = 'https://www.ecb.europa.eu/stats/policy_and_exchange_rates/euro_reference_exchange_rates/html/index.en.html';
  const fmts = {};
  function local(t,tz){
    const f = fmts[tz]||(fmts[tz] = new Intl.DateTimeFormat('en-US',{timeZone:tz,hourCycle:'h23',year:'numeric',month:'2-digit',day:'2-digit',hour:'2-digit',minute:'2-digit',second:'2-digit'}));
    const o = {}; f.formatToParts(t).forEach(x => o[x.type] = x.value);
    return {date:`${o.year.padStart(4,'0')}-${o.month}-${o.day}`,off:Date.UTC(+o.year,o.month-1,+o.day,+o.hour,+o.minute,+o.second)-Math.floor(t/1000)*1000};
  }
  const instant = (date,[h,m],tz) => { const w = Date.parse(date+'T00:00:00Z')+(h*60+m)*60000; return w-local(w-local(w,tz).off,tz).off; };
  // その市場のその日：open 取引日 / closed 休場 / unknown 未確認。days は記録のある日（古い順）
  function dayStatus(date,days,meta){
    if(days.includes(date)) return {date,kind:'open',text:'取引日'};
    const w = new Date(date+'T00:00:00Z').getUTCDay();
    if(w===0||(w===6&&date>=meta.satFrom)) return {date,kind:'closed',text:'休場（週末）'};
    const h = date>=meta.satFrom&&meta.holiday(date);
    if(h) return {date,kind:'closed',text:`休場（${h}）`};
    if(days.length&&date>days[0]&&date<days[days.length-1]) return {date,kind:'closed',text:'休場（前後の取引日には記録があり、この日だけ値がない）'};
    return {date,kind:'unknown',text:'未確認'};
  }
  // t（ミリ秒）の直前と直後の値。どちらも {date, at, value} か null
  function around(t,rows,meta){
    const pts = rows.map(([date,value]) => ({date,value,at:instant(date,meta.close(date),meta.tz)})).filter(x => Math.abs(x.at-t)<=MAX_GAP*DAY);
    const days = rows.map(r => r[0]), today = local(t,meta.tz).date, before = pts.filter(x => x.at<=t).pop()||null, after = pts.find(x => x.at>t)||null;
    // 出来事とその値の間に、値の分からない取引日があるか（あれば「すぐ前」「すぐ後」の値とは言えない）
    const gap = (from,to,past) => { for(let d=Date.parse(from+'T00:00:00Z')+(past?DAY:0);d<=Date.parse(to+'T00:00:00Z')-(past?0:DAY);d+=DAY){ const k = new Date(d).toISOString().slice(0,10); if((instant(k,meta.close(k),meta.tz)<=t)===past&&dayStatus(k,days,meta).kind==='unknown') return true; } return false; };
    if(before) before.gap = gap(before.date,today,true);
    if(after) after.gap = gap(today,after.date,false);
    return {day:dayStatus(today,days,meta),before,after};
  }
  async function getAround(t){
    const data = await load(), dates = Object.keys(data).sort();
    return Object.entries(SERIES).map(([name,meta]) => ({name,unit:meta.unit,kind:'確定終値',url:meta.url,source:'Yahoo Finance',...around(t,dates.filter(d => typeof data[d][name]==='number').map(d => [d,data[d][name]]),meta)}));
  }
  // その日付の、銘柄ごとの市場の状態
  async function getDayStatus(date){
    const data = await load(), dates = Object.keys(data).sort();
    return Object.fromEntries(Object.entries(SERIES).map(([name,meta]) => [name,dayStatus(date,dates.filter(d => typeof data[d][name]==='number'),meta)]));
  }
  const closeAt = (name,date) => instant(date,SERIES[name].close(date),SERIES[name].tz);

  // 為替：欧州中央銀行（ECB）の参考レート。1999年1月4日から。Frankfurter（公開API）経由で読む
  const FX_META = {tz:'Europe/Berlin',close:() => [14,10],satFrom:'1999-01-01',holiday:d => /-01-01$/.test(d)?'元日':/-12-2[56]$/.test(d)?'クリスマス':/-05-01$/.test(d)?'メーデー':''};
  const fxCache = new Map();
  async function getFx(t){
    const iso = x => new Date(x).toISOString().slice(0,10), from = iso(t-(MAX_GAP+1)*DAY), to = iso(Math.min(Date.now(),t+(MAX_GAP+1)*DAY));
    let rows = [];
    if(to>='1999-01-04'&&from<=to){
      const key = from+to;
      if(!fxCache.has(key)){
        const p = fetch('https://api.frankfurter.dev/v2/rates?'+new URLSearchParams({from:from<'1999-01-04'?'1999-01-04':from,to,base:'EUR',quotes:'JPY,USD',providers:'ECB'})).then(r => { if(!r.ok) throw new Error('HTTP '+r.status); return r.json(); });
        p.catch(() => fxCache.delete(key)); // 失敗は残さない
        fxCache.set(key,p);
      }
      const by = {};
      (await fxCache.get(key)).forEach(x => { if(x.base==='EUR'&&Number.isFinite(x.rate)) (by[x.date] = by[x.date]||{})[x.quote] = x.rate; });
      rows = Object.entries(by).filter(([,v]) => v.JPY&&v.USD).sort(([a],[b]) => a<b?-1:1);
    }
    return [['ドル円','1ドル',v => v.JPY/v.USD],['ユーロ円','1ユーロ',v => v.JPY]].map(([name,per,f]) => ({name,per,unit:'円',kind:'参考レート（確定）',url:FX_URL,source:'欧州中央銀行（ECB）',...around(t,rows.map(([d,v]) => [d,f(v)]),FX_META)}));
  }

  return { load, getNear, getCloses, getAround, getDayStatus, closeAt, getFx, SERIES };
})();
