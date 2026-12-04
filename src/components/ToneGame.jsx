import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Volume2, ArrowRight, RotateCcw, Eye, EyeOff, CheckCircle2, XCircle } from 'lucide-react';
import { speakChinese, playSfx } from '../utils/soundEffects';
import { shuffleArray, fireCelebration } from '../utils/gameHelpers';
import { DEFAULT_GAME_CONFIG } from '../config/gameConfig';
import GameSummaryModal from './GameSummaryModal';

const TONE_DEFINITIONS = [
  {
    tone: 1,
    label: 'Thanh 1 (ˉ)',
    name: 'Âm cao bằng',
    hint: 'Cao, đều, phẳng như đường thẳng ngang',
    sample: 'mā (妈)',
    badgeClass: 'bg-sky-50 border-sky-200 text-sky-900 hover:border-sky-500 hover:bg-sky-100/60',
  },
  {
    tone: 2,
    label: 'Thanh 2 (ˊ)',
    name: 'Âm đi lên',
    hint: 'Bắt đầu ở mức trung rồi vút lên cao',
    sample: 'má (麻)',
    badgeClass:
      'bg-emerald-50 border-emerald-200 text-emerald-900 hover:border-emerald-500 hover:bg-emerald-100/60',
  },
  {
    tone: 3,
    label: 'Thanh 3 (ˇ)',
    name: 'Âm trầm bổng',
    hint: 'Hạ xuống thấp rồi uốn cong đi lên',
    sample: 'mǎ (马)',
    badgeClass:
      'bg-amber-50 border-amber-200 text-amber-900 hover:border-amber-500 hover:bg-amber-100/60',
  },
  {
    tone: 4,
    label: 'Thanh 4 (ˋ)',
    name: 'Âm đi xuống',
    hint: 'Từ cao nhất rơi mạnh xuống thấp, dứt khoát',
    sample: 'mà (骂)',
    badgeClass:
      'bg-rose-50 border-rose-200 text-rose-900 hover:border-rose-500 hover:bg-rose-100/60',
  },
];

const TONE_CHAR_MAP = {
  'ā': 1, 'ē': 1, 'ī': 1, 'ō': 1, 'ū': 1, 'ǖ': 1,
  'á': 2, 'é': 2, 'í': 2, 'ó': 2, 'ú': 2, 'ǘ': 2,
  'ǎ': 3, 'ě': 3, 'ǐ': 3, 'ǒ': 3, 'ǔ': 3, 'ǚ': 3,
  'à': 4, 'è': 4, 'ì': 4, 'ò': 4, 'ù': 4, 'ǜ': 4,
};

function detectSyllableTone(syllable = '') {
  for (const ch of syllable) {
    if (TONE_CHAR_MAP[ch]) {
      return TONE_CHAR_MAP[ch];
    }
  }
  return null;
}

function extractSingleCharToneItems(pool = []) {
  const results = [];
  pool.forEach((item) => {
    const rawHanzi = String(item?.hanzi || '').trim();
    const rawPinyin = String(item?.pinyin || '').trim();
    if (!rawHanzi || !rawPinyin) return;

    const hanziChars = Array.from(rawHanzi.replace(/\s+/g, ''));
    const syllables = rawPinyin
      .split(/[\s']+/)
      .map((s) => s.trim())
      .filter(Boolean);

    // Chỉ lấy khi số chữ Hán khớp số âm tiết Pinyin để mỗi câu chỉ đọc đúng 1 chữ tương ứng
    if (hanziChars.length !== syllables.length) return;

    syllables.forEach((syl, idx) => {
      const tone = detectSyllableTone(syl);
      if (tone === 1 || tone === 2 || tone === 3 || tone === 4) {
        results.push({
          ...item,
          uid: `${item.id}-char-${idx}`,
          targetChar: hanziChars[idx],
          targetSyllable: syl,
          charIndex: idx,
          totalChars: hanziChars.length,
          tone,
        });
      }
    });
  });
  return results;
}

function buildToneQueue(tonePool = [], limit = 10, allowRepeat = true) {
  if (!tonePool.length) return [];
  const safeLimit = Math.max(1, Number(limit) || 10);
  const shuffled = shuffleArray(tonePool);

  if (!allowRepeat) {
    return shuffled.slice(0, Math.min(safeLimit, shuffled.length));
  }

  const queue = [];
  while (queue.length < safeLimit) {
    const chunk = shuffleArray(tonePool);
    for (const item of chunk) {
      queue.push(item);
      if (queue.length >= safeLimit) break;
    }
  }
  return queue;
}

export default function ToneGame({
  vocabPool = [],
  allVocab = [],
  questionLimit = DEFAULT_GAME_CONFIG.questionLimits.listen,
  allowRepeatIfShort = DEFAULT_GAME_CONFIG.allowRepeatIfShort,
  onAddScore,
  onChooseOtherMode,
}) {
  const [sessionKey, setSessionKey] = useState(0);
  const [questionIndex, setQuestionIndex] = useState(0);
  const [hideClueText, setHideClueText] = useState(false);
  const [feedback, setFeedback] = useState(null);
  const [isFinished, setIsFinished] = useState(false);
  const [sessionScore, setSessionScore] = useState(0);
  const [correctCount, setCorrectCount] = useState(0);

  const speakTimerRef = useRef(null);

  const toneSourcePool = useMemo(() => {
    const fromFiltered = extractSingleCharToneItems(vocabPool);
    if (fromFiltered.length >= 4) return fromFiltered;
    return extractSingleCharToneItems(allVocab);
  }, [vocabPool, allVocab]);

  const questions = useMemo(
    () => buildToneQueue(toneSourcePool, questionLimit, allowRepeatIfShort),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [toneSourcePool, questionLimit, allowRepeatIfShort, sessionKey]
  );

  const currentItem = questions[questionIndex] || null;

  const startNewSession = () => {
    if (speakTimerRef.current) clearTimeout(speakTimerRef.current);
    setQuestionIndex(0);
    setFeedback(null);
    setIsFinished(false);
    setSessionScore(0);
    setCorrectCount(0);
    setSessionKey((k) => k + 1);
  };

  useEffect(() => {
    setQuestionIndex(0);
    setFeedback(null);
    setIsFinished(false);
    setSessionScore(0);
    setCorrectCount(0);
  }, [vocabPool, allVocab, questionLimit]);

  useEffect(() => {
    if (isFinished || !currentItem) return;
    if (speakTimerRef.current) clearTimeout(speakTimerRef.current);
    speakTimerRef.current = setTimeout(() => {
      speakChinese(currentItem.targetChar, 0.85);
    }, 200);

    return () => {
      if (speakTimerRef.current) clearTimeout(speakTimerRef.current);
    };
  }, [currentItem, isFinished]);

  if (!questions.length) {
    return (
      <div className="bg-white rounded-3xl p-8 border border-indigo-100 text-center max-w-xl mx-auto space-y-2">
        <div className="text-base font-bold text-slate-700">
          Chưa có chữ Hán có dấu thanh Pinyin (1–4) khớp số âm tiết để luyện nghe thanh điệu.
        </div>
        <p className="text-xs text-slate-500">
          Hãy kiểm tra cột chữ Hán và Pinyin trong kho từ vựng.
        </p>
      </div>
    );
  }

  if (isFinished) {
    return (
      <GameSummaryModal
        title="Hoàn thành Nhận diện Thanh điệu!"
        scoreEarned={sessionScore}
        correctCount={correctCount}
        totalQuestions={questions.length}
        onRestart={startNewSession}
        onChooseOtherMode={onChooseOtherMode}
      />
    );
  }

  if (!currentItem) return null;

  const handleSelectTone = (toneNumber) => {
    if (feedback || isFinished) return;

    const matchedToneInfo = TONE_DEFINITIONS.find((t) => t.tone === currentItem.tone);

    if (toneNumber === currentItem.tone) {
      playSfx('correct');
      fireCelebration();
      setFeedback({
        correct: true,
        chosenTone: toneNumber,
        message: `Chính xác! Chữ "${currentItem.targetChar}" (${currentItem.targetSyllable}) thuộc ${matchedToneInfo?.label} (${matchedToneInfo?.name}).`,
      });
      setSessionScore((s) => s + 15);
      setCorrectCount((c) => c + 1);
      onAddScore(15);
    } else {
      playSfx('wrong');
      setFeedback({
        correct: false,
        chosenTone: toneNumber,
        message: `Chưa đúng rồi! Chữ "${currentItem.targetChar}" (${currentItem.targetSyllable}) thuộc ${matchedToneInfo?.label} (${matchedToneInfo?.name}).`,
      });
    }
  };

  const handleNext = () => {
    const nextIdx = questionIndex + 1;
    if (nextIdx >= questions.length) {
      setIsFinished(true);
      return;
    }
    setQuestionIndex(nextIdx);
    setFeedback(null);
  };

  const progressPercent = Math.round(
    ((questionIndex + (feedback?.correct ? 1 : 0)) / questions.length) * 100
  );

  return (
    <div className="bg-white rounded-3xl p-6 sm:p-8 border border-indigo-100 shadow-sm max-w-2xl mx-auto text-center space-y-6">
      <div className="space-y-2 text-left">
        <div className="flex items-center justify-between text-xs font-semibold text-slate-600">
          <span className="uppercase tracking-wider text-indigo-500">
            Câu {questionIndex + 1} / {questions.length}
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

      <div className="flex items-center justify-between gap-2">
        <span className="text-xs font-semibold uppercase tracking-wider text-indigo-500">
          Nghe 1 chữ &amp; chọn thanh điệu (1, 2, 3, 4)
        </span>
        <button
          type="button"
          onClick={() => setHideClueText((v) => !v)}
          className="inline-flex items-center gap-1.5 text-xs font-semibold px-3 py-1.5 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-700 cursor-pointer"
        >
          {hideClueText ? <Eye className="w-3.5 h-3.5" /> : <EyeOff className="w-3.5 h-3.5" />}
          <span>{hideClueText ? 'Hiện chữ gợi ý' : 'Ẩn chữ (Luyện tai thuần túy)'}</span>
        </button>
      </div>

      <div className="flex flex-col items-center gap-3 py-2">
        <button
          type="button"
          onClick={() => speakChinese(currentItem.targetChar, 0.8)}
          className="w-24 h-24 rounded-full bg-linear-to-tr from-indigo-500 to-sky-400 text-white flex items-center justify-center shadow-lg hover:scale-105 transition cursor-pointer"
          title="Bấm để nghe phát âm chữ này"
        >
          <Volume2 className="w-11 h-11" />
        </button>

        <p className="text-xs sm:text-sm text-slate-500">
          Hệ thống chỉ đọc đúng 1 chữ — hãy nghe và chọn thanh điệu của chữ đó:
        </p>

        {!hideClueText ? (
          <div className="space-y-1">
            <div className="text-5xl font-extrabold text-indigo-950">{currentItem.targetChar}</div>
            <div className="text-xs font-semibold text-slate-500">
              Thuộc từ: <strong className="text-slate-700">{currentItem.hanzi}</strong> ({currentItem.meaning})
            </div>
            {feedback && (
              <div className="text-xs font-bold text-sky-700 mt-1">
                Pinyin chữ này: {currentItem.targetSyllable} • Pinyin cả từ: {currentItem.pinyin}
              </div>
            )}
          </div>
        ) : (
          <div className="px-4 py-2 rounded-2xl bg-slate-100 text-slate-600 text-xs font-semibold">
            {feedback
              ? `${currentItem.targetChar} (${currentItem.targetSyllable}) — thuộc từ ${currentItem.hanzi}`
              : 'Đang ẩn chữ — hãy lắng nghe kỹ ngữ điệu rồi chọn thanh!'}
          </div>
        )}
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5 max-w-xl mx-auto">
        {TONE_DEFINITIONS.map((item) => {
          const isChosen = feedback?.chosenTone === item.tone;
          const isAnswer = feedback && currentItem.tone === item.tone;

          let stateStyle = item.badgeClass;
          if (isAnswer) {
            stateStyle =
              'bg-emerald-100 border-emerald-500 text-emerald-950 ring-2 ring-emerald-300';
          } else if (isChosen && !feedback.correct) {
            stateStyle = 'bg-rose-100 border-rose-500 text-rose-950 ring-2 ring-rose-300';
          }

          return (
            <button
              key={item.tone}
              type="button"
              disabled={Boolean(feedback)}
              onClick={() => handleSelectTone(item.tone)}
              className={`p-4 rounded-2xl border-2 text-left transition flex items-start justify-between gap-2 cursor-pointer disabled:cursor-default ${stateStyle}`}
            >
              <div>
                <div className="font-extrabold text-base">{item.label}</div>
                <div className="text-xs font-semibold opacity-90">{item.name}</div>
                <div className="text-[11px] opacity-75 mt-1">{item.hint}</div>
              </div>
              <span className="text-xs font-bold px-2 py-1 rounded-lg bg-white/80 shrink-0">
                {item.sample}
              </span>
            </button>
          );
        })}
      </div>

      {feedback && (
        <div
          className={`p-4 rounded-2xl border flex items-center justify-between gap-3 text-left ${
            feedback.correct
              ? 'bg-emerald-50 border-emerald-200 text-emerald-800'
              : 'bg-rose-50 border-rose-200 text-rose-800'
          }`}
        >
          <div className="flex items-center gap-2.5 text-xs sm:text-sm font-semibold">
            {feedback.correct ? (
              <CheckCircle2 className="w-5 h-5 text-emerald-600 shrink-0" />
            ) : (
              <XCircle className="w-5 h-5 text-rose-600 shrink-0" />
            )}
            <span>{feedback.message}</span>
          </div>

          <button
            type="button"
            onClick={handleNext}
            className={`inline-flex items-center gap-1 px-4 py-2 rounded-xl text-white text-xs sm:text-sm font-semibold cursor-pointer shrink-0 ${
              feedback.correct
                ? 'bg-emerald-600 hover:bg-emerald-700'
                : 'bg-rose-600 hover:bg-rose-700'
            }`}
          >
            <span>{questionIndex + 1 >= questions.length ? 'Xem tổng kết' : 'Câu tiếp'}</span>
            <ArrowRight className="w-4 h-4" />
          </button>
        </div>
      )}
    </div>
  );
}