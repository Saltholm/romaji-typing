// 入力欄の中身（日本語キーボードなら「かんj」のように、かなと入力途中の英字が混ざる）を
// お題と照らし合わせて判定する。英字キーボードで「kanj」と打った場合も同じように扱える。
import { getMatcher } from './romaji';
import type { Word } from './words';

export type Judge = {
  /** ここまでの入力が正しいか */
  valid: boolean;
  /** 打ち終わった（あとは確定するだけ、または英字で打ち切った） */
  complete: boolean;
  /** 正しく打てているかなの文字数 */
  kanaDone: number;
  /** 入力途中の英字（日本語キーボードで、まだかなになっていない部分） */
  pending: string;
  /** これから打つべきローマ字（おすすめの打ち方） */
  rest: string;
};

/** 全角英数を半角に、カタカナをひらがなにそろえる */
export function normalizeInput(raw: string): string {
  return raw
    .replace(/[Ａ-Ｚａ-ｚ０-９]/g, (c) => String.fromCharCode(c.charCodeAt(0) - 0xfee0))
    .replace(/[ァ-ヶ]/g, (c) => String.fromCharCode(c.charCodeAt(0) - 0x60))
    .replace(/\s/g, '')
    .toLowerCase();
}

function commonPrefixLength(a: string, b: string): number {
  let i = 0;
  while (i < a.length && i < b.length && a[i] === b[i]) i++;
  return i;
}

export function judge(word: Word, raw: string): Judge {
  const value = normalizeInput(raw);
  const full = getMatcher(word.kana)('')!.rest;

  // ひらがなのまま確定、または漢字に変換して確定した
  if (value === word.kana || raw === word.text) {
    return { valid: true, complete: true, kanaDone: word.kana.length, pending: '', rest: '' };
  }

  // 末尾の英字（まだかなになっていない部分）と、その前のかなに分ける
  const m = value.match(/^(.*?)([a-z'-]*)$/)!;
  const kanaPart = m[1];
  const pending = m[2];

  if (!word.kana.startsWith(kanaPart)) {
    return {
      valid: false,
      complete: false,
      kanaDone: commonPrefixLength(word.kana, kanaPart),
      pending,
      rest: '',
    };
  }

  const remaining = word.kana.slice(kanaPart.length);
  const r = getMatcher(remaining)(pending);
  if (!r) {
    return { valid: false, complete: false, kanaDone: kanaPart.length, pending, rest: '' };
  }
  return {
    valid: true,
    complete: r.rest === '',
    kanaDone: kanaPart.length + r.kanaDone,
    pending,
    rest: value === '' ? full : r.rest,
  };
}

/** お題をおすすめの打ち方で打ったときのキー数 */
export function romajiLength(word: Word): number {
  return getMatcher(word.kana)('')!.rest.length;
}
