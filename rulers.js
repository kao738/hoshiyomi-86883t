/* ==========================================================================
   rulers.js — ルーラー（支配星）の計算。画面は ruler-view.js と research.js
   ・ハウスのルーラーの滞在先（連動図・集中度）
   ・ディスポジター（天体がいるサインの支配星を順にたどる）
   ・特殊アスペクト（3天体以上でできる形）
   計算だけを持ち、画面や保存には触らない。
   依存（index.html本体）：PLANETS, SIGN_RULER（現代式の表）, planetHouse
   ========================================================================== */
const Rulers = (() => {
  // サイン番号（0＝牡羊座）→ 支配星。現代式は個人チャートと同じ表を使う
  const SCHEMES = {
    modern:{name:'現代占星術',table:SIGN_RULER},
    classic:{name:'伝統占星術',table:SIGN_RULER.map((p,i) => ({7:'Mars',10:'Saturn',11:'Jupiter'}[i]||p))},
  };
  const signOf = deg => Math.floor((((deg%360)+360)%360)/30);
  const rulerOf = (si,scheme) => SCHEMES[scheme].table[si];

  // ---- ハウスのルーラー ----
  // links[n-1] = {house, cusp, si:カスプのサイン, ruler, rsi:ルーラーがいるサイン, to:ルーラーがいるハウス, self, mutual}
  function houses(pos,cusps,scheme){
    const links = cusps.map((cusp,i) => {
      const si = signOf(cusp), ruler = rulerOf(si,scheme), to = planetHouse(pos[ruler],cusps);
      return {house:i+1,cusp,si,ruler,rsi:signOf(pos[ruler]),to,self:to===i+1};
    });
    links.forEach(l => l.mutual = !l.self&&links[l.to-1].to===l.house);
    return {
      links,
      planets:cusps.map((_,i) => PLANETS.filter(p => planetHouse(pos[p],cusps)===i+1)), // 実際の天体
      rulers:cusps.map((_,i) => links.filter(l => l.to===i+1).map(l => l.house)),       // ルーラーが来ているハウスの番号
    };
  }

  // ---- ディスポジター ----
  // 天体ごとに行き先は1つなので、たどると必ず「自分のサインにいる天体」か「循環」に行き着く。
  // 一度通った天体に戻ったところで止めるため、無限ループにはならない
  function dispositor(pos,scheme){
    const next = {}, chains = {}, cycles = new Map();
    PLANETS.forEach(p => next[p] = rulerOf(signOf(pos[p]),scheme));
    PLANETS.forEach(p => {
      const path = [p];
      while(!path.includes(next[path[path.length-1]])) path.push(next[path[path.length-1]]);
      const back = next[path[path.length-1]], ring = path.slice(path.indexOf(back));
      // 同じ循環をひとつにまとめるため、天体の並び順でいちばん先のものから始める
      const s = PLANETS.findIndex(x => ring.includes(x)), k = ring.indexOf(PLANETS[s]), cyc = [...ring.slice(k),...ring.slice(0,k)], key = cyc.join('>');
      if(!cycles.has(key)) cycles.set(key,{ring:cyc,from:[]});
      cycles.get(key).from.push(p);
      chains[p] = {path,back,end:key};
    });
    const groups = [...cycles.values()]; // {ring:行き着く先の天体, from:そこへ行き着く天体}
    return {
      next,chains,groups,
      domicile:groups.filter(g => g.ring.length===1).map(g => g.ring[0]),
      mutual:groups.filter(g => g.ring.length===2).map(g => g.ring),
      loops:groups.filter(g => g.ring.length>=3).map(g => g.ring),
      // 10天体すべてが、自分のサインにいる1つの天体へ行き着く時だけ
      final:groups.length===1&&groups[0].ring.length===1 ? groups[0].ring[0] : null,
    };
  }

  // ---- 特殊アスペクト ----
  const ORBS = {opp:6,trine:6,sq:6,sext:4,quin:2};
  const ANG = {opp:180,trine:120,sq:90,sext:60,quin:150};
  const PATTERNS = {
    grandTrine:['グランドトライン','3天体が120°ずつで正三角形をつくる形'],
    kite:['カイト','グランドトラインに、1つの頂点と180°で向かい合う天体が加わった凧の形'],
    grandCross:['グランドクロス','2組の180°が90°で交わる十字の形'],
    tSquare:['Tスクエア','180°で向かい合う2天体の両方と、もう1天体が90°になる形'],
    yod:['ヨッド','60°の2天体の両方と、もう1天体が150°になる細長い三角形'],
    mystic:['ミスティックレクタングル','2組の180°が60°と120°でつながる長方形'],
    stellium:['ステリウム','同じサインに3天体以上が集まる形'],
  };
  function* combos(list,k,from=0){
    if(!k){ yield []; return; }
    for(let i=from;i<=list.length-k;i++) for(const r of combos(list,k-1,i+1)) yield [list[i],...r];
  }
  // 戻り値：[{kind, bodies, apex?, sign?}]。大きい形に含まれる小さい形（クロスの中のTスクエアなど）は出さない
  function patterns(pos,bodies=PLANETS){
    const is = (kind,a,b) => { const d = Math.abs(((pos[a]-pos[b]+540)%360+360)%360-180); return Math.abs(d-ANG[kind])<=ORBS[kind]; };
    const out = [], inside = (f,kinds) => out.some(o => kinds.includes(o.kind)&&f.bodies.every(p => o.bodies.includes(p)));
    for(const q of combos(bodies,4)){
      const [a,b,c,d] = q;
      for(const [w,x,y,z] of [[a,b,c,d],[a,c,b,d],[a,d,b,c]]){ // w-x と y-z が向かい合う組
        if(!is('opp',w,x)||!is('opp',y,z)) continue;
        if(is('sq',w,y)&&is('sq',w,z)&&is('sq',x,y)&&is('sq',x,z)) out.push({kind:'grandCross',bodies:q});
        else if((is('sext',w,y)&&is('trine',w,z)&&is('trine',x,y)&&is('sext',x,z))||(is('trine',w,y)&&is('sext',w,z)&&is('sext',x,y)&&is('trine',x,z))) out.push({kind:'mystic',bodies:q});
      }
      for(const tail of q){ // tail：三角形の外にあり、apex と向かい合う天体
        const t = q.filter(p => p!==tail);
        if(!(is('trine',t[0],t[1])&&is('trine',t[1],t[2])&&is('trine',t[0],t[2]))) continue;
        const apex = t.find(p => is('opp',p,tail)&&t.every(o => o===p||is('sext',o,tail)));
        if(apex) out.push({kind:'kite',bodies:q,apex:tail});
      }
    }
    for(const t of combos(bodies,3)){
      const f = {kind:'grandTrine',bodies:t};
      if(is('trine',t[0],t[1])&&is('trine',t[1],t[2])&&is('trine',t[0],t[2])&&!inside(f,['kite'])) out.push(f);
      for(const apex of t){
        const [x,y] = t.filter(p => p!==apex);
        const sq = {kind:'tSquare',bodies:t,apex};
        if(is('opp',x,y)&&is('sq',x,apex)&&is('sq',y,apex)&&!inside(sq,['grandCross'])) out.push(sq);
        if(is('sext',x,y)&&is('quin',x,apex)&&is('quin',y,apex)) out.push({kind:'yod',bodies:t,apex});
      }
    }
    for(let s=0;s<12;s++){ const l = bodies.filter(p => signOf(pos[p])===s); if(l.length>=3) out.push({kind:'stellium',bodies:l,sign:s}); }
    const order = Object.keys(PATTERNS);
    return out.sort((x,y) => order.indexOf(x.kind)-order.indexOf(y.kind));
  }

  return {SCHEMES,PATTERNS,ORBS,signOf,rulerOf,houses,dispositor,patterns};
})();
