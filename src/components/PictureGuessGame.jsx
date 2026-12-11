import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  Image as ImageIcon,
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

const ROUND_SECONDS = 20;
const OPTION_LABELS = ['A', 'B', 'C', 'D'];

const VAGUE_PLACEHOLDER_EMOJIS = new Set([
  '🖼',
  '🖼️',
  '❓',
  '❔',
  '❗',
  '❕',
  '🎯',
  '📝',
  '🔤',
  '🔠',
  '📌',
  '📍',
  '✨',
  '💡',
  '🔸',
  '🔹',
  '▪️',
  '▫️',
  '⚪',
  '⚫',
]);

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
      'emoji',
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

function hasClearEmoji(emojiStr) {
  const cleaned = (emojiStr || '').trim();
  if (!cleaned) return false;
  if (VAGUE_PLACEHOLDER_EMOJIS.has(cleaned)) return false;
  // Loại trừ các chuỗi chỉ là ký tự ASCII/chữ cái/số
  if (/^[a-zA-Z0-9\s_-]+$/.test(cleaned)) return false;
  return true;
}

function pickFromTieredPools(pools, usedKeys) {
  for (const pool of pools) {
    if (!Array.isArray(pool) || pool.length === 0) continue;
    const unseen = pool.filter(
      (item, idx) =>
        !usedKeys.has(`pic:${toReadableText(item?.id) || toReadableText(item?.hanzi) || idx}`)
    );
    if (unseen.length > 0) {
      return unseen[Math.floor(Math.random() * unseen.length)];
    }
    return pool[Math.floor(Math.random() * pool.length)];
  }
  return null;
}

function buildPictureQuestion({ vocabPool, allVocab, usedKeys }) {
  const activePool =
    Array.isArray(vocabPool) && vocabPool.length > 0
      ? vocabPool
      : Array.isArray(allVocab) && allVocab.length > 0
        ? allVocab
        : INITIAL_VOCAB;

  const fullBank =
    Array.isArray(allVocab) && allVocab.length > 0 ? allVocab : INITIAL_VOCAB;

  const validActive = activePool.filter((item) => toReadableText(item?.hanzi).length > 0);
  const validFull = fullBank.filter((item) => toReadableText(item?.hanzi).length > 0);

  const clearActive = validActive.filter((item) => hasClearEmoji(toReadableText(item?.emoji)));
  const clearFull = validFull.filter((item) => hasClearEmoji(toReadableText(item?.emoji)));

  // Ưu tiên: 1) từ có emoji rõ trong vocabPool -> 2) từ có emoji rõ trong kho chung -> 3) vocabPool -> 4) kho chung
  const chosen =
    pickFromTieredPools(
      [clearActive, clearFull, validActive, validFull, INITIAL_VOCAB],
      usedKeys
    ) || INITIAL_VOCAB[0];

  const hanzi = toReadableText(chosen?.hanzi) || '你好';
  usedKeys.add(`pic:${toReadableText(chosen?.id) || hanzi}`);

  const pinyin = toReadableText(chosen?.pinyin) || 'nǐ hǎo';
  const meaning = toReadableText(chosen?.meaning) || 'Từ vựng tiếng Trung';
  const rawEmoji = toReadableText(chosen?.emoji);
  const emoji = hasClearEmoji(rawEmoji) ? rawEmoji : rawEmoji || '🖼️';
  const category = toReadableText(chosen?.category) || 'Kho từ vựng';

  const choices = [
    {
      hanzi,
      pinyin,
      isCorrect: true,
    },
  ];
  const seenHanzi = new Set([hanzi]);

  for (const item of shuffleArray(fullBank)) {
    const hz = toReadableText(item?.hanzi);
    if (hz && !seenHanzi.has(hz)) {
      seenHanzi.add(hz);
      choices.push({
        hanzi: hz,
        pinyin: toReadableText(item?.pinyin),
        isCorrect: false,
      });
      if (choices.length >= 4) break;
    }
  }

  const targetChars = Array.from(hanzi).filter((ch) => !/\s/.test(ch));
  const distractorChars = [];
  const usedCharSet = new Set(targetChars);

  for (const item of shuffleArray(fullBank)) {
    for (const ch of Array.from(toReadableText(item?.hanzi))) {
      if (!/\s/.test(ch) && !usedCharSet.has(ch)) {
        usedCharSet.add(ch);
        distractorChars.push(ch);
        if (distractorChars.length >= 8) break;
      }
    }
    if (distractorChars.length >= 8) break;
  }

  const charBank = shuffleArray([
    ...targetChars.map((ch, idx) => ({ id: `t-${idx}-${ch}`, char: ch })),
    ...distractorChars.slice(0, Math.max(4, 10 - targetChars.length)).map((ch, idx) => ({
      id: `d-${idx}-${ch}`,
      char: ch,
    })),
  ]);

  return {
    hanzi,
    pinyin,
    meaning,
    emoji,
    category,
    targetChars,
    choices: shuffleArray(choices),
    charBank,
  };
}

export default function PictureGuessGame({
  vocabPool = [],
  allVocab = [],
  questionLimit = DEFAULT_GAME_CONFIG.questionLimits.listen,
  onAddScore,
  onChooseOtherMode,
}) {
  const [answerStyle, setAnswerStyle] = useState('mcq'); // 'mcq' | 'assemble'
  const [hideMeaning, setHideMeaning] = useState(true);
  const [hidePinyin, setHidePinyin] = useState(true);

  const [phase, setPhase] = useState('setup'); // 'setup' | 'playing' | 'answered' | 'finished'
  const [roundIndex, setRoundIndex] = useState(0);
  const [question, setQuestion] = useState(null);
  const [score, setScore] = useState(0);
  const [streak, setStreak] = useState(0);
  const [correctCount, setCorrectCount] = useState(0);
  const [timeLeft, setTimeLeft] = useState(ROUND_SECONDS);

  const [selectedChoiceIdx, setSelectedChoiceIdx] = useState(null);
  const [pickedTiles, setPickedTiles] = useState([]);
  const [statusMessage, setStatusMessage] = useState('');
  const [statusTone, setStatusTone] = useState('neutral');

  const usedKeysRef = useRef(new Set());

  const totalRounds = Math.max(
    1,
    Number(questionLimit) || DEFAULT_GAME_CONFIG.questionLimits.listen || 8
  );

  const loadQuestion = useCallback(
    (nextIdx) => {
      const nextQ = buildPictureQuestion({
        vocabPool,
        allVocab,
        usedKeys: usedKeysRef.current,
      });
      setRoundIndex(nextIdx);
      setQuestion(nextQ);
      setSelectedChoiceIdx(null);
      setPickedTiles([]);
      setTimeLeft(ROUND_SECONDS);
      setPhase('playing');
      setStatusTone('neutral');
      setStatusMessage(
        `Câu ${nextIdx + 1}/${totalRounds}: Nhìn hình Emoji để đoán từ tiếng Trung!`
      );
    },
    [allVocab, totalRounds, vocabPool]
  );

  const handleStart = () => {
    usedKeysRef.current = new Set();
    setScore(0);
    setStreak(0);
    setCorrectCount(0);
    loadQuestion(0);
  };

  const finishWithResult = useCallback(
    (isCorrect, customMsg) => {
      if (phase !== 'playing' || !question) return;

      if (isCorrect) {
        const nextStreak = streak + 1;
        const pointsEarned = 100 + Math.min(4, nextStreak - 1) * 25;
        playSfx('correct');
        speakChinese(question.hanzi);

        setScore((s) => s + pointsEarned);
        setStreak(nextStreak);
        setCorrectCount((c) => c + 1);
        if (typeof onAddScore === 'function') {
          onAddScore(pointsEarned);
        }

        setPhase('answered');
        setStatusTone('success');
        setStatusMessage(
          customMsg ||
            `Chính xác! ${question.hanzi} (${question.pinyin}) — ${question.meaning} (+${pointsEarned} điểm)`
        );
      } else {
        playSfx('wrong');
        setStreak(0);
        setPhase('answered');
        setStatusTone('error');
        setStatusMessage(
          customMsg ||
            `Chưa đúng! Đáp án là ${question.hanzi} (${question.pinyin}) — ${question.meaning}`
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
    finishWithResult(
      false,
      `Hết giờ! Đáp án là ${question.hanzi} (${question.pinyin}) — ${question.meaning}`
    );
  }, [finishWithResult, phase, question, timeLeft]);

  const handleSelectMcq = useCallback(
    (idx) => {
      if (phase !== 'playing' || !question?.choices?.[idx]) return;
      setSelectedChoiceIdx(idx);
      finishWithResult(Boolean(question.choices[idx].isCorrect));
    },
    [finishWithResult, phase, question]
  );

  const handleToggleAssembleTile = (tileObj) => {
    if (phase !== 'playing' || !question) return;
    const alreadyPicked = pickedTiles.some((t) => t.id === tileObj.id);
    if (alreadyPicked) {
      setPickedTiles((prev) => prev.filter((t) => t.id !== tileObj.id));
      return;
    }

    const nextPicked = [...pickedTiles, tileObj];
    setPickedTiles(nextPicked);

    if (nextPicked.length === question.targetChars.length) {
      const assembledStr = nextPicked.map((t) => t.char).join('');
      const targetStr = question.targetChars.join('');
      if (assembledStr === targetStr) {
        finishWithResult(true);
      } else {
        finishWithResult(
          false,
          `Bạn ghép "${assembledStr}", đáp án đúng là ${question.hanzi} (${question.pinyin}) — ${question.meaning}`
        );
      }
    }
  };

  const handleUndoTile = () => {
    if (phase !== 'playing') return;
    setPickedTiles((prev) => prev.slice(0, -1));
  };

  useEffect(() => {
    const onKeyDown = (e) => {
      if (e.repeat || phase !== 'playing' || answerStyle !== 'mcq') return;
      const pressed = String(e.key || '').toUpperCase();
      const idxA = OPTION_LABELS.indexOf(pressed);
      const idxN = ['1', '2', '3', '4'].indexOf(pressed);
      const targetIdx = idxA !== -1 ? idxA : idxN;
      if (targetIdx !== -1 && question?.choices?.[targetIdx]) {
        e.preventDefault();
        handleSelectMcq(targetIdx);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [answerStyle, handleSelectMcq, phase, question]);

  const handleNext = () => {
    const nextIdx = roundIndex + 1;
    if (nextIdx >= totalRounds) {
      playSfx('powerup');
      fireCelebration();
      setPhase('finished');
      return;
    }
    loadQuestion(nextIdx);
  };

  if (phase === 'setup') {
    return (
      <div className="bg-white rounded-3xl p-6 sm:p-8 border border-indigo-100 shadow-sm space-y-6">
        <div className="space-y-1">
          <div className="inline-flex items-center gap-2 text-xs font-extrabold uppercase tracking-wider text-indigo-600">
            <ImageIcon className="w-4 h-4 text-amber-500" />
            <span>Sân khấu trình chiếu • Đuổi Hình Bắt Chữ</span>
          </div>
          <h2 className="text-2xl font-black text-indigo-950">
            Nhìn hình Emoji đoán từ tiếng Trung
          </h2>
          <p className="text-sm text-slate-500">
            Ưu tiên chọn các từ có Emoji rõ ràng trước khi lấy từ kho chung. Có thể ẩn nghĩa tiếng Việt hoặc Pinyin để tăng độ khó.
          </p>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <button
            type="button"
            onClick={() => setAnswerStyle('mcq')}
            className={`p-4 rounded-2xl border-2 text-left transition cursor-pointer ${
              answerStyle === 'mcq'
                ? 'bg-indigo-600 border-indigo-600 text-white shadow-sm'
                : 'bg-slate-50 border-slate-200 text-slate-800 hover:border-indigo-300'
            }`}
          >
            <div className="font-extrabold text-base">Trắc nghiệm 4 đáp án chữ Hán</div>
            <div
              className={`text-xs mt-0.5 ${
                answerStyle === 'mcq' ? 'text-indigo-100' : 'text-slate-500'
              }`}
            >
              Chọn nhanh A/B/C/D (hoặc bấm phím 1–4)
            </div>
          </button>

          <button
            type="button"
            onClick={() => setAnswerStyle('assemble')}
            className={`p-4 rounded-2xl border-2 text-left transition cursor-pointer ${
              answerStyle === 'assemble'
                ? 'bg-indigo-600 border-indigo-600 text-white shadow-sm'
                : 'bg-slate-50 border-slate-200 text-slate-800 hover:border-indigo-300'
            }`}
          >
            <div className="font-extrabold text-base">Ghép từng chữ Hán</div>
            <div
              className={`text-xs mt-0.5 ${
                answerStyle === 'assemble' ? 'text-indigo-100' : 'text-slate-500'
              }`}
            >
              Chọn đúng các chữ Hán từ ngân hàng ký tự để tạo từ
            </div>
          </button>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <button
            type="button"
            onClick={() => setHideMeaning((v) => !v)}
            className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-800 text-xs font-bold transition cursor-pointer"
          >
            {hideMeaning ? <Eye className="w-4 h-4" /> : <EyeOff className="w-4 h-4" />}
            <span>{hideMeaning ? 'Đang ẩn nghĩa Việt (Bấm để hiện)' : 'Đang hiện nghĩa Việt (Bấm để ẩn)'}</span>
          </button>

          <button
            type="button"
            onClick={() => setHidePinyin((v) => !v)}
            className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-800 text-xs font-bold transition cursor-pointer"
          >
            {hidePinyin ? <Eye className="w-4 h-4" /> : <EyeOff className="w-4 h-4" />}
            <span>{hidePinyin ? 'Đang ẩn Pinyin (Bấm để hiện)' : 'Đang hiện Pinyin (Bấm để ẩn)'}</span>
          </button>
        </div>

        <div className="flex justify-end">
          <button
            type="button"
            onClick={handleStart}
            className="inline-flex items-center gap-2 px-6 py-3 rounded-2xl bg-indigo-600 hover:bg-indigo-700 text-white text-sm font-extrabold shadow transition cursor-pointer"
          >
            <Play className="w-4 h-4" />
            <span>Bắt đầu Đuổi Hình Bắt Chữ ({totalRounds} câu)</span>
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
            Hoàn thành lượt chơi
          </div>
          <h2 className="text-2xl sm:text-3xl font-black text-indigo-950">
            Tổng điểm: {score} điểm
          </h2>
          <p className="text-sm text-slate-600">
            Trả lời đúng <strong>{correctCount}/{totalRounds}</strong> câu hỏi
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
            onClick={() => setHideMeaning((v) => !v)}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-semibold transition cursor-pointer"
          >
            {hideMeaning ? <Eye className="w-3.5 h-3.5" /> : <EyeOff className="w-3.5 h-3.5" />}
            <span>{hideMeaning ? 'Hiện nghĩa' : 'Ẩn nghĩa'}</span>
          </button>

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

      <div className="rounded-3xl bg-gradient-to-br from-indigo-50 via-amber-50/60 to-sky-50 border border-indigo-100 p-6 flex flex-col items-center text-center space-y-2">
        <div className="text-xs font-extrabold uppercase tracking-wider text-indigo-600">
          Chủ đề: {question?.category}
        </div>
        <div className="text-6xl sm:text-7xl py-2 select-none">{question?.emoji}</div>

        {(!hideMeaning || phase === 'answered') && (
          <div className="text-lg sm:text-xl font-black text-indigo-950">
            {question?.meaning}
          </div>
        )}

        {(!hidePinyin || phase === 'answered') && question?.pinyin && (
          <div className="text-sm font-bold text-sky-700">{question.pinyin}</div>
        )}

        {phase === 'answered' && (
          <div className="pt-1 flex items-center gap-2">
            <span className="text-2xl font-black text-emerald-700">{question?.hanzi}</span>
            <button
              type="button"
              onClick={() => question?.hanzi && speakChinese(question.hanzi)}
              className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl bg-white hover:bg-indigo-50 border border-indigo-200 text-indigo-700 text-xs font-bold transition cursor-pointer"
            >
              <Volume2 className="w-4 h-4" />
              <span>Nghe đọc</span>
            </button>
          </div>
        )}
      </div>

      {answerStyle === 'mcq' ? (
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          {question?.choices?.map((opt, idx) => {
            const isChosen = selectedChoiceIdx === idx;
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

            return (
              <button
                key={`mcq-${idx}`}
                type="button"
                disabled={phase !== 'playing'}
                onClick={() => handleSelectMcq(idx)}
                className={`rounded-2xl border-2 p-4 text-left transition flex items-center justify-between gap-3 ${
                  phase === 'playing' ? 'cursor-pointer' : 'cursor-default'
                } ${cardClass}`}
              >
                <div className="flex items-center gap-3 min-w-0">
                  <span className="w-8 h-8 rounded-xl bg-indigo-600 text-white text-xs font-black flex items-center justify-center shrink-0">
                    {OPTION_LABELS[idx]}
                  </span>
                  <div className="min-w-0">
                    <div className="text-xl font-black truncate">{opt.hanzi}</div>
                    {(!hidePinyin || phase === 'answered') && opt.pinyin && (
                      <div className="text-xs font-bold text-sky-700 truncate">
                        {opt.pinyin}
                      </div>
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
      ) : (
        <div className="space-y-4">
          <div className="rounded-2xl bg-slate-50 border border-slate-200 p-4 flex flex-wrap items-center justify-center gap-2">
            {question?.targetChars?.map((_, idx) => {
              const tile = pickedTiles[idx];
              return (
                <div
                  key={`slot-${idx}`}
                  className={`w-12 h-12 rounded-xl border-2 flex items-center justify-center text-xl font-black ${
                    tile
                      ? 'bg-indigo-600 border-indigo-600 text-white'
                      : 'bg-white border-dashed border-slate-300 text-slate-400'
                  }`}
                >
                  {tile ? tile.char : '?'}
                </div>
              );
            })}

            {phase === 'playing' && pickedTiles.length > 0 && (
              <button
                type="button"
                onClick={handleUndoTile}
                className="ml-2 inline-flex items-center gap-1 px-3 py-2 rounded-xl bg-slate-200 hover:bg-slate-300 text-slate-800 text-xs font-bold transition cursor-pointer"
              >
                <Delete className="w-4 h-4" />
                <span>Xóa 1 chữ</span>
              </button>
            )}
          </div>

          {phase === 'playing' && (
            <div className="grid grid-cols-5 gap-2">
              {question?.charBank?.map((tileObj) => {
                const isUsed = pickedTiles.some((t) => t.id === tileObj.id);
                return (
                  <button
                    key={tileObj.id}
                    type="button"
                    disabled={isUsed}
                    onClick={() => handleToggleAssembleTile(tileObj)}
                    className={`h-12 rounded-xl border-2 text-lg font-black transition ${
                      isUsed
                        ? 'bg-indigo-100 border-indigo-300 text-indigo-400 cursor-not-allowed'
                        : 'bg-white hover:bg-indigo-50 border-slate-200 text-indigo-950 cursor-pointer'
                    }`}
                  >
                    {tileObj.char}
                  </button>
                );
              })}
            </div>
          )}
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
                : 'Câu hỏi tiếp theo'}
            </span>
          </button>
        </div>
      )}
    </div>
  );
}