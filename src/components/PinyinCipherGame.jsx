import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  KeyRound,
  Volume2,
  Eye,
  EyeOff,
  RotateCcw,
  Sparkles,
  Trophy,
  Play,
  SkipForward,
  Clock,
  Delete,
  CheckCircle2,
  XCircle,
} from 'lucide-react';
import { DEFAULT_GAME_CONFIG } from '../config/gameConfig';
import { INITIAL_VOCAB } from '../data/vocabData';
import { fireCelebration, shuffleArray } from '../utils/gameHelpers';
import { playSfx, speakChinese } from '../utils/soundEffects';

const ROUND_SECONDS = 22;

const TONE_MAP = {
  a: ['ā', 'á', 'ǎ', 'à', 'a'],
  e: ['ē', 'é', 'ě', 'è', 'e'],
  i: ['ī', 'í', 'ǐ', 'ì', 'i'],
  o: ['ō', 'ó', 'ǒ', 'ò', 'o'],
  u: ['ū', 'ú', 'ǔ', 'ù', 'u'],
  ü: ['ǖ', 'ǘ', 'ǚ', 'ǜ', 'ü'],
  v: ['ǖ', 'ǘ', 'ǚ', 'ǜ', 'v'],
};

const ALL_TONE_CHARS = new Set(
  Object.values(TONE_MAP).flat()
);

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
      'pinyin',
      'meaning',
      'vietnamese',
      'translation',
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
    .replace(/ü/gi, 'v');
}

// Nhận diện 1 âm tiết hay nhiều âm tiết từ chuỗi Pinyin
function splitPinyinSyllables(pinyinStr) {
  const cleaned = String(pinyinStr || '')
    .replace(/[.,!?，。！？、;；:："'()（）【】]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();

  if (!cleaned) return [];

  // Nếu có dấu cách hoặc dấu gạch nối, tách trực tiếp theo từng âm tiết
  if (/[\s'-]/.test(cleaned)) {
    return cleaned
      .split(/[\s'-]+/)
      .map((part) => part.trim())
      .filter(Boolean);
  }

  // Nếu Pinyin bị dính liền không khoảng trắng, tách dựa trên ranh giới phụ âm đầu âm tiết tiếp theo
  const chars = Array.from(cleaned);
  const syllables = [];
  let current = '';

  const isVowelOrTone = (ch) =>
    /[aeiouüv]/i.test(stripToneMarks(ch)) || ALL_TONE_CHARS.has(ch);

  for (let i = 0; i < chars.length; i += 1) {
    const ch = chars[i];
    const next1 = chars[i + 1] || '';
    const next2 = chars[i + 2] || '';
    const lowerCh = stripToneMarks(ch).toLowerCase();

    current += ch;

    // Kết thúc âm tiết nếu ký tự hiện tại là nguyên âm và ký tự kế tiếp mở đầu âm tiết mới
    const hasVowelInCurrent = Array.from(current).some(isVowelOrTone);
    const nextIsSyllableStart =
      next1 &&
      !/[aeiouüv]/i.test(stripToneMarks(next1)) &&
      !ALL_TONE_CHARS.has(next1) &&
      (stripToneMarks(next1).toLowerCase() !== 'n' ||
        (next2 && isVowelOrTone(next2)));

    // Trường hợp kết thúc bằng 'n' hoặc 'ng' trước một phụ âm + nguyên âm mới (ví dụ 'xinhuan' -> 'xin' + 'huan')
    const endsWithNasalBeforeNextSyllable =
      lowerCh === 'n' &&
      hasVowelInCurrent &&
      next1 &&
      !/[aeiouüv]/i.test(stripToneMarks(next1)) &&
      !ALL_TONE_CHARS.has(next1) &&
      stripToneMarks(next1).toLowerCase() !== 'g' &&
      next2 &&
      isVowelOrTone(next2);

    if (hasVowelInCurrent && (nextIsSyllableStart || endsWithNasalBeforeNextSyllable)) {
      syllables.push(current);
      current = '';
    }
  }

  if (current) {
    syllables.push(current);
  }

  return syllables.length > 0 ? syllables : [cleaned];
}

// Tạo các biến thể thanh điệu của một âm tiết Pinyin
function buildToneVariants(syllable) {
  const variants = new Set();
  const chars = Array.from(syllable);

  // Tìm vị trí nguyên âm mang thanh điệu ưu tiên: a > o > e > nguyên âm cuối
  let targetIdx = -1;
  for (const priorityVowel of ['a', 'o', 'e']) {
    const foundIdx = chars.findIndex(
      (ch) => stripToneMarks(ch).toLowerCase() === priorityVowel
    );
    if (foundIdx !== -1) {
      targetIdx = foundIdx;
      break;
    }
  }

  if (targetIdx === -1) {
    for (let i = chars.length - 1; i >= 0; i -= 1) {
      if (/[iuüv]/i.test(stripToneMarks(chars[i])) || ALL_TONE_CHARS.has(chars[i])) {
        targetIdx = i;
        break;
      }
    }
  }

  if (targetIdx !== -1) {
    const baseVowel = stripToneMarks(chars[targetIdx]).toLowerCase();
    const toneList = TONE_MAP[baseVowel] || [baseVowel];
    for (const tonedChar of toneList) {
      const copy = [...chars];
      copy[targetIdx] = tonedChar;
      const candidate = copy.join('');
      if (candidate !== syllable) {
        variants.add(candidate);
      }
    }
  }

  return Array.from(variants);
}

function buildCompactCipher(syllables, cipherStyle) {
  const joinedPlain = stripToneMarks(syllables.join('')).toUpperCase();
  if (cipherStyle === 'masked') {
    return Array.from(joinedPlain)
      .map((ch, idx) => (idx % 3 === 1 && /[AEIOUV]/i.test(ch) ? '*' : ch))
      .join('');
  }
  return joinedPlain;
}

function buildCipherQuestion({ vocabPool, allVocab, usedKeys }) {
  const activeVocab =
    Array.isArray(vocabPool) && vocabPool.length > 0
      ? vocabPool
      : Array.isArray(allVocab) && allVocab.length > 0
        ? allVocab
        : INITIAL_VOCAB;

  const fullVocab =
    Array.isArray(allVocab) && allVocab.length > 0 ? allVocab : INITIAL_VOCAB;

  const validVocab = activeVocab.filter(
    (v) => splitPinyinSyllables(toReadableText(v?.pinyin)).length >= 1 && toReadableText(v?.hanzi)
  );
  const poolBase = validVocab.length > 0 ? validVocab : INITIAL_VOCAB;

  const unseenVocab = poolBase.filter((v, idx) => {
    const k = `cip-vocab:${toReadableText(v?.id) || toReadableText(v?.hanzi) || idx}`;
    return !usedKeys.has(k);
  });
  const pool = unseenVocab.length > 0 ? unseenVocab : poolBase;
  const chosen = pool[Math.floor(Math.random() * pool.length)];

  const hanzi = toReadableText(chosen?.hanzi) || '喝茶';
  const pinyin = toReadableText(chosen?.pinyin) || 'hē chá';
  const meaning = toReadableText(chosen?.meaning) || 'Uống trà';
  const category = toReadableText(chosen?.category) || 'Kho từ vựng';

  usedKeys.add(`cip-vocab:${toReadableText(chosen?.id) || hanzi}`);

  const targetSyllables = splitPinyinSyllables(pinyin);
  const syllableCount = targetSyllables.length;
  const syllableTypeLabel =
    syllableCount === 1 ? 'Từ 1 âm tiết' : `Từ ${syllableCount} âm tiết`;

  // So khớp chính xác từng âm tiết (bao gồm dấu thanh điệu)
  const targetExact = targetSyllables.map((s) => s.trim());

  // Tạo các mảnh nhiễu là BIẾN THỂ của chính âm tiết đúng (đổi thanh điệu / đổi vị trí / đảo thứ tự)
  const variantCandidates = [];
  const seenLabels = new Set(targetExact);

  // 1) Đổi thanh điệu cho từng âm tiết đúng
  for (const syl of shuffleArray(targetExact)) {
    for (const toneVar of shuffleArray(buildToneVariants(syl))) {
      if (!seenLabels.has(toneVar)) {
        seenLabels.add(toneVar);
        variantCandidates.push(toneVar);
      }
    }
  }

  // 2) Nếu có >= 2 âm tiết, thêm biến thể đảo chữ/đảo vị trí của các âm tiết hiện có
  if (targetExact.length >= 2) {
    const reversedPair = `${targetExact[1]}${targetExact[0]}`;
    if (!seenLabels.has(reversedPair)) {
      seenLabels.add(reversedPair);
      variantCandidates.push(reversedPair);
    }
  }

  // 3) Nếu vẫn thiếu mảnh biến thể (ví dụ từ 1 âm tiết ít dấu), thêm dạng không dấu hoặc biến thể âm cuối
  for (const syl of targetExact) {
    const plain = stripToneMarks(syl);
    if (plain && !seenLabels.has(plain)) {
      seenLabels.add(plain);
      variantCandidates.push(plain);
    }
    const altEnding = plain.endsWith('n') ? `${plain}g` : `${plain}n`;
    if (plain && !seenLabels.has(altEnding)) {
      seenLabels.add(altEnding);
      variantCandidates.push(altEnding);
    }
  }

  // Bổ sung dự phòng từ kho nếu vẫn chưa đủ tối thiểu 4 mảnh
  if (targetExact.length + variantCandidates.length < 4) {
    for (const v of shuffleArray(fullVocab)) {
      for (const syl of splitPinyinSyllables(toReadableText(v?.pinyin))) {
        if (!seenLabels.has(syl)) {
          seenLabels.add(syl);
          variantCandidates.push(syl);
          if (targetExact.length + variantCandidates.length >= 4) break;
        }
      }
      if (targetExact.length + variantCandidates.length >= 4) break;
    }
  }

  const neededVariants = Math.max(2, 4 - targetExact.length);
  const pickedVariants = variantCandidates.slice(0, neededVariants + 1);

  const cipherCompact = buildCompactCipher(targetSyllables, 'compact');
  const cipherMasked = buildCompactCipher(targetSyllables, 'masked');

  const pieces = shuffleArray([
    ...targetExact.map((syl, idx) => ({
      id: `ok-${idx}-${syl}`,
      label: syl,
      exact: syl,
    })),
    ...pickedVariants.map((syl, idx) => ({
      id: `var-${idx}-${syl}`,
      label: syl,
      exact: syl,
    })),
  ]);

  return {
    hanzi,
    pinyin,
    meaning,
    category,
    syllableCount,
    syllableTypeLabel,
    cipherCompact,
    cipherMasked,
    targetSyllables: targetExact,
    pieces,
  };
}

export default function PinyinCipherGame({
  vocabPool = [],
  allVocab = [],
  questionLimit = DEFAULT_GAME_CONFIG.questionLimits.listen,
  onAddScore,
  onChooseOtherMode,
}) {
  const [hideMeaning, setHideMeaning] = useState(false);
  const [hideHanzi, setHideHanzi] = useState(true);
  const [maskVowels, setMaskVowels] = useState(false);

  const [phase, setPhase] = useState('setup');
  const [roundIndex, setRoundIndex] = useState(0);
  const [question, setQuestion] = useState(null);
  const [score, setScore] = useState(0);
  const [streak, setStreak] = useState(0);
  const [correctCount, setCorrectCount] = useState(0);
  const [timeLeft, setTimeLeft] = useState(ROUND_SECONDS);

  const [pickedPieces, setPickedPieces] = useState([]);
  const [statusMessage, setStatusMessage] = useState('');
  const [statusTone, setStatusTone] = useState('neutral');

  const usedKeysRef = useRef(new Set());

  const totalRounds = Math.max(
    1,
    Number(questionLimit) || DEFAULT_GAME_CONFIG.questionLimits.listen || 8
  );

  const loadRound = useCallback(
    (nextIdx) => {
      const nextQ = buildCipherQuestion({
        vocabPool,
        allVocab,
        usedKeys: usedKeysRef.current,
      });
      setRoundIndex(nextIdx);
      setQuestion(nextQ);
      setPickedPieces([]);
      setTimeLeft(ROUND_SECONDS);
      setPhase('playing');
      setStatusTone('neutral');
      setStatusMessage(
        `Từ ${nextIdx + 1}/${totalRounds} (${nextQ.syllableTypeLabel}): Chọn đúng mảnh Pinyin & thanh điệu chuẩn!`
      );
    },
    [allVocab, totalRounds, vocabPool]
  );

  const handleStart = () => {
    usedKeysRef.current = new Set();
    setScore(0);
    setStreak(0);
    setCorrectCount(0);
    loadRound(0);
  };

  const finishRound = useCallback(
    (isCorrect, customMsg) => {
      if (phase !== 'playing' || !question) return;

      if (isCorrect) {
        const nextStreak = streak + 1;
        const earned = 120 + Math.min(4, nextStreak - 1) * 25;
        playSfx('correct');
        if (question.hanzi) {
          speakChinese(question.hanzi);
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
            `Giải mã thành công! ${question.pinyin} — ${question.hanzi} (${question.meaning}) (+${earned} điểm)`
        );
      } else {
        playSfx('wrong');
        setStreak(0);
        setPhase('answered');
        setStatusTone('error');
        setStatusMessage(
          customMsg ||
            `Chưa đúng thanh điệu/thứ tự! Đáp án: ${question.pinyin} — ${question.hanzi} (${question.meaning})`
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
    finishRound(
      false,
      `Hết giờ! Đáp án: ${question.pinyin} — ${question.hanzi} (${question.meaning})`
    );
  }, [finishRound, phase, question, timeLeft]);

  const evaluatePieces = useCallback(
    (pieceList) => {
      if (!question) return;
      const pickedExacts = pieceList.map((p) => p.exact);
      const targetExacts = question.targetSyllables;

      const isMatch =
        pickedExacts.length === targetExacts.length &&
        pickedExacts.every((val, i) => val === targetExacts[i]);

      if (isMatch) {
        finishRound(true);
      } else {
        finishRound(
          false,
          `Bạn chọn "${pieceList.map((p) => p.label).join(' ')}", đáp án đúng là "${question.pinyin}" (${question.hanzi} — ${question.meaning})`
        );
      }
    },
    [finishRound, question]
  );

  const handleTogglePiece = (pieceObj) => {
    if (phase !== 'playing' || !question) return;
    const alreadyPicked = pickedPieces.some((p) => p.id === pieceObj.id);
    if (alreadyPicked) {
      setPickedPieces((prev) => prev.filter((p) => p.id !== pieceObj.id));
      return;
    }

    const nextPicked = [...pickedPieces, pieceObj];
    setPickedPieces(nextPicked);

    if (nextPicked.length === question.targetSyllables.length) {
      evaluatePieces(nextPicked);
    }
  };

  const handleUndoLast = () => {
    if (phase !== 'playing') return;
    setPickedPieces((prev) => prev.slice(0, -1));
  };

  useEffect(() => {
    const onKeyDown = (e) => {
      if (e.repeat || phase !== 'playing' || !question) return;
      if (e.key === 'Backspace') {
        e.preventDefault();
        handleUndoLast();
      } else if (e.key === 'Enter' && pickedPieces.length > 0) {
        e.preventDefault();
        evaluatePieces(pickedPieces);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  });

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
            <KeyRound className="w-4 h-4 text-amber-500" />
            <span>Sân khấu trình chiếu • Giải Mã Pinyin Dính Liền</span>
          </div>
          <h2 className="text-2xl font-black text-indigo-950">
            Giải mã chuỗi Pinyin dính liền với biến thể thanh điệu &amp; vị trí
          </h2>
          <p className="text-sm text-slate-500">
            Tự nhận biết số âm tiết của từ; các mảnh lựa chọn là biến thể đổi thanh điệu / đổi vị trí của chính đáp án đúng.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <button
            type="button"
            onClick={() => setHideMeaning((v) => !v)}
            className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-800 text-xs font-bold transition cursor-pointer"
          >
            {hideMeaning ? <Eye className="w-4 h-4" /> : <EyeOff className="w-4 h-4" />}
            <span>{hideMeaning ? 'Đang ẩn nghĩa Việt' : 'Đang hiện nghĩa Việt'}</span>
          </button>

          <button
            type="button"
            onClick={() => setHideHanzi((v) => !v)}
            className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-800 text-xs font-bold transition cursor-pointer"
          >
            {hideHanzi ? <Eye className="w-4 h-4" /> : <EyeOff className="w-4 h-4" />}
            <span>{hideHanzi ? 'Đang ẩn chữ Hán' : 'Đang hiện chữ Hán'}</span>
          </button>

          <button
            type="button"
            onClick={() => setMaskVowels((v) => !v)}
            className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-800 text-xs font-bold transition cursor-pointer"
          >
            <Sparkles className="w-4 h-4" />
            <span>{maskVowels ? 'Mật mã ẩn nguyên âm: BẬT' : 'Mật mã ẩn nguyên âm: TẮT'}</span>
          </button>
        </div>

        <div className="flex justify-end">
          <button
            type="button"
            onClick={handleStart}
            className="inline-flex items-center gap-2 px-6 py-3 rounded-2xl bg-indigo-600 hover:bg-indigo-700 text-white text-sm font-extrabold shadow transition cursor-pointer"
          >
            <Play className="w-4 h-4" />
            <span>Bắt đầu Giải Mã ({totalRounds} từ)</span>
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
            Hoàn tất giải mã Pinyin
          </div>
          <h2 className="text-2xl sm:text-3xl font-black text-indigo-950">
            Tổng điểm: {score} điểm
          </h2>
          <p className="text-sm text-slate-600">
            Giải mã đúng <strong>{correctCount}/{totalRounds}</strong> từ vựng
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

  const cipherDisplay = maskVowels ? question?.cipherMasked : question?.cipherCompact;

  return (
    <div className="bg-white rounded-3xl p-5 sm:p-7 border border-indigo-100 shadow-sm space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2 text-xs font-extrabold uppercase tracking-wider text-indigo-600">
          <KeyRound className="w-4 h-4 text-amber-500" />
          <span>
            Từ {roundIndex + 1} / {totalRounds} • Điểm: {score} • Chuỗi đúng: {streak}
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
            onClick={() => setHideMeaning((v) => !v)}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-semibold transition cursor-pointer"
          >
            {hideMeaning ? <Eye className="w-3.5 h-3.5" /> : <EyeOff className="w-3.5 h-3.5" />}
            <span>{hideMeaning ? 'Hiện nghĩa' : 'Ẩn nghĩa'}</span>
          </button>

          <button
            type="button"
            onClick={() => setHideHanzi((v) => !v)}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-semibold transition cursor-pointer"
          >
            {hideHanzi ? <Eye className="w-3.5 h-3.5" /> : <EyeOff className="w-3.5 h-3.5" />}
            <span>{hideHanzi ? 'Hiện chữ Hán' : 'Ẩn chữ Hán'}</span>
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
          className={`rounded-2xl px-4 py-3 text-sm font-bold border flex items-center gap-2 ${
            statusTone === 'success'
              ? 'bg-emerald-50 border-emerald-200 text-emerald-800'
              : statusTone === 'error'
                ? 'bg-rose-50 border-rose-200 text-rose-800'
                : 'bg-indigo-50/70 border-indigo-100 text-indigo-900'
          }`}
        >
          {statusTone === 'success' && <CheckCircle2 className="w-4 h-4 shrink-0" />}
          {statusTone === 'error' && <XCircle className="w-4 h-4 shrink-0" />}
          <span>{statusMessage}</span>
        </div>
      )}

      <div className="rounded-3xl bg-gradient-to-br from-slate-900 via-indigo-950 to-slate-900 text-white p-6 flex flex-col items-center text-center space-y-2">
        <div className="text-xs font-extrabold uppercase tracking-wider text-amber-300">
          {question?.category} • {question?.syllableTypeLabel}
        </div>

        <div className="text-2xl sm:text-4xl font-black tracking-[0.18em] py-2 text-amber-300 break-all">
          {cipherDisplay}
        </div>

        {(!hideMeaning || phase === 'answered') && question?.meaning && (
          <div className="text-base font-bold text-indigo-100">{question.meaning}</div>
        )}

        {(!hideHanzi || phase === 'answered') && question?.hanzi && (
          <div className="text-xl font-black text-emerald-300">{question.hanzi}</div>
        )}

        {phase === 'answered' && question?.hanzi && (
          <div className="pt-1 flex items-center gap-2">
            <span className="text-sm font-bold text-sky-300">{question.pinyin}</span>
            <button
              type="button"
              onClick={() => speakChinese(question.hanzi)}
              className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl bg-white/15 hover:bg-white/25 text-white text-xs font-bold transition cursor-pointer"
            >
              <Volume2 className="w-4 h-4" />
              <span>Nghe đọc</span>
            </button>
          </div>
        )}
      </div>

      <div className="rounded-2xl bg-slate-50 border border-slate-200 p-4 flex flex-wrap items-center justify-center gap-2">
        {question?.targetSyllables?.map((_, idx) => {
          const item = pickedPieces[idx];
          return (
            <div
              key={`cipher-slot-${idx}`}
              className={`min-w-16 h-12 px-3 rounded-xl border-2 flex items-center justify-center text-sm sm:text-base font-black ${
                item
                  ? 'bg-indigo-600 border-indigo-600 text-white'
                  : 'bg-white border-dashed border-slate-300 text-slate-400'
              }`}
            >
              {item ? item.label : `#${idx + 1}`}
            </div>
          );
        })}

        {phase === 'playing' && pickedPieces.length > 0 && (
          <button
            type="button"
            onClick={handleUndoLast}
            className="ml-2 inline-flex items-center gap-1 px-3 py-2 rounded-xl bg-slate-200 hover:bg-slate-300 text-slate-800 text-xs font-bold transition cursor-pointer"
          >
            <Delete className="w-4 h-4" />
            <span>Xóa 1 mảnh</span>
          </button>
        )}
      </div>

      {phase === 'playing' && (
        <div className="flex flex-wrap items-center justify-center gap-2.5">
          {question?.pieces?.map((pieceObj) => {
            const isUsed = pickedPieces.some((p) => p.id === pieceObj.id);
            return (
              <button
                key={pieceObj.id}
                type="button"
                disabled={isUsed}
                onClick={() => handleTogglePiece(pieceObj)}
                className={`px-4 py-2.5 rounded-xl border-2 text-sm sm:text-base font-extrabold transition ${
                  isUsed
                    ? 'bg-indigo-100 border-indigo-300 text-indigo-400 cursor-not-allowed'
                    : 'bg-white hover:bg-indigo-50 border-slate-200 text-indigo-950 cursor-pointer'
                }`}
              >
                {pieceObj.label}
              </button>
            );
          })}
        </div>
      )}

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
                : 'Từ tiếp theo'}
            </span>
          </button>
        </div>
      )}
    </div>
  );
}