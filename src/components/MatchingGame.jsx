import React, { useEffect, useMemo, useRef, useState } from 'react';
import confetti from 'canvas-confetti';
import { Volume2, Shuffle, Eye, EyeOff, CheckCircle2, HelpCircle } from 'lucide-react';
import { speakChinese, playSfx } from '../utils/soundEffects';
import { DEFAULT_GAME_CONFIG } from '../config/gameConfig';
import {
  toReadableText,
  buildPinyinLookup,
  autoDetectHanziPinyin,
} from '../utils/pinyinLookup';
import GameSummaryModal from './GameSummaryModal';

function shuffleCards(list) {
  const arr = [...list];
  for (let i = arr.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [arr[i], arr[j]] = [arr[j], arr[i]];
  }
  return arr;
}

export default function MatchingGame({
  vocabPool = [],
  allVocab = [],
  questionLimit = DEFAULT_GAME_CONFIG.questionLimits.matching,
  onAddScore,
  onChooseOtherMode,
}) {
  const pairLimit = Math.max(2, Math.min(12, Number(questionLimit) || 6));

  const [cards, setCards] = useState([]);
  const [selectedIds, setSelectedIds] = useState([]);
  const [matchedVocabIds, setMatchedVocabIds] = useState([]);
  const [wrongPairIds, setWrongPairIds] = useState([]);
  const [peekingAll, setPeekingAll] = useState(false);
  const [hidePinyin, setHidePinyin] = useState(false);
  const [moves, setMoves] = useState(0);
  const [isFinished, setIsFinished] = useState(false);
  const [sessionScore, setSessionScore] = useState(0);

  const finishTimerRef = useRef(null);
  const wrongTimerRef = useRef(null);
  const peekTimerRef = useRef(null);

  const pinyinLookup = useMemo(
    () => buildPinyinLookup({ vocabPool, allVocab }),
    [allVocab, vocabPool]
  );

  const clearTimers = () => {
    if (finishTimerRef.current) {
      clearTimeout(finishTimerRef.current);
      finishTimerRef.current = null;
    }
    if (wrongTimerRef.current) {
      clearTimeout(wrongTimerRef.current);
      wrongTimerRef.current = null;
    }
    if (peekTimerRef.current) {
      clearTimeout(peekTimerRef.current);
      peekTimerRef.current = null;
    }
  };

  const initBoard = (limit = pairLimit) => {
    clearTimers();
    const safeVocabPool = Array.isArray(vocabPool) ? vocabPool : [];
    const safeAllVocab = Array.isArray(allVocab) ? allVocab : [];
    const basePool = safeVocabPool.length >= 2 ? safeVocabPool : safeAllVocab;
    if (!basePool.length) {
      setCards([]);
      return;
    }

    const picked = [];
    while (picked.length < limit) {
      const chunk = shuffleCards(basePool);
      for (const item of chunk) {
        if (!picked.some((p) => p.id === item.id)) {
          picked.push(item);
          if (picked.length >= limit) break;
        }
      }
      // Nếu tổng số từ trong kho ít hơn limit thì lặp lại để vẫn đủ số cặp của lượt
      if (basePool.length <= picked.length && picked.length < limit) {
        for (const item of chunk) {
          picked.push({ ...item, id: `${item.id}-dup-${picked.length}` });
          if (picked.length >= limit) break;
        }
      }
    }

    const deck = [];
    picked.forEach((item) => {
      const hanzi = toReadableText(item.hanzi);
      const explicitPinyin = toReadableText(item.pinyin);
      const resolvedPinyin =
        explicitPinyin || autoDetectHanziPinyin(hanzi, pinyinLookup);

      deck.push({
        uid: `hanzi-${item.id}`,
        vocabId: item.id,
        type: 'hanzi',
        hanzi,
        pinyin: resolvedPinyin,
      });
      deck.push({
        uid: `meaning-${item.id}`,
        vocabId: item.id,
        type: 'meaning',
        emoji: item.emoji,
        meaning: toReadableText(item.meaning),
        hanzi,
      });
    });

    setCards(shuffleCards(deck));
    setSelectedIds([]);
    setMatchedVocabIds([]);
    setWrongPairIds([]);
    setPeekingAll(false);
    setMoves(0);
    setIsFinished(false);
    setSessionScore(0);
  };

  useEffect(() => {
    initBoard(pairLimit);
    return () => clearTimers();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [vocabPool, allVocab, pairLimit]);

  const handlePeekBoard = () => {
    if (peekingAll || wrongPairIds.length > 0 || isFinished) return;
    setPeekingAll(true);
    peekTimerRef.current = setTimeout(() => {
      setPeekingAll(false);
    }, 1500);
  };

  const handleCardClick = (card) => {
    if (
      isFinished ||
      peekingAll ||
      wrongPairIds.length > 0 ||
      matchedVocabIds.includes(card.vocabId) ||
      selectedIds.includes(card.uid)
    ) {
      return;
    }

    if (card.type === 'hanzi' && card.hanzi) {
      speakChinese(card.hanzi);
    }

    const nextSelected = [...selectedIds, card.uid];
    setSelectedIds(nextSelected);

    if (nextSelected.length === 2) {
      setMoves((m) => m + 1);
      const firstCard = cards.find((c) => c.uid === nextSelected[0]);
      const secondCard = card;

      if (firstCard && firstCard.vocabId === secondCard.vocabId) {
        playSfx('correct');
        const updatedMatched = [...matchedVocabIds, card.vocabId];
        setMatchedVocabIds(updatedMatched);
        setSelectedIds([]);
        setSessionScore((s) => s + 15);
        onAddScore(15);

        if (updatedMatched.length === cards.length / 2) {
          finishTimerRef.current = setTimeout(() => {
            playSfx('powerup');
            confetti({ particleCount: 80, spread: 75, origin: { y: 0.6 } });
            setSessionScore((s) => s + 20);
            onAddScore(20);
            setIsFinished(true);
          }, 350);
        }
      } else {
        playSfx('wrong');
        setWrongPairIds(nextSelected);
        wrongTimerRef.current = setTimeout(() => {
          setSelectedIds([]);
          setWrongPairIds([]);
        }, 850);
      }
    }
  };

  const totalPairs = Math.floor(cards.length / 2);

  if (isFinished) {
    return (
      <GameSummaryModal
        title="Hoàn thành ván Ghép Thẻ!"
        scoreEarned={sessionScore}
        correctCount={matchedVocabIds.length}
        totalQuestions={totalPairs}
        onRestart={() => initBoard(pairLimit)}
        onChooseOtherMode={onChooseOtherMode}
      />
    );
  }

  return (
    <div className="bg-white rounded-3xl p-6 sm:p-8 border border-indigo-100 shadow-sm space-y-6">
      {/* Thanh tiêu đề, tiến độ số cặp & tùy chọn */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <span className="text-xs font-semibold uppercase tracking-wider text-indigo-500">
            Lật thẻ ghi nhớ vị trí • Đã ghép {matchedVocabIds.length} / {totalPairs} cặp
          </span>
          <p className="text-sm text-slate-500">
            Lật 2 thẻ để tìm cặp Chữ Hán &amp; Hình ảnh/Nghĩa • Số lượt lật: <strong>{moves}</strong>
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={handlePeekBoard}
            disabled={peekingAll}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-amber-50 hover:bg-amber-100 text-amber-800 border border-amber-200 text-xs font-semibold transition cursor-pointer disabled:opacity-50"
          >
            <HelpCircle className="w-4 h-4" />
            <span>{peekingAll ? 'Đang mở...' : 'Nhìn nhanh (1.5s)'}</span>
          </button>

          <button
            type="button"
            onClick={() => setHidePinyin((prev) => !prev)}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-semibold transition cursor-pointer"
          >
            {hidePinyin ? <Eye className="w-4 h-4" /> : <EyeOff className="w-4 h-4" />}
            <span>{hidePinyin ? 'Hiện Pinyin' : 'Ẩn Pinyin'}</span>
          </button>

          <button
            type="button"
            onClick={() => initBoard(pairLimit)}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-indigo-50 hover:bg-indigo-100 text-indigo-700 text-xs font-semibold transition cursor-pointer"
          >
            <Shuffle className="w-4 h-4" />
            <span>Chơi ván mới</span>
          </button>
        </div>
      </div>

      {/* Lưới thẻ bài */}
      <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-3.5">
        {cards.map((card, index) => {
          const isMatched = matchedVocabIds.includes(card.vocabId);
          const isSelected = selectedIds.includes(card.uid);
          const isWrong = wrongPairIds.includes(card.uid);
          const isFaceUp = isMatched || isSelected || isWrong || peekingAll;
          const displayCardPinyin =
            card.type === 'hanzi'
              ? toReadableText(card.pinyin) ||
                autoDetectHanziPinyin(card.hanzi, pinyinLookup)
              : '';

          if (!isFaceUp) {
            return (
              <button
                key={card.uid}
                type="button"
                onClick={() => handleCardClick(card)}
                className="relative h-32 rounded-2xl border-2 border-indigo-200 bg-linear-to-br from-indigo-500 to-sky-500 hover:from-indigo-600 hover:to-sky-600 text-white p-3 flex flex-col items-center justify-center text-center shadow-2xs transition-all duration-150 hover:-translate-y-0.5 cursor-pointer"
              >
                <span className="text-3xl font-black opacity-90">?</span>
                <span className="text-[11px] font-semibold text-indigo-100 mt-1">
                  Thẻ #{index + 1}
                </span>
              </button>
            );
          }

          let cardStyle = 'bg-white border-indigo-200 text-slate-800';
          if (isMatched) {
            cardStyle = 'bg-emerald-50 border-emerald-300 text-emerald-700 opacity-80 cursor-default';
          } else if (isWrong) {
            cardStyle = 'bg-rose-50 border-rose-400 text-rose-700 animate-pulse';
          } else if (isSelected) {
            cardStyle =
              'bg-indigo-50 border-indigo-500 text-indigo-950 ring-2 ring-indigo-300 scale-[1.02]';
          }

          return (
            <button
              key={card.uid}
              type="button"
              disabled={isMatched}
              onClick={() => handleCardClick(card)}
              className={`relative h-32 rounded-2xl border-2 p-3 flex flex-col items-center justify-center text-center transition-all duration-150 cursor-pointer ${cardStyle}`}
            >
              {isMatched && (
                <CheckCircle2 className="w-4 h-4 text-emerald-500 absolute top-2.5 right-2.5" />
              )}

              {card.type === 'hanzi' ? (
                <>
                  <span className="text-3xl font-extrabold text-indigo-950">{card.hanzi}</span>
                  {!hidePinyin && displayCardPinyin && (
                    <span className="text-xs font-medium text-sky-600 mt-1">
                      {displayCardPinyin}
                    </span>
                  )}
                  <span className="mt-2 inline-flex items-center gap-1 text-[11px] text-slate-400">
                    <Volume2 className="w-3 h-3" /> Chữ Hán
                  </span>
                </>
              ) : (
                <>
                  <span className="text-4xl mb-1">{card.emoji}</span>
                  <span className="font-bold text-base text-slate-800">{card.meaning}</span>
                </>
              )}
            </button>
          );
        })}
      </div>
    </div>
  );
}