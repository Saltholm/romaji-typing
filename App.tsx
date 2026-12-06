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
import { getMatcher } from './src/romaji';
import { COURSES, Course, Word, pickWords } from './src/words';

// ---------- ゲームの状態 ----------

type Game = {
  course: Course;
  words: Word[];
  index: number;
  typed: string;
  correct: number;
  misses: number;
  missKeys: Record<string, number>;
  startedAt: number | null;
  finishedAt: number | null;
  wrongKeyboard: boolean;
};

type Action = { type: 'key'; ch: string; now: number };

function newGame(course: Course): Game {
  return {
    course,
    words: pickWords(course),
    index: 0,
    typed: '',
    correct: 0,
    misses: 0,
    missKeys: {},
    startedAt: null,
    finishedAt: null,
    wrongKeyboard: false,
  };
}

function reducer(state: Game, action: Action): Game {
  if (state.finishedAt) return state;
  const ch = action.ch.toLowerCase();
  if (ch === ' ' || ch === '\n') return state;
  if (!/^[\x21-\x7e]$/.test(ch)) {
    // かな入力モードのキーボードで打たれた
    return { ...state, wrongKeyboard: true };
  }
  const word = state.words[state.index];
  const matcher = getMatcher(word.kana);
  const startedAt = state.startedAt ?? action.now;
  const next = matcher(state.typed + ch);

  if (!next) {
    const expected = matcher(state.typed)?.rest[0] ?? '?';
    return {
      ...state,
      startedAt,
      misses: state.misses + 1,
      missKeys: { ...state.missKeys, [expected]: (state.missKeys[expected] ?? 0) + 1 },
      wrongKeyboard: false,
    };
  }

  const base = { ...state, startedAt, correct: state.correct + 1, wrongKeyboard: false };
  if (next.rest === '') {
    const isLast = state.index + 1 >= state.words.length;
    return {
      ...base,
      index: isLast ? state.index : state.index + 1,
      typed: '',
      finishedAt: isLast ? action.now : null,
    };
  }
  return { ...base, typed: state.typed + ch };
}

// ---------- 画面 ----------

type Screen = { name: 'menu' } | { name: 'play'; course: Course };

export default function App() {
  const [screen, setScreen] = useState<Screen>({ name: 'menu' });
  const [playKey, setPlayKey] = useState(0);

  return (
    <View style={styles.root}>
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
        英字（QWERTY）キーボードで入力します。{'\n'}
        「し = shi / si」「ん = nn」など、どの打ち方でもOKです。
      </Text>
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

  if (game.finishedAt) {
    return <ResultScreen game={game} onRetry={onRetry} onMenu={onMenu} />;
  }

  const word = game.words[game.index];
  const progress = getMatcher(word.kana)(game.typed)!;
  const nextKey = progress.rest[0] ?? '';
  const elapsed = game.startedAt ? Math.max(0, now - game.startedAt) / 1000 : 0;

  const handleChange = (text: string) => {
    if (!text) return;
    inputRef.current?.clear();
    const t = Date.now();
    for (const ch of text) dispatch({ type: 'key', ch, now: t });
  };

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
          <Text style={styles.done}>{word.kana.slice(0, progress.kanaDone)}</Text>
          {word.kana.slice(progress.kanaDone)}
        </Text>
        <Text style={styles.romajiText}>
          <Text style={styles.typed}>{game.typed}</Text>
          <Text style={styles.nextChar}>{nextKey}</Text>
          <Text>{progress.rest.slice(1)}</Text>
        </Text>
      </Pressable>

      <View style={styles.nextKeyBox}>
        <Text style={styles.nextKeyLabel}>次のキー</Text>
        <Text style={styles.nextKey}>{nextKey.toUpperCase()}</Text>
      </View>

      {!focused && (
        <Pressable style={styles.tapToStart} onPress={() => inputRef.current?.focus()}>
          <Text style={styles.tapToStartText}>
            {game.startedAt ? 'タップして再開' : 'タップしてスタート'}
          </Text>
        </Pressable>
      )}

      {game.wrongKeyboard && (
        <Text style={styles.warning}>
          キーボードを英字（ABC）に切り替えてください
        </Text>
      )}

      <TextInput
        ref={inputRef}
        style={styles.hiddenInput}
        autoFocus={!isWeb}
        onFocus={() => setFocused(true)}
        onBlur={() => setFocused(false)}
        // Web（iPhoneのSafari）ではパスワード欄にすると英字キーボードに固定される
        secureTextEntry={isWeb}
        autoCapitalize="none"
        autoCorrect={false}
        autoComplete="off"
        spellCheck={false}
        keyboardType={Platform.OS === 'android' ? 'visible-password' : 'ascii-capable'}
        submitBehavior="submit"
        onChangeText={handleChange}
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
  note: { color: C.sub, fontSize: 13, lineHeight: 20, marginTop: 16, textAlign: 'center' },

  play: { flex: 1, paddingTop: 56, paddingHorizontal: 16 },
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
  warning: { color: C.warn, textAlign: 'center', fontSize: 14, marginTop: 4 },
  // fontSize 16 未満だと iPhone の Safari がフォーカス時にズームしてしまう
  hiddenInput: {
    position: 'absolute',
    width: 1,
    height: 1,
    opacity: 0,
    top: 0,
    left: 0,
    fontSize: 16,
  },
  tapToStart: {
    marginTop: 16,
    borderRadius: 14,
    borderWidth: 2,
    borderColor: C.accent,
    paddingVertical: 18,
    alignItems: 'center',
  },
  tapToStartText: { color: C.accent, fontSize: 18, fontWeight: '700' },

  rank: { color: C.accent, fontSize: 72, fontWeight: '800', textAlign: 'center' },
  stats: { backgroundColor: C.card, borderRadius: 14, padding: 16, gap: 8 },
  statRow: { flexDirection: 'row', justifyContent: 'space-between' },
  statLabel: { color: C.sub, fontSize: 15 },
  statValue: { color: C.text, fontSize: 15, fontWeight: '600' },
  weak: { color: C.warn, fontSize: 14, textAlign: 'center' },
});
