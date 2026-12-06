import { StatusBar } from 'expo-status-bar';
import { useEffect, useReducer, useRef, useState } from 'react';
import {
  KeyboardAvoidingView,
  Platform,
  Pressable,
  StyleSheet,
  Text,
  TextInput,
  TextInputInstance,
  View,
} from 'react-native';
import { judge, romajiLength } from './src/judge';
import { COURSES, Course, Word, pickWords } from './src/words';

// ---------- ゲームの状態 ----------

type Game = {
  course: Course;
  words: Word[];
  index: number;
  /** 入力欄の中身（日本語キーボードなら「かんj」のように未確定の英字が混ざる） */
  value: string;
  /** 日本語入力で変換中（未確定）か */
  composing: boolean;
  /** いま間違った状態か */
  invalid: boolean;
  /** 次へ進んだ直後に遅れて届く「前のお題の入力」を無視するため */
  ignoreValue: string | null;
  /** 最後に正しかった入力（変換してしまったときはここに戻す） */
  lastGood: string;
  /** 漢字などに変換されている途中か */
  converted: boolean;
  /** 入力欄の中身をアプリ側から書き換えるたびに増やす */
  syncSeq: number;
  /** 打ち終えたお題のキー数の合計 */
  correct: number;
  misses: number;
  missKeys: Record<string, number>;
  startedAt: number | null;
  finishedAt: number | null;
};

type Action =
  | { type: 'input'; value: string; now: number }
  | { type: 'composing'; composing: boolean; value: string; now: number };

function newGame(course: Course): Game {
  return {
    course,
    words: pickWords(course),
    index: 0,
    value: '',
    composing: false,
    invalid: false,
    ignoreValue: null,
    lastGood: '',
    converted: false,
    syncSeq: 0,
    correct: 0,
    misses: 0,
    missKeys: {},
    startedAt: null,
    finishedAt: null,
  };
}

// ひらがな・カタカナ・英字・記号以外（＝漢字など）が入っていたら「変換された」とみなす
const CONVERTED = /[^\u3041-\u309f\u30a0-\u30ffa-zA-Zａ-ｚＡ-Ｚ'\-ー、。？！\s]/;

function reducer(state: Game, action: Action): Game {
  if (state.finishedAt) return state;
  const composing = action.type === 'composing' ? action.composing : state.composing;
  const value = action.value;
  if (state.ignoreValue !== null && value === state.ignoreValue) {
    return { ...state, composing };
  }

  const word = state.words[state.index];
  const before = judge(word, state.lastGood);
  const after = judge(word, value);
  const startedAt = state.startedAt ?? (value ? action.now : null);

  // 漢字などに変換された（打ち間違いではないのでミスにしない）
  if (!after.complete && CONVERTED.test(value)) {
    if (composing) {
      return { ...state, value, composing, converted: true, invalid: false, ignoreValue: null, startedAt };
    }
    // 変換したまま確定してしまった → 変換前のひらがなに戻して続きから打てるようにする
    return {
      ...state,
      value: state.lastGood,
      composing,
      converted: false,
      invalid: false,
      ignoreValue: null,
      syncSeq: state.syncSeq + 1,
      startedAt,
    };
  }

  const next: Game = {
    ...state,
    value,
    composing,
    converted: false,
    ignoreValue: null,
    invalid: !after.valid,
    lastGood: after.valid ? value : state.lastGood,
    startedAt,
  };

  // 正しい状態から間違った状態になった瞬間を1ミスとして数える
  if (!after.valid && !state.invalid) {
    const expected = before.rest[0] ?? '?';
    next.misses += 1;
    next.missKeys = { ...state.missKeys, [expected]: (state.missKeys[expected] ?? 0) + 1 };
  }

  // 打ち終わっていて、変換中でなければ次のお題へ
  if (after.complete && !composing) {
    const isLast = state.index + 1 >= state.words.length;
    return {
      ...next,
      correct: state.correct + romajiLength(word),
      index: isLast ? state.index : state.index + 1,
      value: '',
      invalid: false,
      ignoreValue: value,
      lastGood: '',
      syncSeq: state.syncSeq + 1,
      finishedAt: isLast ? action.now : null,
    };
  }
  return next;
}

// ---------- 画面 ----------

type DomInput = {
  value: string;
  addEventListener: (type: string, fn: () => void) => void;
  removeEventListener: (type: string, fn: () => void) => void;
};

type Screen = { name: 'menu' } | { name: 'play'; course: Course };

// iPhone の Safari ではキーボードが画面に重なるだけで、画面の高さは変わらない。
// キーボードを除いた見えている高さ（visualViewport）に合わせて画面を縮める。
type VisualViewportLike = {
  height: number;
  pageTop: number;
  addEventListener: (type: string, fn: () => void) => void;
  removeEventListener: (type: string, fn: () => void) => void;
};

type VisibleArea = { height: number; top: number };

/**
 * 実際に見えている範囲（キーボードを除いた部分）の高さと位置。
 * 入力欄をタップすると Safari がページを上にずらすことがあるので、そのずれ（pageTop）も追いかける。
 */
function useVisibleArea(): VisibleArea | null {
  const [area, setArea] = useState<VisibleArea | null>(null);
  useEffect(() => {
    if (Platform.OS !== 'web') return;
    const g = globalThis as unknown as {
      visualViewport?: VisualViewportLike;
      addEventListener: (type: string, fn: () => void) => void;
      removeEventListener: (type: string, fn: () => void) => void;
    };
    const vv = g.visualViewport;
    if (!vv) return;
    const update = () => setArea({ height: vv.height, top: vv.pageTop });
    update();
    vv.addEventListener('resize', update);
    vv.addEventListener('scroll', update);
    g.addEventListener('scroll', update);
    return () => {
      vv.removeEventListener('resize', update);
      vv.removeEventListener('scroll', update);
      g.removeEventListener('scroll', update);
    };
  }, []);
  return area;
}

export const APP_VERSION = 'v8';

export default function App() {
  const [screen, setScreen] = useState<Screen>({ name: 'menu' });
  const area = useVisibleArea();
  const [playKey, setPlayKey] = useState(0);

  return (
    <View
      style={[
        styles.root,
        area !== null && { maxHeight: area.height, transform: [{ translateY: area.top }] },
      ]}
    >
      <StatusBar style="light" />
      {screen.name === 'menu' ? (
        <MenuScreen
          onSelect={(course) => {
            setPlayKey((k) => k + 1);
            setScreen({ name: 'play', course });
          }}
        />
      ) : (
        <PlayScreen
          key={playKey}
          course={screen.course}
          onRetry={() => setPlayKey((k) => k + 1)}
          onMenu={() => setScreen({ name: 'menu' })}
        />
      )}
    </View>
  );
}

function MenuScreen({ onSelect }: { onSelect: (c: Course) => void }) {
  return (
    <View style={styles.menu}>
      <Text style={styles.title}>ローマ字タイピング</Text>
      <Text style={styles.subtitle}>スマホのローマ字入力を練習しよう</Text>
      {COURSES.map((c) => (
        <Pressable
          key={c.id}
          style={({ pressed }) => [styles.courseButton, pressed && styles.pressed]}
          onPress={() => onSelect(c)}
        >
          <Text style={styles.courseLabel}>{c.label}</Text>
          <Text style={styles.courseDesc}>{c.description}</Text>
        </Pressable>
      ))}
      <Text style={styles.note}>
        日本語キーボードのローマ字入力で打ちます。{'\n'}
        打ち終わったら「確定」で次へ進みます。{'\n'}
        「し = shi / si」「ん = nn」など、どの打ち方でもOKです。{'\n'}
        {'\n'}
        ヒント：iPhoneの「設定」→「一般」→「キーボード」で{'\n'}
        「ライブ変換」をオフにすると、勝手に漢字にならず練習しやすくなります。
      </Text>
      <Text style={styles.version}>{APP_VERSION}</Text>
    </View>
  );
}

function PlayScreen({
  course,
  onRetry,
  onMenu,
}: {
  course: Course;
  onRetry: () => void;
  onMenu: () => void;
}) {
  const [game, dispatch] = useReducer(reducer, course, newGame);
  const inputRef = useRef<TextInputInstance>(null);
  const [flash, setFlash] = useState(false);
  const [now, setNow] = useState(Date.now());
  const [focused, setFocused] = useState(false);
  const isWeb = Platform.OS === 'web';

  const send = (type: 'input' | 'end' | 'start', value: string) => {
    const t = Date.now();
    if (type === 'input') dispatch({ type: 'input', value, now: t });
    else dispatch({ type: 'composing', composing: type === 'start', value, now: t });
  };

  // ミスしたら一瞬赤くする
  useEffect(() => {
    if (game.misses === 0) return;
    setFlash(true);
    const t = setTimeout(() => setFlash(false), 150);
    return () => clearTimeout(t);
  }, [game.misses]);

  // 経過時間の表示を更新
  useEffect(() => {
    if (!game.startedAt || game.finishedAt) return;
    const t = setInterval(() => setNow(Date.now()), 100);
    return () => clearInterval(t);
  }, [game.startedAt, game.finishedAt]);

  // Web では日本語入力の「変換中」「確定」を拾う
  useEffect(() => {
    if (!isWeb) return;
    const el = inputRef.current as unknown as DomInput | null;
    if (!el?.addEventListener) return;
    const onStart = () => send('start', el.value);
    const onEnd = () => send('end', el.value);
    el.addEventListener('compositionstart', onStart);
    el.addEventListener('compositionend', onEnd);
    return () => {
      el.removeEventListener('compositionstart', onStart);
      el.removeEventListener('compositionend', onEnd);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // 次のお題に進んだとき・変換前に戻したときに、入力欄の中身を合わせる
  useEffect(() => {
    const el = inputRef.current as unknown as DomInput | null;
    if (isWeb && el) el.value = game.value;
    else if (game.value === '') inputRef.current?.clear();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [game.syncSeq]);

  if (game.finishedAt) {
    return <ResultScreen game={game} onRetry={onRetry} onMenu={onMenu} />;
  }

  const word = game.words[game.index];
  // 変換中は、変換する前の（最後に正しかった）入力で進み具合を表示する
  const j = judge(word, game.converted ? game.lastGood : game.value);
  const elapsed = game.startedAt ? Math.max(0, now - game.startedAt) / 1000 : 0;

  let nextKey = '';
  if (!j.valid) nextKey = '⌫';
  else if (j.complete) nextKey = game.composing ? '確定' : '';
  else nextKey = j.rest[0]?.toUpperCase() ?? '';

  return (
    <KeyboardAvoidingView
      style={styles.play}
      behavior={Platform.OS === 'ios' ? 'padding' : undefined}
    >
      <View style={styles.header}>
        <Pressable onPress={onMenu} hitSlop={12}>
          <Text style={styles.headerButton}>← やめる</Text>
        </Pressable>
        <Text style={styles.headerText}>
          {game.index + 1} / {game.words.length}
        </Text>
        <Text style={styles.headerText}>{elapsed.toFixed(1)}秒</Text>
      </View>

      <Pressable
        style={[styles.card, flash && styles.cardMiss]}
        onPress={() => inputRef.current?.focus()}
      >
        <Text style={styles.wordText} adjustsFontSizeToFit numberOfLines={2}>
          {word.text}
        </Text>
        <Text style={styles.kanaText}>
          <Text style={styles.done}>{word.kana.slice(0, j.kanaDone)}</Text>
          {word.kana.slice(j.kanaDone)}
        </Text>
        {j.valid && !j.complete && (
          <Text style={styles.romajiText}>
            <Text style={styles.typed}>{j.pending}</Text>
            <Text style={styles.nextChar}>{j.rest[0]}</Text>
            <Text>{j.rest.slice(1)}</Text>
          </Text>
        )}
      </Pressable>

      <View style={styles.nextKeyBox}>
        <Text style={styles.nextKeyLabel}>次のキー</Text>
        <Text style={[styles.nextKey, nextKey.length > 1 && styles.nextKeyWord]}>
          {nextKey || ' '}
        </Text>
      </View>

      {/* 余白を広げて、入力欄をキーボードのすぐ上に押し下げる */}
      <View style={styles.spacer} />

      {game.converted && (
        <Text style={styles.warning}>
          変換されています。そのまま確定すると、変換前のひらがなに戻ります
        </Text>
      )}
      {game.invalid && (
        <Text style={styles.warning}>まちがえた所まで消して、打ち直してください</Text>
      )}

      <TextInput
        ref={inputRef}
        style={[
          styles.inputBox,
          focused && styles.inputBoxFocused,
          game.invalid && styles.inputInvalid,
          game.converted && styles.inputConverted,
        ]}
        placeholder={
          focused ? '' : game.startedAt ? 'タップして再開' : 'ここをタップしてスタート'
        }
        placeholderTextColor={C.accent}
        autoFocus={!isWeb}
        onFocus={() => setFocused(true)}
        onBlur={() => setFocused(false)}
        autoCapitalize="none"
        autoCorrect={false}
        autoComplete="off"
        spellCheck={false}
        // アプリ版は変換中の状態が取れないので英字キーボードにする
        keyboardType={isWeb ? 'default' : Platform.OS === 'android' ? 'visible-password' : 'ascii-capable'}
        submitBehavior="submit"
        onChangeText={(text) => send('input', text)}
      />
    </KeyboardAvoidingView>
  );
}

function ResultScreen({
  game,
  onRetry,
  onMenu,
}: {
  game: Game;
  onRetry: () => void;
  onMenu: () => void;
}) {
  const seconds = ((game.finishedAt ?? 0) - (game.startedAt ?? 0)) / 1000;
  const total = game.correct + game.misses;
  const accuracy = total ? (game.correct / total) * 100 : 0;
  const speed = seconds > 0 ? game.correct / seconds : 0;
  const rank =
    speed >= 4 && accuracy >= 95 ? 'S'
    : speed >= 3 && accuracy >= 90 ? 'A'
    : speed >= 2 ? 'B'
    : speed >= 1 ? 'C'
    : 'D';
  const weakKeys = Object.entries(game.missKeys)
    .sort((a, b) => b[1] - a[1])
    .slice(0, 5);

  return (
    <View style={styles.menu}>
      <Text style={styles.title}>結果（{game.course.label}）</Text>
      <Text style={styles.rank}>{rank}</Text>
      <View style={styles.stats}>
        <Stat label="タイム" value={`${seconds.toFixed(1)} 秒`} />
        <Stat label="速さ" value={`${speed.toFixed(2)} 打/秒`} />
        <Stat label="正確さ" value={`${accuracy.toFixed(1)} %`} />
        <Stat label="正しく打った数" value={`${game.correct}`} />
        <Stat label="ミス" value={`${game.misses}`} />
      </View>
      {weakKeys.length > 0 && (
        <Text style={styles.weak}>
          苦手なキー：
          {weakKeys.map(([k, n]) => `${k.toUpperCase()}(${n})`).join('  ')}
        </Text>
      )}
      <Pressable
        style={({ pressed }) => [styles.courseButton, pressed && styles.pressed]}
        onPress={onRetry}
      >
        <Text style={styles.courseLabel}>もう一度</Text>
      </Pressable>
      <Pressable
        style={({ pressed }) => [styles.secondaryButton, pressed && styles.pressed]}
        onPress={onMenu}
      >
        <Text style={styles.secondaryLabel}>コースを選ぶ</Text>
      </Pressable>
    </View>
  );
}

function Stat({ label, value }: { label: string; value: string }) {
  return (
    <View style={styles.statRow}>
      <Text style={styles.statLabel}>{label}</Text>
      <Text style={styles.statValue}>{value}</Text>
    </View>
  );
}

// ---------- スタイル ----------

const C = {
  bg: '#14161c',
  card: '#1f232d',
  text: '#f2f3f5',
  sub: '#9aa1ad',
  dim: '#5b6270',
  accent: '#4f9dff',
  good: '#4cd48a',
  miss: '#5a2430',
  warn: '#ffb547',
};

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: C.bg },
  menu: {
    flex: 1,
    paddingTop: 80,
    paddingHorizontal: 24,
    gap: 14,
  },
  title: { color: C.text, fontSize: 28, fontWeight: '700', textAlign: 'center' },
  subtitle: { color: C.sub, fontSize: 15, textAlign: 'center', marginBottom: 16 },
  courseButton: {
    backgroundColor: C.accent,
    borderRadius: 14,
    paddingVertical: 16,
    alignItems: 'center',
  },
  pressed: { opacity: 0.7 },
  courseLabel: { color: '#fff', fontSize: 20, fontWeight: '700' },
  courseDesc: { color: '#e3eeff', fontSize: 13, marginTop: 2 },
  secondaryButton: {
    borderColor: C.dim,
    borderWidth: 1,
    borderRadius: 14,
    paddingVertical: 14,
    alignItems: 'center',
  },
  secondaryLabel: { color: C.text, fontSize: 16 },
  version: { color: C.dim, fontSize: 12, textAlign: 'center', marginTop: 8 },
  note: { color: C.sub, fontSize: 13, lineHeight: 20, marginTop: 16, textAlign: 'center' },

  play: { flex: 1, paddingTop: 56, paddingBottom: 10, paddingHorizontal: 16 },
  spacer: { flex: 1 },
  header: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 12,
  },
  headerButton: { color: C.accent, fontSize: 15 },
  headerText: { color: C.sub, fontSize: 15, fontVariant: ['tabular-nums'] },
  card: {
    backgroundColor: C.card,
    borderRadius: 16,
    paddingVertical: 20,
    paddingHorizontal: 16,
    alignItems: 'center',
    gap: 8,
  },
  cardMiss: { backgroundColor: C.miss },
  wordText: { color: C.text, fontSize: 30, fontWeight: '700', textAlign: 'center' },
  kanaText: { color: C.text, fontSize: 18, textAlign: 'center' },
  done: { color: C.dim },
  romajiText: {
    color: C.text,
    fontSize: 22,
    letterSpacing: 1,
    textAlign: 'center',
    fontFamily: Platform.select({ ios: 'Menlo', android: 'monospace', default: 'monospace' }),
  },
  typed: { color: C.good },
  nextChar: { color: C.bg, backgroundColor: C.accent },
  nextKeyBox: { alignItems: 'center', marginTop: 12 },
  nextKeyLabel: { color: C.sub, fontSize: 12 },
  nextKey: { color: C.accent, fontSize: 40, fontWeight: '800' },
  nextKeyWord: { fontSize: 32 },
  warning: { color: C.warn, textAlign: 'center', fontSize: 14, marginTop: 4 },
  // fontSize 16 未満だと iPhone の Safari がフォーカス時にズームしてしまう
  inputBox: {
    backgroundColor: C.card,
    color: C.good,
    fontSize: 22,
    height: 54,
    borderRadius: 12,
    borderWidth: 2,
    borderColor: C.dim,
    paddingHorizontal: 14,
    marginTop: 8,
  },
  inputBoxFocused: { borderColor: C.accent },
  inputInvalid: { color: '#ff6b81', borderColor: '#ff6b81' },
  inputConverted: { color: C.warn, borderColor: C.warn },

  rank: { color: C.accent, fontSize: 72, fontWeight: '800', textAlign: 'center' },
  stats: { backgroundColor: C.card, borderRadius: 14, padding: 16, gap: 8 },
  statRow: { flexDirection: 'row', justifyContent: 'space-between' },
  statLabel: { color: C.sub, fontSize: 15 },
  statValue: { color: C.text, fontSize: 15, fontWeight: '600' },
  weak: { color: C.warn, fontSize: 14, textAlign: 'center' },
});
