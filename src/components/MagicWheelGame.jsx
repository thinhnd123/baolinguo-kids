import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  Disc,
  Volume2,
  Eye,
  EyeOff,
  RotateCcw,
  Sparkles,
  Trophy,
  Plus,
  Trash2,
  Play,
  SkipForward,
  CheckCircle2,
  XCircle,
  Lightbulb,
  Clock,
} from 'lucide-react';
import { DEFAULT_GAME_CONFIG } from '../config/gameConfig';
import { INITIAL_VOCAB } from '../data/vocabData';
import { INITIAL_SENTENCES } from '../data/sentenceData';
import { fireCelebration, shuffleArray } from '../utils/gameHelpers';
import { playSfx, speakChinese } from '../utils/soundEffects';

const TURN_SECONDS = 15;

const WHEEL_SEGMENTS = [
  { id: 's1', label: '100', sub: 'điểm', type: 'points', value: 100, color: '#4f46e5' },
  { id: 's2', label: '200', sub: 'điểm', type: 'points', value: 200, color: '#0284c7' },
  { id: 's3', label: 'MẤT LƯỢT', sub: 'đổi người', type: 'lose_turn', value: 0, color: '#e11d48' },
  { id: 's4', label: '300', sub: 'điểm', type: 'points', value: 300, color: '#0d9488' },
  { id: 's5', label: 'x2 ĐIỂM', sub: 'nhân đôi', type: 'double', value: 0, color: '#d97706' },
  { id: 's6', label: '400', sub: 'điểm', type: 'points', value: 400, color: '#7c3aed' },
  { id: 's7', label: '+1 LƯỢT', sub: '150đ + giữ', type: 'extra_turn', value: 150, color: '#16a34a' },
  { id: 's8', label: '500', sub: 'điểm', type: 'points', value: 500, color: '#2563eb' },
  { id: 's9', label: 'CHIA 2', sub: 'nửa điểm', type: 'half', value: 0, color: '#ea580c' },
  { id: 's10', label: '250', sub: 'điểm', type: 'points', value: 250, color: '#0891b2' },
];

const ALPHABET_LETTERS = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ'.split('');
const OPTION_LABELS = ['A', 'B', 'C', 'D'];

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

function stripToneMarksToAscii(str) {
  if (!str) return '';
  return str
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/ü|ǖ|ǘ|ǚ|ǜ/gi, 'u')
    .replace(/[^a-zA-Z]/g, '')
    .toUpperCase();
}

function extractHanziChars(str) {
  if (!str) return [];
  return Array.from(str).filter((ch) => !/\s/.test(ch));
}

function buildPuzzle({
  puzzleMode,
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

  if (puzzleMode === 'hanzi' && activeSentences.length > 0) {
    const candidates = activeSentences.filter((s) => {
      const hz = toReadableText(s.hanzi ?? s.chinese ?? s.sentence ?? s.text);
      const chars = extractHanziChars(hz).filter(
        (ch) => !/^[，。！？、,.!?；;：:"]+$/.test(ch)
      );
      return chars.length >= 2;
    });

    const unseen = candidates.filter(
      (s) => !usedKeys.has(`h:${toReadableText(s.id || s.hanzi || s.sentence)}`)
    );
    const pool = unseen.length > 0 ? unseen : candidates.length > 0 ? candidates : activeSentences;
    const chosen = pool[Math.floor(Math.random() * pool.length)];
    usedKeys.add(`h:${toReadableText(chosen.id || chosen.hanzi || chosen.sentence)}`);

    const fullHanzi = toReadableText(
      chosen.hanzi ?? chosen.chinese ?? chosen.sentence ?? chosen.text
    );
    const meaning =
      toReadableText(chosen.meaning ?? chosen.vietnamese ?? chosen.translation) ||
      'Câu tiếng Trung';
    const pinyin = toReadableText(chosen.pinyin);

    const rawChars = Array.from(fullHanzi).filter((ch) => !/\s/.test(ch));
    const slots = rawChars.map((ch, idx) => {
      const isPunct = /^[，。！？、,.!?；;：:"]+$/.test(ch);
      return {
        index: idx,
        char: ch,
        matchKey: ch,
        revealed: isPunct,
      };
    });

    const targetChars = Array.from(
      new Set(slots.filter((s) => !s.revealed).map((s) => s.matchKey))
    );

    const extraBank = [];
    const seenBank = new Set(targetChars);
    for (const v of shuffleArray(fullVocab)) {
      for (const ch of Array.from(toReadableText(v?.hanzi))) {
        if (!/\s/.test(ch) && !/^[，。！？、,.!?；;：:"]+$/.test(ch) && !seenBank.has(ch)) {
          seenBank.add(ch);
          extraBank.push(ch);
          if (extraBank.length >= 10) break;
        }
      }
      if (extraBank.length >= 10) break;
    }

    const tileChoices = shuffleArray([
      ...targetChars.slice(0, 8),
      ...extraBank.slice(0, Math.max(4, 12 - Math.min(8, targetChars.length))),
    ]);

    const distractors = [];
    const seenOpt = new Set([fullHanzi]);
    for (const s of shuffleArray(activeSentences)) {
      const txt = toReadableText(s?.hanzi ?? s?.chinese ?? s?.sentence ?? s?.text);
      if (txt && !seenOpt.has(txt)) {
        seenOpt.add(txt);
        distractors.push({
          mainText: txt,
          subText: toReadableText(s?.meaning ?? s?.vietnamese),
          isCorrect: false,
        });
        if (distractors.length >= 3) break;
      }
    }

    return {
      mode: 'hanzi',
      title: 'Lật Ô Chữ Hán',
      meaning,
      pinyin,
      fullHanzi,
      emoji: '🧩',
      category: toReadableText(chosen.category) || 'Kho câu',
      slots,
      tileChoices,
      solveOptions: shuffleArray([
        { mainText: fullHanzi, subText: meaning, isCorrect: true },
        ...distractors,
      ]),
    };
  }

  // Mặc định: Lật Ô Chữ Pinyin từ kho từ vựng
  const validVocab = activeVocab.filter(
    (v) => stripToneMarksToAscii(toReadableText(v?.pinyin)).length >= 2
  );
  const poolToUse = validVocab.length > 0 ? validVocab : activeVocab;
  const unseen = poolToUse.filter(
    (v) => !usedKeys.has(`p:${toReadableText(v.id || v.hanzi)}`)
  );
  const source = unseen.length > 0 ? unseen : poolToUse;
  const chosen = source[Math.floor(Math.random() * source.length)];
  usedKeys.add(`p:${toReadableText(chosen.id || chosen.hanzi)}`);

  const hanzi = toReadableText(chosen.hanzi);
  const pinyin = toReadableText(chosen.pinyin);
  const meaning = toReadableText(chosen.meaning) || 'Từ vựng tiếng Trung';
  const emoji = toReadableText(chosen.emoji) || '🎯';
  const category = toReadableText(chosen.category) || 'Tổng hợp';

  const asciiLetters = Array.from(stripToneMarksToAscii(pinyin));
  const slots = asciiLetters.map((letter, idx) => ({
    index: idx,
    char: letter,
    matchKey: letter,
    revealed: false,
  }));

  const distractors = [];
  const seenOpt = new Set([hanzi.toLowerCase()]);
  for (const v of shuffleArray(fullVocab)) {
    const hz = toReadableText(v?.hanzi);
    if (hz && !seenOpt.has(hz.toLowerCase())) {
      seenOpt.add(hz.toLowerCase());
      distractors.push({
        mainText: hz,
        subText: `${toReadableText(v?.pinyin)} • ${toReadableText(v?.meaning)}`,
        isCorrect: false,
      });
      if (distractors.length >= 3) break;
    }
  }

  return {
    mode: 'pinyin',
    title: 'Lật Ô Chữ Pinyin',
    meaning,
    pinyin,
    fullHanzi: hanzi,
    emoji,
    category,
    slots,
    tileChoices: ALPHABET_LETTERS,
    solveOptions: shuffleArray([
      { mainText: hanzi, subText: `${pinyin} • ${meaning}`, isCorrect: true },
      ...distractors,
    ]),
  };
}

export default function MagicWheelGame({
  vocabPool = [],
  allVocab = [],
  sentenceList = [],
  questionLimit = DEFAULT_GAME_CONFIG.questionLimits.listen,
  onAddScore,
  onChooseOtherMode,
}) {
  // Màn hình thiết lập
  const [setupMode, setSetupMode] = useState('pvp'); // 'pvp' | 'solo'
  const [playerNames, setPlayerNames] = useState(['Thí sinh 1', 'Thí sinh 2']);
  const [soloName, setSoloName] = useState('Thí sinh 1');
  const [puzzleMode, setPuzzleMode] = useState('pinyin'); // 'pinyin' | 'hanzi'

  // Trạng thái trận đấu
  const [phase, setPhase] = useState('setup'); // 'setup' | 'ready_spin' | 'spinning' | 'guessing_char' | 'solving_puzzle' | 'round_solved' | 'finished'
  const [contestants, setContestants] = useState([]);
  const [roundIndex, setRoundIndex] = useState(0);
  const [turnIdx, setTurnIdx] = useState(0);
  const [puzzle, setPuzzle] = useState(null);
  const [guessedKeys, setGuessedKeys] = useState([]);
  const [wrongGuessedKeys, setWrongGuessedKeys] = useState([]);
  const [lockedSolveContestants, setLockedSolveContestants] = useState([]);
  const [wheelRotation, setWheelRotation] = useState(0);
  const [spinOutcome, setSpinOutcome] = useState(null);
  const [hidePinyin, setHidePinyin] = useState(false);
  const [timeLeft, setTimeLeft] = useState(TURN_SECONDS);
  const [bannerText, setBannerText] = useState('');
  const [bannerType, setBannerType] = useState('neutral'); // 'neutral' | 'success' | 'error' | 'warning'
  const [totalHumanBonus, setTotalHumanBonus] = useState(0);

  const usedKeysRef = useRef(new Set());
  const timersRef = useRef([]);

  const totalRounds = Math.max(
    1,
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

  const awardPoints = useCallback(
    (cIdx, delta) => {
      setContestants((prev) =>
        prev.map((c, idx) => {
          if (idx !== cIdx) return c;
          const nextScore = Math.max(0, c.score + delta);
          return {
            ...c,
            score: nextScore,
          };
        })
      );
      if (delta > 0 && typeof onAddScore === 'function') {
        onAddScore(delta);
        setTotalHumanBonus((s) => s + delta);
      }
    },
    [onAddScore]
  );

  const loadRound = useCallback(
    (nextRoundIdx, nextTurnIdx, currentContestants) => {
      clearAllTimers();
      const nextPuzzle = buildPuzzle({
        puzzleMode,
        vocabPool,
        allVocab,
        sentenceList,
        usedKeys: usedKeysRef.current,
      });

      setRoundIndex(nextRoundIdx);
      setTurnIdx(nextTurnIdx);
      setPuzzle(nextPuzzle);
      setGuessedKeys([]);
      setWrongGuessedKeys([]);
      setLockedSolveContestants([]);
      setSpinOutcome(null);
      setTimeLeft(TURN_SECONDS);
      setPhase('ready_spin');
      setBannerType('neutral');
      setBannerText(
        `Vòng ${nextRoundIdx + 1}/${totalRounds} — Lượt của ${currentContestants[nextTurnIdx]?.name}: Bấm QUAY NÓN!`
      );
    },
    [allVocab, clearAllTimers, puzzleMode, sentenceList, totalRounds, vocabPool]
  );

  const handleStartGame = () => {
    clearAllTimers();
    usedKeysRef.current = new Set();

    const list =
      setupMode === 'solo'
        ? [
            {
              id: 'p-1',
              name: soloName.trim() || 'Thí sinh 1',
              score: 0,
              solvedCount: 0,
            },
          ]
        : playerNames.slice(0, 4).map((name, idx) => ({
            id: `p-${idx + 1}`,
            name: name.trim() || `Thí sinh ${idx + 1}`,
            score: 0,
            solvedCount: 0,
          }));

    setContestants(list);
    setTotalHumanBonus(0);
    setWheelRotation(0);
    loadRound(0, 0, list);
  };

  const advanceTurn = useCallback(
    (msg, tone = 'neutral') => {
      const nextTurn = (turnIdx + 1) % contestants.length;
      setTurnIdx(nextTurn);
      setSpinOutcome(null);
      setTimeLeft(TURN_SECONDS);
      setPhase('ready_spin');
      setBannerType(tone);
      setBannerText(
        `${msg} — Chuyển lượt sang ${contestants[nextTurn]?.name} quay nón.`
      );
    },
    [contestants, turnIdx]
  );

  // Đồng hồ đếm ngược 15 giây trong pha chọn chữ hoặc giải ô chữ
  useEffect(() => {
    const isTimedPhase = phase === 'guessing_char' || phase === 'solving_puzzle';
    if (!isTimedPhase) return;

    const intervalId = setInterval(() => {
      setTimeLeft((prev) => {
        if (prev <= 1) {
          clearInterval(intervalId);
          return 0;
        }
        return prev - 1;
      });
    }, 1000);

    return () => clearInterval(intervalId);
  }, [phase]);

  // Tự động đổi lượt khi hết 15 giây
  useEffect(() => {
    const isTimedPhase = phase === 'guessing_char' || phase === 'solving_puzzle';
    if (!isTimedPhase || timeLeft > 0) return;

    playSfx('wrong');
    setSpinOutcome(null);

    if (contestants.length > 1) {
      advanceTurn('Hết 15s suy nghĩ', 'error');
    } else {
      setTimeLeft(TURN_SECONDS);
      setPhase('ready_spin');
      setBannerType('error');
      setBannerText('Hết 15s lượt này! Hãy quay nón tiếp để mở ô chữ.');
    }
  }, [advanceTurn, contestants.length, phase, timeLeft]);

  const handleSpinWheel = () => {
    if (phase !== 'ready_spin' || !puzzle) return;

    playSfx('powerup');
    setPhase('spinning');

    const segCount = WHEEL_SEGMENTS.length;
    const sliceDeg = 360 / segCount;
    const chosenIdx = Math.floor(Math.random() * segCount);
    const chosenSeg = WHEEL_SEGMENTS[chosenIdx];

    const targetSliceCenter = chosenIdx * sliceDeg + sliceDeg / 2;
    const desiredMod = (360 - (targetSliceCenter % 360)) % 360;
    const currentMod = ((wheelRotation % 360) + 360) % 360;
    const deltaMod = (desiredMod - currentMod + 360) % 360;
    const nextRotation = wheelRotation + 360 * 5 + deltaMod;

    setWheelRotation(nextRotation);
    setBannerType('neutral');
    setBannerText('Chiếc nón đang quay...');

    scheduleTimeout(() => {
      const currentPlayer = contestants[turnIdx];
      if (!currentPlayer) return;

      if (chosenSeg.type === 'lose_turn') {
        playSfx('wrong');
        setSpinOutcome(chosenSeg);
        if (contestants.length > 1) {
          advanceTurn(`Ô MẤT LƯỢT! ${currentPlayer.name} mất lượt ở vòng quay này`, 'error');
        } else {
          setTimeLeft(TURN_SECONDS);
          setPhase('ready_spin');
          setBannerType('error');
          setBannerText('Ô MẤT LƯỢT! Hãy quay lại để tiếp tục lật ô chữ.');
        }
        return;
      }

      if (chosenSeg.type === 'half') {
        playSfx('wrong');
        setSpinOutcome(chosenSeg);
        setContestants((prev) =>
          prev.map((c, idx) =>
            idx === turnIdx ? { ...c, score: Math.floor(c.score / 2) } : c
          )
        );
        if (contestants.length > 1) {
          advanceTurn(`Ô CHIA 2! Điểm của ${currentPlayer.name} chia đôi`, 'warning');
        } else {
          setTimeLeft(TURN_SECONDS);
          setPhase('ready_spin');
          setBannerType('warning');
          setBannerText(`Ô CHIA 2! Điểm còn ${Math.floor(currentPlayer.score / 2)}đ — hãy quay tiếp!`);
        }
        return;
      }

      setSpinOutcome(chosenSeg);
      setTimeLeft(TURN_SECONDS);
      setPhase('guessing_char');
      setBannerType('warning');

      if (chosenSeg.type === 'double') {
        setBannerText(
          `${currentPlayer.name} quay vào ô NHÂN ĐÔI (x2 điểm nếu đoán trúng)! Gõ phím A–Z hoặc bấm chọn trong ${TURN_SECONDS}s.`
        );
      } else if (chosenSeg.type === 'extra_turn') {
        setBannerText(
          `${currentPlayer.name} quay vào ô +1 LƯỢT (+150đ mỗi ô mở + giữ lượt)! Gõ phím hoặc bấm chọn trong ${TURN_SECONDS}s.`
        );
      } else {
        setBannerText(
          `${currentPlayer.name} quay được ${chosenSeg.value} điểm! Gõ phím A–Z hoặc bấm chọn ô chữ trong ${TURN_SECONDS}s.`
        );
      }
    }, 2200);
  };

  const completePuzzleRound = useCallback(
    (solverIdx, bonusPts) => {
      playSfx('correct');
      if (puzzle?.fullHanzi) {
        speakChinese(puzzle.fullHanzi);
      }
      if (bonusPts > 0) {
        awardPoints(solverIdx, bonusPts);
      }
      setContestants((prev) =>
        prev.map((c, idx) =>
          idx === solverIdx ? { ...c, solvedCount: c.solvedCount + 1 } : c
        )
      );
      setPuzzle((prev) =>
        prev
          ? {
              ...prev,
              slots: prev.slots.map((s) => ({ ...s, revealed: true })),
            }
          : prev
      );
      setPhase('round_solved');
      setBannerType('success');
      setBannerText(
        `Chúc mừng ${contestants[solverIdx]?.name} đã giải xong ô chữ "${puzzle?.fullHanzi}" (+${bonusPts} điểm thưởng)!`
      );
    },
    [awardPoints, contestants, puzzle]
  );

  const handleGuessKey = useCallback(
    (keyStr) => {
      if (phase !== 'guessing_char' || !puzzle || !spinOutcome) return;
      if (guessedKeys.includes(keyStr) || wrongGuessedKeys.includes(keyStr)) return;

      const matchingIndices = puzzle.slots
        .map((s, idx) => ({ s, idx }))
        .filter(({ s }) => !s.revealed && s.matchKey === keyStr);

      if (matchingIndices.length > 0) {
        playSfx('correct');
        const countMatched = matchingIndices.length;
        const updatedSlots = puzzle.slots.map((s, idx) =>
          matchingIndices.some((m) => m.idx === idx) ? { ...s, revealed: true } : s
        );
        const nextGuessed = [...guessedKeys, keyStr];

        setPuzzle((prev) => (prev ? { ...prev, slots: updatedSlots } : prev));
        setGuessedKeys(nextGuessed);

        const activePlayer = contestants[turnIdx];
        let earned = 0;
        if (spinOutcome.type === 'double') {
          earned = Math.max(100, (activePlayer?.score || 100) * countMatched);
        } else if (spinOutcome.type === 'extra_turn') {
          earned = (spinOutcome.value || 150) * countMatched;
        } else {
          earned = (spinOutcome.value || 100) * countMatched;
        }

        awardPoints(turnIdx, earned);

        const allRevealed = updatedSlots.every((s) => s.revealed);
        if (allRevealed) {
          completePuzzleRound(turnIdx, 200);
          return;
        }

        setSpinOutcome(null);
        setTimeLeft(TURN_SECONDS);
        setPhase('ready_spin');
        setBannerType('success');
        setBannerText(
          `Có ${countMatched} ô chữ "${keyStr}"! ${activePlayer?.name} nhận +${earned} điểm và tiếp tục quay nón!`
        );
      } else {
        playSfx('wrong');
        setWrongGuessedKeys((prev) => [...prev, keyStr]);
        const activePlayer = contestants[turnIdx];

        if (spinOutcome.type === 'extra_turn') {
          setSpinOutcome(null);
          setTimeLeft(TURN_SECONDS);
          setPhase('ready_spin');
          setBannerType('warning');
          setBannerText(
            `Không có chữ "${keyStr}", nhưng ${activePlayer?.name} có đặc quyền +1 LƯỢT nên vẫn được quay tiếp!`
          );
        } else if (contestants.length > 1) {
          advanceTurn(`Không có chữ "${keyStr}"`, 'error');
        } else {
          setSpinOutcome(null);
          setTimeLeft(TURN_SECONDS);
          setPhase('ready_spin');
          setBannerType('error');
          setBannerText(`Không có chữ "${keyStr}". Hãy quay lại để chọn chữ khác!`);
        }
      }
    },
    [
      advanceTurn,
      awardPoints,
      completePuzzleRound,
      contestants,
      guessedKeys,
      phase,
      puzzle,
      spinOutcome,
      turnIdx,
      wrongGuessedKeys,
    ]
  );

  const handleOpenSolveModal = () => {
    if (!puzzle || phase === 'round_solved' || phase === 'finished') return;
    if (lockedSolveContestants.includes(turnIdx)) {
      setBannerType('error');
      setBannerText(`${contestants[turnIdx]?.name} đã đoán sai ô chữ ở vòng này!`);
      return;
    }
    setTimeLeft(TURN_SECONDS);
    setPhase('solving_puzzle');
    setBannerType('warning');
    setBannerText(
      `${contestants[turnIdx]?.name} xin GIẢI Ô CHỮ! Chọn 1 trong 4 đáp án dưới đây (${TURN_SECONDS}s):`
    );
  };

  const handlePickSolveOption = useCallback(
    (opt) => {
      if (phase !== 'solving_puzzle' || !puzzle || !opt) return;
      const unrevealedCount = puzzle.slots.filter((s) => !s.revealed).length;

      if (opt.isCorrect) {
        const reward = 250 + unrevealedCount * 50;
        completePuzzleRound(turnIdx, reward);
      } else {
        playSfx('wrong');
        setLockedSolveContestants((prev) => [...prev, turnIdx]);
        if (contestants.length > 1) {
          advanceTurn(
            `${contestants[turnIdx]?.name} giải ô chữ chưa đúng`,
            'error'
          );
        } else {
          setTimeLeft(TURN_SECONDS);
          setPhase('ready_spin');
          setBannerType('error');
          setBannerText('Đáp án giải ô chữ chưa đúng. Hãy tiếp tục quay nón lật thêm chữ!');
        }
      }
    },
    [advanceTurn, completePuzzleRound, contestants, phase, puzzle, turnIdx]
  );

  // Lắng nghe bàn phím vật lý: gõ A-Z để mở ô chữ Pinyin, hoặc phím 1-4 / A-D để chọn đáp án giải ô chữ
  useEffect(() => {
    const onKeyDown = (e) => {
      if (e.repeat) return;

      const tag = e.target?.tagName?.toLowerCase();
      if (
        tag === 'input' ||
        tag === 'textarea' ||
        tag === 'select' ||
        e.target?.isContentEditable
      ) {
        return;
      }

      const pressed = String(e.key || '').toUpperCase();

      if (phase === 'guessing_char' && puzzle) {
        if (puzzle.tileChoices.includes(pressed)) {
          e.preventDefault();
          handleGuessKey(pressed);
        }
        return;
      }

      if (phase === 'solving_puzzle' && puzzle?.solveOptions?.length) {
        const labelIdx = OPTION_LABELS.indexOf(pressed);
        const numIdx = ['1', '2', '3', '4'].indexOf(pressed);
        const targetIdx = labelIdx !== -1 ? labelIdx : numIdx;
        if (targetIdx !== -1 && puzzle.solveOptions[targetIdx]) {
          e.preventDefault();
          handlePickSolveOption(puzzle.solveOptions[targetIdx]);
        }
      }
    };

    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [handleGuessKey, handlePickSolveOption, phase, puzzle]);

  const handleNextRound = () => {
    clearAllTimers();
    const nextIdx = roundIndex + 1;
    if (nextIdx >= totalRounds) {
      playSfx('powerup');
      fireCelebration();
      setPhase('finished');
      return;
    }
    const nextTurn = (turnIdx + 1) % contestants.length;
    loadRound(nextIdx, nextTurn, contestants);
  };

  // MÀN HÌNH 1: THIẾT LẬP
  if (phase === 'setup') {
    return (
      <div className="bg-white rounded-3xl p-6 sm:p-8 border border-indigo-100 shadow-sm space-y-6">
        <div className="space-y-1">
          <div className="inline-flex items-center gap-2 text-xs font-extrabold uppercase tracking-wider text-indigo-600">
            <Disc className="w-4 h-4 text-amber-500" />
            <span>Sân khấu trình chiếu • Chiếc Nón Kỳ Diệu</span>
          </div>
          <h2 className="text-2xl font-black text-indigo-950">
            Thiết lập thí sinh &amp; loại ô chữ
          </h2>
          <p className="text-sm text-slate-500">
            Giáo viên điều khiển trên máy chiếu. Hỗ trợ gõ trực tiếp phím <strong>A–Z</strong> trên bàn phím và tự đổi lượt sau <strong>{TURN_SECONDS}s</strong> nếu hết giờ.
          </p>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <button
            type="button"
            onClick={() => setSetupMode('pvp')}
            className={`p-4 rounded-2xl border-2 text-left transition cursor-pointer ${
              setupMode === 'pvp'
                ? 'bg-indigo-600 border-indigo-600 text-white shadow-sm'
                : 'bg-slate-50 border-slate-200 text-slate-800 hover:border-indigo-300'
            }`}
          >
            <div className="font-extrabold text-base">Thi đấu cá nhân (2–4 thí sinh)</div>
            <div
              className={`text-xs mt-0.5 ${
                setupMode === 'pvp' ? 'text-indigo-100' : 'text-slate-500'
              }`}
            >
              Luân phiên quay nón, tự đổi lượt khi đoán sai hoặc hết {TURN_SECONDS}s
            </div>
          </button>

          <button
            type="button"
            onClick={() => setSetupMode('solo')}
            className={`p-4 rounded-2xl border-2 text-left transition cursor-pointer ${
              setupMode === 'solo'
                ? 'bg-indigo-600 border-indigo-600 text-white shadow-sm'
                : 'bg-slate-50 border-slate-200 text-slate-800 hover:border-indigo-300'
            }`}
          >
            <div className="font-extrabold text-base">1 người chơi (Tích lũy điểm)</div>
            <div
              className={`text-xs mt-0.5 ${
                setupMode === 'solo' ? 'text-indigo-100' : 'text-slate-500'
              }`}
            >
              Tự quay nón và giải ô chữ để đạt điểm cao nhất
            </div>
          </button>
        </div>

        {/* Chọn chế độ ô chữ Pinyin hoặc Chữ Hán */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <button
            type="button"
            onClick={() => setPuzzleMode('pinyin')}
            className={`p-3.5 rounded-2xl border-2 text-left transition cursor-pointer ${
              puzzleMode === 'pinyin'
                ? 'bg-sky-50 border-sky-500 text-sky-950'
                : 'bg-white border-slate-200 text-slate-700'
            }`}
          >
            <div className="font-extrabold text-sm">Ô chữ Pinyin (Gõ phím A–Z hoặc click)</div>
            <div className="text-xs text-slate-500 mt-0.5">
              Lấy từ kho từ vựng, gợi ý nghĩa &amp; Emoji, mở từng chữ cái Pinyin
            </div>
          </button>

          <button
            type="button"
            onClick={() => setPuzzleMode('hanzi')}
            className={`p-3.5 rounded-2xl border-2 text-left transition cursor-pointer ${
              puzzleMode === 'hanzi'
                ? 'bg-amber-50 border-amber-500 text-amber-950'
                : 'bg-white border-slate-200 text-slate-700'
            }`}
          >
            <div className="font-extrabold text-sm">Ô chữ Hán (Câu / Cụm từ)</div>
            <div className="text-xs text-slate-500 mt-0.5">
              Lấy từ kho câu, mở từng chữ Hán trên bảng chữ gợi ý
            </div>
          </button>
        </div>

        {/* Danh sách tên thí sinh */}
        {setupMode === 'pvp' ? (
          <div className="rounded-2xl bg-slate-50 border border-slate-200/80 p-4 space-y-3">
            <div className="flex items-center justify-between">
              <span className="text-xs font-extrabold uppercase tracking-wider text-indigo-600">
                Thí sinh ({playerNames.length}/4)
              </span>
              {playerNames.length < 4 && (
                <button
                  type="button"
                  onClick={() =>
                    setPlayerNames((prev) => [...prev, `Thí sinh ${prev.length + 1}`])
                  }
                  className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl bg-indigo-100 hover:bg-indigo-200 text-indigo-700 text-xs font-bold transition cursor-pointer"
                >
                  <Plus className="w-3.5 h-3.5" /> Thêm thí sinh
                </button>
              )}
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              {playerNames.map((name, idx) => (
                <div
                  key={`p-slot-${idx}`}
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
                    className="w-full text-sm font-bold text-slate-800 focus:outline-none"
                  />
                  {playerNames.length > 2 && (
                    <button
                      type="button"
                      onClick={() =>
                        setPlayerNames((prev) => prev.filter((_, i) => i !== idx))
                      }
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
          <div className="rounded-2xl bg-slate-50 border border-slate-200/80 p-4">
            <label className="block text-xs font-extrabold uppercase tracking-wider text-indigo-600 mb-1.5">
              Tên thí sinh
            </label>
            <input
              type="text"
              value={soloName}
              onChange={(e) => setSoloName(e.target.value)}
              className="w-full max-w-md px-3.5 py-2.5 rounded-xl bg-white border border-slate-200 text-sm font-bold text-slate-800"
            />
          </div>
        )}

        <div className="flex justify-end">
          <button
            type="button"
            onClick={handleStartGame}
            className="inline-flex items-center gap-2 px-6 py-3 rounded-2xl bg-indigo-600 hover:bg-indigo-700 text-white text-sm font-extrabold shadow transition cursor-pointer"
          >
            <Play className="w-4 h-4" />
            <span>Bắt đầu Chiếc Nón Kỳ Diệu ({totalRounds} vòng)</span>
          </button>
        </div>
      </div>
    );
  }

  // MÀN HÌNH 2: TỔNG KẾT
  if (phase === 'finished') {
    const sorted = [...contestants].sort((a, b) => b.score - a.score);
    const winner = sorted[0];

    return (
      <div className="bg-white rounded-3xl p-6 sm:p-8 border border-indigo-100 shadow-sm space-y-6">
        <div className="text-center space-y-2">
          <div className="w-16 h-16 rounded-3xl bg-amber-100 text-amber-600 flex items-center justify-center mx-auto">
            <Trophy className="w-9 h-9" />
          </div>
          <div className="text-xs font-extrabold uppercase tracking-wider text-amber-600">
            Tổng kết Chiếc Nón Kỳ Diệu
          </div>
          <h2 className="text-2xl sm:text-3xl font-black text-indigo-950">
            Vô địch: {winner?.name} ({winner?.score} điểm)
          </h2>
          {totalHumanBonus > 0 && (
            <p className="text-xs font-semibold text-emerald-700">
              Đã cộng +{totalHumanBonus} điểm vào bảng thành tích chung!
            </p>
          )}
        </div>

        <div className="space-y-2.5 max-w-2xl mx-auto">
          {sorted.map((c, idx) => (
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
                    Giải trọn {c.solvedCount} ô chữ
                  </div>
                </div>
              </div>

              <div className="text-xl font-black text-indigo-700">{c.score} đ</div>
            </div>
          ))}
        </div>

        <div className="flex flex-wrap items-center justify-center gap-3">
          <button
            type="button"
            onClick={handleStartGame}
            className="inline-flex items-center gap-2 px-5 py-3 rounded-2xl bg-indigo-600 hover:bg-indigo-700 text-white text-sm font-bold transition cursor-pointer"
          >
            <RotateCcw className="w-4 h-4" />
            <span>Chơi lại trận mới</span>
          </button>

          <button
            type="button"
            onClick={() => setPhase('setup')}
            className="px-5 py-3 rounded-2xl bg-slate-100 hover:bg-slate-200 text-slate-800 text-sm font-bold transition cursor-pointer"
          >
            Đổi thí sinh / chế độ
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

  // MÀN HÌNH 3: SÂN KHẤU CHIẾC NÓN KỲ DIỆU
  const activePlayer = contestants[turnIdx];
  const sliceDeg = 360 / WHEEL_SEGMENTS.length;
  const isTimedPhase = phase === 'guessing_char' || phase === 'solving_puzzle';

  return (
    <div className="bg-white rounded-3xl p-5 sm:p-7 border border-indigo-100 shadow-sm space-y-5">
      {/* Thanh điều khiển trên cùng */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2 text-xs font-extrabold uppercase tracking-wider text-indigo-600">
          <Sparkles className="w-4 h-4 text-amber-500" />
          <span>
            Vòng {roundIndex + 1} / {totalRounds} • {puzzle?.title} • Lượt: {activePlayer?.name}
          </span>

          {isTimedPhase && (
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
            <span>Cài đặt</span>
          </button>
        </div>
      </div>

      {/* Bảng điểm thí sinh */}
      <div
        className={`grid gap-3 ${
          contestants.length === 1
            ? 'grid-cols-1 max-w-xs'
            : contestants.length === 2
              ? 'grid-cols-2'
              : contestants.length === 3
                ? 'grid-cols-1 sm:grid-cols-3'
                : 'grid-cols-2 sm:grid-cols-4'
        }`}
      >
        {contestants.map((c, idx) => {
          const isCurrent = idx === turnIdx;
          return (
            <div
              key={c.id}
              className={`rounded-2xl border-2 px-4 py-3 transition ${
                isCurrent
                  ? 'bg-indigo-600 border-indigo-600 text-white shadow-sm'
                  : 'bg-slate-50 border-slate-200 text-slate-800'
              }`}
            >
              <div className="flex items-center justify-between text-xs font-extrabold">
                <span className="truncate">{c.name}</span>
                {isCurrent && (
                  <span className="px-2 py-0.5 rounded-full bg-amber-400 text-amber-950 text-[10px]">
                    ĐANG CHƠI
                  </span>
                )}
              </div>
              <div className="text-2xl font-black mt-1">
                {c.score} <span className="text-xs font-bold opacity-80">điểm</span>
              </div>
            </div>
          );
        })}
      </div>

      {/* Thông báo trạng thái */}
      {bannerText && (
        <div
          className={`rounded-2xl px-4 py-3 text-sm font-bold border ${
            bannerType === 'success'
              ? 'bg-emerald-50 border-emerald-200 text-emerald-800'
              : bannerType === 'error'
                ? 'bg-rose-50 border-rose-200 text-rose-800'
                : bannerType === 'warning'
                  ? 'bg-amber-50 border-amber-300 text-amber-900'
                  : 'bg-indigo-50/70 border-indigo-100 text-indigo-900'
          }`}
        >
          {bannerText}
        </div>
      )}

      {/* Bố cục sân khấu 2 cột: Chiếc nón bên trái, Ô chữ bên phải */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Cột trái: Vòng quay nón */}
        <div className="lg:col-span-5 rounded-3xl bg-slate-50 border border-slate-200/80 p-5 flex flex-col items-center space-y-4">
          <div className="relative w-64 h-64 sm:w-72 sm:h-72 flex items-center justify-center">
            {/* Kim chỉ trên đỉnh */}
            <div className="absolute -top-2 z-20 w-0 h-0 border-l-[12px] border-l-transparent border-r-[12px] border-r-transparent border-t-[22px] border-t-amber-500 drop-shadow" />

            <div
              className="w-full h-full rounded-full overflow-hidden shadow-md border-4 border-white"
              style={{
                transform: `rotate(${wheelRotation}deg)`,
                transition:
                  phase === 'spinning'
                    ? 'transform 2.15s cubic-bezier(0.16, 1, 0.3, 1)'
                    : 'none',
              }}
            >
              <svg viewBox="0 0 200 200" className="w-full h-full">
                {WHEEL_SEGMENTS.map((seg, i) => {
                  const startAngle = i * sliceDeg;
                  const endAngle = (i + 1) * sliceDeg;
                  const rad1 = ((startAngle - 90) * Math.PI) / 180;
                  const rad2 = ((endAngle - 90) * Math.PI) / 180;
                  const x1 = 100 + 100 * Math.cos(rad1);
                  const y1 = 100 + 100 * Math.sin(rad1);
                  const x2 = 100 + 100 * Math.cos(rad2);
                  const y2 = 100 + 100 * Math.sin(rad2);
                  const largeArc = sliceDeg > 180 ? 1 : 0;
                  const pathD = `M 100 100 L ${x1} ${y1} A 100 100 0 ${largeArc} 1 ${x2} ${y2} Z`;

                  const midAngle = startAngle + sliceDeg / 2;
                  const textRad = ((midAngle - 90) * Math.PI) / 180;
                  const tx = 100 + 62 * Math.cos(textRad);
                  const ty = 100 + 62 * Math.sin(textRad);

                  return (
                    <g key={seg.id}>
                      <path d={pathD} fill={seg.color} stroke="#ffffff" strokeWidth="1.5" />
                      <text
                        x={tx}
                        y={ty}
                        fill="#ffffff"
                        fontSize="9.5"
                        fontWeight="800"
                        textAnchor="middle"
                        dominantBaseline="middle"
                        transform={`rotate(${midAngle}, ${tx}, ${ty})`}
                      >
                        {seg.label}
                      </text>
                    </g>
                  );
                })}
                <circle cx="100" cy="100" r="18" fill="#ffffff" stroke="#e2e8f0" strokeWidth="2" />
              </svg>
            </div>
          </div>

          <button
            type="button"
            disabled={phase !== 'ready_spin'}
            onClick={handleSpinWheel}
            className="w-full py-3.5 px-5 rounded-2xl bg-indigo-600 hover:bg-indigo-700 disabled:bg-slate-300 text-white text-sm font-black tracking-wide shadow transition cursor-pointer disabled:cursor-not-allowed"
          >
            {phase === 'spinning'
              ? 'ĐANG QUAY...'
              : phase === 'ready_spin'
                ? `QUAY NÓN (${activePlayer?.name})`
                : 'HÃY CHỌN Ô CHỮ BÊN PHẢI'}
          </button>
        </div>

        {/* Cột phải: Gợi ý, dãy ô chữ & phím lật ô */}
        <div className="lg:col-span-7 space-y-4">
          {/* Thẻ gợi ý */}
          <div className="rounded-2xl bg-linear-to-r from-indigo-50 via-sky-50 to-amber-50 border border-indigo-100 p-4 flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-3">
              <span className="text-3xl">{puzzle?.emoji}</span>
              <div>
                <div className="text-xs font-bold text-indigo-600">
                  Chủ đề: {puzzle?.category}
                </div>
                <div className="text-lg sm:text-xl font-black text-indigo-950">
                  {puzzle?.meaning}
                </div>
                {phase === 'round_solved' && (
                  <div className="text-sm font-extrabold text-emerald-700 mt-0.5">
                    Đáp án: {puzzle?.fullHanzi}{' '}
                    {!hidePinyin && puzzle?.pinyin ? `(${puzzle.pinyin})` : ''}
                  </div>
                )}
              </div>
            </div>

            <div className="flex items-center gap-2">
              {puzzle?.fullHanzi && (
                <button
                  type="button"
                  onClick={() => speakChinese(puzzle.fullHanzi)}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-white hover:bg-indigo-50 border border-indigo-200 text-indigo-700 text-xs font-bold transition cursor-pointer"
                >
                  <Volume2 className="w-4 h-4" />
                  <span>Nghe đọc</span>
                </button>
              )}

              {phase !== 'round_solved' && (
                <button
                  type="button"
                  onClick={handleOpenSolveModal}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-amber-500 hover:bg-amber-600 text-white text-xs font-extrabold shadow-2xs transition cursor-pointer"
                >
                  <Lightbulb className="w-4 h-4" />
                  <span>Giải ô chữ</span>
                </button>
              )}
            </div>
          </div>

          {/* Hàng ô chữ bí mật */}
          <div className="rounded-2xl bg-slate-50 border border-slate-200/80 p-4 sm:p-5">
            <div className="flex flex-wrap items-center justify-center gap-2">
              {puzzle?.slots.map((slot) => (
                <div
                  key={`slot-${slot.index}`}
                  className={`min-w-10 h-12 px-2.5 rounded-xl border-2 flex items-center justify-center text-lg sm:text-xl font-black transition ${
                    slot.revealed
                      ? 'bg-emerald-50 border-emerald-400 text-emerald-900 shadow-2xs'
                      : 'bg-indigo-950 border-indigo-950 text-transparent select-none'
                  }`}
                >
                  {slot.revealed ? slot.char : '?'}
                </div>
              ))}
            </div>
          </div>

          {/* Chế độ đang chọn đáp án để giải nhanh ô chữ */}
          {phase === 'solving_puzzle' && (
            <div className="rounded-2xl bg-amber-50/80 border-2 border-amber-300 p-4 space-y-3">
              <div className="text-xs font-extrabold uppercase tracking-wider text-amber-900">
                Chọn đáp án đúng để giải ô chữ cho {activePlayer?.name} (bấm A/B/C/D hoặc 1–4)
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                {puzzle?.solveOptions.map((opt, idx) => (
                  <button
                    key={`solve-opt-${idx}`}
                    type="button"
                    onClick={() => handlePickSolveOption(opt)}
                    className="rounded-xl bg-white hover:bg-amber-100/70 border-2 border-amber-300 p-3 text-left transition cursor-pointer"
                  >
                    <div className="flex items-center gap-2.5">
                      <span className="w-7 h-7 rounded-lg bg-amber-500 text-white text-xs font-black flex items-center justify-center shrink-0">
                        {OPTION_LABELS[idx]}
                      </span>
                      <div className="min-w-0">
                        <div className="text-base font-black text-indigo-950 truncate">
                          {opt.mainText}
                        </div>
                        {!hidePinyin && opt.subText && (
                          <div className="text-[11px] font-semibold text-slate-500 truncate">
                            {opt.subText}
                          </div>
                        )}
                      </div>
                    </div>
                  </button>
                ))}
              </div>
            </div>
          )}

          {/* Bảng chữ cái A–Z hoặc bảng chữ Hán để lật ô */}
          {phase !== 'round_solved' && phase !== 'solving_puzzle' && (
            <div className="rounded-2xl bg-white border border-slate-200 p-4 space-y-2.5">
              <div className="text-xs font-extrabold uppercase tracking-wider text-slate-500">
                {puzzle?.mode === 'hanzi'
                  ? 'Bảng chữ Hán gợi ý (bấm chữ học sinh chọn)'
                  : 'Bảng chữ cái Pinyin A–Z (gõ phím A–Z trên bàn phím hoặc bấm chọn)'}
              </div>

              <div
                className={`grid gap-1.5 ${
                  puzzle?.mode === 'hanzi'
                    ? 'grid-cols-4 sm:grid-cols-6'
                    : 'grid-cols-7 sm:grid-cols-9'
                }`}
              >
                {puzzle?.tileChoices.map((k) => {
                  const isGood = guessedKeys.includes(k);
                  const isBad = wrongGuessedKeys.includes(k);
                  const disabled = phase !== 'guessing_char' || isGood || isBad;

                  let btnClass =
                    'bg-indigo-50 hover:bg-indigo-100 border-indigo-200 text-indigo-950';
                  if (isGood) {
                    btnClass = 'bg-emerald-100 border-emerald-400 text-emerald-800 opacity-80';
                  } else if (isBad) {
                    btnClass = 'bg-rose-50 border-rose-200 text-rose-400 opacity-60';
                  } else if (phase !== 'guessing_char') {
                    btnClass = 'bg-slate-50 border-slate-200 text-slate-400';
                  }

                  return (
                    <button
                      key={`key-${k}`}
                      type="button"
                      disabled={disabled}
                      onClick={() => handleGuessKey(k)}
                      className={`h-10 rounded-xl border font-black text-sm flex items-center justify-center transition ${
                        disabled ? 'cursor-not-allowed' : 'cursor-pointer'
                      } ${btnClass}`}
                    >
                      <span>{k}</span>
                      {isGood && <CheckCircle2 className="w-3.5 h-3.5 ml-1 text-emerald-600" />}
                      {isBad && <XCircle className="w-3.5 h-3.5 ml-1 text-rose-500" />}
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          {/* Nút sang vòng kế tiếp */}
          {phase === 'round_solved' && (
            <div className="flex justify-end">
              <button
                type="button"
                onClick={handleNextRound}
                className="inline-flex items-center gap-2 px-6 py-3 rounded-2xl bg-indigo-600 hover:bg-indigo-700 text-white text-sm font-extrabold shadow transition cursor-pointer"
              >
                <SkipForward className="w-4 h-4" />
                <span>
                  {roundIndex + 1 >= totalRounds
                    ? 'Xem bảng xếp hạng chung cuộc'
                    : 'Sang vòng ô chữ tiếp theo'}
                </span>
              </button>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}