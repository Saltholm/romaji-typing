export type Word = { text: string; kana: string };

export type Course = {
  id: string;
  label: string;
  description: string;
  words: Word[];
};

const easy: Word[] = [
  { text: '犬', kana: 'いぬ' },
  { text: '猫', kana: 'ねこ' },
  { text: '空', kana: 'そら' },
  { text: '海', kana: 'うみ' },
  { text: '山', kana: 'やま' },
  { text: '花', kana: 'はな' },
  { text: '魚', kana: 'さかな' },
  { text: '机', kana: 'つくえ' },
  { text: '時計', kana: 'とけい' },
  { text: '電話', kana: 'でんわ' },
  { text: '寿司', kana: 'すし' },
  { text: '桜', kana: 'さくら' },
  { text: '星', kana: 'ほし' },
  { text: '本', kana: 'ほん' },
  { text: '夏', kana: 'なつ' },
  { text: '富士山', kana: 'ふじさん' },
  { text: '友達', kana: 'ともだち' },
  { text: '野菜', kana: 'やさい' },
  { text: '果物', kana: 'くだもの' },
  { text: '手紙', kana: 'てがみ' },
];

const normal: Word[] = [
  { text: '学校', kana: 'がっこう' },
  { text: '東京', kana: 'とうきょう' },
  { text: '新幹線', kana: 'しんかんせん' },
  { text: '自転車', kana: 'じてんしゃ' },
  { text: '図書館', kana: 'としょかん' },
  { text: '切手', kana: 'きって' },
  { text: '写真', kana: 'しゃしん' },
  { text: '病院', kana: 'びょういん' },
  { text: '料理', kana: 'りょうり' },
  { text: '牛乳', kana: 'ぎゅうにゅう' },
  { text: '旅行', kana: 'りょこう' },
  { text: '練習', kana: 'れんしゅう' },
  { text: '雑誌', kana: 'ざっし' },
  { text: '勉強', kana: 'べんきょう' },
  { text: '天気予報', kana: 'てんきよほう' },
  { text: 'コンピューター', kana: 'こんぴゅーたー' },
  { text: 'スマートフォン', kana: 'すまーとふぉん' },
  { text: '冷蔵庫', kana: 'れいぞうこ' },
  { text: '誕生日', kana: 'たんじょうび' },
  { text: '音楽', kana: 'おんがく' },
];

const hard: Word[] = [
  { text: 'ちょっと待ってください', kana: 'ちょっとまってください' },
  { text: '今日はいい天気ですね', kana: 'きょうはいいてんきですね' },
  { text: 'お腹がすきました', kana: 'おなかがすきました' },
  { text: '明日は雨が降るでしょう', kana: 'あしたはあめがふるでしょう' },
  { text: '新しい自転車を買いました', kana: 'あたらしいじてんしゃをかいました' },
  { text: '駅まで歩いて行きます', kana: 'えきまであるいていきます' },
  { text: '一緒に映画を見ませんか', kana: 'いっしょにえいがをみませんか' },
  { text: '宿題を忘れてしまった', kana: 'しゅくだいをわすれてしまった' },
  { text: '週末は友達と遊びます', kana: 'しゅうまつはともだちとあそびます' },
  { text: 'よろしくお願いします', kana: 'よろしくおねがいします' },
  { text: 'ありがとうございました', kana: 'ありがとうございました' },
  { text: '早起きは三文の徳', kana: 'はやおきはさんもんのとく' },
  { text: '電車が遅れています', kana: 'でんしゃがおくれています' },
  { text: '写真を撮ってもいいですか', kana: 'しゃしんをとってもいいですか' },
];

export const COURSES: Course[] = [
  { id: 'easy', label: 'かんたん', description: '短い単語', words: easy },
  { id: 'normal', label: 'ふつう', description: '「ゃ」「っ」「ん」を含む単語', words: normal },
  { id: 'hard', label: 'むずかしい', description: '短い文章', words: hard },
];

export const QUESTIONS_PER_GAME = 10;

export function pickWords(course: Course, count = QUESTIONS_PER_GAME): Word[] {
  const shuffled = [...course.words];
  for (let i = shuffled.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [shuffled[i], shuffled[j]] = [shuffled[j], shuffled[i]];
  }
  return shuffled.slice(0, count);
}
