/* ==========================================================================
   ruler-view.js — ルーラー（支配星）の分析の画面（マンデン図の中）
   連動図・集中度ランキング・ディスポジター。計算は rulers.js、日時と場所は mundane.js。
   画面では「計算」（天体の位置とルールで決まる部分）と「読み方」（占星術の解釈）を分けて示す。
   依存：rulers.js（Rulers）、index.html本体（PLANETS, PNAMES, PSYM, SIGNS, posText, elSpan, degToSDD）
   ========================================================================== */
const RulerView = (() => {
  const $ = id => document.getElementById(id);
  // 図と一覧に出すハウスの短い名前（ここを直接編集）
  const SHORT = ['国民・世の中','財政・通貨','情報・交通','国土・暮らし','娯楽・投機','労働・健康','外交・対立','負債・再編','海外・司法','政府・権力','議会・仲間','隠れたもの'];
  const sym = p => `${PSYM[p]}&#xFE0E; ${PNAMES[p]}`;
  const names = l => l.map(p => PNAMES[p]).join('・');
  const hs = l => l.map(n => `第${n}`).join('・')+'ハウス';
  const CALC = '<span class="r-src">計算</span>', READ = '<span class="r-src read">読み方</span>';
  // 用語の説明（ここを直接編集）
  const TERMS = {
    chain:['ディスポジターチェーン','天体がいるサインの支配星を「ディスポジター」と呼びます。たとえば水星が射手座にいれば、射手座の支配星の木星が水星のディスポジター。次は木星のいるサインの支配星、と順にたどったつながりがチェーンです。'],
    mutual:['ミューチュアルレセプション（相互支配）','2つの天体が、お互いの支配するサインに入っている状態。部屋を交換しているような関係で、2つのテーマが結びつき、助け合うと読まれます。'],
    final:['ファイナルディスポジター','10天体すべてをたどった時に、最後に行き着くただ1つの天体。その日の天体全体のまとめ役と読まれます。ない日のほうがふつうです。'],
    domicile:['自己支配（ドミサイル）','天体が、自分の支配するサインにいる状態。自分の家にいるように、持ち味がそのまま出やすいと読まれます。チェーンはここで止まります。'],
    loop:['循環関係（3天体以上）','3つ以上の天体が、輪のように順に支配し合う状態。1つの天体にまとまらず、テーマが輪の中をめぐり続けると読まれます。'],
  };
  let cb = {};

  // ---- 矢印の図（ハウスと天体で共用） ----
  // nodes：[{x,y,w,h,lines,label,cls,data}]、links：[{a,b,cls}]（番号で指定）
  function arrows(id,W,H,nodes,links,aria){
    // 四角の中心から向き(dx,dy)へ出た時に、四角のふちに当たる位置
    const edge = (n,dx,dy,pad) => { const k = Math.min(dx?(n.w/2+pad)/Math.abs(dx):Infinity,dy?(n.h/2+pad)/Math.abs(dy):Infinity); return [n.x+dx*k,n.y+dy*k]; };
    const line = l => {
      const A = nodes[l.a], B = nodes[l.b];
      if(l.a===l.b){ // 自分に戻る矢印：図の内側に小さな輪
        const d = Math.hypot(W/2-A.x,H/2-A.y)||1, ux = (W/2-A.x)/d, uy = (H/2-A.y)/d, [x,y] = edge(A,ux,uy,3), px = -uy, py = ux;
        return `<path class="${l.cls||''}" d="M${x+px*11},${y+py*11} C${x+px*26+ux*42},${y+py*26+uy*42} ${x-px*26+ux*42},${y-py*26+uy*42} ${x-px*11},${y-py*11}" marker-end="url(#${id}-m${l.mk||''})"/>`;
      }
      const dx = B.x-A.x, dy = B.y-A.y, len = Math.hypot(dx,dy), mx = (A.x+B.x)/2, my = (A.y+B.y)/2;
      // 中心に寄せて曲げる。往復の2本が重ならないよう、向きに応じて少し横へずらす
      const cx = mx+(W/2-mx)*0.45-dy/len*16, cy = my+(H/2-my)*0.45+dx/len*16;
      const [x1,y1] = edge(A,cx-A.x,cy-A.y,2), [x2,y2] = edge(B,cx-B.x,cy-B.y,6);
      return `<path class="${l.cls||''}" d="M${x1.toFixed(1)},${y1.toFixed(1)} Q${cx.toFixed(1)},${cy.toFixed(1)} ${x2.toFixed(1)},${y2.toFixed(1)}" marker-end="url(#${id}-m${l.mk||''})"/>`;
    };
    const mk = (s,c) => `<marker id="${id}-m${s}" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="9" markerHeight="9" markerUnits="userSpaceOnUse" orient="auto-start-reverse"><path d="M0,0 L10,5 L0,10 z" fill="${c}"/></marker>`;
    const order = [...links].sort((x,y) => (x.mk?1:0)-(y.mk?1:0)); // 強調する線を上に
    return `<svg class="r-svg" viewBox="0 0 ${W} ${H}" role="group" aria-label="${aria}"><defs>${mk('','#7a869f')}${mk('o','#b8860b')}${mk('i','#2a62b8')}</defs><g class="r-lines">${order.map(line).join('')}</g>${
      nodes.map(n => `<g class="r-node ${n.cls||''}" ${n.data||''} ${n.data?'tabindex="0" role="button"':''} aria-label="${n.label}"><rect x="${n.x-n.w/2}" y="${n.y-n.h/2}" width="${n.w}" height="${n.h}" rx="8"/>${n.lines.map((s,i) => `<text x="${n.x}" y="${n.y+(i?19:-4)}" class="${i?'s':'b'}">${s}</text>`).join('')}</g>`).join('')}</svg>`;
  }
  const ring = (i,total,start,W,H,rx,ry) => { const a = (start+i*360/total)*Math.PI/180; return {x:Math.round(W/2+rx*Math.cos(a)),y:Math.round(H/2-ry*Math.sin(a))}; };

  // ---- 1 ハウスのルーラー連動図 ----
  function houseMap(c){
    const sel = c.sel, W = 640, H = 560;
    const nodes = c.r.links.map((l,i) => ({...ring(i,12,195,W,H,256,240),w:122,h:54,lines:[l.house,SHORT[i]],data:`data-rhouse="${l.house}"`,cls:sel===l.house?'on':sel&&c.r.links[sel-1].to===l.house?'to':'',
      label:`第${l.house}ハウス ${SHORT[i]}。${SIGNS[l.si]}のルーラー${PNAMES[l.ruler]}は第${l.to}ハウス ${SHORT[l.to-1]}`}));
    const links = c.r.links.map(l => { const mk = !sel?'':l.house===sel?'o':l.to===sel?'i':''; return {a:l.house-1,b:l.to-1,mk,cls:mk?'hi-'+mk:sel?'dim':''}; });
    $('rMap').innerHTML = arrows('rm',W,H,nodes,links,'ハウスのルーラー連動図。矢印は、ハウスからルーラーのいるハウスへ向かう');
    $('rLinks').innerHTML = c.r.links.map((l,i) => `<button type="button" class="r-link ${sel===l.house?'on':''}" data-rhouse="${l.house}" aria-pressed="${sel===l.house}"><b>第${l.house}ハウス　${SHORT[i]}</b><span>↓ ${elSpan(l.si,SIGNS[l.si])}のルーラー ${sym(l.ruler)}</span><b>${l.self?`第${l.to}ハウス（自分のハウス）`:`第${l.to}ハウス　${SHORT[l.to-1]}`}</b></button>`).join('');
  }
  function houseDetail(c){
    if(!c.sel){ $('rDetail').innerHTML = '<p class="house-hint">図の四角か、下の一覧を押すと、そのハウスの詳しい説明が出ます。</p>'; return; }
    const l = c.r.links[c.sel-1], from = c.HOUSES[l.house-1], to = c.HOUSES[l.to-1], come = c.r.rulers[l.house-1].filter(n => n!==l.house), P = PNAMES[l.ruler];
    const also = c.r.links.filter(x => x.ruler===l.ruler&&x!==l).map(x => x.house);
    const read = l.self ? `「${from[0]}」のテーマは、ほかの分野を経由せず、それ自体の中で動きやすいと読みます。`
      : `「${from[0]}」のテーマが、「${to[0]}」の場面（${to[1]}）を通して表れる、またはそこから影響を受けると読みます。`;
    $('rDetail').innerHTML = `<div class="hcard"><h3>第${l.house}ハウス　${from[0]}</h3><div class="hcard-area">${from[1]}</div>
      <h4>${CALC} ルーラーのたどり方</h4><ol class="r-steps"><li>ハウスの始まり（カスプ）は ${posText(l.cusp)}</li><li>${elSpan(l.si,SIGNS[l.si])}のルーラー（支配星）は ${sym(l.ruler)}<small>${c.schemeName}の対応表による</small></li>
        <li>その${P}がいるのは ${posText(c.pos[l.ruler])}${c.retro(l.ruler)?' <span class="eph-r">R</span>':''}</li><li>つまり、第${l.house}ハウス → <b>第${l.to}ハウス　${to[0]}</b></li></ol>
      <h4>${READ} ハウス同士の関係</h4><div class="hcard-p">${read}</div>
      <div class="hcard-p">橋渡しをする${P}の象意は「${c.BODY[l.ruler]}」。${c.retro(l.ruler)?'逆行中なので、見直しややり直しを伴うとも読まれます。':''}</div>
      ${l.mutual?`<div class="hcard-p">第${l.to}ハウスのルーラーも第${l.house}ハウスにあり、2つの分野が行き来する関係です。</div>`:''}
      ${also.length?`<div class="hcard-p">${P}は${hs(also)}のルーラーでもあるため、これらの分野も一緒に動くと読めます。</div>`:''}
      <h4>${CALC} このハウスに来ているルーラー</h4><div class="hcard-p">${come.length?come.map(n => `第${n}ハウス「${c.HOUSES[n-1][0]}」のルーラー ${sym(c.r.links[n-1].ruler)}`).join('<br>'):'ほかのハウスからは来ていません'}</div>
      <p class="m-msg">一つの読み方の例です。実際の出来事と照らし合わせて使ってください。</p></div>`;
  }

  // ---- 2 集中度ランキング ----
  function ranking(c){
    const rows = c.r.links.map((_,i) => ({n:i+1,r:c.r.rulers[i],p:c.r.planets[i]})).sort((a,b) => b.r.length-a.r.length||b.p.length-a.p.length||a.n-b.n);
    const max = Math.max(...rows.map(x => Math.max(x.r.length,x.p.length))), bar = (k,cls) => `<div class="r-bar"><i class="${cls}" style="width:calc((100% - 22px)*${k/max})"></i><span>${k}</span></div>`;
    $('rRank').innerHTML = rows.map(x => `<div class="r-row" role="listitem" aria-label="第${x.n}ハウス ${SHORT[x.n-1]}。ルーラー${x.r.length}、天体${x.p.length}"><div class="r-lab"><b>第${x.n}ハウス</b> ${SHORT[x.n-1]}<small>${x.r.length?`ルーラー：${x.r.map(n => `第${n}（${PNAMES[c.r.links[n-1].ruler]}）`).join('、')}`:''}${x.r.length&&x.p.length?'<br>':''}${x.p.length?`天体：${names(x.p)}`:''}</small></div><div>${bar(x.r.length,'ru')}${bar(x.p.length,'pl')}</div></div>`).join('');
    const t = key => { const m = Math.max(...rows.map(x => x[key].length)); return {m,l:rows.filter(x => x[key].length===m).map(x => x.n).sort((a,b) => a-b)}; }, R = t('r'), P = t('p');
    const th = l => l.map(n => `第${n}ハウス「${c.HOUSES[n-1][0]}」`).join('と');
    $('rRankNote').innerHTML = `<div class="hcard-p">${CALC} ルーラーが最も多いのは${th(R.l)}で${R.m}つ、実際の天体が最も多いのは${th(P.l)}で${P.m}つです。</div>
      <div class="hcard-p">${READ} 天体の集中は「目に見える動きが多い分野」、ルーラーの集中は「いろいろな分野の話が行き着く先」として、その日の社会的なテーマを考える手がかりにします。</div>`;
  }

  // ---- 3 ディスポジター ----
  function dispositor(c){
    const d = c.d, W = 640, H = 520, cyc = new Set(d.groups.flatMap(g => g.ring));
    const nodes = PLANETS.map((p,i) => ({...ring(i,10,90,W,H,258,224),w:112,h:54,lines:[`${PSYM[p]}&#xFE0E; ${PNAMES[p]}`,SIGNS[Rulers.signOf(c.pos[p])]],cls:cyc.has(p)?'on':'',label:`${PNAMES[p]}（${SIGNS[Rulers.signOf(c.pos[p])]}）の支配星は${PNAMES[d.next[p]]}`}));
    $('rDisp').innerHTML = arrows('rd',W,H,nodes,PLANETS.map((p,i) => { const on = cyc.has(p); return {a:i,b:PLANETS.indexOf(d.next[p]),mk:on?'o':'',cls:on?'hi-o':''}; }),'ディスポジターの図。矢印は、天体からその支配星へ向かう');
    const at = p => `${sym(p)}（${elSpan(Rulers.signOf(c.pos[p]),SIGNS[Rulers.signOf(c.pos[p])])}）`;
    $('rChains').innerHTML = PLANETS.map(p => { const {path,back} = d.chains[p]; return `<div class="r-chain">${path.map(at).join('<i>↓</i>')}<i>↓</i><span class="end">${back===path[path.length-1]?`◎ 自分のサイン。ここで止まる`:`↺ ${PNAMES[back]}に戻る`}</span></div>`; }).join('');
    const loop = r => [...r,r[0]].map(p => PNAMES[p]).join(' → ');
    const item = (k,found,text) => `<div class="r-term"><h4>${TERMS[k][0]}</h4><div class="hcard-p">${CALC} <b class="${found?'':'none'}">${text}</b></div><details><summary>どういう意味？</summary><p>${READ} ${TERMS[k][1]}</p></details></div>`;
    $('rTerms').innerHTML = item('chain',true,`行き着く先は${d.groups.length}か所：${d.groups.map(g => `${g.ring.map(p => PNAMES[p]).join(g.ring.length>2?'→':'⇄')}（${g.from.length}天体）`).join('、')}`)
      + item('mutual',d.mutual.length,d.mutual.map(r => r.map(p => PNAMES[p]).join(' ⇄ ')).join('、')||'ありません')
      + item('final',d.final,d.final?PNAMES[d.final]:'ありません')
      + item('domicile',d.domicile.length,d.domicile.map(p => `${PNAMES[p]}（${SIGNS[Rulers.signOf(c.pos[p])]}）`).join('、')||'ありません')
      + item('loop',d.loops.length,d.loops.map(loop).join('、')||'ありません');
  }

  // c：{pos, houses, retro, scheme, sel, HOUSES, BODY}
  function render(c){
    c = {...c,schemeName:Rulers.SCHEMES[c.scheme].name,r:Rulers.houses(c.pos,c.houses,c.scheme),d:Rulers.dispositor(c.pos,c.scheme)};
    document.querySelectorAll('[data-scheme]').forEach(b => { const on = b.dataset.scheme===c.scheme; b.classList.toggle('active',on); b.setAttribute('aria-pressed',on); });
    const [m,o] = [Rulers.SCHEMES.modern.table,Rulers.SCHEMES.classic.table];
    $('rTable').innerHTML = SIGNS.map((s,i) => `<tr class="${m[i]!==o[i]?'diff':''}"><td>${elSpan(i,s)}</td><td class="${c.scheme==='modern'?'use':''}">${sym(m[i])}</td><td class="${c.scheme==='classic'?'use':''}">${sym(o[i])}</td></tr>`).join('');
    $('rSchemeNote').textContent = c.scheme==='classic' ? '伝統占星術では、天王星・海王星・冥王星は支配星になりません（この3天体からたどることはできますが、行き着く先にはなりません）。' : '蠍座・水瓶座・魚座の支配星を、冥王星・天王星・海王星とする方式です。';
    houseMap(c); houseDetail(c); ranking(c); dispositor(c);
  }
  function init(callbacks){
    cb = callbacks;
    document.querySelectorAll('[data-scheme]').forEach(b => b.addEventListener('click',() => cb.onScheme(b.dataset.scheme)));
    [$('rMap'),$('rLinks')].forEach(box => {
      const go = e => { const b = e.target.closest('[data-rhouse]'); if(!b) return; const n = b.dataset.rhouse; cb.onHouse(Number(n)); const again = box.querySelector(`[data-rhouse="${n}"]`); if(again) again.focus({preventScroll:true}); };
      box.addEventListener('click',go);
      if(box.id==='rMap') box.addEventListener('keydown',e => { if(e.key==='Enter'||e.key===' '){ e.preventDefault(); go(e); } });
    });
  }
  // 考察用テキスト（Markdown）
  function text(c){
    const r = Rulers.houses(c.pos,c.houses,c.scheme), d = Rulers.dispositor(c.pos,c.scheme), R = l => l.map(p => PNAMES[p]);
    return [`### ルーラー（支配星・${Rulers.SCHEMES[c.scheme].name}の方式）`,'','| ハウス | カスプのサイン | ルーラー | ルーラーの滞在先 |','| --- | --- | --- | --- |',
      ...r.links.map(l => `| 第${l.house}（${SHORT[l.house-1]}） | ${SIGNS[l.si]} | ${PNAMES[l.ruler]}（${SIGNS[l.rsi]}） | 第${l.to}（${SHORT[l.to-1]}） |`),'',
      `- ルーラーの集中 ${topText(r.rulers)}`,`- 天体の集中 ${topText(r.planets)}`,
      `- 相互支配 ${d.mutual.map(x => R(x).join('⇄')).join('、')||'なし'}`,`- 自己支配 ${R(d.domicile).join('・')||'なし'}`,`- 3天体以上の循環 ${d.loops.map(x => R([...x,x[0]]).join('→')).join('、')||'なし'}`,`- ファイナルディスポジター ${d.final?PNAMES[d.final]:'なし'}`,''];
  }
  // いちばん多いハウス「第6（4つ）」
  function topText(lists){ const m = Math.max(...lists.map(l => l.length)); return lists.map((l,i) => l.length===m?`第${i+1}ハウス`:'').filter(Boolean).join('・')+`（${m}つ）`; }

  return {init,render,text,topText,SHORT};
})();
