import React, { useEffect, useMemo, useState } from 'react';
import { Volume2, ArrowRight, RotateCcw } from 'lucide-react';
import { speakChinese, playSfx } from '../utils/soundEffects';
import { normalizePinyin, fireCelebration, shuffleArray } from '../utils/gameHelpers';
import {
  toReadableText,
  buildPinyinLookup,
  autoDetectHanziPinyin,
} from '../utils/pinyinLookup';
import { DEFAULT_GAME_CONFIG } from '../config/gameConfig';
import GameSummaryModal from './GameSummaryModal';

const TONE_MARKS = [
  'ā', 'á', 'ǎ', 'à',
  'ō', 'ó', 'ǒ', 'ò',
  'ē', 'é', 'ě', 'è',
  'ī', 'í', 'ǐ', 'ì',
  'ū', 'ú', 'ǔ', 'ù',
  'ǖ', 'ǘ', 'ǚ', 'ǜ',
];

function sanitizeExplicitPinyin(rawPinyin) {
  const cleaned = toReadableText(rawPinyin);
  if (!cleaned || cleaned.toLowerCase() === 'pinyin') return '';
  return cleaned;
}

function buildQuestionQueue(pool = [], limit = 10, allowRepeat = true) {
  if (!pool.length) return [];
  const safeLimit = Math.max(1, Number(limit) || 10);
  const shuffled = shuffleArray(pool);

  if (!allowRepeat) {
    return shuffled.slice(0, Math.min(safeLimit, shuffled.length));
  }

  const queue = [];
  while (queue.length < safeLimit) {
    const chunk = shuffleArray(pool);
    for (const item of chunk) {
      queue.push(item);
      if (queue.length >= safeLimit) break;
    }
  }
  return queue;
}

export default function TypingPinyinGame({
  vocabPool = [],
  allVocab = [],
  questionLimit = DEFAULT_GAME_CONFIG.questionLimits.typing,
  allowRepeatIfShort = DEFAULT_GAME_CONFIG.allowRepeatIfShort,
  onAddScore,
  onChooseOtherMode,
}) {
  const [sessionKey, setSessionKey] = useState(0);
  const [typingIndex, setTypingIndex] = useState(0);
  const [userInput, setUserInput] = useState('');
  const [typingStatus, setTypingStatus] = useState(null); // 'correct' | 'wrong' | null
  const [isFinished, setIsFinished] = useState(false);
  const [sessionScore, setSessionScore] = useState(0);
  const [correctCount, setCorrectCount] = useState(0);

  const pinyinLookup = useMemo(
    () => buildPinyinLookup({ vocabPool, allVocab }),
    [allVocab, vocabPool]
  );

  const questions = useMemo(
    () => buildQuestionQueue(vocabPool, questionLimit, allowRepeatIfShort),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [vocabPool, questionLimit, allowRepeatIfShort, sessionKey]
  );

  const startNewSession = () => {
    setTypingIndex(0);
    setUserInput('');
    setTypingStatus(null);
    setIsFinished(false);
    setSessionScore(0);
    setCorrectCount(0);
    setSessionKey((k) => k + 1);
  };

  useEffect(() => {
    setTypingIndex(0);
    setUserInput('');
    setTypingStatus(null);
    setIsFinished(false);
    setSessionScore(0);
    setCorrectCount(0);
  }, [vocabPool, questionLimit]);

  if (!questions.length) return null;

  if (isFinished) {
    return (
      <GameSummaryModal
        title="Hoàn thành Gõ Pinyin / Nghĩa!"
        scoreEarned={sessionScore}
        correctCount={correctCount}
        totalQuestions={questions.length}
        onRestart={startNewSession}
        onChooseOtherMode={onChooseOtherMode}
      />
    );
  }

  const currentTypingWord = questions[typingIndex];
  if (!currentTypingWord) return null;

  const displayHanzi = toReadableText(currentTypingWord.hanzi);
  const displayMeaning = toReadableText(currentTypingWord.meaning);
  const resolvedPinyin =
    sanitizeExplicitPinyin(currentTypingWord.pinyin) ||
    autoDetectHanziPinyin(displayHanzi, pinyinLookup);
  const resolvedPinyinPlain =
    normalizePinyin(resolvedPinyin) ||
    normalizePinyin(currentTypingWord.pinyinPlain);

  const progressPercent = Math.round(
    ((typingIndex + (typingStatus === 'correct' ? 1 : 0)) / questions.length) * 100
  );

  const handleCheckTyping = (e) => {
    e.preventDefault();
    if (!currentTypingWord || !userInput.trim() || typingStatus === 'correct') return;
    const cleanGuess = normalizePinyin(userInput);
    const matchPinyin =
      Boolean(resolvedPinyinPlain) && cleanGuess === resolvedPinyinPlain;
    const matchMeaning =
      Boolean(displayMeaning) &&
      userInput.trim().toLowerCase() === displayMeaning.toLowerCase();

    if (matchPinyin || matchMeaning) {
      playSfx('correct');
      fireCelebration();
      setTypingStatus('correct');
      setSessionScore((s) => s + 15);
      setCorrectCount((c) => c + 1);
      onAddScore(15);
      if (displayHanzi) speakChinese(displayHanzi);
    } else {
      playSfx('wrong');
      setTypingStatus('wrong');
    }
  };

  const handleNextTyping = () => {
    const nextIdx = typingIndex + 1;
    if (nextIdx >= questions.length) {
      setIsFinished(true);
      return;
    }
    setTypingIndex(nextIdx);
    setUserInput('');
    setTypingStatus(null);
  };

  return (
    <div className="bg-white rounded-3xl p-6 sm:p-8 border border-indigo-100 shadow-sm max-w-2xl mx-auto text-center space-y-6">
      {/* Thanh tiến độ số câu của lượt */}
      <div className="space-y-2 text-left">
        <div className="flex items-center justify-between text-xs font-semibold text-slate-600">
          <span className="uppercase tracking-wider text-indigo-500">
            Câu {typingIndex + 1} / {questions.length}
          </span>
          <button
            type="button"
            onClick={startNewSession}
            className="inline-flex items-center gap-1 text-slate-500 hover:text-indigo-600 cursor-pointer"
          >
            <RotateCcw className="w-3.5 h-3.5" /> Làm lại lượt
          </button>
        </div>
        <div className="w-full h-2 rounded-full bg-slate-100 overflow-hidden">
          <div
            className="h-full bg-indigo-600 transition-all duration-300"
            style={{ width: `${progressPercent}%` }}
          />
        </div>
      </div>

      <div className="text-xs font-semibold uppercase tracking-wider text-indigo-500">
        Gõ Pinyin (có hoặc không dấu) hoặc nghĩa tiếng Việt
      </div>

      <div className="space-y-2">
        <div className="text-6xl">{currentTypingWord.emoji}</div>
        <div className="text-5xl font-extrabold text-indigo-950 tracking-wide">
          {displayHanzi}
        </div>
        <button
          type="button"
          onClick={() => displayHanzi && speakChinese(displayHanzi)}
          className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-sky-50 text-sky-700 text-xs font-semibold cursor-pointer"
        >
          <Volume2 className="w-3.5 h-3.5" /> Nghe phát âm
        </button>
      </div>

      <div className="flex flex-wrap justify-center gap-1.5">
        {TONE_MARKS.map((mark) => (
          <button
            key={mark}
            type="button"
            onClick={() => setUserInput((prev) => prev + mark)}
            className="w-8 h-8 rounded-lg bg-slate-100 hover:bg-indigo-100 text-slate-700 font-medium text-sm cursor-pointer"
          >
            {mark}
          </button>
        ))}
      </div>

      <form onSubmit={handleCheckTyping} className="flex flex-col sm:flex-row gap-3">
        <input
          type="text"
          value={userInput}
          onChange={(e) => {
            setUserInput(e.target.value);
            setTypingStatus(null);
          }}
          placeholder="Ví dụ: pingguo hoặc Quả táo"
          className="flex-1 px-4 py-3 rounded-2xl border-2 border-slate-200 focus:border-indigo-500 outline-none text-base"
        />
        <button
          type="submit"
          className="px-6 py-3 rounded-2xl bg-indigo-600 hover:bg-indigo-700 text-white font-semibold cursor-pointer"
        >
          Kiểm tra
        </button>
      </form>

      {typingStatus === 'correct' && (
        <div className="p-4 rounded-2xl bg-emerald-50 border border-emerald-200 text-emerald-800 flex items-center justify-between gap-3">
          <div className="text-left text-sm font-semibold">
            Chính xác! {displayHanzi}
            {resolvedPinyin && (
              <>
                {' — '}
                <span className="text-sky-700">{resolvedPinyin}</span>
              </>
            )}{' '}
            ({displayMeaning})
          </div>
          <button
            onClick={handleNextTyping}
            className="inline-flex items-center gap-1 px-4 py-2 rounded-xl bg-emerald-600 text-white text-sm font-semibold cursor-pointer shrink-0"
          >
            {typingIndex + 1 >= questions.length ? 'Xem tổng kết' : 'Từ tiếp'}{' '}
            <ArrowRight className="w-4 h-4" />
          </button>
        </div>
      )}

      {typingStatus === 'wrong' && (
        <div className="p-4 rounded-2xl bg-rose-50 border border-rose-200 text-rose-800 flex items-center justify-between gap-3">
          <div className="text-left text-sm">
            Thử lại nhé! Đáp án:{' '}
            {resolvedPinyin && <strong>{resolvedPinyin}</strong>}
            {resolvedPinyin && displayMeaning ? ' ' : ''}({displayMeaning})
          </div>
          <button
            onClick={handleNextTyping}
            className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl bg-rose-600 text-white text-xs font-semibold cursor-pointer shrink-0"
          >
            {typingIndex + 1 >= questions.length ? 'Tổng kết' : 'Bỏ qua'}{' '}
            <ArrowRight className="w-3.5 h-3.5" />
          </button>
        </div>
      )}
    </div>
  );
}