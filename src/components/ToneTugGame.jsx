import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  Scale,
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
  Users,
  Bot,
} from 'lucide-react';
import { DEFAULT_GAME_CONFIG } from '../config/gameConfig';
import { INITIAL_VOCAB } from '../data/vocabData';
import { fireCelebration, shuffleArray } from '../utils/gameHelpers';
import { playSfx, speakChinese } from '../utils/soundEffects';

const ROUND_SECONDS = 16;
const WIN_THRESHOLD = 5;
const OPTION_LABELS = ['A', 'B', 'C', 'D'];

const TONE_META = {
  1: { tone: 1, mark: 'ˉ', shortName: 'Thanh 1', fullName: 'Thanh 1 (ˉ)', desc: 'Ngang cao, đều' },
  2: { tone: 2, mark: 'ˊ', shortName: 'Thanh 2', fullName: 'Thanh 2 (ˊ)', desc: 'Đi lên sắc' },
  3: { tone: 3, mark: 'ˇ', shortName: 'Thanh 3', fullName: 'Thanh 3 (ˇ)', desc: 'Hạ thấp rồi lên' },
  4: { tone: 4, mark: 'ˋ', shortName: 'Thanh 4', fullName: 'Thanh 4 (ˋ)', desc: 'Đi xuống dứt khoát' },
};

const TONE_CHAR_LOOKUP = new Map([
  ['ā', 1], ['á', 2], ['ǎ', 3], ['à', 4],
  ['ē', 1], ['é', 2], ['ě', 3], ['è', 4],
  ['ī', 1], ['í', 2], ['ǐ', 3], ['ì', 4],
  ['ō', 1], ['ó', 2], ['ǒ', 3], ['ò', 4],
  ['ū', 1], ['ú', 2], ['ǔ', 3], ['ù', 4],
  ['ǖ', 1], ['ǘ', 2], ['ǚ', 3], ['ǜ', 4],
]);

const ALL_TONE_CHARS = new Set(TONE_CHAR_LOOKUP.keys());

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
    .replace(/ü/gi, 'v');
}

function splitPinyinSyllables(pinyinStr) {
  const cleaned = String(pinyinStr || '')
    .replace(/[.,!?，。！？、;；:："'()（）【】]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();

  if (!cleaned) return [];

  if (/[\s'-]/.test(cleaned)) {
    return cleaned
      .split(/[\s'-]+/)
      .map((part) => part.trim())
      .filter(Boolean);
  }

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

    const hasVowelInCurrent = Array.from(current).some(isVowelOrTone);
    const nextIsSyllableStart =
      next1 &&
      !/[aeiouüv]/i.test(stripToneMarks(next1)) &&
      !ALL_TONE_CHARS.has(next1) &&
      (stripToneMarks(next1).toLowerCase() !== 'n' ||
        (next2 && isVowelOrTone(next2)));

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

function detectSingleSyllableTone(syllable) {
  for (const ch of Array.from(String(syllable || ''))) {
    const foundTone = TONE_CHAR_LOOKUP.get(ch);
    if (foundTone) return foundTone;
  }
  return 1;
}

// Trích xuất danh sách thanh điệu của TỪNG âm tiết trong từ
function extractSyllableTones(pinyinStr, fallbackHanzi = '') {
  const syllables = splitPinyinSyllables(pinyinStr);
  if (syllables.length > 0) {
    return syllables.map((syl) => detectSingleSyllableTone(syl));
  }
  const hanziCount = Array.from(String(fallbackHanzi || '')).filter((ch) =>
    /[\u4e00-\u9fff]/.test(ch)
  ).length;
  return Array.from({ length: Math.max(1, hanziCount) }, () => 1);
}

function formatTonePatternPrimary(tones) {
  if (!Array.isArray(tones) || tones.length === 0) {
    return TONE_META[1].fullName;
  }
  if (tones.length === 1) {
    const meta = TONE_META[tones[0]] || TONE_META[1];
    return meta.fullName;
  }
  return tones
    .map((t, idx) => {
      const meta = TONE_META[t] || TONE_META[1];
      return `Chữ ${idx + 1}: ${meta.shortName} (${meta.mark})`;
    })
    .join(' • ');
}

function formatTonePatternSecondary(tones) {
  if (!Array.isArray(tones) || tones.length === 0) {
    return TONE_META[1].desc;
  }
  if (tones.length === 1) {
    const meta = TONE_META[tones[0]] || TONE_META[1];
    return meta.desc;
  }
  return `Chuỗi thanh: ${tones.join(' → ')}`;
}

// Tạo các biến thể thanh điệu của toàn bộ chuỗi thanh điệu (không chỉ đổi chữ đầu)
function buildTonePatternDistractors(targetTones) {
  const count = targetTones.length;
  const targetKey = targetTones.join('-');
  const candidates = [];
  const seenKeys = new Set([targetKey]);

  const addCandidate = (arr) => {
    const key = arr.join('-');
    if (!seenKeys.has(key)) {
      seenKeys.add(key);
      candidates.push(arr);
    }
  };

  if (count === 1) {
    for (const t of shuffleArray([1, 2, 3, 4])) {
      addCandidate([t]);
      if (candidates.length >= 3) break;
    }
    return candidates;
  }

  // Với từ >= 2 chữ: tạo biến thể đổi ở chữ cuối, đổi ở chữ đầu, và đảo/đổi nhiều vị trí
  for (let pos = count - 1; pos >= 0; pos -= 1) {
    for (const altTone of shuffleArray([1, 2, 3, 4])) {
      if (altTone !== targetTones[pos]) {
        const copy = [...targetTones];
        copy[pos] = altTone;
        addCandidate(copy);
        if (candidates.length >= 3) break;
      }
    }
    if (candidates.length >= 3) break;
  }

  // Biến thể đảo ngược thứ tự các thanh điệu
  addCandidate([...targetTones].reverse());

  // Bổ sung ngẫu nhiên nếu vẫn thiếu để đủ 3 đáp án nhiễu
  let guard = 0;
  while (candidates.length < 3 && guard < 30) {
    guard += 1;
    const randomArr = Array.from({ length: count }, () =>
      Math.floor(Math.random() * 4) + 1
    );
    addCandidate(randomArr);
  }

  return candidates.slice(0, 3);
}

function buildTugQuestion({ duelType, vocabPool, allVocab, usedKeys }) {
  const activePool =
    Array.isArray(vocabPool) && vocabPool.length > 0
      ? vocabPool
      : Array.isArray(allVocab) && allVocab.length > 0
        ? allVocab
        : INITIAL_VOCAB;

  const fullBank =
    Array.isArray(allVocab) && allVocab.length > 0 ? allVocab : INITIAL_VOCAB;

  const validPool = activePool.filter(
    (v) => toReadableText(v?.hanzi) && toReadableText(v?.meaning)
  );
  const sourcePool = validPool.length > 0 ? validPool : INITIAL_VOCAB;

  const unseen = sourcePool.filter((item, idx) => {
    const k = `tug:${toReadableText(item?.id) || toReadableText(item?.hanzi) || idx}`;
    return !usedKeys.has(k);
  });
  const pool = unseen.length > 0 ? unseen : sourcePool;
  const chosen = pool[Math.floor(Math.random() * pool.length)];

  const hanzi = toReadableText(chosen?.hanzi) || '章鱼';
  const pinyin = toReadableText(chosen?.pinyin) || 'zhāng yú';
  const meaning = toReadableText(chosen?.meaning) || 'Con bạch tuộc';
  const category = toReadableText(chosen?.category) || 'Kho từ vựng';

  usedKeys.add(`tug:${toReadableText(chosen?.id) || hanzi}`);

  if (duelType === 'tone') {
    const targetTones = extractSyllableTones(pinyin, hanzi);
    const distractors = buildTonePatternDistractors(targetTones);

    const rawChoices = [
      {
        tones: targetTones,
        isCorrect: true,
      },
      ...distractors.map((dTones) => ({
        tones: dTones,
        isCorrect: false,
      })),
    ];

    return {
      duelType: 'tone',
      hanzi,
      pinyin,
      meaning,
      category,
      targetTones,
      choices: shuffleArray(rawChoices).map((item, idx) => ({
        key: `tone-opt-${idx}-${item.tones.join('_')}`,
        primary: formatTonePatternPrimary(item.tones),
        secondary: formatTonePatternSecondary(item.tones),
        isCorrect: item.isCorrect,
      })),
    };
  }

  const choiceList = [
    {
      key: 'correct-meaning',
      primary: meaning,
      secondary: '',
      isCorrect: true,
    },
  ];
  const seenMeanings = new Set([meaning]);

  for (const item of shuffleArray(fullBank)) {
    const m = toReadableText(item?.meaning);
    if (m && !seenMeanings.has(m)) {
      seenMeanings.add(m);
      choiceList.push({
        key: `m-${choiceList.length}`,
        primary: m,
        secondary: '',
        isCorrect: false,
      });
      if (choiceList.length >= 4) break;
    }
  }

  return {
    duelType: 'meaning',
    hanzi,
    pinyin,
    meaning,
    category,
    choices: shuffleArray(choiceList),
  };
}

export default function ToneTugGame({
  vocabPool = [],
  allVocab = [],
  questionLimit = DEFAULT_GAME_CONFIG.questionLimits.listen,
  onAddScore,
  onChooseOtherMode,
}) {
  const [opponentMode, setOpponentMode] = useState('two_sides');
  const [duelType, setDuelType] = useState('meaning');
  const [hidePinyin, setHidePinyin] = useState(false);

  const [phase, setPhase] = useState('setup');
  const [roundIndex, setRoundIndex] = useState(0);
  const [question, setQuestion] = useState(null);

  const [ropePos, setRopePos] = useState(0);
  const [activeSide, setActiveSide] = useState('red');
  const [scoreRed, setScoreRed] = useState(0);
  const [scoreBlue, setScoreBlue] = useState(0);
  const [timeLeft, setTimeLeft] = useState(ROUND_SECONDS);

  const [selectedIdx, setSelectedIdx] = useState(null);
  const [statusMessage, setStatusMessage] = useState('');
  const [statusTone, setStatusTone] = useState('neutral');

  const usedKeysRef = useRef(new Set());
  const aiTimerRef = useRef(null);

  const totalRounds = Math.max(
    1,
    Number(questionLimit) || DEFAULT_GAME_CONFIG.questionLimits.listen || 8
  );

  const clearAiTimer = useCallback(() => {
    if (aiTimerRef.current) {
      clearTimeout(aiTimerRef.current);
      aiTimerRef.current = null;
    }
  }, []);

  const loadRound = useCallback(
    (nextIdx, nextSide) => {
      clearAiTimer();
      const nextQ = buildTugQuestion({
        duelType,
        vocabPool,
        allVocab,
        usedKeys: usedKeysRef.current,
      });
      setRoundIndex(nextIdx);
      setQuestion(nextQ);
      setActiveSide(nextSide);
      setSelectedIdx(null);
      setTimeLeft(ROUND_SECONDS);
      setPhase('playing');
      setStatusTone('neutral');

      const sideLabel =
        nextSide === 'red'
          ? 'Đội Đỏ'
          : opponentMode === 'vs_ai'
            ? 'Máy (Đội Xanh)'
            : 'Đội Xanh';

      setStatusMessage(
        `Lượt ${nextIdx + 1}/${totalRounds} • Quyền kéo: ${sideLabel}`
      );
      if (nextQ.hanzi) {
        speakChinese(nextQ.hanzi);
      }
    },
    [allVocab, clearAiTimer, duelType, opponentMode, totalRounds, vocabPool]
  );

  const handleStart = () => {
    usedKeysRef.current = new Set();
    setRopePos(0);
    setScoreRed(0);
    setScoreBlue(0);
    loadRound(0, 'red');
  };

  useEffect(() => () => clearAiTimer(), [clearAiTimer]);

  const applyAnswerForSide = useCallback(
    (side, isCorrect, reasonText) => {
      if (phase !== 'playing' || !question) return;
      clearAiTimer();

      const sideName =
        side === 'red'
          ? 'Đội Đỏ'
          : opponentMode === 'vs_ai'
            ? 'Máy (Đội Xanh)'
            : 'Đội Xanh';

      const deltaRope = isCorrect
        ? side === 'red'
          ? 1
          : -1
        : side === 'red'
          ? -1
          : 1;

      const nextRope = Math.max(-WIN_THRESHOLD, Math.min(WIN_THRESHOLD, ropePos + deltaRope));
      setRopePos(nextRope);

      if (isCorrect) {
        const pts = 100;
        playSfx('correct');
        if (side === 'red') {
          setScoreRed((s) => s + pts);
        } else {
          setScoreBlue((s) => s + pts);
        }
        if (typeof onAddScore === 'function') {
          onAddScore(pts);
        }
        setPhase('answered');
        setStatusTone('success');
        setStatusMessage(
          reasonText ||
            `${sideName} trả lời đúng! Kéo vạch về phía ${sideName} (+1 bước, +${pts} điểm)`
        );
      } else {
        playSfx('wrong');
        setPhase('answered');
        setStatusTone('error');
        setStatusMessage(
          reasonText ||
            `${sideName} trả lời sai! Bị kéo lùi 1 bước • Đáp án: ${question.hanzi} (${question.pinyin}) — ${question.meaning}`
        );
      }
    },
    [clearAiTimer, onAddScore, opponentMode, phase, question, ropePos]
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
    applyAnswerForSide(
      activeSide,
      false,
      `Hết giờ! Đáp án: ${question.hanzi} (${question.pinyin}) — ${question.meaning}`
    );
  }, [activeSide, applyAnswerForSide, phase, question, timeLeft]);

  useEffect(() => {
    if (
      phase !== 'playing' ||
      opponentMode !== 'vs_ai' ||
      activeSide !== 'blue' ||
      !question?.choices?.length
    ) {
      return;
    }

    aiTimerRef.current = setTimeout(() => {
      const correctIdx = question.choices.findIndex((c) => c.isCorrect);
      const aiCorrect = Math.random() < 0.65;
      const pickIdx =
        aiCorrect && correctIdx !== -1
          ? correctIdx
          : Math.floor(Math.random() * question.choices.length);
      setSelectedIdx(pickIdx);
      applyAnswerForSide('blue', Boolean(question.choices[pickIdx]?.isCorrect));
    }, 1300);

    return () => clearAiTimer();
  }, [activeSide, applyAnswerForSide, clearAiTimer, opponentMode, phase, question]);

  const handleChooseOption = useCallback(
    (idx) => {
      if (phase !== 'playing' || !question?.choices?.[idx]) return;
      if (opponentMode === 'vs_ai' && activeSide === 'blue') return;
      setSelectedIdx(idx);
      applyAnswerForSide(activeSide, Boolean(question.choices[idx].isCorrect));
    },
    [activeSide, applyAnswerForSide, opponentMode, phase, question]
  );

  useEffect(() => {
    const onKeyDown = (e) => {
      if (e.repeat || phase !== 'playing' || !question) return;
      if (opponentMode === 'vs_ai' && activeSide === 'blue') return;
      const pressed = String(e.key || '').toUpperCase();
      const idxA = OPTION_LABELS.indexOf(pressed);
      const idxN = ['1', '2', '3', '4'].indexOf(pressed);
      const targetIdx = idxA !== -1 ? idxA : idxN;
      if (targetIdx !== -1 && question.choices?.[targetIdx]) {
        e.preventDefault();
        handleChooseOption(targetIdx);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [activeSide, handleChooseOption, opponentMode, phase, question]);

  const handleNext = () => {
    const reachedWin = Math.abs(ropePos) >= WIN_THRESHOLD;
    const nextIdx = roundIndex + 1;

    if (reachedWin || nextIdx >= totalRounds) {
      playSfx('powerup');
      fireCelebration();
      setPhase('finished');
      return;
    }

    const nextSide = activeSide === 'red' ? 'blue' : 'red';
    loadRound(nextIdx, nextSide);
  };

  if (phase === 'setup') {
    return (
      <div className="bg-white rounded-3xl p-6 sm:p-8 border border-indigo-100 shadow-sm space-y-6">
        <div className="space-y-1">
          <div className="inline-flex items-center gap-2 text-xs font-extrabold uppercase tracking-wider text-indigo-600">
            <Scale className="w-4 h-4 text-amber-500" />
            <span>Sân khấu thi đấu • Kéo Co Thanh Điệu &amp; Nghĩa</span>
          </div>
          <h2 className="text-2xl font-black text-indigo-950">
            Kéo dây tranh tài qua thanh điệu &amp; nghĩa từ vựng
          </h2>
          <p className="text-sm text-slate-500">
            Từ nhiều âm tiết hiển thị đủ thanh điệu từng chữ; từ 1 âm tiết hiển thị thanh điệu đơn như bình thường.
          </p>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <button
            type="button"
            onClick={() => setOpponentMode('two_sides')}
            className={`p-4 rounded-2xl border-2 text-left transition cursor-pointer ${
              opponentMode === 'two_sides'
                ? 'bg-indigo-600 border-indigo-600 text-white shadow-sm'
                : 'bg-slate-50 border-slate-200 text-slate-800 hover:border-indigo-300'
            }`}
          >
            <div className="flex items-center gap-2 font-extrabold text-base">
              <Users className="w-4 h-4" />
              <span>2 Đội / 2 Người chơi luân phiên</span>
            </div>
            <div
              className={`text-xs mt-0.5 ${
                opponentMode === 'two_sides' ? 'text-indigo-100' : 'text-slate-500'
              }`}
            >
              Đội Đỏ vs Đội Xanh đổi lượt kéo co (phím 1–4)
            </div>
          </button>

          <button
            type="button"
            onClick={() => setOpponentMode('vs_ai')}
            className={`p-4 rounded-2xl border-2 text-left transition cursor-pointer ${
              opponentMode === 'vs_ai'
                ? 'bg-indigo-600 border-indigo-600 text-white shadow-sm'
                : 'bg-slate-50 border-slate-200 text-slate-800 hover:border-indigo-300'
            }`}
          >
            <div className="flex items-center gap-2 font-extrabold text-base">
              <Bot className="w-4 h-4" />
              <span>Đội Đỏ (Bạn) vs Máy (Đội Xanh)</span>
            </div>
            <div
              className={`text-xs mt-0.5 ${
                opponentMode === 'vs_ai' ? 'text-indigo-100' : 'text-slate-500'
              }`}
            >
              Máy tự trả lời ở lượt Đội Xanh để bạn luyện phản xạ
            </div>
          </button>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <button
            type="button"
            onClick={() => setDuelType('meaning')}
            className={`p-4 rounded-2xl border-2 text-left transition cursor-pointer ${
              duelType === 'meaning'
                ? 'bg-amber-500 border-amber-500 text-white shadow-sm'
                : 'bg-slate-50 border-slate-200 text-slate-800 hover:border-amber-300'
            }`}
          >
            <div className="font-extrabold text-base">Đấu Nghĩa Từ Vựng</div>
            <div
              className={`text-xs mt-0.5 ${
                duelType === 'meaning' ? 'text-amber-50' : 'text-slate-500'
              }`}
            >
              Nhìn từ vựng tiếng Trung, chọn đúng nghĩa tiếng Việt
            </div>
          </button>

          <button
            type="button"
            onClick={() => setDuelType('tone')}
            className={`p-4 rounded-2xl border-2 text-left transition cursor-pointer ${
              duelType === 'tone'
                ? 'bg-amber-500 border-amber-500 text-white shadow-sm'
                : 'bg-slate-50 border-slate-200 text-slate-800 hover:border-amber-300'
            }`}
          >
            <div className="font-extrabold text-base">Đấu Thanh Điệu (Từng chữ)</div>
            <div
              className={`text-xs mt-0.5 ${
                duelType === 'tone' ? 'text-amber-50' : 'text-slate-500'
              }`}
            >
              Nhận diện đúng thanh điệu từng chữ trong từ
            </div>
          </button>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-3">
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
            onClick={handleStart}
            className="inline-flex items-center gap-2 px-6 py-3 rounded-2xl bg-indigo-600 hover:bg-indigo-700 text-white text-sm font-extrabold shadow transition cursor-pointer"
          >
            <Play className="w-4 h-4" />
            <span>Bắt đầu Kéo Co ({totalRounds} lượt)</span>
          </button>
        </div>
      </div>
    );
  }

  if (phase === 'finished') {
    let winnerLabel = 'Hòa nhau!';
    if (ropePos > 0) {
      winnerLabel = 'Đội Đỏ thắng!';
    } else if (ropePos < 0) {
      winnerLabel = opponentMode === 'vs_ai' ? 'Máy (Đội Xanh) thắng!' : 'Đội Xanh thắng!';
    } else if (scoreRed !== scoreBlue) {
      winnerLabel = scoreRed > scoreBlue ? 'Đội Đỏ thắng điểm!' : 'Đội Xanh thắng điểm!';
    }

    return (
      <div className="bg-white rounded-3xl p-6 sm:p-8 border border-indigo-100 shadow-sm space-y-6 text-center">
        <div className="w-16 h-16 rounded-3xl bg-amber-100 text-amber-600 flex items-center justify-center mx-auto">
          <Trophy className="w-9 h-9" />
        </div>
        <div className="space-y-1">
          <div className="text-xs font-extrabold uppercase tracking-wider text-amber-600">
            Kết thúc trận kéo co
          </div>
          <h2 className="text-2xl sm:text-3xl font-black text-indigo-950">{winnerLabel}</h2>
          <p className="text-sm text-slate-600">
            Vạch dây: <strong>{ropePos > 0 ? `+${ropePos}` : ropePos}</strong> • Điểm Đội Đỏ:{' '}
            <strong>{scoreRed}</strong> — Điểm Đội Xanh: <strong>{scoreBlue}</strong>
          </p>
        </div>

        <div className="flex flex-wrap items-center justify-center gap-3">
          <button
            type="button"
            onClick={handleStart}
            className="inline-flex items-center gap-2 px-5 py-3 rounded-2xl bg-indigo-600 hover:bg-indigo-700 text-white text-sm font-bold transition cursor-pointer"
          >
            <RotateCcw className="w-4 h-4" />
            <span>Kéo lại trận mới</span>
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

  const markerPercent = 50 + (ropePos / WIN_THRESHOLD) * 38;

  return (
    <div className="bg-white rounded-3xl p-5 sm:p-7 border border-indigo-100 shadow-sm space-y-5">
      <div className="grid grid-cols-3 items-center gap-2">
        <div
          className={`rounded-2xl p-3 border-2 transition ${
            activeSide === 'red' && phase === 'playing'
              ? 'bg-rose-50 border-rose-500 shadow-2xs'
              : 'bg-slate-50 border-slate-200'
          }`}
        >
          <div className="text-xs font-black uppercase text-rose-700">Đội Đỏ (+5)</div>
          <div className="text-xl font-black text-indigo-950">{scoreRed} điểm</div>
        </div>

        <div className="text-center space-y-1">
          <div className="text-xs font-extrabold uppercase tracking-wider text-indigo-600">
            Lượt {roundIndex + 1}/{totalRounds}
          </div>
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

        <div
          className={`rounded-2xl p-3 border-2 text-right transition ${
            activeSide === 'blue' && phase === 'playing'
              ? 'bg-sky-50 border-sky-500 shadow-2xs'
              : 'bg-slate-50 border-slate-200'
          }`}
        >
          <div className="text-xs font-black uppercase text-sky-700">
            {opponentMode === 'vs_ai' ? 'Máy (-5)' : 'Đội Xanh (-5)'}
          </div>
          <div className="text-xl font-black text-indigo-950">{scoreBlue} điểm</div>
        </div>
      </div>

      <div className="rounded-2xl bg-slate-900 text-white p-4 space-y-2">
        <div className="flex items-center justify-between text-xs font-extrabold">
          <span className="text-sky-300">◀ Xanh ({ropePos < 0 ? ropePos : 0})</span>
          <span className="text-amber-300">Vạch dây: {ropePos > 0 ? `+${ropePos}` : ropePos}</span>
          <span className="text-rose-300">Đỏ ({ropePos > 0 ? `+${ropePos}` : 0}) ▶</span>
        </div>
        <div className="relative h-4 rounded-full bg-slate-800 border border-slate-700 overflow-visible">
          <div className="absolute inset-y-0 left-1/2 w-0.5 bg-amber-300/60 -translate-x-1/2" />
          <div
            style={{ left: `${markerPercent}%` }}
            className="absolute top-1/2 -translate-x-1/2 -translate-y-1/2 w-6 h-6 rounded-full bg-amber-400 border-2 border-white shadow-md transition-all duration-300 flex items-center justify-center text-[10px] font-black text-slate-950"
          >
            <Sparkles className="w-3.5 h-3.5" />
          </div>
        </div>
      </div>

      <div className="flex flex-wrap items-center justify-end gap-2">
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
          onClick={() => setPhase('setup')}
          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-semibold transition cursor-pointer"
        >
          <RotateCcw className="w-3.5 h-3.5" />
          <span>Cài đặt</span>
        </button>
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

      <div className="rounded-3xl bg-gradient-to-br from-indigo-50 via-white to-amber-50 border border-indigo-100 p-6 flex flex-col items-center text-center space-y-2">
        <div className="text-xs font-extrabold uppercase tracking-wider text-indigo-600">
          Chủ đề: {question?.category} •{' '}
          {question?.duelType === 'tone'
            ? `Nhận diện thanh điệu (${question?.targetTones?.length || 1} chữ)`
            : 'Đoán nghĩa từ vựng'}
        </div>

        <div className="text-5xl sm:text-6xl font-black text-indigo-950 py-1">
          {question?.hanzi}
        </div>

        {question?.duelType === 'meaning' && (!hidePinyin || phase === 'answered') && question?.pinyin && (
          <div className="text-base font-bold text-sky-700">{question.pinyin}</div>
        )}

        {phase === 'answered' && (
          <div className="text-sm font-extrabold text-emerald-700">
            {question?.pinyin} • {question?.meaning}
          </div>
        )}

        {question?.hanzi && (
          <div className="pt-1">
            <button
              type="button"
              onClick={() => speakChinese(question.hanzi)}
              className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-bold transition cursor-pointer"
            >
              <Volume2 className="w-4 h-4" />
              <span>Nghe phát âm</span>
            </button>
          </div>
        )}
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
        {question?.choices?.map((opt, idx) => {
          const isChosen = selectedIdx === idx;
          let cardClass =
            'bg-slate-50 hover:bg-indigo-50 border-slate-200 text-indigo-950';

          if (phase === 'answered') {
            if (opt.isCorrect) {
              cardClass = 'bg-emerald-50 border-emerald-500 text-emerald-950';
            } else if (isChosen) {
              cardClass = 'bg-rose-50 border-rose-400 text-rose-900';
            } else {
              cardClass = 'bg-slate-50 border-slate-200 text-slate-400 opacity-70';
            }
          }

          const canClick =
            phase === 'playing' && !(opponentMode === 'vs_ai' && activeSide === 'blue');

          return (
            <button
              key={opt.key}
              type="button"
              disabled={!canClick}
              onClick={() => handleChooseOption(idx)}
              className={`rounded-2xl border-2 p-4 text-left transition flex items-center justify-between gap-3 ${
                canClick ? 'cursor-pointer' : 'cursor-default'
              } ${cardClass}`}
            >
              <div className="flex items-center gap-3 min-w-0">
                <span className="w-8 h-8 rounded-xl bg-indigo-600 text-white text-xs font-black flex items-center justify-center shrink-0">
                  {OPTION_LABELS[idx]}
                </span>
                <div className="min-w-0">
                  <div className="text-base font-black">{opt.primary}</div>
                  {opt.secondary && (
                    <div className="text-xs text-slate-600 truncate">{opt.secondary}</div>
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
              {Math.abs(ropePos) >= WIN_THRESHOLD || roundIndex + 1 >= totalRounds
                ? 'Xem kết quả chung cuộc'
                : 'Lượt kéo tiếp theo'}
            </span>
          </button>
        </div>
      )}
    </div>
  );
}