import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Award,
  Star,
  Volume2,
  Eye,
  EyeOff,
  RotateCcw,
  User,
  Bot,
  Hand,
  Sparkles,
  Trophy,
  Plus,
  Trash2,
  Play,
  SkipForward,
  CheckCircle2,
  XCircle,
} from 'lucide-react';
import { DEFAULT_GAME_CONFIG } from '../config/gameConfig';
import { INITIAL_VOCAB } from '../data/vocabData';
import { INITIAL_SENTENCES } from '../data/sentenceData';
import { fireCelebration, shuffleArray } from '../utils/gameHelpers';
import { playSfx, speakChinese } from '../utils/soundEffects';

const OPTION_LABELS = ['A', 'B', 'C', 'D'];

const PACKAGES = [
  {
    points: 10,
    label: 'Gói 10 điểm',
    badge: 'Khởi động • Nhận diện nhanh',
    accent: 'bg-emerald-50 border-emerald-300 text-emerald-800 hover:bg-emerald-100',
  },
  {
    points: 20,
    label: 'Gói 20 điểm',
    badge: 'Tăng tốc • Nghe & Nghĩa',
    accent: 'bg-sky-50 border-sky-300 text-sky-800 hover:bg-sky-100',
  },
  {
    points: 30,
    label: 'Gói 30 điểm',
    badge: 'Về đích • Câu & Ngữ cảnh',
    accent: 'bg-amber-50 border-amber-300 text-amber-900 hover:bg-amber-100',
  },
];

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
      'sentence',
      'label',
      'value',
      'meaning',
      'vietnamese',
      'translation',
      'pinyin',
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

function extractSentenceSegments(sentenceItem) {
  if (!sentenceItem || typeof sentenceItem !== 'object') return [];
  const arraySources = [sentenceItem.segments, sentenceItem.words, sentenceItem.tokens];
  for (const arr of arraySources) {
    if (Array.isArray(arr) && arr.length > 0) {
      const cleaned = arr.map((s) => toReadableText(s)).filter(Boolean);
      if (cleaned.length > 0) return cleaned;
    }
  }
  const rawText = toReadableText(
    sentenceItem.hanzi ??
      sentenceItem.chinese ??
      sentenceItem.sentence ??
      sentenceItem.text ??
      ''
  );
  if (!rawText) return [];
  if (/[|/]| {2,}/.test(rawText)) {
    return rawText
      .split(/[|/]+| {2,}/)
      .map((part) => part.trim())
      .filter(Boolean);
  }
  const spaceSplit = rawText.split(/\s+/).filter(Boolean);
  if (spaceSplit.length >= 2) return spaceSplit;

  const chars = Array.from(rawText).filter((ch) => !/\s/.test(ch));
  const meaningful = chars.filter((ch) => !/[，。！？、,.!?；;：:"]/.test(ch));
  return meaningful.length >= 2 ? meaningful : chars;
}

function buildOlympiaQuestion({
  packagePoints,
  vocabPool,
  allVocab,
  sentenceList,
  usedKeys,
}) {
  const activeVocab =
    Array.isArray(vocabPool) && vocabPool.length > 0
      ? vocabPool
      : Array.isArray(allVocab) && allVocab.length > 0
        ? allVocab
        : INITIAL_VOCAB;

  const fullVocab =
    Array.isArray(allVocab) && allVocab.length > 0 ? allVocab : INITIAL_VOCAB;

  const activeSentences =
    Array.isArray(sentenceList) && sentenceList.length > 0
      ? sentenceList
      : INITIAL_SENTENCES;

  // Gói 30 điểm: ưu tiên câu điền từ từ sentenceList nếu có đủ dữ liệu
  if (packagePoints === 30 && activeSentences.length > 0) {
    const validSentences = activeSentences.filter(
      (s) => extractSentenceSegments(s).length >= 2
    );
    const unseenSentences = validSentences.filter(
      (s) => !usedKeys.has(`s:${toReadableText(s.id || s.hanzi || s.sentence)}`)
    );
    const candidateSentences =
      unseenSentences.length > 0 ? unseenSentences : validSentences;

    if (candidateSentences.length > 0) {
      const chosen =
        candidateSentences[Math.floor(Math.random() * candidateSentences.length)];
      const itemKey = `s:${toReadableText(chosen.id || chosen.hanzi || chosen.sentence)}`;
      usedKeys.add(itemKey);

      const segments = extractSentenceSegments(chosen);
      const validIndices = segments
        .map((seg, idx) => ({ seg, idx }))
        .filter(({ seg }) => !/^[，。！？、,.!?；;：:"]+$/.test(seg));
      const poolIdx =
        validIndices.length > 0
          ? validIndices.map((x) => x.idx)
          : segments.map((_, idx) => idx);
      const blankIdx = poolIdx[Math.floor(Math.random() * poolIdx.length)];
      const answerHanzi = segments[blankIdx];

      const maskedSentence = segments
        .map((seg, idx) => (idx === blankIdx ? '【 ___ 】' : seg))
        .join(' ');

      const meaning =
        toReadableText(chosen.meaning ?? chosen.vietnamese ?? chosen.translation) ||
        'Hoàn thành câu tiếng Trung sau';
      const pinyin = toReadableText(chosen.pinyin);
      const fullChinese =
        toReadableText(chosen.hanzi ?? chosen.chinese ?? chosen.sentence) ||
        segments.join('');

      const distractors = [];
      const seenOpt = new Set([answerHanzi.toLowerCase()]);

      for (const v of shuffleArray(fullVocab)) {
        const hz = toReadableText(v?.hanzi);
        if (hz && !seenOpt.has(hz.toLowerCase())) {
          seenOpt.add(hz.toLowerCase());
          distractors.push({
            mainText: hz,
            subText: toReadableText(v?.pinyin),
          });
          if (distractors.length >= 3) break;
        }
      }

      const answerVocab = fullVocab.find(
        (v) => toReadableText(v?.hanzi).toLowerCase() === answerHanzi.toLowerCase()
      );

      const options = shuffleArray([
        {
          mainText: answerHanzi,
          subText: toReadableText(answerVocab?.pinyin),
          isCorrect: true,
        },
        ...distractors.map((d) => ({ ...d, isCorrect: false })),
      ]);

      return {
        typeLabel: 'Về đích 30đ • Điền từ hoàn chỉnh câu',
        promptMain: maskedSentence,
        promptSub: `Nghĩa câu: "${meaning}"`,
        promptPinyin: pinyin,
        speakText: fullChinese,
        autoSpeak: false,
        explanation: `${fullChinese} (${meaning})`,
        options,
      };
    }
  }

  // Gói 10đ hoặc 20đ (và fallback nếu chưa có câu): câu hỏi từ vựng
  const unseenVocab = activeVocab.filter(
    (v) => !usedKeys.has(`v:${toReadableText(v.id || v.hanzi)}`)
  );
  const poolToPick = unseenVocab.length > 0 ? unseenVocab : activeVocab;
  const target = poolToPick[Math.floor(Math.random() * poolToPick.length)];
  usedKeys.add(`v:${toReadableText(target.id || target.hanzi)}`);

  const targetHanzi = toReadableText(target.hanzi);
  const targetPinyin = toReadableText(target.pinyin);
  const targetMeaning = toReadableText(target.meaning);
  const targetEmoji = toReadableText(target.emoji) || '📌';

  // Gói 20 điểm: Nghe phát âm + đoán nghĩa / chọn chữ Hán
  if (packagePoints === 20) {
    const distractors = [];
    const seen = new Set([targetMeaning.toLowerCase()]);
    for (const v of shuffleArray(fullVocab)) {
      const m = toReadableText(v?.meaning);
      if (m && !seen.has(m.toLowerCase())) {
        seen.add(m.toLowerCase());
        distractors.push({
          mainText: `${toReadableText(v?.emoji) || '🔹'} ${m}`,
          subText: toReadableText(v?.category),
          isCorrect: false,
        });
        if (distractors.length >= 3) break;
      }
    }

    const options = shuffleArray([
      {
        mainText: `${targetEmoji} ${targetMeaning}`,
        subText: toReadableText(target.category),
        isCorrect: true,
      },
      ...distractors,
    ]);

    return {
      typeLabel: 'Tăng tốc 20đ • Nghe & Giải mã từ vựng',
      promptMain: targetHanzi,
      promptSub: 'Nghe phát âm hoặc nhìn mặt chữ, chọn nghĩa tiếng Việt đúng',
      promptPinyin: targetPinyin,
      speakText: targetHanzi,
      autoSpeak: true,
      explanation: `${targetHanzi} (${targetPinyin}) = ${targetMeaning}`,
      options,
    };
  }

  // Gói 10 điểm: Nhìn nghĩa tiếng Việt -> chọn Chữ Hán đúng
  const distractors = [];
  const seen = new Set([targetHanzi.toLowerCase()]);
  for (const v of shuffleArray(fullVocab)) {
    const hz = toReadableText(v?.hanzi);
    if (hz && !seen.has(hz.toLowerCase())) {
      seen.add(hz.toLowerCase());
      distractors.push({
        mainText: hz,
        subText: toReadableText(v?.pinyin),
        isCorrect: false,
      });
      if (distractors.length >= 3) break;
    }
  }

  const options = shuffleArray([
    {
      mainText: targetHanzi,
      subText: targetPinyin,
      isCorrect: true,
    },
    ...distractors,
  ]);

  return {
    typeLabel: 'Khởi động 10đ • Chọn chữ Hán tương ứng',
    promptMain: `${targetEmoji} ${targetMeaning}`,
    promptSub: `Chủ đề: ${toReadableText(target.category) || 'Tổng hợp'}`,
    promptPinyin: '',
    speakText: targetHanzi,
    autoSpeak: false,
    explanation: `${targetHanzi} (${targetPinyin}) = ${targetMeaning}`,
    options,
  };
}

export default function OlympiaPeakGame({
  vocabPool = [],
  allVocab = [],
  sentenceList = [],
  questionLimit = DEFAULT_GAME_CONFIG.questionLimits.listen,
  onAddScore,
  onChooseOtherMode,
}) {
  // Cấu hình trận đấu trước khi vào chơi
  const [matchMode, setMatchMode] = useState('pvp'); // 'pvp' (cá nhân với nhau) | 'bot' (1 người đấu với máy)
  const [playerNames, setPlayerNames] = useState(['Thí sinh 1', 'Thí sinh 2']);
  const [soloPlayerName, setSoloPlayerName] = useState('Thí sinh 1');
  const [botDifficulty, setBotDifficulty] = useState('normal'); // 'easy' | 'normal' | 'hard'
  const [allowNegativeScore, setAllowNegativeScore] = useState(false);

  // Trạng thái trận đấu
  const [phase, setPhase] = useState('setup'); // 'setup' | 'pick_package' | 'answering' | 'steal_window' | 'steal_answering' | 'question_done' | 'finished'
  const [contestants, setContestants] = useState([]);
  const [questionIndex, setQuestionIndex] = useState(0);
  const [activeTurnIdx, setActiveTurnIdx] = useState(0);
  const [stealerIdx, setStealerIdx] = useState(null);
  const [selectedPackage, setSelectedPackage] = useState(10);
  const [hopeStarActive, setHopeStarActive] = useState(false);
  const [currentQuestion, setCurrentQuestion] = useState(null);
  const [eliminatedOptionIndices, setEliminatedOptionIndices] = useState([]);
  const [chosenOptionIdx, setChosenOptionIdx] = useState(null);
  const [hidePinyin, setHidePinyin] = useState(false);
  const [bannerMessage, setBannerMessage] = useState('');
  const [bannerTone, setBannerTone] = useState('neutral'); // 'neutral' | 'success' | 'error' | 'warning'
  const [humanEarnedScore, setHumanEarnedScore] = useState(0);

  const usedKeysRef = useRef(new Set());
  const timersRef = useRef([]);

  const totalQuestions = Math.max(
    2,
    Number(questionLimit) || DEFAULT_GAME_CONFIG.questionLimits.listen || 8
  );

  const clearAllTimers = useCallback(() => {
    timersRef.current.forEach((id) => clearTimeout(id));
    timersRef.current = [];
  }, []);

  const scheduleTimeout = useCallback((fn, delay) => {
    const id = setTimeout(() => {
      timersRef.current = timersRef.current.filter((item) => item !== id);
      fn();
    }, delay);
    timersRef.current.push(id);
    return id;
  }, []);

  useEffect(() => {
    return () => clearAllTimers();
  }, [clearAllTimers]);

  const applyScoreDelta = useCallback(
    (contestantIndex, delta) => {
      setContestants((prev) =>
        prev.map((c, idx) => {
          if (idx !== contestantIndex) return c;
          const rawNext = c.score + delta;
          const nextScore = allowNegativeScore ? rawNext : Math.max(0, rawNext);
          return {
            ...c,
            score: nextScore,
            correctCount: delta > 0 ? c.correctCount + 1 : c.correctCount,
          };
        })
      );

      // Cộng vào điểm tổng trên header cho thí sinh người thật
      if (delta > 0 && typeof onAddScore === 'function') {
        setContestants((latest) => {
          const target = latest[contestantIndex];
          if (target && !target.isBot) {
            onAddScore(delta);
            setHumanEarnedScore((s) => s + delta);
          }
          return latest;
        });
      }
    },
    [allowNegativeScore, onAddScore]
  );

  const handleStartMatch = () => {
    clearAllTimers();
    usedKeysRef.current = new Set();

    let initialContestants = [];
    if (matchMode === 'bot') {
      initialContestants = [
        {
          id: 'p-1',
          name: soloPlayerName.trim() || 'Thí sinh 1',
          score: 0,
          hopeStarUsed: false,
          correctCount: 0,
          stealCount: 0,
          isBot: false,
        },
        {
          id: 'bot-1',
          name: 'Máy Olympia 🤖',
          score: 0,
          hopeStarUsed: false,
          correctCount: 0,
          stealCount: 0,
          isBot: true,
        },
      ];
    } else {
      const cleaned = playerNames
        .map((n, idx) => n.trim() || `Thí sinh ${idx + 1}`)
        .slice(0, 4);
      initialContestants = cleaned.map((name, idx) => ({
        id: `p-${idx + 1}`,
        name,
        score: 0,
        hopeStarUsed: false,
        correctCount: 0,
        stealCount: 0,
        isBot: false,
      }));
    }

    setContestants(initialContestants);
    setQuestionIndex(0);
    setActiveTurnIdx(0);
    setStealerIdx(null);
    setSelectedPackage(10);
    setHopeStarActive(false);
    setCurrentQuestion(null);
    setEliminatedOptionIndices([]);
    setChosenOptionIdx(null);
    setHumanEarnedScore(0);
    setBannerTone('neutral');
    setBannerMessage(
      `Lượt của ${initialContestants[0].name}: Giáo viên chọn gói câu hỏi (và Ngôi sao hy vọng nếu muốn).`
    );
    setPhase('pick_package');
  };

  const openQuestionWithPackage = useCallback(
    (points, turnIdx, useStar) => {
      clearAllTimers();
      const q = buildOlympiaQuestion({
        packagePoints: points,
        vocabPool,
        allVocab,
        sentenceList,
        usedKeys: usedKeysRef.current,
      });

      if (useStar) {
        setContestants((prev) =>
          prev.map((c, idx) =>
            idx === turnIdx ? { ...c, hopeStarUsed: true } : c
          )
        );
      }

      setSelectedPackage(points);
      setHopeStarActive(useStar);
      setCurrentQuestion(q);
      setEliminatedOptionIndices([]);
      setChosenOptionIdx(null);
      setStealerIdx(null);
      setPhase('answering');

      const ownerName = contestants[turnIdx]?.name || 'Thí sinh';
      setBannerTone(useStar ? 'warning' : 'neutral');
      setBannerMessage(
        useStar
          ? `⭐ ${ownerName} đặt NGÔI SAO HY VỌNG cho câu ${points} điểm! (Đúng +${points * 2}đ / Sai -${points}đ)`
          : `Câu hỏi ${points} điểm dành cho ${ownerName}.`
      );

      if (q.autoSpeak && q.speakText) {
        scheduleTimeout(() => speakChinese(q.speakText), 250);
      }
    },
    [allVocab, clearAllTimers, contestants, scheduleTimeout, sentenceList, vocabPool]
  );

  // Tự động điều khiển lượt của Máy (Bot)
  useEffect(() => {
    const activeContestant = contestants[activeTurnIdx];
    if (!activeContestant?.isBot) return;

    if (phase === 'pick_package') {
      scheduleTimeout(() => {
        const pkgChoices = [10, 20, 30];
        const chosenPkg =
          botDifficulty === 'easy'
            ? 10
            : botDifficulty === 'hard'
              ? pkgChoices[Math.floor(Math.random() * 2) + 1]
              : pkgChoices[Math.floor(Math.random() * pkgChoices.length)];
        const shouldUseStar =
          !activeContestant.hopeStarUsed &&
          questionIndex >= Math.floor(totalQuestions / 2) &&
          Math.random() < 0.45;
        openQuestionWithPackage(chosenPkg, activeTurnIdx, shouldUseStar);
      }, 1100);
    }
  }, [
    activeTurnIdx,
    botDifficulty,
    contestants,
    openQuestionWithPackage,
    phase,
    questionIndex,
    scheduleTimeout,
    totalQuestions,
  ]);

  const handlePrimaryAnswer = useCallback(
    (optIdx) => {
      if (phase !== 'answering' || !currentQuestion) return;
      if (eliminatedOptionIndices.includes(optIdx)) return;

      const picked = currentQuestion.options[optIdx];
      const owner = contestants[activeTurnIdx];
      if (!picked || !owner) return;

      setChosenOptionIdx(optIdx);

      if (picked.isCorrect) {
        const gained = hopeStarActive ? selectedPackage * 2 : selectedPackage;
        playSfx('correct');
        if (currentQuestion.speakText) {
          speakChinese(currentQuestion.speakText);
        }
        applyScoreDelta(activeTurnIdx, gained);
        setBannerTone('success');
        setBannerMessage(
          `Chính xác! ${owner.name} giành được +${gained} điểm${hopeStarActive ? ' (nhân đôi Ngôi sao hy vọng)' : ''}.`
        );
        setPhase('question_done');
      } else {
        playSfx('wrong');
        setEliminatedOptionIndices((prev) => [...prev, optIdx]);

        if (hopeStarActive) {
          applyScoreDelta(activeTurnIdx, -selectedPackage);
        }

        const otherContestants = contestants
          .map((c, idx) => ({ ...c, idx }))
          .filter((c) => c.idx !== activeTurnIdx);

        if (otherContestants.length > 0) {
          setBannerTone('warning');
          setBannerMessage(
            `${owner.name} trả lời chưa đúng${hopeStarActive ? ` (-${selectedPackage}đ Ngôi sao hy vọng)` : ''}! Mời các thí sinh khác giành quyền trả lời!`
          );
          setPhase('steal_window');

          // Nếu chế độ đấu với Máy và người chơi chính vừa sai -> Máy cân nhắc cướp
          const botOpponent = otherContestants.find((c) => c.isBot);
          if (botOpponent) {
            scheduleTimeout(() => {
              const stealProb =
                botDifficulty === 'easy'
                  ? 0.45
                  : botDifficulty === 'hard'
                    ? 0.85
                    : 0.65;
              if (Math.random() < stealProb) {
                setStealerIdx(botOpponent.idx);
                setPhase('steal_answering');
                setBannerTone('warning');
                setBannerMessage(
                  `${botOpponent.name} bấm chuông giành quyền trả lời!`
                );
              } else {
                setBannerTone('neutral');
                setBannerMessage(
                  `${botOpponent.name} không giành quyền. Đáp án đúng: ${currentQuestion.explanation}`
                );
                if (currentQuestion.speakText) {
                  speakChinese(currentQuestion.speakText);
                }
                setPhase('question_done');
              }
            }, 1200);
          }
        } else {
          setBannerTone('error');
          setBannerMessage(
            `${owner.name} trả lời chưa đúng. Đáp án chuẩn: ${currentQuestion.explanation}`
          );
          setPhase('question_done');
        }
      }
    },
    [
      activeTurnIdx,
      applyScoreDelta,
      botDifficulty,
      contestants,
      currentQuestion,
      eliminatedOptionIndices,
      hopeStarActive,
      phase,
      scheduleTimeout,
      selectedPackage,
    ]
  );

  // Bot tự động trả lời khi đến lượt Bot hoặc khi Bot cướp được quyền
  useEffect(() => {
    if (!currentQuestion) return;

    if (phase === 'answering' && contestants[activeTurnIdx]?.isBot) {
      scheduleTimeout(() => {
        const accuracy =
          botDifficulty === 'easy'
            ? 0.45
            : botDifficulty === 'hard'
              ? 0.82
              : 0.65;
        const correctIdx = currentQuestion.options.findIndex((o) => o.isCorrect);
        const wrongIndices = currentQuestion.options
          .map((_, idx) => idx)
          .filter((idx) => idx !== correctIdx);
        const pickIdx =
          Math.random() < accuracy
            ? correctIdx
            : wrongIndices[Math.floor(Math.random() * wrongIndices.length)];
        handlePrimaryAnswer(pickIdx);
      }, 1500);
    }
  }, [
    activeTurnIdx,
    botDifficulty,
    contestants,
    currentQuestion,
    handlePrimaryAnswer,
    phase,
    scheduleTimeout,
  ]);

  const handleStealAnswer = useCallback(
    (optIdx) => {
      if (phase !== 'steal_answering' || stealerIdx === null || !currentQuestion) return;
      if (eliminatedOptionIndices.includes(optIdx)) return;

      const picked = currentQuestion.options[optIdx];
      const stealer = contestants[stealerIdx];
      if (!picked || !stealer) return;

      setChosenOptionIdx(optIdx);

      if (picked.isCorrect) {
        const reward = selectedPackage;
        playSfx('correct');
        if (currentQuestion.speakText) {
          speakChinese(currentQuestion.speakText);
        }
        applyScoreDelta(stealerIdx, reward);
        setContestants((prev) =>
          prev.map((c, idx) =>
            idx === stealerIdx ? { ...c, stealCount: c.stealCount + 1 } : c
          )
        );
        setBannerTone('success');
        setBannerMessage(
          `Cướp điểm thành công! ${stealer.name} nhận trọn +${reward} điểm!`
        );
      } else {
        const penalty = Math.max(5, Math.round(selectedPackage / 2));
        playSfx('wrong');
        if (currentQuestion.speakText) {
          speakChinese(currentQuestion.speakText);
        }
        applyScoreDelta(stealerIdx, -penalty);
        setBannerTone('error');
        setBannerMessage(
          `${stealer.name} cướp điểm chưa chính xác (-${penalty}đ). Đáp án đúng: ${currentQuestion.explanation}`
        );
      }

      setPhase('question_done');
    },
    [
      applyScoreDelta,
      contestants,
      currentQuestion,
      eliminatedOptionIndices,
      phase,
      selectedPackage,
      stealerIdx,
    ]
  );

  // Bot tự trả lời sau khi giành quyền cướp
  useEffect(() => {
    if (
      phase === 'steal_answering' &&
      stealerIdx !== null &&
      contestants[stealerIdx]?.isBot &&
      currentQuestion
    ) {
      scheduleTimeout(() => {
        const available = currentQuestion.options
          .map((opt, idx) => ({ opt, idx }))
          .filter(({ idx }) => !eliminatedOptionIndices.includes(idx));
        const correctItem = available.find(({ opt }) => opt.isCorrect);
        const wrongItems = available.filter(({ opt }) => !opt.isCorrect);
        const accuracy =
          botDifficulty === 'easy'
            ? 0.45
            : botDifficulty === 'hard'
              ? 0.85
              : 0.65;
        const chosen =
          correctItem && Math.random() < accuracy
            ? correctItem.idx
            : (wrongItems[0]?.idx ?? available[0]?.idx ?? 0);
        handleStealAnswer(chosen);
      }, 1300);
    }
  }, [
    botDifficulty,
    contestants,
    currentQuestion,
    eliminatedOptionIndices,
    handleStealAnswer,
    phase,
    scheduleTimeout,
    stealerIdx,
  ]);

  const handleSelectStealer = (idx) => {
    if (phase !== 'steal_window' || idx === activeTurnIdx) return;
    playSfx('powerup');
    setStealerIdx(idx);
    setPhase('steal_answering');
    setBannerTone('warning');
    setBannerMessage(
      `${contestants[idx]?.name} giành quyền trả lời! Giáo viên bấm đáp án thí sinh chọn.`
    );
  };

  const handleSkipSteal = () => {
    if (phase !== 'steal_window') return;
    if (currentQuestion?.speakText) {
      speakChinese(currentQuestion.speakText);
    }
    setBannerTone('neutral');
    setBannerMessage(
      `Không có thí sinh giành quyền. Đáp án đúng: ${currentQuestion?.explanation || ''}`
    );
    setPhase('question_done');
  };

  const handleNextTurn = () => {
    clearAllTimers();
    const nextQIdx = questionIndex + 1;
    if (nextQIdx >= totalQuestions) {
      playSfx('powerup');
      fireCelebration();
      setPhase('finished');
      return;
    }

    const nextTurn = (activeTurnIdx + 1) % contestants.length;
    setQuestionIndex(nextQIdx);
    setActiveTurnIdx(nextTurn);
    setStealerIdx(null);
    setHopeStarActive(false);
    setCurrentQuestion(null);
    setEliminatedOptionIndices([]);
    setChosenOptionIdx(null);
    setBannerTone('neutral');
    setBannerMessage(
      `Câu ${nextQIdx + 1}/${totalQuestions} — Lượt của ${contestants[nextTurn]?.name}: Chọn gói điểm.`
    );
    setPhase('pick_package');
  };

  const handleAddPlayerSlot = () => {
    if (playerNames.length >= 4) return;
    setPlayerNames((prev) => [...prev, `Thí sinh ${prev.length + 1}`]);
  };

  const handleRemovePlayerSlot = (indexToRemove) => {
    if (playerNames.length <= 2) return;
    setPlayerNames((prev) => prev.filter((_, idx) => idx !== indexToRemove));
  };

  // MÀN HÌNH 1: THIẾT LẬP THÍ SINH TRƯỚC TRẬN ĐẤU
  if (phase === 'setup') {
    return (
      <div className="bg-white rounded-3xl p-6 sm:p-8 border border-indigo-100 shadow-sm space-y-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="space-y-1">
            <div className="inline-flex items-center gap-2 text-xs font-extrabold uppercase tracking-wider text-amber-600">
              <Award className="w-4 h-4" />
              <span>Đấu trường cá nhân • Đường Lên Đỉnh Olympia</span>
            </div>
            <h2 className="text-2xl font-black text-indigo-950">
              Thiết lập thí sinh tham gia
            </h2>
            <p className="text-sm text-slate-500">
              Giáo viên điều khiển trên máy trình chiếu. Mỗi thí sinh có <strong>1 Ngôi sao hy vọng</strong> và quyền <strong>giành trả lời</strong> khi đối thủ sai.
            </p>
          </div>
        </div>

        {/* Chọn chế độ 1 người vs Máy hoặc Thi đấu cá nhân 2-4 người */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <button
            type="button"
            onClick={() => setMatchMode('pvp')}
            className={`p-4 rounded-2xl border-2 text-left transition flex items-start gap-3.5 cursor-pointer ${
              matchMode === 'pvp'
                ? 'bg-indigo-600 border-indigo-600 text-white shadow-sm'
                : 'bg-slate-50 border-slate-200 text-slate-800 hover:border-indigo-300'
            }`}
          >
            <div
              className={`w-10 h-10 rounded-xl flex items-center justify-center shrink-0 ${
                matchMode === 'pvp' ? 'bg-white/20 text-white' : 'bg-indigo-100 text-indigo-600'
              }`}
            >
              <User className="w-5 h-5" />
            </div>
            <div>
              <div className="font-extrabold text-base">Thi đấu cá nhân (2–4 thí sinh)</div>
              <div
                className={`text-xs mt-0.5 ${
                  matchMode === 'pvp' ? 'text-indigo-100' : 'text-slate-500'
                }`}
              >
                Từng học sinh thi độc lập, tự chọn gói điểm &amp; giành quyền trả lời
              </div>
            </div>
          </button>

          <button
            type="button"
            onClick={() => setMatchMode('bot')}
            className={`p-4 rounded-2xl border-2 text-left transition flex items-start gap-3.5 cursor-pointer ${
              matchMode === 'bot'
                ? 'bg-indigo-600 border-indigo-600 text-white shadow-sm'
                : 'bg-slate-50 border-slate-200 text-slate-800 hover:border-indigo-300'
            }`}
          >
            <div
              className={`w-10 h-10 rounded-xl flex items-center justify-center shrink-0 ${
                matchMode === 'bot' ? 'bg-white/20 text-white' : 'bg-amber-100 text-amber-700'
              }`}
            >
              <Bot className="w-5 h-5" />
            </div>
            <div>
              <div className="font-extrabold text-base">1 người đấu với Máy (Bot)</div>
              <div
                className={`text-xs mt-0.5 ${
                  matchMode === 'bot' ? 'text-indigo-100' : 'text-slate-500'
                }`}
              >
                Thí sinh so tài trực tiếp với Bot biết bật Ngôi sao &amp; cướp câu trả lời
              </div>
            </div>
          </button>
        </div>

        {/* Nhập tên thí sinh */}
        {matchMode === 'pvp' ? (
          <div className="rounded-2xl bg-slate-50 border border-slate-200/80 p-4 sm:p-5 space-y-3">
            <div className="flex items-center justify-between">
              <span className="text-xs font-extrabold uppercase tracking-wider text-indigo-600">
                Danh sách bục thí sinh ({playerNames.length}/4)
              </span>
              {playerNames.length < 4 && (
                <button
                  type="button"
                  onClick={handleAddPlayerSlot}
                  className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl bg-indigo-100 hover:bg-indigo-200 text-indigo-700 text-xs font-bold transition cursor-pointer"
                >
                  <Plus className="w-3.5 h-3.5" /> Thêm thí sinh
                </button>
              )}
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              {playerNames.map((name, idx) => (
                <div
                  key={`slot-${idx}`}
                  className="flex items-center gap-2 bg-white border border-slate-200 rounded-xl px-3 py-2"
                >
                  <span className="w-7 h-7 rounded-lg bg-indigo-600 text-white text-xs font-black flex items-center justify-center shrink-0">
                    {idx + 1}
                  </span>
                  <input
                    type="text"
                    value={name}
                    onChange={(e) =>
                      setPlayerNames((prev) =>
                        prev.map((item, i) => (i === idx ? e.target.value : item))
                      )
                    }
                    placeholder={`Tên thí sinh ${idx + 1}`}
                    className="w-full text-sm font-bold text-slate-800 focus:outline-none"
                  />
                  {playerNames.length > 2 && (
                    <button
                      type="button"
                      onClick={() => handleRemovePlayerSlot(idx)}
                      title="Xóa thí sinh này"
                      className="p-1.5 rounded-lg text-slate-400 hover:text-rose-600 hover:bg-rose-50 transition cursor-pointer"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  )}
                </div>
              ))}
            </div>
          </div>
        ) : (
          <div className="rounded-2xl bg-slate-50 border border-slate-200/80 p-4 sm:p-5 grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div className="space-y-1.5">
              <label className="text-xs font-extrabold uppercase tracking-wider text-indigo-600">
                Tên thí sinh
              </label>
              <input
                type="text"
                value={soloPlayerName}
                onChange={(e) => setSoloPlayerName(e.target.value)}
                placeholder="Nhập tên học sinh"
                className="w-full px-3.5 py-2.5 rounded-xl bg-white border border-slate-200 text-sm font-bold text-slate-800"
              />
            </div>

            <div className="space-y-1.5">
              <label className="text-xs font-extrabold uppercase tracking-wider text-indigo-600">
                Độ thông minh của Máy
              </label>
              <select
                value={botDifficulty}
                onChange={(e) => setBotDifficulty(e.target.value)}
                className="w-full px-3.5 py-2.5 rounded-xl bg-white border border-slate-200 text-sm font-bold text-slate-800"
              >
                <option value="easy">Dễ (Máy trả lời đúng ~45%)</option>
                <option value="normal">Vừa (Máy trả lời đúng ~65%)</option>
                <option value="hard">Khó (Máy trả lời đúng ~82%)</option>
              </select>
            </div>
          </div>
        )}

        {/* Tùy chọn tính điểm */}
        <div className="flex flex-wrap items-center justify-between gap-3 bg-amber-50/70 border border-amber-200/80 rounded-2xl px-4 py-3">
          <label className="inline-flex items-center gap-2 text-xs sm:text-sm font-semibold text-amber-900 cursor-pointer">
            <input
              type="checkbox"
              checked={allowNegativeScore}
              onChange={(e) => setAllowNegativeScore(e.target.checked)}
              className="rounded border-amber-400 text-indigo-600"
            />
            <span>Cho phép điểm âm khi sai Ngôi sao hy vọng hoặc cướp sai (chuẩn Olympia)</span>
          </label>

          <button
            type="button"
            onClick={handleStartMatch}
            className="inline-flex items-center gap-2 px-6 py-3 rounded-2xl bg-indigo-600 hover:bg-indigo-700 text-white text-sm font-extrabold shadow transition cursor-pointer"
          >
            <Play className="w-4 h-4" />
            <span>Bắt đầu trận đấu ({totalQuestions} câu)</span>
          </button>
        </div>
      </div>
    );
  }

  // MÀN HÌNH 2: TỔNG KẾT XẾP HẠNG CUỐI TRẬN
  if (phase === 'finished') {
    const ranked = [...contestants].sort((a, b) => b.score - a.score);
    const champion = ranked[0];

    return (
      <div className="bg-white rounded-3xl p-6 sm:p-8 border border-indigo-100 shadow-sm space-y-6">
        <div className="text-center space-y-2">
          <div className="w-16 h-16 rounded-3xl bg-amber-100 text-amber-600 flex items-center justify-center mx-auto shadow-inner">
            <Trophy className="w-9 h-9" />
          </div>
          <div className="text-xs font-extrabold uppercase tracking-wider text-amber-600">
            Vòng nguyệt quế Olympia Tiếng Trung
          </div>
          <h2 className="text-2xl sm:text-3xl font-black text-indigo-950">
            Quán quân: {champion?.name} ({champion?.score} điểm)
          </h2>
          {humanEarnedScore > 0 && (
            <p className="text-xs font-semibold text-emerald-700">
              Đã cộng +{humanEarnedScore} điểm vào bảng thành tích chung!
            </p>
          )}
        </div>

        <div className="space-y-2.5 max-w-2xl mx-auto">
          {ranked.map((c, idx) => (
            <div
              key={c.id}
              className={`rounded-2xl border-2 px-4 py-3.5 flex items-center justify-between gap-3 ${
                idx === 0
                  ? 'bg-amber-50 border-amber-400 text-amber-950'
                  : 'bg-slate-50 border-slate-200 text-slate-800'
              }`}
            >
              <div className="flex items-center gap-3">
                <span
                  className={`w-8 h-8 rounded-xl font-black text-sm flex items-center justify-center ${
                    idx === 0
                      ? 'bg-amber-500 text-white'
                      : 'bg-white border border-slate-300 text-slate-700'
                  }`}
                >
                  #{idx + 1}
                </span>
                <div>
                  <div className="font-extrabold text-base">{c.name}</div>
                  <div className="text-xs text-slate-500">
                    Đúng {c.correctCount} câu • Cướp thành công {c.stealCount} lần
                  </div>
                </div>
              </div>

              <div className="text-xl font-black text-indigo-700">{c.score} đ</div>
            </div>
          ))}
        </div>

        <div className="flex flex-wrap items-center justify-center gap-3 pt-2">
          <button
            type="button"
            onClick={handleStartMatch}
            className="inline-flex items-center gap-2 px-5 py-3 rounded-2xl bg-indigo-600 hover:bg-indigo-700 text-white text-sm font-bold transition cursor-pointer"
          >
            <RotateCcw className="w-4 h-4" />
            <span>Đấu lại trận mới</span>
          </button>

          <button
            type="button"
            onClick={() => setPhase('setup')}
            className="inline-flex items-center gap-2 px-5 py-3 rounded-2xl bg-slate-100 hover:bg-slate-200 text-slate-800 text-sm font-bold transition cursor-pointer"
          >
            <span>Đổi thí sinh / chế độ</span>
          </button>

          {typeof onChooseOtherMode === 'function' && (
            <button
              type="button"
              onClick={onChooseOtherMode}
              className="inline-flex items-center gap-2 px-5 py-3 rounded-2xl bg-amber-50 hover:bg-amber-100 text-amber-900 border border-amber-200 text-sm font-bold transition cursor-pointer"
            >
              <span>Chọn trò chơi khác</span>
            </button>
          )}
        </div>
      </div>
    );
  }

  // MÀN HÌNH 3: SÂN KHẤU THI ĐẤU CHÍNH
  const activeContestant = contestants[activeTurnIdx];
  const currentResponder =
    phase === 'steal_answering' && stealerIdx !== null
      ? contestants[stealerIdx]
      : activeContestant;

  return (
    <div className="bg-white rounded-3xl p-5 sm:p-7 border border-indigo-100 shadow-sm space-y-5">
      {/* Thanh trên cùng: tiến độ + nút Pinyin + đổi thí sinh */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="inline-flex items-center gap-2 text-xs font-extrabold uppercase tracking-wider text-indigo-600">
          <Award className="w-4 h-4 text-amber-500" />
          <span>
            Câu {questionIndex + 1} / {totalQuestions} • Lượt của {activeContestant?.name}
          </span>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => setHidePinyin((prev) => !prev)}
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
            <span>Cài đặt lại</span>
          </button>
        </div>
      </div>

      {/* Bục điểm số các thí sinh (giống 4 bục Olympia) */}
      <div
        className={`grid gap-3 ${
          contestants.length === 2
            ? 'grid-cols-2'
            : contestants.length === 3
              ? 'grid-cols-1 sm:grid-cols-3'
              : 'grid-cols-2 sm:grid-cols-4'
        }`}
      >
        {contestants.map((c, idx) => {
          const isTurnOwner = idx === activeTurnIdx;
          const isStealingNow = phase === 'steal_answering' && idx === stealerIdx;

          let podiumClass = 'bg-slate-50 border-slate-200 text-slate-800';
          if (isStealingNow) {
            podiumClass = 'bg-amber-50 border-amber-500 text-amber-950 ring-2 ring-amber-200';
          } else if (isTurnOwner) {
            podiumClass = 'bg-indigo-600 border-indigo-600 text-white shadow-sm';
          }

          return (
            <div
              key={c.id}
              className={`rounded-2xl border-2 p-3.5 transition space-y-1.5 ${podiumClass}`}
            >
              <div className="flex items-center justify-between gap-1">
                <span className="text-xs font-extrabold truncate">{c.name}</span>
                <span
                  title={
                    c.hopeStarUsed
                      ? 'Đã dùng Ngôi sao hy vọng'
                      : 'Còn 1 Ngôi sao hy vọng'
                  }
                  className={`inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded-full text-[10px] font-bold ${
                    c.hopeStarUsed
                      ? isTurnOwner && !isStealingNow
                        ? 'bg-white/10 text-indigo-200 line-through'
                        : 'bg-slate-200 text-slate-400 line-through'
                      : 'bg-amber-400 text-amber-950'
                  }`}
                >
                  <Star className="w-3 h-3 fill-current" />
                  <span>{c.hopeStarUsed ? 'Hết' : '1★'}</span>
                </span>
              </div>

              <div className="text-2xl sm:text-3xl font-black tracking-tight">
                {c.score} <span className="text-xs font-bold opacity-80">điểm</span>
              </div>

              <div
                className={`text-[11px] font-semibold ${
                  isTurnOwner && !isStealingNow ? 'text-indigo-100' : 'text-slate-500'
                }`}
              >
                {isStealingNow
                  ? '⚡ Đang giành trả lời'
                  : isTurnOwner
                    ? '🎯 Đang giữ lượt'
                    : 'Sẵn sàng giành quyền'}
              </div>
            </div>
          );
        })}
      </div>

      {/* Banner thông báo trạng thái */}
      {bannerMessage && (
        <div
          className={`rounded-2xl px-4 py-3 text-sm font-bold border ${
            bannerTone === 'success'
              ? 'bg-emerald-50 border-emerald-200 text-emerald-800'
              : bannerTone === 'error'
                ? 'bg-rose-50 border-rose-200 text-rose-800'
                : bannerTone === 'warning'
                  ? 'bg-amber-50 border-amber-300 text-amber-900'
                  : 'bg-indigo-50/70 border-indigo-100 text-indigo-900'
          }`}
        >
          {bannerMessage}
        </div>
      )}

      {/* BƯỚC 1: CHỌN GÓI CÂU HỎI & NGÔI SAO HY VỌNG */}
      {phase === 'pick_package' && (
        <div className="rounded-3xl bg-slate-50 border border-slate-200/80 p-5 sm:p-6 space-y-5">
          {activeContestant?.isBot ? (
            <div className="text-center py-8 space-y-2">
              <Sparkles className="w-8 h-8 text-indigo-500 mx-auto animate-pulse" />
              <p className="text-base font-extrabold text-indigo-950">
                {activeContestant.name} đang chọn gói câu hỏi...
              </p>
            </div>
          ) : (
            <>
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <h3 className="text-lg font-black text-indigo-950">
                    Mời {activeContestant?.name} chọn gói câu hỏi
                  </h3>
                  <p className="text-xs text-slate-500">
                    Có thể bật Ngôi sao hy vọng trước khi mở câu hỏi để nhân đôi số điểm.
                  </p>
                </div>

                {!activeContestant?.hopeStarUsed && (
                  <button
                    type="button"
                    onClick={() => setHopeStarActive((prev) => !prev)}
                    className={`inline-flex items-center gap-2 px-4 py-2.5 rounded-2xl border-2 text-xs sm:text-sm font-extrabold transition cursor-pointer ${
                      hopeStarActive
                        ? 'bg-amber-400 border-amber-500 text-amber-950 shadow-sm'
                        : 'bg-white border-amber-300 text-amber-800 hover:bg-amber-50'
                    }`}
                  >
                    <Star className={`w-4 h-4 ${hopeStarActive ? 'fill-current' : ''}`} />
                    <span>
                      {hopeStarActive
                        ? 'Đang bật Ngôi sao hy vọng (x2 điểm)'
                        : 'Đặt Ngôi sao hy vọng'}
                    </span>
                  </button>
                )}
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                {PACKAGES.map((pkg) => (
                  <button
                    key={pkg.points}
                    type="button"
                    onClick={() =>
                      openQuestionWithPackage(pkg.points, activeTurnIdx, hopeStarActive)
                    }
                    className={`rounded-2xl border-2 p-5 text-left transition cursor-pointer ${pkg.accent}`}
                  >
                    <div className="text-2xl font-black">{pkg.label}</div>
                    <div className="text-xs font-semibold opacity-80 mt-1">{pkg.badge}</div>
                  </button>
                ))}
              </div>
            </>
          )}
        </div>
      )}

      {/* BƯỚC 2: HIỂN THỊ CÂU HỎI TRẮC NGHIỆM 4 ĐÁP ÁN */}
      {phase !== 'pick_package' && currentQuestion && (
        <div className="space-y-4">
          {/* Khung đề bài */}
          <div className="rounded-3xl bg-linear-to-r from-indigo-50 via-sky-50 to-amber-50 border border-indigo-100 p-5 sm:p-6 flex flex-wrap items-center justify-between gap-4">
            <div className="space-y-1.5">
              <div className="inline-flex items-center gap-2 text-xs font-extrabold text-indigo-600">
                <span>{currentQuestion.typeLabel}</span>
                {hopeStarActive && (
                  <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-amber-400 text-amber-950">
                    <Star className="w-3 h-3 fill-current" /> Ngôi sao hy vọng
                  </span>
                )}
              </div>

              <div className="text-2xl sm:text-3xl font-black text-indigo-950 leading-snug">
                {currentQuestion.promptMain}
              </div>

              {!hidePinyin && currentQuestion.promptPinyin && (
                <div className="text-sm font-bold text-sky-700">
                  Pinyin: {currentQuestion.promptPinyin}
                </div>
              )}

              <p className="text-xs sm:text-sm font-medium text-slate-600">
                {currentQuestion.promptSub}
              </p>
            </div>

            {currentQuestion.speakText && (
              <button
                type="button"
                onClick={() => speakChinese(currentQuestion.speakText)}
                className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-sm font-semibold shadow-2xs transition cursor-pointer"
              >
                <Volume2 className="w-4 h-4" />
                <span>Nghe phát âm</span>
              </button>
            )}
          </div>

          {/* CỬA SỔ GIÀNH QUYỀN TRẢ LỜI KHI THÍ SINH CHÍNH SAI */}
          {phase === 'steal_window' && (
            <div className="rounded-2xl bg-amber-50 border-2 border-amber-300 p-4 sm:p-5 space-y-3">
              <div className="flex items-center gap-2 text-sm font-extrabold text-amber-950">
                <Hand className="w-4 h-4 text-amber-600" />
                <span>Giáo viên bấm chọn thí sinh giơ tay giành quyền trả lời:</span>
              </div>

              <div className="flex flex-wrap items-center gap-2.5">
                {contestants.map((c, idx) => {
                  if (idx === activeTurnIdx) return null;
                  return (
                    <button
                      key={`steal-${c.id}`}
                      type="button"
                      disabled={c.isBot}
                      onClick={() => handleSelectStealer(idx)}
                      className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-amber-500 hover:bg-amber-600 text-white text-sm font-extrabold shadow-2xs transition cursor-pointer disabled:opacity-60"
                    >
                      <Hand className="w-4 h-4" />
                      <span>{c.name} giành quyền</span>
                    </button>
                  );
                })}

                <button
                  type="button"
                  onClick={handleSkipSteal}
                  className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl bg-white hover:bg-slate-100 border border-slate-300 text-slate-700 text-sm font-bold transition cursor-pointer"
                >
                  <span>Không ai giành quyền (Hiện đáp án)</span>
                </button>
              </div>
            </div>
          )}

          {/* 4 LỰA CHỌN TRẮC NGHIỆM A / B / C / D */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            {currentQuestion.options.map((opt, idx) => {
              const isEliminated = eliminatedOptionIndices.includes(idx);
              const isRevealedCorrect =
                phase === 'question_done' && opt.isCorrect;
              const isWrongPicked =
                (phase === 'question_done' || phase === 'steal_window') &&
                chosenOptionIdx === idx &&
                !opt.isCorrect;

              const canClick =
                (phase === 'answering' || phase === 'steal_answering') &&
                !isEliminated &&
                !currentResponder?.isBot;

              let cardStyle =
                'bg-white border-indigo-200 text-indigo-950 hover:border-indigo-400 hover:bg-indigo-50/60';
              if (isRevealedCorrect) {
                cardStyle = 'bg-emerald-50 border-emerald-500 text-emerald-950';
              } else if (isEliminated || isWrongPicked) {
                cardStyle =
                  'bg-rose-50/70 border-rose-200 text-rose-400 opacity-65 cursor-not-allowed';
              } else if (!canClick) {
                cardStyle = 'bg-slate-50 border-slate-200 text-slate-700';
              }

              return (
                <button
                  key={`opt-${idx}`}
                  type="button"
                  disabled={!canClick}
                  onClick={() =>
                    phase === 'answering'
                      ? handlePrimaryAnswer(idx)
                      : handleStealAnswer(idx)
                  }
                  className={`rounded-2xl border-2 p-4 flex items-center justify-between gap-3 text-left transition ${
                    canClick ? 'cursor-pointer' : ''
                  } ${cardStyle}`}
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <span
                      className={`w-9 h-9 rounded-xl font-black text-sm flex items-center justify-center shrink-0 ${
                        isRevealedCorrect
                          ? 'bg-emerald-600 text-white'
                          : isEliminated
                            ? 'bg-rose-200 text-rose-700'
                            : 'bg-indigo-100 text-indigo-700'
                      }`}
                    >
                      {OPTION_LABELS[idx]}
                    </span>
                    <div className="min-w-0">
                      <div className="text-lg sm:text-xl font-black truncate">
                        {opt.mainText}
                      </div>
                      {!hidePinyin && opt.subText && (
                        <div className="text-xs font-semibold text-sky-600 truncate">
                          {opt.subText}
                        </div>
                      )}
                    </div>
                  </div>

                  {isRevealedCorrect && (
                    <CheckCircle2 className="w-5 h-5 text-emerald-600 shrink-0" />
                  )}
                  {(isEliminated || isWrongPicked) && (
                    <XCircle className="w-5 h-5 text-rose-500 shrink-0" />
                  )}
                </button>
              );
            })}
          </div>

          {/* Nút sang câu / lượt kế tiếp khi hoàn tất câu hiện tại */}
          {phase === 'question_done' && (
            <div className="flex justify-end pt-1">
              <button
                type="button"
                onClick={handleNextTurn}
                className="inline-flex items-center gap-2 px-6 py-3 rounded-2xl bg-indigo-600 hover:bg-indigo-700 text-white text-sm font-extrabold shadow transition cursor-pointer"
              >
                <SkipForward className="w-4 h-4" />
                <span>
                  {questionIndex + 1 >= totalQuestions
                    ? 'Xem bảng xếp hạng chung cuộc'
                    : 'Sang câu & thí sinh tiếp theo'}
                </span>
              </button>
            </div>
          )}
        </div>
      )}
    </div>
  );
}