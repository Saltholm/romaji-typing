// ひらがな → ローマ字の判定ロジック
// 「し = shi / si / ci」「ん = n / nn」「っ = 子音の重ね打ち / xtu」など、
// 実際のIMEで通る打ち方はすべて正解として扱う。
// 各候補リストの先頭が「おすすめの打ち方」としてガイド表示に使われる。

const SINGLE: Record<string, string[]> = {
  あ: ['a'], い: ['i', 'yi'], う: ['u', 'wu', 'whu'], え: ['e'], お: ['o'],
  か: ['ka', 'ca'], き: ['ki'], く: ['ku', 'cu', 'qu'], け: ['ke'], こ: ['ko', 'co'],
  さ: ['sa'], し: ['shi', 'si', 'ci'], す: ['su'], せ: ['se', 'ce'], そ: ['so'],
  た: ['ta'], ち: ['chi', 'ti'], つ: ['tsu', 'tu'], て: ['te'], と: ['to'],
  な: ['na'], に: ['ni'], ぬ: ['nu'], ね: ['ne'], の: ['no'],
  は: ['ha'], ひ: ['hi'], ふ: ['fu', 'hu'], へ: ['he'], ほ: ['ho'],
  ま: ['ma'], み: ['mi'], む: ['mu'], め: ['me'], も: ['mo'],
  や: ['ya'], ゆ: ['yu'], よ: ['yo'],
  ら: ['ra'], り: ['ri'], る: ['ru'], れ: ['re'], ろ: ['ro'],
  わ: ['wa'], を: ['wo'], ん: ['nn', 'xn', "n'"],
  が: ['ga'], ぎ: ['gi'], ぐ: ['gu'], げ: ['ge'], ご: ['go'],
  ざ: ['za'], じ: ['ji', 'zi'], ず: ['zu'], ぜ: ['ze'], ぞ: ['zo'],
  だ: ['da'], ぢ: ['di'], づ: ['du'], で: ['de'], ど: ['do'],
  ば: ['ba'], び: ['bi'], ぶ: ['bu'], べ: ['be'], ぼ: ['bo'],
  ぱ: ['pa'], ぴ: ['pi'], ぷ: ['pu'], ぺ: ['pe'], ぽ: ['po'],
  ゔ: ['vu'],
  ぁ: ['xa', 'la'], ぃ: ['xi', 'li'], ぅ: ['xu', 'lu'], ぇ: ['xe', 'le'], ぉ: ['xo', 'lo'],
  ゃ: ['xya', 'lya'], ゅ: ['xyu', 'lyu'], ょ: ['xyo', 'lyo'], ゎ: ['xwa', 'lwa'],
  っ: ['xtu', 'ltu', 'xtsu', 'ltsu'],
  ー: ['-'], '、': [','], '。': ['.'], '？': ['?'], '！': ['!'],
};

// 2文字で1音になるもの（きゃ、しゃ、ふぁ など）
const COMBO: Record<string, string[]> = {};
const SMALL_Y: Record<string, string> = { ゃ: 'a', ぃ: 'i', ゅ: 'u', ぇ: 'e', ょ: 'o' };
const YOUON_BASE: Record<string, string[]> = {
  き: ['ky'], ぎ: ['gy'], に: ['ny'], ひ: ['hy'], び: ['by'], ぴ: ['py'],
  み: ['my'], り: ['ry'], ぢ: ['dy'],
  し: ['sh', 'sy'], ち: ['ch', 'ty', 'cy'], じ: ['j', 'jy', 'zy'],
};
for (const [base, heads] of Object.entries(YOUON_BASE)) {
  for (const [small, vowel] of Object.entries(SMALL_Y)) {
    // "shi" "chi" "ji" は し/ち/じ 単体と区別がつかないので除外
    const list = heads.filter((h) => !(vowel === 'i' && ['sh', 'ch', 'j'].includes(h)));
    if (list.length) COMBO[base + small] = list.map((h) => h + vowel);
  }
}
Object.assign(COMBO, {
  ふぁ: ['fa'], ふぃ: ['fi'], ふぇ: ['fe'], ふぉ: ['fo'], ふゅ: ['fyu'],
  てぃ: ['thi'], でぃ: ['dhi'], てゅ: ['thu'], でゅ: ['dhu'],
  とぅ: ['twu'], どぅ: ['dwu'],
  うぃ: ['wi'], うぇ: ['we'], うぉ: ['who'],
  ゔぁ: ['va'], ゔぃ: ['vi'], ゔぇ: ['ve'], ゔぉ: ['vo'],
  つぁ: ['tsa'], くぁ: ['qa', 'kwa'],
});

type Option = { r: string; len: number };

/** 各位置から始まる「ローマ字の候補と、それが消費するかなの文字数」を作る */
function buildOptions(kana: string): Option[][] {
  const n = kana.length;
  const opts: Option[][] = new Array(n);
  // 後ろから作る（っ・ん は次の文字の候補を使うため）
  for (let i = n - 1; i >= 0; i--) {
    const list: Option[] = [];
    const ch = kana[i];
    const two = kana.slice(i, i + 2);
    if (two.length === 2 && COMBO[two]) {
      for (const r of COMBO[two]) list.push({ r, len: 2 });
    }
    if (ch === 'っ' && i + 1 < n) {
      // 次の子音を重ねる: っか → kka
      for (const o of opts[i + 1]) {
        if (/^[bcdfghjkmpqrstvwyz]/.test(o.r)) list.push({ r: o.r[0] + o.r, len: 1 + o.len });
      }
    }
    if (ch === 'ん' && i + 1 < n) {
      // 次が母音・や行・な行でなければ n 1回でよい: かんじ → kanji
      for (const o of opts[i + 1]) {
        if (!/^[aiueony']/.test(o.r)) list.push({ r: 'n' + o.r, len: 1 + o.len });
      }
    }
    if (SINGLE[ch]) {
      for (const r of SINGLE[ch]) list.push({ r, len: 1 });
    }
    if (list.length === 0) list.push({ r: ch.toLowerCase(), len: 1 }); // 英数字など
    opts[i] = list;
  }
  return opts;
}

export type MatchResult = {
  /** これから打つべきローマ字（おすすめの打ち方） */
  rest: string;
  /** 打ち終わったかなの文字数 */
  kanaDone: number;
};

export type Matcher = (typed: string) => MatchResult | null;

/** かなを受け取り、「入力済みローマ字が正しいか」を判定する関数を返す */
export function createMatcher(kana: string): Matcher {
  const opts = buildOptions(kana);
  const n = kana.length;
  const defaults: string[] = new Array(n + 1);
  defaults[n] = '';
  for (let i = n - 1; i >= 0; i--) {
    const o = opts[i][0];
    defaults[i] = o.r + defaults[i + o.len];
  }

  const dfs = (typed: string, k: number, p: number): MatchResult | null => {
    if (p === typed.length) return { rest: defaults[k], kanaDone: k };
    if (k === n) return null;
    const remain = typed.slice(p);
    for (const o of opts[k]) {
      if (remain.length >= o.r.length) {
        if (remain.startsWith(o.r)) {
          const res = dfs(typed, k + o.len, p + o.r.length);
          if (res) return res;
        }
      } else if (o.r.startsWith(remain)) {
        return { rest: o.r.slice(remain.length) + defaults[k + o.len], kanaDone: k };
      }
    }
    return null;
  };

  return (typed: string) => dfs(typed, 0, 0);
}

const cache = new Map<string, Matcher>();
export function getMatcher(kana: string): Matcher {
  let m = cache.get(kana);
  if (!m) {
    m = createMatcher(kana);
    cache.set(kana, m);
  }
  return m;
}
