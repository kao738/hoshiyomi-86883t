/* ==========================================================================
   day-news.js — その日の国内外のニュース
   出どころ：ウィキペディア日本語版「Portal:最近の出来事/YYYY年M月」（CC BY-SA 4.0）。
   表示のたびに月ごとに読み込み、このアプリには保存しない。
   有志が書き足すページなので、当日・翌日は未登録のことがある。2020年ごろより前は少ない。
   外から来る文章なので、HTMLのままでは使わず、文字とリンク先だけを取り出す
   ========================================================================== */
const DayNews = (() => {
  const cache = new Map();
  const LIGHT = ['スポーツ','芸能','訃報']; // 初期状態では隠す分類
  const pageUrl = (y,m) => `https://ja.wikipedia.org/wiki/Portal:${encodeURIComponent('最近の出来事')}/${encodeURIComponent(`${y}年${m}月`)}`;

  function parse(html){
    const doc = new DOMParser().parseFromString(html,'text/html'), days = {};
    doc.querySelectorAll('style,script,sup,.mw-editsection').forEach(e => e.remove());
    let d = 0;
    doc.querySelectorAll('h2,h3,li').forEach(e => {
      if(e.tagName!=='LI'){ const x = e.textContent.match(/^\s*\d+年\d+月(\d+)日/); d = x ? Number(x[1]) : 0; return; }
      if(!d||e.parentElement.closest('li')) return;
      const links = [...e.querySelectorAll('a.external')].filter(a => /^https?:\/\//.test(a.getAttribute('href')||'')).map(a => ({name:a.textContent.trim()||'記事',url:a.getAttribute('href')}));
      e.querySelectorAll('a.external').forEach(a => a.remove());
      let text = e.textContent.replace(/\s+/g,' ').trim(); const tags = [];
      for(let x;(x = text.match(/^[（(]([^（）()]{1,10})[）)]\s*/));){ tags.push(x[1]); text = text.slice(x[0].length); }
      text = text.replace(/[\s\-－–、,]+$/,'');
      if(text) (days[d] = days[d]||[]).push({tags,text,links,light:tags.some(t => LIGHT.includes(t))});
    });
    return days;
  }
  // その月の {日: [{tags,text,links,light}]}。ページがない月は {}
  function month(y,m){
    const key = `${y}-${m}`;
    if(!cache.has(key)){
      const q = new URLSearchParams({action:'parse',page:`Portal:最近の出来事/${y}年${m}月`,prop:'text',format:'json',formatversion:'2',redirects:'1',disableeditsection:'1',origin:'*'});
      const p = fetch('https://ja.wikipedia.org/w/api.php?'+q).then(r => { if(!r.ok) throw new Error('HTTP '+r.status); return r.json(); }).then(j => {
        if(j.error){ if(j.error.code==='missingtitle') return {}; throw new Error(j.error.code); }
        return parse(j.parse.text);
      });
      p.catch(() => cache.delete(key)); // 失敗は残さず、次に開いた時にやり直す
      cache.set(key,p);
    }
    return cache.get(key);
  }
  // その日の記事。なければ3日前までさかのぼる
  async function near(y,m,d){
    for(let i=0;i<=3;i++){
      const t = new Date(Date.UTC(y,m-1,d-i)), k = [t.getUTCFullYear(),t.getUTCMonth()+1,t.getUTCDate()];
      const items = (await month(k[0],k[1]))[k[2]];
      if(items) return {date:k,back:i,items};
    }
    return null;
  }
  // Googleニュースの日付指定検索（その日と翌日の記事）
  function searchUrl(word,y,m,d){
    const f = n => new Date(Date.UTC(y,m-1,d+n)).toISOString().slice(0,10);
    return 'https://news.google.com/search?'+new URLSearchParams({q:`${word} after:${f(0)} before:${f(2)}`,hl:'ja',gl:'JP',ceid:'JP:ja'});
  }
  return {near,searchUrl,pageUrl,parse};
})();
