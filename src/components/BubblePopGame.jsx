import React, { useEffect, useRef, useState } from 'react';
import confetti from 'canvas-confetti';
import { Volume2, Play, RotateCcw, Timer, Sparkles } from 'lucide-react';
import { speakChinese, playSfx } from '../utils/soundEffects';
import { shuffleArray } from '../utils/gameHelpers';
import { DEFAULT_GAME_CONFIG } from '../config/gameConfig';
import GameSummaryModal from './GameSummaryModal';

const ROUND_SECONDS = 45;
const BUBBLE_STYLES = [
  'from-sky-400 to-indigo-500 border-sky-200',
  'from-emerald-400 to-teal-500 border-emerald-200',
  'from-rose-400 to-pink-500 border-rose-200',
  'from-violet-400 to-purple-500 border-violet-200',
];

function getBubbleTextClass(text, mode) {
  const len = (text || '').trim().length;
  if (mode === 'hanzi') {
    if (len <= 2) return 'text-2xl sm:text-3xl leading-none';
    if (len === 3) return 'text-xl sm:text-2xl leading-tight';
    return 'text-base sm:text-lg leading-tight';
  }
  // Chế độ Pinyin
  if (len <= 7) return 'text-sm sm:text-base leading-tight';
  if (len <= 11) return 'text-xs sm:text-sm leading-tight';
  return 'text-[11px] sm:text-xs leading-tight';
}

export default function BubblePopGame({
  vocabPool,
  allVocab,
  questionLimit = DEFAULT_GAME_CONFIG.questionLimits.listen,
  onAddScore,
  onChooseOtherMode,
}) {
  const sourcePool = vocabPool.length >= 3 ? vocabPool : allVocab;
  const targetGoal = Math.max(1, Number(questionLimit) || 10);

  const [isPlaying, setIsPlaying] = useState(false);
  const [timeLeft, setTimeLeft] = useState(ROUND_SECONDS);
  const [targetWord, setTargetWord] = useState(null);
  const [bubbles, setBubbles] = useState([]);
  const [bubbleLabelMode, setBubbleLabelMode] = useState('hanzi'); // 'hanzi' | 'pinyin'
  const [poppedCorrectCount, setPoppedCorrectCount] = useState(0);
  const [wrongFlashId, setWrongFlashId] = useState(null);
  const [isFinished, setIsFinished] = useState(false);
  const [sessionScore, setSessionScore] = useState(0);

  const uidCounterRef = useRef(1);

  const createBubblesForTarget = (target, pool) => {
    const distractors = shuffleArray(pool.filter((item) => item.id !== target.id)).slice(0, 5);
    const items = shuffleArray([target, ...distractors]);

    // 6 vị trí tách biệt rõ ràng (2 hàng x 3 cột) kèm độ lệch nhỏ tự nhiên
    const slots = [
      { left: 9, top: 10 },
      { left: 40, top: 8 },
      { left: 71, top: 11 },
      { left: 10, top: 53 },
      { left: 41, top: 55 },
      { left: 70, top: 52 },
    ];

    return items.map((item, idx) => {
      const uid = uidCounterRef.current++;
      const slot = slots[idx % slots.length];
      const jitterX = Math.floor(Math.random() * 5) - 2;
      const jitterY = Math.floor(Math.random() * 5) - 2;

      return {
        uid,
        vocab: item,
        left: Math.max(4, Math.min(slot.left + jitterX, 74)),
        top: Math.max(6, Math.min(slot.top + jitterY, 58)),
        styleClass: BUBBLE_STYLES[idx % BUBBLE_STYLES.length],
        floatDelay: `${(idx * 0.25).toFixed(2)}s`,
      };
    });
  };

  const pickNextTarget = (pool = sourcePool) => {
    if (!pool.length) return;
    const next = pool[Math.floor(Math.random() * pool.length)];
    setTargetWord(next);
    setBubbles(createBubblesForTarget(next, pool));
    setTimeout(() => speakChinese(next.hanzi), 180);
  };

  const startRound = () => {
    uidCounterRef.current = 1;
    setTimeLeft(ROUND_SECONDS);
    setPoppedCorrectCount(0);
    setSessionScore(0);
    setWrongFlashId(null);
    setIsFinished(false);
    setIsPlaying(true);
    pickNextTarget(sourcePool);
  };

  useEffect(() => {
    setIsPlaying(false);
    setIsFinished(false);
    setTimeLeft(ROUND_SECONDS);
    setPoppedCorrectCount(0);
    setSessionScore(0);
    if (sourcePool.length) {
      const preview = sourcePool[0];
      setTargetWord(preview);
      setBubbles(createBubblesForTarget(preview, sourcePool));
    }
  }, [sourcePool, targetGoal]);

  useEffect(() => {
    if (!isPlaying) return;
    if (timeLeft <= 0) {
      setIsPlaying(false);
      setIsFinished(true);
      playSfx('powerup');
      confetti({ particleCount: 60, spread: 70, origin: { y: 0.6 } });
      return;
    }

    const timer = setInterval(() => {
      setTimeLeft((prev) => prev - 1);
    }, 1000);

    return () => clearInterval(timer);
  }, [isPlaying, timeLeft]);

  const handlePopBubble = (bubble) => {
    if (!isPlaying || !targetWord || isFinished) return;

    if (bubble.vocab.id === targetWord.id) {
      const nextCount = poppedCorrectCount + 1;
      playSfx('correct');
      onAddScore(15);
      setSessionScore((s) => s + 15);
      setPoppedCorrectCount(nextCount);

      if (nextCount >= targetGoal) {
        setIsPlaying(false);
        setIsFinished(true);
        playSfx('powerup');
        confetti({ particleCount: 80, spread: 80, origin: { y: 0.6 } });
        return;
      }

      pickNextTarget(sourcePool);
    } else {
      playSfx('wrong');
      onAddScore(-5);
      setSessionScore((s) => Math.max(0, s - 5));
      setWrongFlashId(bubble.uid);
      setTimeout(() => {
        setWrongFlashId((curr) => (curr === bubble.uid ? null : curr));
      }, 450);
    }
  };

  if (isFinished) {
    return (
      <GameSummaryModal
        title="Hoàn thành lượt Bắt Bong Bóng!"
        scoreEarned={sessionScore}
        correctCount={poppedCorrectCount}
        totalQuestions={targetGoal}
        onRestart={startRound}
        onChooseOtherMode={onChooseOtherMode}
      />
    );
  }

  return (
    <div className="bg-white rounded-3xl p-6 sm:p-8 border border-indigo-100 shadow-sm space-y-6">
      {/* Thanh trạng thái thời gian, số câu mục tiêu & điều khiển */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-3">
          <div
            className={`inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl text-sm font-bold ${
              timeLeft <= 10 && isPlaying
                ? 'bg-rose-100 text-rose-700 animate-pulse'
                : 'bg-indigo-50 text-indigo-700'
            }`}
          >
            <Timer className="w-4 h-4" />
            <span>{timeLeft}s</span>
          </div>

          <div className="text-xs sm:text-sm font-semibold text-slate-600">
            Mục tiêu: <strong className="text-emerald-600">{poppedCorrectCount}</strong> /{' '}
            <strong>{targetGoal}</strong> bong bóng
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <select
            value={bubbleLabelMode}
            onChange={(e) => setBubbleLabelMode(e.target.value)}
            className="px-3 py-1.5 rounded-xl border border-slate-200 text-xs font-semibold bg-slate-50 text-slate-700"
          >
            <option value="hanzi">Bong bóng hiện Chữ Hán</option>
            <option value="pinyin">Bong bóng hiện Pinyin</option>
          </select>

          <button
            onClick={startRound}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs sm:text-sm font-semibold transition cursor-pointer"
          >
            {isPlaying ? <RotateCcw className="w-4 h-4" /> : <Play className="w-4 h-4" />}
            <span>{isPlaying ? 'Chơi lại từ đầu' : 'Bắt đầu đếm ngược'}</span>
          </button>
        </div>
      </div>

      {/* Từ mục tiêu cần tìm */}
      {targetWord && (
        <div className="rounded-2xl bg-linear-to-r from-sky-50 via-indigo-50 to-amber-50 border border-indigo-100 p-4 flex flex-wrap items-center justify-between gap-4">
          <div className="flex items-center gap-4">
            <span className="text-5xl">{targetWord.emoji}</span>
            <div>
              <div className="text-xs font-semibold uppercase tracking-wider text-indigo-500">
                Bấm bong bóng tương ứng với từ:
              </div>
              <div className="text-2xl font-extrabold text-indigo-950">
                {targetWord.meaning}{' '}
                <span className="text-sm font-semibold text-sky-600">({targetWord.pinyin})</span>
              </div>
            </div>
          </div>

          <button
            type="button"
            onClick={() => speakChinese(targetWord.hanzi)}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-white hover:bg-indigo-50 text-indigo-700 border border-indigo-200 text-xs sm:text-sm font-semibold shadow-2xs cursor-pointer"
          >
            <Volume2 className="w-4 h-4" /> Nghe phát âm
          </button>
        </div>
      )}

      {/* Sân chơi bong bóng */}
      <div className="relative h-88 sm:h-96 rounded-3xl bg-linear-to-b from-sky-100/70 via-indigo-50/50 to-amber-50/70 border-2 border-dashed border-indigo-200 overflow-hidden">
        {!isPlaying && timeLeft === ROUND_SECONDS && (
          <div className="absolute inset-0 z-10 bg-white/75 backdrop-blur-[2px] flex flex-col items-center justify-center p-6 text-center space-y-3">
            <Sparkles className="w-9 h-9 text-indigo-500" />
            <div className="text-lg font-bold text-indigo-950">
              Bắt đủ {targetGoal} bong bóng trong {ROUND_SECONDS} giây!
            </div>
            <p className="text-xs sm:text-sm text-slate-600 max-w-md">
              Mỗi bong bóng đúng cộng +15 điểm, bấm nhầm trừ 5 điểm. Bấm nút{' '}
              <strong>Bắt đầu đếm ngược</strong> để vào ván.
            </p>
          </div>
        )}

        {bubbles.map((bubble) => {
          const isWrong = wrongFlashId === bubble.uid;
          const labelText =
            bubbleLabelMode === 'hanzi' ? bubble.vocab.hanzi : bubble.vocab.pinyin;

          return (
            <button
              key={bubble.uid}
              type="button"
              disabled={!isPlaying}
              onClick={() => handlePopBubble(bubble)}
              style={{
                left: `${bubble.left}%`,
                top: `${bubble.top}%`,
                animationDelay: bubble.floatDelay,
              }}
              className={`absolute w-26 h-26 sm:w-32 sm:h-32 rounded-full bg-linear-to-br ${
                bubble.styleClass
              } text-white border-4 shadow-lg flex items-center justify-center px-3 py-2 text-center font-extrabold transition-transform duration-150 hover:scale-105 active:scale-90 animate-bounce cursor-pointer ${
                isWrong ? 'ring-4 ring-rose-500 scale-90 opacity-75' : ''
              } ${!isPlaying ? 'opacity-60 cursor-default' : ''}`}
            >
              <span
                className={`${getBubbleTextClass(
                  labelText,
                  bubbleLabelMode
                )} wrap-break-word line-clamp-2`}
              >
                {labelText}
              </span>
            </button>
          );
        })}
      </div>
    </div>
  );
}