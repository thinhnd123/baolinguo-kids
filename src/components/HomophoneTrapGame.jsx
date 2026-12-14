import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  ShieldAlert,
  Volume2,
  Eye,
  EyeOff,
  RotateCcw,
  Sparkles,
  Trophy,
  Play,
  SkipForward,
  Clock,
  CheckCircle2,
  XCircle,
  EarOff,
  ScanSearch,
} from 'lucide-react';
import { DEFAULT_GAME_CONFIG } from '../config/gameConfig';
import { INITIAL_VOCAB } from '../data/vocabData';
import { fireCelebration, shuffleArray } from '../utils/gameHelpers';
import { playSfx, speakChinese } from '../utils/soundEffects';

const ROUND_SECONDS = 18;
const OPTION_LABELS = ['A', 'B', 'C', 'D'];

const TONE_CHAR_LOOKUP = new Map([
  ['ā', 1], ['á', 2], ['ǎ', 3], ['à', 4],
  ['ē', 1], ['é', 2], ['ě', 3], ['è', 4],
  ['ī', 1], ['í', 2], ['ǐ', 3], ['ì', 4],
  ['ō', 1], ['ó', 2], ['ǒ', 3], ['ò', 4],
  ['ū', 1], ['ú', 2], ['ǔ', 3], ['ù', 4],
  ['ǖ', 1], ['ǘ', 2], ['ǚ', 3], ['ǜ', 4],
]);

const TONE_MAP = {
  a: ['ā', 'á', 'ǎ', 'à', 'a'],
  e: ['ē', 'é', 'ě', 'è', 'e'],
  i: ['ī', 'í', 'ǐ', 'ì', 'i'],
  o: ['ō', 'ó', 'ǒ', 'ò', 'o'],
  u: ['ū', 'ú', 'ǔ', 'ù', 'u'],
  ü: ['ǖ', 'ǘ', 'ǚ', 'ǜ', 'ü'],
  v: ['ǖ', 'ǘ', 'ǚ', 'ǜ', 'v'],
};

function toReadableText(value) {
  if (value === null || value === undefined || typeof value === 'boolean') {
    return '';
  }
  if (typeof value === 'string' || typeof value === 'number') {
    return String(value).trim();
  }
  if (Array.isArray(value)) {
    return value
      .map((item) => toReadableText(item))
      .filter(Boolean)
      .join('');
  }
  if (typeof value === 'object') {
    const candidateKeys = [
      'hanzi',
      'chinese',
      'text',
      'word',
      'label',
      'value',
      'meaning',
      'vietnamese',
      'translation',
      'pinyin',
      'category',
      'title',
      'name',
    ];
    for (const key of candidateKeys) {
      if (value[key] !== undefined && value[key] !== null && typeof value[key] !== 'object') {
        const extracted = String(value[key]).trim();
        if (extracted) return extracted;
      }
    }
    for (const key of candidateKeys) {
      if (value[key] !== undefined && value[key] !== null && typeof value[key] === 'object') {
        const extracted = toReadableText(value[key]);
        if (extracted) return extracted;
      }
    }
  }
  return '';
}

function stripToneMarks(str) {
  return String(str || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/ü/gi, 'v')
    .toLowerCase()
    .trim();
}

function normalizeSyllableKey(pinyinStr) {
  return stripToneMarks(pinyinStr).replace(/[^a-z0-9]/g, '');
}

function detectFirstTone(pinyinStr) {
  for (const ch of Array.from(String(pinyinStr || ''))) {
    const found = TONE_CHAR_LOOKUP.get(ch);
    if (found) return found;
  }
  return 1;
}

function mutatePinyinTone(pinyinStr, targetTone) {
  const raw = String(pinyinStr || '').trim();
  if (!raw) return raw;
  const parts = raw.split(/\s+/);
  const first = parts[0];
  const plain = stripToneMarks(first);
  const chars = Array.from(plain);

  let idx = -1;
  for (const v of ['a', 'o', 'e']) {
    const found = chars.findIndex((c) => c === v);
    if (found !== -1) {
      idx = found;
      break;
    }
  }
  if (idx === -1) {
    for (let i = chars.length - 1; i >= 0; i -= 1) {
      if (/[iuv]/i.test(chars[i])) {
        idx = i;
        break;
      }
    }
  }
  if (idx === -1) return raw;

  const vowel = chars[idx];
  const list = TONE_MAP[vowel] || [vowel];
  const toneIndex = Math.max(0, Math.min(list.length - 1, targetTone - 1));
  chars[idx] = list[toneIndex];
  parts[0] = chars.join('');
  return parts.join(' ');
}

function buildTrapQuestion({ trapMode, vocabPool, allVocab, usedKeys }) {
  const activePool =
    Array.isArray(vocabPool) && vocabPool.length > 0
      ? vocabPool
      : Array.isArray(allVocab) && allVocab.length > 0
        ? allVocab
        : INITIAL_VOCAB;

  const fullBank =
    Array.isArray(allVocab) && allVocab.length > 0 ? allVocab : INITIAL_VOCAB;

  const uniqueVocab = [];
  const seenHanzi = new Set();

  for (const item of [...activePool, ...fullBank, ...INITIAL_VOCAB]) {
    const hanzi = toReadableText(item?.hanzi);
    const meaning = toReadableText(item?.meaning);
    if (hanzi && meaning && !seenHanzi.has(hanzi)) {
      seenHanzi.add(hanzi);
      const pinyin = toReadableText(item?.pinyin) || hanzi;
      uniqueVocab.push({
        id: toReadableText(item?.id) || hanzi,
        hanzi,
        pinyin,
        meaning,
        category: toReadableText(item?.category) || 'Kho từ vựng',
        sylKey: normalizeSyllableKey(pinyin),
        tone: detectFirstTone(pinyin),
      });
    }
  }

  const sourceList = uniqueVocab.length > 0 ? uniqueVocab : INITIAL_VOCAB.map((v, i) => ({
    id: `init-${i}`,
    hanzi: v.hanzi,
    pinyin: v.pinyin,
    meaning: v.meaning,
    category: v.category || 'Kho từ vựng',
    sylKey: normalizeSyllableKey(v.pinyin),
    tone: detectFirstTone(v.pinyin),
  }));

  const unseen = sourceList.filter((item) => !usedKeys.has(`trap:${item.hanzi}`));
  const pool = unseen.length > 0 ? unseen : sourceList;
  const target = pool[Math.floor(Math.random() * pool.length)];
  usedKeys.add(`trap:${target.hanzi}`);

  if (trapMode === 'odd_one_out') {
    // 3 từ có cùng thanh điệu chủ đạo với target (tạo nhóm bẫy dễ nhầm thanh) + 1 từ khác thanh để phá bẫy
    const sameTonePeers = shuffleArray(
      sourceList.filter((item) => item.hanzi !== target.hanzi && item.tone === target.tone)
    ).slice(0, 2);

    const groupPeers = [target, ...sameTonePeers];
    const usedInRound = new Set(groupPeers.map((g) => g.hanzi));

    // Bổ sung đủ 3 từ cùng thanh nếu kho từ thiếu
    if (groupPeers.length < 3) {
      for (const item of shuffleArray(sourceList)) {
        if (!usedInRound.has(item.hanzi)) {
          usedInRound.add(item.hanzi);
          groupPeers.push(item);
          if (groupPeers.length >= 3) break;
        }
      }
    }

    // Tìm 1 từ khác thanh điệu làm "từ phá bẫy"
    const oddCandidate =
      shuffleArray(
        sourceList.filter((item) => !usedInRound.has(item.hanzi) && item.tone !== target.tone)
      )[0] ||
      shuffleArray(sourceList.filter((item) => !usedInRound.has(item.hanzi)))[0] ||
      target;

    const options = shuffleArray([
      ...groupPeers.map((item, idx) => ({
        key: `peer-${idx}-${item.hanzi}`,
        hanzi: item.hanzi,
        pinyin: item.pinyin,
        meaning: item.meaning,
        isCorrect: false,
        reason: `Cùng thanh ${item.tone} với nhóm bẫy`,
      })),
      {
        key: `odd-${oddCandidate.hanzi}`,
        hanzi: oddCandidate.hanzi,
        pinyin: oddCandidate.pinyin,
        meaning: oddCandidate.meaning,
        isCorrect: true,
        reason: `Từ phá bẫy (thanh ${oddCandidate.tone})`,
      },
    ]);

    return {
      mode: 'odd_one_out',
      promptLabel: `Tìm từ PHÁ BẪY khác thanh với nhóm Thanh ${target.tone}`,
      promptSub: `3 từ kia cùng mang thanh ${target.tone} — hãy chọn từ lệch thanh điệu`,
      target,
      options,
    };
  }

  // Chế độ mặc định: Bẫy đồng âm / bẫy nhầm thanh theo từ mục tiêu
  const sameSyllableMatches = shuffleArray(
    sourceList.filter(
      (item) =>
        item.hanzi !== target.hanzi &&
        target.sylKey &&
        item.sylKey === target.sylKey
    )
  );

  const trapOptions = [];
  const usedOptionKeys = new Set([target.hanzi]);

  // Ưu tiên thêm các từ từ kho có cùng sylKey nhưng khác từ/nghĩa
  for (const sameItem of sameSyllableMatches) {
    if (!usedOptionKeys.has(sameItem.hanzi)) {
      usedOptionKeys.add(sameItem.hanzi);
      trapOptions.push({
        key: `same-${sameItem.hanzi}`,
        hanzi: sameItem.hanzi,
        pinyin: sameItem.pinyin,
        meaning: sameItem.meaning,
        isCorrect: false,
      });
      if (trapOptions.length >= 3) break;
    }
  }

  // Nếu chưa đủ 3 bẫy đồng âm trong kho, sinh bẫy biến thể thanh điệu từ các từ khác trong kho
  if (trapOptions.length < 3) {
    for (const other of shuffleArray(sourceList)) {
      if (usedOptionKeys.has(other.hanzi)) continue;
      const altTone = other.tone === 1 ? 4 : other.tone === 4 ? 2 : 1;
      const decoyPinyin = mutatePinyinTone(other.pinyin, altTone);
      usedOptionKeys.add(other.hanzi);
      trapOptions.push({
        key: `decoy-${other.hanzi}`,
        hanzi: other.hanzi,
        pinyin: decoyPinyin !== other.pinyin ? `${decoyPinyin} (bẫy)` : other.pinyin,
        meaning: other.meaning,
        isCorrect: false,
      });
      if (trapOptions.length >= 3) break;
    }
  }

  const correctOption = {
    key: `target-${target.hanzi}`,
    hanzi: target.hanzi,
    pinyin: target.pinyin,
    meaning: target.meaning,
    isCorrect: true,
  };

  return {
    mode: 'same_syllable',
    promptLabel: `Phá bẫy đồng âm cho nghĩa: "${target.meaning}"`,
    promptSub: `Chú ý thanh điệu & mặt chữ — chọn đúng từ vựng mục tiêu`,
    target,
    options: shuffleArray([correctOption, ...trapOptions]).slice(0, 4),
  };
}

export default function HomophoneTrapGame({
  vocabPool = [],
  allVocab = [],
  questionLimit = DEFAULT_GAME_CONFIG.questionLimits.listen,
  onAddScore,
  onChooseOtherMode,
}) {
  const [trapMode, setTrapMode] = useState('same_syllable'); // 'same_syllable' | 'odd_one_out'
  const [hidePinyin, setHidePinyin] = useState(true);
  const [hideMeaning, setHideMeaning] = useState(false);
  const [hideMeaningOnOptions, setHideMeaningOnOptions] = useState(true);

  const [phase, setPhase] = useState('setup');
  const [roundIndex, setRoundIndex] = useState(0);
  const [question, setQuestion] = useState(null);
  const [score, setScore] = useState(0);
  const [streak, setStreak] = useState(0);
  const [correctCount, setCorrectCount] = useState(0);
  const [timeLeft, setTimeLeft] = useState(ROUND_SECONDS);

  const [selectedIdx, setSelectedIdx] = useState(null);
  const [statusMessage, setStatusMessage] = useState('');
  const [statusTone, setStatusTone] = useState('neutral');

  const usedKeysRef = useRef(new Set());

  const totalRounds = Math.max(
    1,
    Number(questionLimit) || DEFAULT_GAME_CONFIG.questionLimits.listen || 8
  );

  const loadRound = useCallback(
    (nextIdx) => {
      const nextQ = buildTrapQuestion({
        trapMode,
        vocabPool,
        allVocab,
        usedKeys: usedKeysRef.current,
      });
      setRoundIndex(nextIdx);
      setQuestion(nextQ);
      setSelectedIdx(null);
      setTimeLeft(ROUND_SECONDS);
      setPhase('playing');
      setStatusTone('neutral');
      setStatusMessage(
        `Câu ${nextIdx + 1}/${totalRounds}: ${nextQ.promptLabel}`
      );
    },
    [allVocab, totalRounds, trapMode, vocabPool]
  );

  const handleStart = () => {
    usedKeysRef.current = new Set();
    setScore(0);
    setStreak(0);
    setCorrectCount(0);
    loadRound(0);
  };

  const concludeRound = useCallback(
    (isCorrect, customMsg) => {
      if (phase !== 'playing' || !question) return;

      const rightOpt = question.options.find((o) => o.isCorrect);

      if (isCorrect) {
        const nextStreak = streak + 1;
        const earned = 125 + Math.min(4, nextStreak - 1) * 25;
        playSfx('correct');
        if (rightOpt?.hanzi) {
          speakChinese(rightOpt.hanzi);
        }

        setScore((s) => s + earned);
        setStreak(nextStreak);
        setCorrectCount((c) => c + 1);
        if (typeof onAddScore === 'function') {
          onAddScore(earned);
        }

        setPhase('answered');
        setStatusTone('success');
        setStatusMessage(
          customMsg ||
            `Phá bẫy thành công! ${rightOpt?.hanzi} (${rightOpt?.pinyin}) — ${rightOpt?.meaning} (+${earned} điểm)`
        );
      } else {
        playSfx('wrong');
        setStreak(0);
        setPhase('answered');
        setStatusTone('error');
        setStatusMessage(
          customMsg ||
            `Sập bẫy rồi! Đáp án đúng: ${rightOpt?.hanzi} (${rightOpt?.pinyin}) — ${rightOpt?.meaning}`
        );
      }
    },
    [onAddScore, phase, question, streak]
  );

  useEffect(() => {
    if (phase !== 'playing') return;
    const id = setInterval(() => {
      setTimeLeft((prev) => {
        if (prev <= 1) {
          clearInterval(id);
          return 0;
        }
        return prev - 1;
      });
    }, 1000);
    return () => clearInterval(id);
  }, [phase]);

  useEffect(() => {
    if (phase !== 'playing' || timeLeft > 0 || !question) return;
    const rightOpt = question.options.find((o) => o.isCorrect);
    concludeRound(
      false,
      `Hết giờ! Đáp án đúng: ${rightOpt?.hanzi} (${rightOpt?.pinyin}) — ${rightOpt?.meaning}`
    );
  }, [concludeRound, phase, question, timeLeft]);

  const handleSelectOption = useCallback(
    (idx) => {
      if (phase !== 'playing' || !question?.options?.[idx]) return;
      setSelectedIdx(idx);
      const chosenOpt = question.options[idx];
      if (chosenOpt.hanzi) {
        speakChinese(chosenOpt.hanzi);
      }
      concludeRound(Boolean(chosenOpt.isCorrect));
    },
    [concludeRound, phase, question]
  );

  useEffect(() => {
    const onKeyDown = (e) => {
      if (e.repeat || phase !== 'playing' || !question) return;
      const pressed = String(e.key || '').toUpperCase();
      const idxA = OPTION_LABELS.indexOf(pressed);
      const idxN = ['1', '2', '3', '4'].indexOf(pressed);
      const targetIdx = idxA !== -1 ? idxA : idxN;
      if (targetIdx !== -1 && question.options?.[targetIdx]) {
        e.preventDefault();
        handleSelectOption(targetIdx);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [handleSelectOption, phase, question]);

  const handleNext = () => {
    const nextIdx = roundIndex + 1;
    if (nextIdx >= totalRounds) {
      playSfx('powerup');
      fireCelebration();
      setPhase('finished');
      return;
    }
    loadRound(nextIdx);
  };

  if (phase === 'setup') {
    return (
      <div className="bg-white rounded-3xl p-6 sm:p-8 border border-indigo-100 shadow-sm space-y-6">
        <div className="space-y-1">
          <div className="inline-flex items-center gap-2 text-xs font-extrabold uppercase tracking-wider text-indigo-600">
            <ShieldAlert className="w-4 h-4 text-amber-500" />
            <span>Sân khấu trình chiếu • Phá Bẫy Đồng Âm</span>
          </div>
          <h2 className="text-2xl font-black text-indigo-950">
            Nhận diện đúng từ vựng giữa các bẫy đồng âm &amp; lệch thanh điệu
          </h2>
          <p className="text-sm text-slate-500">
            Tập trung vào kho từ vựng hiện có, rèn khả năng phân biệt thanh điệu và từ dễ nhầm lẫn trên lớp.
          </p>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <button
            type="button"
            onClick={() => setTrapMode('same_syllable')}
            className={`p-4 rounded-2xl border-2 text-left transition cursor-pointer ${
              trapMode === 'same_syllable'
                ? 'bg-indigo-600 border-indigo-600 text-white shadow-sm'
                : 'bg-slate-50 border-slate-200 text-slate-800 hover:border-indigo-300'
            }`}
          >
            <div className="flex items-center gap-2 font-extrabold text-base">
              <EarOff className="w-4 h-4" />
              <span>Bẫy Đồng Âm / Nhầm Thanh</span>
            </div>
            <div
              className={`text-xs mt-0.5 ${
                trapMode === 'same_syllable' ? 'text-indigo-100' : 'text-slate-500'
              }`}
            >
              Chọn đúng từ khớp nghĩa/mục tiêu giữa các phương án dễ nhầm âm
            </div>
          </button>

          <button
            type="button"
            onClick={() => setTrapMode('odd_one_out')}
            className={`p-4 rounded-2xl border-2 text-left transition cursor-pointer ${
              trapMode === 'odd_one_out'
                ? 'bg-indigo-600 border-indigo-600 text-white shadow-sm'
                : 'bg-slate-50 border-slate-200 text-slate-800 hover:border-indigo-300'
            }`}
          >
            <div className="flex items-center gap-2 font-extrabold text-base">
              <ScanSearch className="w-4 h-4" />
              <span>Tìm Từ Lệch Thanh Phá Bẫy</span>
            </div>
            <div
              className={`text-xs mt-0.5 ${
                trapMode === 'odd_one_out' ? 'text-indigo-100' : 'text-slate-500'
              }`}
            >
              3 từ cùng thanh điệu tạo nhóm bẫy — chọn 1 từ khác thanh điệu
            </div>
          </button>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-2.5">
            <button
              type="button"
              onClick={() => setHidePinyin((v) => !v)}
              className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-800 text-xs font-bold transition cursor-pointer"
            >
              {hidePinyin ? <Eye className="w-4 h-4" /> : <EyeOff className="w-4 h-4" />}
              <span>{hidePinyin ? 'Đang ẩn Pinyin' : 'Đang hiện Pinyin'}</span>
            </button>

            <button
              type="button"
              onClick={() => setHideMeaning((v) => !v)}
              className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-800 text-xs font-bold transition cursor-pointer"
            >
              {hideMeaning ? <Eye className="w-4 h-4" /> : <EyeOff className="w-4 h-4" />}
              <span>{hideMeaning ? 'Đang ẩn nghĩa Việt' : 'Đang hiện nghĩa Việt'}</span>
            </button>
          </div>

          <button
            type="button"
            onClick={handleStart}
            className="inline-flex items-center gap-2 px-6 py-3 rounded-2xl bg-indigo-600 hover:bg-indigo-700 text-white text-sm font-extrabold shadow transition cursor-pointer"
          >
            <Play className="w-4 h-4" />
            <span>Bắt đầu Phá Bẫy ({totalRounds} câu)</span>
          </button>
        </div>
      </div>
    );
  }

  if (phase === 'finished') {
    return (
      <div className="bg-white rounded-3xl p-6 sm:p-8 border border-indigo-100 shadow-sm space-y-6 text-center">
        <div className="w-16 h-16 rounded-3xl bg-amber-100 text-amber-600 flex items-center justify-center mx-auto">
          <Trophy className="w-9 h-9" />
        </div>
        <div className="space-y-1">
          <div className="text-xs font-extrabold uppercase tracking-wider text-amber-600">
            Hoàn tất Phá Bẫy Đồng Âm
          </div>
          <h2 className="text-2xl sm:text-3xl font-black text-indigo-950">
            Tổng điểm: {score} điểm
          </h2>
          <p className="text-sm text-slate-600">
            Phá bẫy thành công <strong>{correctCount}/{totalRounds}</strong> câu
          </p>
        </div>

        <div className="flex flex-wrap items-center justify-center gap-3">
          <button
            type="button"
            onClick={handleStart}
            className="inline-flex items-center gap-2 px-5 py-3 rounded-2xl bg-indigo-600 hover:bg-indigo-700 text-white text-sm font-bold transition cursor-pointer"
          >
            <RotateCcw className="w-4 h-4" />
            <span>Chơi lại</span>
          </button>

          <button
            type="button"
            onClick={() => setPhase('setup')}
            className="px-5 py-3 rounded-2xl bg-slate-100 hover:bg-slate-200 text-slate-800 text-sm font-bold transition cursor-pointer"
          >
            Đổi cài đặt
          </button>

          {typeof onChooseOtherMode === 'function' && (
            <button
              type="button"
              onClick={onChooseOtherMode}
              className="px-5 py-3 rounded-2xl bg-amber-50 hover:bg-amber-100 text-amber-900 border border-amber-200 text-sm font-bold transition cursor-pointer"
            >
              Chọn trò chơi khác
            </button>
          )}
        </div>
      </div>
    );
  }

  return (
    <div className="bg-white rounded-3xl p-5 sm:p-7 border border-indigo-100 shadow-sm space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2 text-xs font-extrabold uppercase tracking-wider text-indigo-600">
          <Sparkles className="w-4 h-4 text-amber-500" />
          <span>
            Câu {roundIndex + 1} / {totalRounds} • Điểm: {score} • Chuỗi đúng: {streak}
          </span>

          {phase === 'playing' && (
            <span
              className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-full border text-xs font-black ${
                timeLeft <= 5
                  ? 'bg-rose-100 text-rose-700 border-rose-300 animate-pulse'
                  : 'bg-sky-50 text-sky-700 border-sky-200'
              }`}
            >
              <Clock className="w-3.5 h-3.5" />
              <span>{timeLeft}s</span>
            </span>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => setHidePinyin((v) => !v)}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-semibold transition cursor-pointer"
          >
            {hidePinyin ? <Eye className="w-3.5 h-3.5" /> : <EyeOff className="w-3.5 h-3.5" />}
            <span>{hidePinyin ? 'Hiện Pinyin' : 'Ẩn Pinyin'}</span>
          </button>

          <button
            type="button"
            onClick={() => setHideMeaning((v) => !v)}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-semibold transition cursor-pointer"
          >
            {hideMeaning ? <Eye className="w-3.5 h-3.5" /> : <EyeOff className="w-3.5 h-3.5" />}
            <span>{hideMeaning ? 'Hiện nghĩa' : 'Ẩn nghĩa'}</span>
          </button>

          <button
            type="button"
            onClick={() => setPhase('setup')}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-semibold transition cursor-pointer"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            <span>Cài đặt</span>
          </button>
        </div>
      </div>

      {statusMessage && (
        <div
          className={`rounded-2xl px-4 py-3 text-sm font-bold border ${
            statusTone === 'success'
              ? 'bg-emerald-50 border-emerald-200 text-emerald-800'
              : statusTone === 'error'
                ? 'bg-rose-50 border-rose-200 text-rose-800'
                : 'bg-indigo-50/70 border-indigo-100 text-indigo-900'
          }`}
        >
          {statusMessage}
        </div>
      )}

      {/* Khung gợi ý mục tiêu phá bẫy */}
      <div className="rounded-3xl bg-gradient-to-br from-slate-900 via-indigo-950 to-slate-900 text-white p-6 text-center space-y-2">
        <div className="text-xs font-extrabold uppercase tracking-wider text-amber-300">
          {question?.target?.category} • {question?.promptSub}
        </div>

        <div className="text-2xl sm:text-3xl font-black text-white">
            {question?.mode === 'same_syllable'
                ? question?.target?.meaning
                : question?.promptLabel}
        </div>

        {question?.mode === 'same_syllable' && hideMeaning && phase !== 'answered' && (
          <div className="text-sm font-bold text-amber-200">
            Nghe âm thanh gợi ý và chọn từ đúng trong 4 phương án
          </div>
        )}

        {question?.target?.hanzi && (
          <div className="pt-1">
            <button
              type="button"
              onClick={() => speakChinese(question.target.hanzi)}
              className="inline-flex items-center gap-1.5 px-4 py-1.5 rounded-xl bg-white/15 hover:bg-white/25 text-white text-xs font-bold transition cursor-pointer"
            >
              <Volume2 className="w-4 h-4" />
              <span>Nghe phát âm mẫu</span>
            </button>
          </div>
        )}
      </div>

      {/* 4 phương án */}
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
        {question?.options?.map((opt, idx) => {
          const isChosen = selectedIdx === idx;
          let cardClass =
            'bg-slate-50 hover:bg-indigo-50 border-slate-200 text-indigo-950';

          if (phase === 'answered') {
            if (opt.isCorrect) {
              cardClass = 'bg-emerald-50 border-emerald-500 text-emerald-950';
            } else if (isChosen) {
              cardClass = 'bg-rose-50 border-rose-400 text-rose-900';
            } else {
              cardClass = 'bg-slate-50 border-slate-200 text-slate-400 opacity-75';
            }
          }

          return (
            <button
              key={opt.key}
              type="button"
              disabled={phase !== 'playing'}
              onClick={() => handleSelectOption(idx)}
              className={`rounded-2xl border-2 p-4 text-left transition flex items-center justify-between gap-3 ${
                phase === 'playing' ? 'cursor-pointer' : 'cursor-default'
              } ${cardClass}`}
            >
              <div className="flex items-center gap-3 min-w-0">
                <span className="w-8 h-8 rounded-xl bg-indigo-600 text-white text-xs font-black flex items-center justify-center shrink-0">
                  {OPTION_LABELS[idx]}
                </span>
                <div className="min-w-0">
                    <div className="text-2xl font-black">{opt.hanzi}</div>
                    {(!hidePinyin || phase === 'answered') && opt.pinyin && (
                        <div className="text-xs font-bold text-sky-700">{opt.pinyin}</div>
                    )}
                    {phase === 'answered' && opt.meaning && (
                        <div className="text-xs text-slate-600 truncate">{opt.meaning}</div>
                    )}
                </div>
              </div>

              {phase === 'answered' && opt.isCorrect && (
                <CheckCircle2 className="w-5 h-5 text-emerald-600 shrink-0" />
              )}
              {phase === 'answered' && isChosen && !opt.isCorrect && (
                <XCircle className="w-5 h-5 text-rose-500 shrink-0" />
              )}
            </button>
          );
        })}
      </div>

      {phase === 'answered' && (
        <div className="flex justify-end">
          <button
            type="button"
            onClick={handleNext}
            className="inline-flex items-center gap-2 px-6 py-3 rounded-2xl bg-indigo-600 hover:bg-indigo-700 text-white text-sm font-extrabold shadow transition cursor-pointer"
          >
            <SkipForward className="w-4 h-4" />
            <span>
              {roundIndex + 1 >= totalRounds
                ? 'Xem kết quả chung cuộc'
                : 'Câu phá bẫy tiếp theo'}
            </span>
          </button>
        </div>
      )}
    </div>
  );
}