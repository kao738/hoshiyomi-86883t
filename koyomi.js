/* ==========================================================================
   koyomi.js — 東洋の暦（旧暦・六曜・干支・二十四節気・雑節・土用・選日）
   日付はすべて日本時間の0:00で区切る。計算だけを持ち、画面は mundane.js。
   依存：astronomy-engine（Astronomy）のみ
   日の番号 n ＝ 1970/1/1（日本時間）からの日数
   旧暦は現在の決め方（定気法・日本時間）で計算するため、1872年以前は当時の暦と違うことがある
   ========================================================================== */
const Koyomi = (() => {
  const DAY = 86400000, JST = 9*3600000;
  const mod = (a,b) => ((a%b)+b)%b;
  const dayOf = t => Math.floor((t+JST)/DAY);
  const dayNo = (y,m,d) => Date.UTC(y,m-1,d)/DAY;
  const ymd = n => { const d = new Date(n*DAY); return [d.getUTCFullYear(),d.getUTCMonth()+1,d.getUTCDate()]; };
  const memo = f => { const c = new Map(); return k => { if(!c.has(k)) c.set(k,f(k)); return c.get(k); }; };

  const KAN = '甲乙丙丁戊己庚辛壬癸', SHI = '子丑寅卯辰巳午未申酉戌亥';
  const kanshi = i => KAN[i%10]+SHI[i%12];
  // 小寒（太陽黄経285°）から15°ごと。偶数番目が「節」、奇数番目が「中気」
  const TERMS = ['小寒','大寒','立春','雨水','啓蟄','春分','清明','穀雨','立夏','小満','芒種','夏至','小暑','大暑','立秋','処暑','白露','秋分','寒露','霜降','立冬','小雪','大雪','冬至'];
  const YOBI = '日月火水木金土';
  const CHOKU = '建除満平定執破危成納開閉';
  const SHUKU = '角亢氐房心尾箕斗牛女虚危室壁奎婁胃昴畢觜参井鬼柳星張翼軫';

  // ---- 説明の文言（ここを直接編集） ----
  const ROKUYO = [
    ['大安','一日を通して吉とされる日'],['赤口','正午ごろだけ吉、ほかは控えめにとされる日'],['先勝','午前が吉、急ぐことによいとされる日'],
    ['友引','朝晩が吉、正午ごろは凶とされる日。葬儀は避ける習慣がある'],['先負','午後が吉、急がず静かに過ごすとよいとされる日'],['仏滅','お祝いごとは控える習慣がある日'],
  ];
  const NOTE = {
    '天赦日':'天がすべてを赦すとされる、暦の上でいちばんの吉日','一粒万倍日':'一粒の種が万倍に実るとされ、始めごとによい日。借りごとは避けるとされる',
    '寅の日':'出たものが戻るとされ、旅立ちや財布の新調によい日','巳の日':'弁財天の縁日。金運や芸ごとの願いによい日','己巳の日':'60日に一度の、巳の日の中でも特別な弁財天の縁日',
    '甲子の日':'干支のはじまりの日。長く続けたいことを始めるとよい日','鬼宿日':'二十八宿の「鬼」の日。婚礼のほかは吉とされる',
    '不成就日':'物事が実を結びにくいとされ、始めごとは控える日','三隣亡':'建築の着工や棟上げを避ける習慣がある日',
    '土用':'土を動かすことを控える習慣がある、立春・立夏・立秋・立冬前の約18日間','土用の間日':'土用の中でも、土を動かしてよいとされる日',
  };
  const GOOD = ['天赦日','一粒万倍日','甲子の日','己巳の日','巳の日','寅の日','鬼宿日'];

  // ---- 節気・雑節 ----
  // その年に太陽が黄経lonへ来る瞬間（ミリ秒）
  function sunAt(y,lon){
    const from = Date.UTC(y,0,1)+mod(lon-280,360)*365.2422/360*DAY-6*DAY;
    return Astronomy.SearchSunLongitude(lon,new Date(from),20).date.getTime();
  }
  const terms = memo(y => TERMS.map((name,i) => { const t = sunAt(y,mod(285+15*i,360)); return {name,t,n:dayOf(t)}; }));

  // 土用：立春・立夏・立秋・立冬の前。[季節, 入りの黄経, 立◯の番号, 間日の支]
  const DOYO = [['冬',297,2,'寅卯巳'],['春',27,8,'巳午酉'],['夏',117,14,'卯辰申'],['秋',207,20,'未酉亥']];
  const doyo = memo(y => DOYO.map(([season,lon,i,mabi]) => { const t = sunAt(y,lon); return {season,t,from:dayOf(t),to:terms(y)[i].n-1,mabi}; }));

  // 社日：春分・秋分にいちばん近い戊の日。前後が同じ5日差なら、午前の分点は前、午後は後
  function shanichi(e){
    const back = mod(kanshiNo(e.n)-4,10);
    return back<5 || (back===5 && mod(e.t+JST,DAY)<DAY/2) ? e.n-back : e.n+10-back;
  }
  // その年の季節の節目（日付順）。{n, name, t?:正確な時刻, kind}
  const yearEvents = memo(y => {
    const T = terms(y), out = T.map(x => ({...x,kind:'sekki'})), add = (n,name,t) => out.push({n,name,t,kind:'zassetsu'});
    const ri = T[2].n;
    add(ri-1,'節分'); add(ri+87,'八十八夜'); add(ri+209,'二百十日'); add(ri+219,'二百二十日');
    const ny = sunAt(y,80), hg = sunAt(y,100); add(dayOf(ny),'入梅',ny); add(dayOf(hg),'半夏生',hg);
    [['春',T[5]],['秋',T[17]]].forEach(([s,e]) => { add(e.n-3,`${s}の彼岸入り`); add(e.n+3,`${s}の彼岸明け`); add(shanichi(e),`${s}の社日`); });
    doyo(y).forEach(d => {
      add(d.from,`${d.season}の土用入り`,d.t); add(d.to,`${d.season}の土用明け`);
      if(d.season==='夏') for(let n=d.from,k=0;n<=d.to;n++) if(kanshiNo(n)%12===1) add(n,`土用の丑の日（${'一二'[k++]}の丑）`);
    });
    return out.sort((a,b) => a.n-b.n);
  });

  // ---- 旧暦 ----
  // 冬至を含む月を11月とし、次の冬至の月まで13か月あれば、中気のない最初の月を閏月にする
  const lunarYear = memo(y => {
    const s0 = terms(y-1)[23].n, s1 = terms(y)[23].n, moons = [];
    let t = (s0-32)*DAY;
    while(true){
      const q = Astronomy.SearchMoonPhase(0,new Date(t),40).date.getTime();
      moons.push(dayOf(q)); if(dayOf(q)>s1) break; t = q+25*DAY;
    }
    const last = s => moons.reduce((a,m,i) => m<=s ? i : a,0), a = last(s0), b = last(s1);
    const chu = [...terms(y-1),...terms(y)].filter((_,i) => i%2).map(x => x.n);
    let leap = b-a===13, m = 10; const out = [];
    for(let i=a;i<b;i++){
      const isLeap = leap && i>a && !chu.some(c => c>=moons[i]&&c<moons[i+1]);
      if(isLeap) leap = false; else m = m%12+1;
      out.push({from:moons[i],to:moons[i+1],m,leap:isLeap});
    }
    return out;
  });
  function lunar(n){
    const y = ymd(n)[0];
    const x = [...lunarYear(y),...lunarYear(y+1)].find(x => n>=x.from&&n<x.to);
    return {m:x.m,d:n-x.from+1,leap:x.leap};
  }

  // ---- 干支・選日 ----
  const kanshiNo = n => mod(n+2440588+49,60); // 0＝甲子
  // 節月の支（立春〜＝寅）と、立春で切り替わる年
  function setsu(n){
    const y = ymd(n)[0], T = terms(y); let i = -1;
    for(let k=0;k<12;k++) if(T[k*2].n<=n) i = k;
    return {branch:mod(i+1,12),year:n>=T[2].n?y:y-1};
  }
  // 節月1（寅月）〜12（丑月）の一粒万倍日の支
  const MANBAI = ['丑午','酉寅','子卯','卯辰','巳午','酉午','子未','卯申','酉午','酉戌','亥子','卯子'];
  const FUJOJU = [3,2,1,4,5,6];

  const day = memo(n => {
    const [y,m,d] = ymd(n), k = kanshiNo(n), shi = SHI[k%12], L = lunar(n), S = setsu(n);
    const sm = mod(S.branch-2,12), yk = mod(S.year-4,60), marks = [];
    if(kanshi(k)===['戊寅','甲午','戊申','甲子'][Math.floor(sm/3)]) marks.push('天赦日');
    if(MANBAI[sm].includes(shi)) marks.push('一粒万倍日');
    if(k===0) marks.push('甲子の日');
    if(k===5) marks.push('己巳の日'); else if(shi==='巳') marks.push('巳の日');
    if(shi==='寅') marks.push('寅の日');
    const shuku = SHUKU[mod(n+2440588+11,28)];
    if(shuku==='鬼') marks.push('鬼宿日');
    const f = FUJOJU[(L.m-1)%6]; if(L.d>=f&&(L.d-f)%8===0) marks.push('不成就日');
    if(shi==='亥寅午'[sm%3]) marks.push('三隣亡');
    const D = doyo(y).find(x => n>=x.from&&n<=x.to);
    return {
      n,y,m,d,yobi:YOBI[mod(n+4,7)],lunar:L,lunarText:`${L.leap?'閏':''}${L.m}月${L.d}日`,
      rokuyo:ROKUYO[(L.m+L.d)%6][0],rokuyoNote:ROKUYO[(L.m+L.d)%6][1],
      kanshi:kanshi(k),monthKanshi:kanshi([...Array(60).keys()].find(i => i%12===S.branch&&i%10===(yk%5*2+2+sm)%10)),yearKanshi:kanshi(yk),
      choku:CHOKU[mod(k-S.branch,12)],shuku,marks,
      doyo:D?{season:D.season,no:n-D.from+1,total:D.to-D.from+1,mabi:D.mabi.includes(shi)}:null,
      events:yearEvents(y).filter(e => e.n===n),
      sekki:[...terms(y-1),...terms(y)].filter(t => t.n<=n).pop(),
      next:[...terms(y),...terms(y+1)].find(t => t.n>n),
    };
  });

  return {day,dayOf,dayNo,ymd,yearEvents,terms,NOTE,GOOD};
})();
