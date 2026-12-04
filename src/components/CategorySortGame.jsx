import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  FolderKanban,
  Volume2,
  ArrowRight,
  RotateCcw,
  Eye,
  EyeOff,
  CheckCircle2,
  XCircle,
} from 'lucide-react';
import { speakChinese, playSfx } from '../utils/soundEffects';
import { shuffleArray, fireCelebration } from '../utils/gameHelpers';
import { DEFAULT_GAME_CONFIG } from '../config/gameConfig';
import GameSummaryModal from './GameSummaryModal';

const BUCKET_STYLES = [
  'bg-sky-50 border-sky-200 text-sky-950 hover:border-sky-500 hover:bg-sky-100/70',
  'bg-emerald-50 border-emerald-200 text-emerald-950 hover:border-emerald-500 hover:bg-emerald-100/70',
  'bg-amber-50 border-amber-200 text-amber-950 hover:border-amber-500 hover:bg-amber-100/70',
];

function buildCategorySortQueue(allPool = [], limit = 10, allowRepeat = true) {
  const validItems = allPool.filter((item) => item && item.hanzi && (item.category || 'Chung'));
  if (!validItems.length) return [];

  const safeLimit = Math.max(1, Number(limit) || 10);
  const distinctCategories = Array.from(
    new Set(validItems.map((item) => item.category || 'Chung'))
  );

  // Cần ít nhất 2 chủ đề để tạo trò chơi phân loại
  if (distinctCategories.length < 2) return [];

  const rawItems = [];
  if (!allowRepeat) {
    rawItems.push(...shuffleArray(validItems).slice(0, Math.min(safeLimit, validItems.length)));
  } else {
    while (rawItems.length < safeLimit) {
      const chunk = shuffleArray(validItems);
      for (const item of chunk) {
        rawItems.push(item);
        if (rawItems.length >= safeLimit) break;
      }
    }
  }

  return rawItems.map((target, idx) => {
    const targetCat = target.category || 'Chung';
    const otherCats = shuffleArray(distinctCategories.filter((c) => c !== targetCat));
    const bucketCount = Math.min(3, distinctCategories.length);
    const chosenBuckets = shuffleArray([
      targetCat,
      ...otherCats.slice(0, Math.max(0, bucketCount - 1)),
    ]);

    return {
      uid: `sort-${target.id}-${idx}`,
      target,
      targetCategory: targetCat,
      buckets: chosenBuckets,
    };
  });
}

export default function CategorySortGame({
  allVocab = [],
  questionLimit = DEFAULT_GAME_CONFIG.questionLimits.listen,
  allowRepeatIfShort = DEFAULT_GAME_CONFIG.allowRepeatIfShort,
  onAddScore,
  onChooseOtherMode,
}) {
  const [sessionKey, setSessionKey] = useState(0);
  const [questionIndex, setQuestionIndex] = useState(0);
  const [hideHints, setHideHints] = useState(false);
  const [feedback, setFeedback] = useState(null); // { correct: boolean, chosenCat: string, message: string }
  const [isFinished, setIsFinished] = useState(false);
  const [sessionScore, setSessionScore] = useState(0);
  const [correctCount, setCorrectCount] = useState(0);

  const speakTimerRef = useRef(null);

  const questions = useMemo(
    () => buildCategorySortQueue(allVocab, questionLimit, allowRepeatIfShort),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [allVocab, questionLimit, allowRepeatIfShort, sessionKey]
  );

  const currentQ = questions[questionIndex] || null;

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
  }, [allVocab, questionLimit]);

  useEffect(() => {
    if (isFinished || !currentQ) return;
    if (speakTimerRef.current) clearTimeout(speakTimerRef.current);
    speakTimerRef.current = setTimeout(() => {
      speakChinese(currentQ.target.hanzi, 0.9);
    }, 200);

    return () => {
      if (speakTimerRef.current) clearTimeout(speakTimerRef.current);
    };
  }, [currentQ, isFinished]);

  if (!questions.length) {
    return (
      <div className="bg-white rounded-3xl p-8 border border-indigo-100 text-center max-w-xl mx-auto space-y-2">
        <div className="text-base font-bold text-slate-700">
          Cần ít nhất 2 chủ đề khác nhau trong kho từ vựng để chơi Phân Loại Chủ Đề.
        </div>
        <p className="text-xs text-slate-500">
          Hãy thêm hoặc cập nhật cột Chủ đề trong tab <strong>Kho từ</strong> rồi thử lại nhé.
        </p>
      </div>
    );
  }

  if (isFinished) {
    return (
      <GameSummaryModal
        title="Hoàn thành Phân Loại Chủ Đề!"
        scoreEarned={sessionScore}
        correctCount={correctCount}
        totalQuestions={questions.length}
        onRestart={startNewSession}
        onChooseOtherMode={onChooseOtherMode}
      />
    );
  }

  if (!currentQ) return null;

  const { target, targetCategory, buckets } = currentQ;

  const handleSelectBucket = (bucketCat) => {
    if (feedback || isFinished) return;

    if (bucketCat === targetCategory) {
      playSfx('correct');
      fireCelebration();
      setFeedback({
        correct: true,
        chosenCat: bucketCat,
        message: `Chính xác (+15 điểm)! "${target.hanzi}" (${target.meaning}) thuộc chủ đề "${targetCategory}".`,
      });
      setSessionScore((s) => s + 15);
      setCorrectCount((c) => c + 1);
      onAddScore(15);
      speakChinese(target.hanzi, 0.95);
    } else {
      playSfx('wrong');
      setFeedback({
        correct: false,
        chosenCat: bucketCat,
        message: `Chưa đúng rổ rồi! "${target.hanzi}" (${target.meaning}) thuộc chủ đề "${targetCategory}", không phải "${bucketCat}".`,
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
      {/* Thanh tiến độ số câu của lượt */}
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

      {/* Tiêu đề & nút bật/tắt gợi ý */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="inline-flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-indigo-600">
          <FolderKanban className="w-4 h-4" />
          <span>Chọn đúng rổ chủ đề cho từ vựng</span>
        </div>

        <button
          type="button"
          onClick={() => setHideHints((v) => !v)}
          className="inline-flex items-center gap-1.5 text-xs font-semibold px-3 py-1.5 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-700 cursor-pointer"
        >
          {hideHints ? <Eye className="w-3.5 h-3.5" /> : <EyeOff className="w-3.5 h-3.5" />}
          <span>{hideHints ? 'Hiện Pinyin & Nghĩa' : 'Ẩn Pinyin & Nghĩa'}</span>
        </button>
      </div>

      {/* Thẻ từ cần phân loại */}
      <div className="rounded-3xl bg-linear-to-br from-indigo-50 via-sky-50 to-amber-50 border-2 border-indigo-100 p-6 space-y-2">
        <div className="text-5xl font-extrabold text-indigo-950">{target.hanzi}</div>

        {!hideHints || feedback ? (
          <div className="space-y-1">
            <div className="text-base font-bold text-sky-700">{target.pinyin}</div>
            <div className="inline-flex items-center gap-2 px-3.5 py-1.5 rounded-2xl bg-white border border-indigo-100 text-sm font-extrabold text-slate-800">
              {target.emoji && <span>{target.emoji}</span>}
              <span>{target.meaning}</span>
            </div>
          </div>
        ) : (
          <div className="text-xs font-semibold text-slate-500 pt-1">
            Đang ẩn Pinyin &amp; nghĩa — hãy nhớ mặt chữ hoặc nghe âm thanh để chọn rổ!
          </div>
        )}

        <div className="pt-2">
          <button
            type="button"
            onClick={() => speakChinese(target.hanzi, 0.9)}
            className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-full bg-white hover:bg-sky-50 text-sky-700 border border-sky-200 text-xs font-semibold shadow-2xs cursor-pointer"
          >
            <Volume2 className="w-3.5 h-3.5" /> Nghe phát âm
          </button>
        </div>
      </div>

      {/* Các rổ chủ đề */}
      <div
        className={`grid grid-cols-1 gap-3.5 ${
          buckets.length === 3 ? 'sm:grid-cols-3' : 'sm:grid-cols-2'
        }`}
      >
        {buckets.map((bucketCat, idx) => {
          const isChosen = feedback?.chosenCat === bucketCat;
          const isAnswer = feedback && bucketCat === targetCategory;

          let bucketClass = BUCKET_STYLES[idx % BUCKET_STYLES.length];
          if (isAnswer) {
            bucketClass =
              'bg-emerald-100 border-emerald-500 text-emerald-950 ring-2 ring-emerald-300';
          } else if (isChosen && !feedback.correct) {
            bucketClass = 'bg-rose-100 border-rose-500 text-rose-950 ring-2 ring-rose-300';
          }

          return (
            <button
              key={bucketCat}
              type="button"
              disabled={Boolean(feedback)}
              onClick={() => handleSelectBucket(bucketCat)}
              className={`p-4 rounded-2xl border-2 font-extrabold text-base transition flex flex-col items-center justify-center gap-1 min-h-24 cursor-pointer disabled:cursor-default ${bucketClass}`}
            >
              <span className="text-xs font-semibold uppercase tracking-wider opacity-70">
                Chủ đề #{idx + 1}
              </span>
              <span>{bucketCat}</span>
            </button>
          );
        })}
      </div>

      {/* Phản hồi & chuyển câu */}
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