import React, { useEffect, useState } from 'react';
import {
  Shuffle,
  Users,
  Eye,
  Pencil,
  Volume2,
  Sparkles,
  Check,
  Trophy,
  Shield,
  RefreshCw,
} from 'lucide-react';
import { speakChinese, playSfx } from '../utils/soundEffects';
import { shuffleArray, fireCelebration } from '../utils/gameHelpers';
import { DEFAULT_GAME_CONFIG } from '../config/gameConfig';
import GameSummaryModal from './GameSummaryModal';

const TEAM_PRESETS = [
  { name: 'Đội Gấu Trúc', color: 'from-emerald-400 to-teal-500' },
  { name: 'Đội Thỏ Con', color: 'from-rose-400 to-pink-500' },
  { name: 'Đội Hổ Vàng', color: 'from-amber-400 to-orange-500' },
  { name: 'Đội Cá Heo', color: 'from-sky-400 to-indigo-500' },
];

export default function BoardBattleGame({
  vocabPool,
  allVocab,
  questionLimit = DEFAULT_GAME_CONFIG.questionLimits.listen,
  onChooseOtherMode,
}) {
  const [teamCount, setTeamCount] = useState(2);
  const [teams, setTeams] = useState([
    { name: 'Đội Gấu Trúc', score: 0, shield: false, color: TEAM_PRESETS[0].color },
    { name: 'Đội Thỏ Con', score: 0, shield: false, color: TEAM_PRESETS[1].color },
  ]);
  const [editingTeamIdx, setEditingTeamIdx] = useState(null);
  const [tempTeamName, setTempTeamName] = useState('');

  // 'both' | 'hanzi_only' | 'emoji_only'
  const [displayMode, setDisplayMode] = useState('both');

  const [currentTeamIdx, setCurrentTeamIdx] = useState(0);
  const [boardTiles, setBoardTiles] = useState([]);
  const [activeTile, setActiveTile] = useState(null);
  const [tileRevealed, setTileRevealed] = useState(false);
  const [targetTeamIdx, setTargetTeamIdx] = useState(1);
  const [isFinished, setIsFinished] = useState(false);
  const [battleNotice, setBattleNotice] = useState('');

  const handleChangeTeamCount = (count) => {
    setTeamCount(count);
    setTeams((prev) =>
      Array.from({ length: count }, (_, idx) => ({
        name: prev[idx]?.name || TEAM_PRESETS[idx].name,
        score: 0,
        shield: false,
        color: TEAM_PRESETS[idx].color,
      }))
    );
    setCurrentTeamIdx(0);
    setEditingTeamIdx(null);
    setIsFinished(false);
    setBattleNotice('');
  };

  const startEditTeamName = (idx) => {
    setEditingTeamIdx(idx);
    setTempTeamName(teams[idx].name);
  };

  const saveTeamName = (idx) => {
    const trimmed = tempTeamName.trim();
    if (trimmed) {
      setTeams((prev) =>
        prev.map((t, i) => (i === idx ? { ...t, name: trimmed } : t))
      );
    }
    setEditingTeamIdx(null);
  };

  const setupBoardGame = (pool = vocabPool, limit = questionLimit) => {
    const source = pool.length ? pool : allVocab;
    const tileCount = Math.max(4, Math.min(20, Number(limit) || 12));

    const specialPool = [
      { type: 'bonus', label: 'Tặng +20 điểm!', icon: '🎁', delta: 20 },
      { type: 'swap', label: 'Hoán đổi điểm với đội khác!', icon: '🔄' },
      { type: 'steal', label: 'Cướp 15 điểm của đội khác!', icon: '🏴‍☠️', delta: 15 },
      { type: 'double', label: 'Nhân đôi số điểm hiện có!', icon: '✨' },
      { type: 'lose_turn', label: 'Mất lượt tiếp theo!', icon: '⏭️' },
      { type: 'shield', label: 'Nhận Khiên Bảo Vệ (chặn cướp điểm)!', icon: '🛡️' },
    ];

    const challengeModifiers = [
      { id: 'double_pts', label: '🔥 Thách đấu x2 điểm câu này!', ptsMultiplier: 2 },
      { id: 'team_help', label: '🤝 Mời 1 bạn cùng đội lên hỗ trợ!', ptsMultiplier: 1 },
      { id: 'normal', label: '🎯 Câu hỏi chuẩn', ptsMultiplier: 1 },
    ];

    const specialIndices = new Set();
    if (tileCount >= 6) {
      specialIndices.add(Math.floor(tileCount * 0.2));
      specialIndices.add(Math.floor(tileCount * 0.55));
      specialIndices.add(Math.floor(tileCount * 0.85));
    }

    const tiles = Array.from({ length: tileCount }, (_, idx) => {
      const vocab = source[idx % source.length];
      const special = specialIndices.has(idx)
        ? specialPool[Math.floor(Math.random() * specialPool.length)]
        : null;
      const modifier = !special
        ? challengeModifiers[idx % challengeModifiers.length]
        : null;

      return {
        id: idx + 1,
        opened: false,
        vocab,
        points: 10 + (idx % 3) * 5,
        special,
        modifier,
      };
    });

    setBoardTiles(shuffleArray(tiles).map((t, i) => ({ ...t, number: i + 1 })));
    setActiveTile(null);
    setTileRevealed(false);
    setCurrentTeamIdx(0);
    setIsFinished(false);
    setBattleNotice('');
  };

  useEffect(() => {
    setupBoardGame(vocabPool, questionLimit);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [vocabPool, questionLimit]);

  const handleOpenTile = (tile) => {
    if (tile.opened || isFinished) return;
    setActiveTile(tile);
    setTileRevealed(false);
    setBattleNotice('');

    const defaultOther = (currentTeamIdx + 1) % teams.length;
    setTargetTeamIdx(defaultOther);

    if (!tile.special) {
      speakChinese(tile.vocab.hanzi);
    } else {
      playSfx('powerup');
    }
  };

  const handleSwapCurrentVocab = () => {
    if (!activeTile || activeTile.special) return;
    const source = vocabPool.length ? vocabPool : allVocab;
    const candidates = source.filter((v) => v.id !== activeTile.vocab.id);
    if (!candidates.length) return;
    const nextVocab = candidates[Math.floor(Math.random() * candidates.length)];
    setActiveTile((prev) => ({ ...prev, vocab: nextVocab }));
    setTileRevealed(false);
    speakChinese(nextVocab.hanzi);
  };

  const handleAwardTeam = (awarded) => {
    if (!activeTile) return;

    const updatedTiles = boardTiles.map((t) =>
      t.id === activeTile.id ? { ...t, opened: true } : t
    );
    setBoardTiles(updatedTiles);

    const sp = activeTile.special;
    let noticeMsg = '';

    if (sp) {
      playSfx('powerup');
      if (sp.type === 'bonus') {
        setTeams((prev) =>
          prev.map((team, idx) =>
            idx === currentTeamIdx ? { ...team, score: team.score + sp.delta } : team
          )
        );
        noticeMsg = `${teams[currentTeamIdx].name} nhận +${sp.delta} điểm!`;
      } else if (sp.type === 'shield') {
        setTeams((prev) =>
          prev.map((team, idx) =>
            idx === currentTeamIdx ? { ...team, shield: true } : team
          )
        );
        noticeMsg = `${teams[currentTeamIdx].name} đã bật Khiên Bảo Vệ 🛡️!`;
      } else if (sp.type === 'double') {
        fireCelebration();
        setTeams((prev) =>
          prev.map((team, idx) =>
            idx === currentTeamIdx ? { ...team, score: team.score * 2 } : team
          )
        );
        noticeMsg = `${teams[currentTeamIdx].name} nhân đôi điểm hiện có ✨!`;
      } else if (sp.type === 'swap') {
        setTeams((prev) => {
          const copy = [...prev];
          const myScore = copy[currentTeamIdx].score;
          const otherScore = copy[targetTeamIdx].score;
          copy[currentTeamIdx] = { ...copy[currentTeamIdx], score: otherScore };
          copy[targetTeamIdx] = { ...copy[targetTeamIdx], score: myScore };
          return copy;
        });
        noticeMsg = `${teams[currentTeamIdx].name} đã hoán đổi điểm với ${teams[targetTeamIdx].name}!`;
      } else if (sp.type === 'steal') {
        setTeams((prev) => {
          const copy = [...prev];
          const targetTeam = copy[targetTeamIdx];
          if (targetTeam.shield) {
            copy[targetTeamIdx] = { ...targetTeam, shield: false };
            noticeMsg = `Khiên của ${targetTeam.name} đã chặn đứng cú cướp điểm! 🛡️`;
            return copy;
          }
          const stolen = Math.min(sp.delta, targetTeam.score);
          copy[targetTeamIdx] = {
            ...targetTeam,
            score: targetTeam.score - stolen,
          };
          copy[currentTeamIdx] = {
            ...copy[currentTeamIdx],
            score: copy[currentTeamIdx].score + stolen,
          };
          noticeMsg = `${copy[currentTeamIdx].name} cướp được ${stolen} điểm của ${targetTeam.name}!`;
          return copy;
        });
      }
    } else if (awarded) {
      const mult = activeTile.modifier?.ptsMultiplier || 1;
      const earned = activeTile.points * mult;
      playSfx('correct');
      fireCelebration();
      setTeams((prev) =>
        prev.map((team, idx) =>
          idx === currentTeamIdx ? { ...team, score: team.score + earned } : team
        )
      );
      noticeMsg = `${teams[currentTeamIdx].name} ghi +${earned} điểm!`;
    } else {
      playSfx('wrong');
      noticeMsg = `Lượt này chưa ghi điểm cho ${teams[currentTeamIdx].name}.`;
    }

    setBattleNotice(noticeMsg);

    const openedCount = updatedTiles.filter((t) => t.opened).length;
    const skipNext = sp?.type === 'lose_turn';
    setActiveTile(null);
    setTileRevealed(false);

    if (openedCount >= updatedTiles.length) {
      playSfx('powerup');
      fireCelebration();
      setIsFinished(true);
      return;
    }

    setCurrentTeamIdx((prev) => (prev + (skipNext ? 2 : 1)) % teams.length);
  };

  const resetAllScores = () => {
    setTeams((prev) => prev.map((t) => ({ ...t, score: 0, shield: false })));
    setupBoardGame(vocabPool, questionLimit);
  };

  if (isFinished) {
    const sortedTeams = [...teams].sort((a, b) => b.score - a.score);
    const topTeam = sortedTeams[0];

    return (
      <div className="space-y-4">
        <GameSummaryModal
          title={
            topTeam ? `${topTeam.name} dẫn đầu lượt thi đấu!` : 'Hoàn thành lượt thi đấu!'
          }
          scoreEarned={topTeam ? topTeam.score : 0}
          correctCount={boardTiles.length}
          totalQuestions={boardTiles.length}
          onRestart={resetAllScores}
          onChooseOtherMode={onChooseOtherMode}
        />

        <div className="bg-white rounded-2xl p-4 border border-indigo-100 max-w-2xl mx-auto space-y-2">
          <div className="text-xs font-bold uppercase tracking-wider text-indigo-500 flex items-center gap-1.5">
            <Trophy className="w-4 h-4 text-amber-500" /> Bảng xếp hạng các đội
          </div>
          {sortedTeams.map((team, idx) => (
            <div
              key={idx}
              className="flex items-center justify-between px-3.5 py-2 rounded-xl bg-slate-50 text-sm font-semibold"
            >
              <span>
                #{idx + 1} {team.name}
              </span>
              <span className="font-extrabold text-indigo-700">{team.score} điểm</span>
            </div>
          ))}
        </div>
      </div>
    );
  }

  const openedTilesCount = boardTiles.filter((t) => t.opened).length;
  const needsTargetTeam =
    activeTile?.special?.type === 'swap' || activeTile?.special?.type === 'steal';
  const effectivePoints = activeTile
    ? activeTile.points * (activeTile.modifier?.ptsMultiplier || 1)
    : 0;

  return (
    <div className="space-y-5">
      {/* Thanh cấu hình phòng đấu & tiến độ số ô */}
      <div className="bg-white rounded-2xl p-3.5 border border-indigo-100 shadow-sm flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2">
          <Users className="w-4 h-4 text-indigo-600" />
          <span className="text-xs font-semibold text-slate-600">Số đội:</span>
          {[2, 3, 4].map((num) => (
            <button
              key={num}
              onClick={() => handleChangeTeamCount(num)}
              className={`px-3 py-1 rounded-lg text-xs font-bold transition cursor-pointer ${
                teamCount === num
                  ? 'bg-indigo-600 text-white'
                  : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
              }`}
            >
              {num} đội
            </button>
          ))}
          <span className="ml-2 text-xs font-bold text-indigo-700 bg-indigo-50 px-2.5 py-1 rounded-lg">
            Tiến độ: {openedTilesCount} / {boardTiles.length} ô
          </span>
        </div>

        <div className="flex items-center gap-2">
          <Eye className="w-4 h-4 text-indigo-600" />
          <span className="text-xs font-semibold text-slate-600">Hiển thị thẻ:</span>
          <select
            value={displayMode}
            onChange={(e) => setDisplayMode(e.target.value)}
            className="px-3 py-1 rounded-lg border border-slate-200 text-xs font-semibold bg-slate-50 text-slate-700"
          >
            <option value="both">Hình + Chữ Hán (Dễ)</option>
            <option value="hanzi_only">Chỉ Chữ Hán (Ẩn hình)</option>
            <option value="emoji_only">Chỉ Hình ảnh (Ẩn chữ)</option>
          </select>
        </div>
      </div>

      {/* Bảng điểm các đội */}
      <div
        className={`grid grid-cols-1 gap-3.5 ${
          teamCount === 2
            ? 'sm:grid-cols-2'
            : teamCount === 3
            ? 'sm:grid-cols-3'
            : 'sm:grid-cols-2 lg:grid-cols-4'
        }`}
      >
        {teams.map((team, idx) => {
          const isTurn = idx === currentTeamIdx;
          const isEditing = editingTeamIdx === idx;

          return (
            <div
              key={idx}
              className={`rounded-2xl p-4 text-white bg-linear-to-r ${team.color} flex items-center justify-between shadow-sm ${
                isTurn ? 'ring-4 ring-indigo-300 scale-[1.01]' : 'opacity-85'
              } transition`}
            >
              <div className="min-w-0 flex-1 pr-2">
                <div className="flex items-center gap-1.5 text-[11px] uppercase tracking-wider font-semibold opacity-90">
                  <span>{isTurn ? '👉 Đang tới lượt' : `Đội #${idx + 1}`}</span>
                  {team.shield && (
                    <span className="inline-flex items-center gap-0.5 bg-white/25 px-1.5 py-0.5 rounded-md text-[10px]">
                      <Shield className="w-3 h-3" /> Khiên
                    </span>
                  )}
                </div>

                {isEditing ? (
                  <div className="flex items-center gap-1 mt-1">
                    <input
                      type="text"
                      value={tempTeamName}
                      onChange={(e) => setTempTeamName(e.target.value)}
                      onKeyDown={(e) => e.key === 'Enter' && saveTeamName(idx)}
                      autoFocus
                      className="w-full px-2 py-0.5 rounded bg-white/95 text-slate-900 text-sm font-bold outline-none"
                    />
                    <button
                      onClick={() => saveTeamName(idx)}
                      className="p-1 rounded bg-white/25 hover:bg-white/40 cursor-pointer"
                      title="Lưu tên"
                    >
                      <Check className="w-3.5 h-3.5" />
                    </button>
                  </div>
                ) : (
                  <button
                    onClick={() => startEditTeamName(idx)}
                    title="Bấm để đổi tên đội"
                    className="group flex items-center gap-1.5 text-left font-bold text-base truncate hover:underline cursor-pointer mt-0.5"
                  >
                    <span className="truncate">{team.name}</span>
                    <Pencil className="w-3 h-3 opacity-70 group-hover:opacity-100 shrink-0" />
                  </button>
                )}
              </div>

              <div className="text-3xl font-black shrink-0">{team.score}</div>
            </div>
          );
        })}
      </div>

      {battleNotice && !activeTile && (
        <div className="px-4 py-2.5 rounded-2xl bg-indigo-50 border border-indigo-200 text-indigo-900 text-xs sm:text-sm font-semibold text-center">
          {battleNotice}
        </div>
      )}

      {/* Màn hình câu hỏi hoặc Bảng ô số */}
      {activeTile ? (
        <div className="bg-white rounded-3xl p-6 sm:p-8 border-2 border-indigo-200 shadow-md text-center space-y-5 max-w-xl mx-auto">
          <div className="text-sm font-semibold text-indigo-500">
            Ô số #{activeTile.number} • {activeTile.special ? 'Thẻ sự kiện / phá bĩnh' : `${effectivePoints} điểm`}
          </div>

          {!activeTile.special && activeTile.modifier && (
            <div className="inline-flex items-center gap-2 px-3.5 py-1.5 rounded-full bg-amber-100 text-amber-900 text-xs font-bold">
              <span>{activeTile.modifier.label}</span>
            </div>
          )}

          {activeTile.special ? (
            <div className="py-3 space-y-4">
              <div className="text-6xl">{activeTile.special.icon}</div>
              <div className="text-2xl font-extrabold text-amber-600">
                {activeTile.special.label}
              </div>

              {needsTargetTeam && (
                <div className="bg-amber-50 border border-amber-200 rounded-2xl p-3.5 space-y-2">
                  <div className="text-xs font-semibold text-amber-800">
                    Chọn đội chịu tác động:
                  </div>
                  <div className="flex flex-wrap justify-center gap-2">
                    {teams.map((t, i) => {
                      if (i === currentTeamIdx) return null;
                      return (
                        <button
                          key={i}
                          onClick={() => setTargetTeamIdx(i)}
                          className={`px-3.5 py-1.5 rounded-xl text-xs font-bold transition cursor-pointer ${
                            targetTeamIdx === i
                              ? 'bg-amber-600 text-white shadow'
                              : 'bg-white text-slate-700 border border-amber-200 hover:bg-amber-100'
                          }`}
                        >
                          {t.name} ({t.score}đ{t.shield ? ' • 🛡️' : ''})
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}
            </div>
          ) : (
            <div className="space-y-3">
              {(displayMode === 'both' || displayMode === 'emoji_only') && (
                <div className="text-6xl">{activeTile.vocab.emoji}</div>
              )}

              {(displayMode === 'both' || displayMode === 'hanzi_only') && (
                <div className="text-5xl font-extrabold text-indigo-950">
                  {activeTile.vocab.hanzi}
                </div>
              )}

              <div className="flex flex-wrap items-center justify-center gap-2">
                <button
                  onClick={() => speakChinese(activeTile.vocab.hanzi)}
                  className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-sky-50 hover:bg-sky-100 text-sky-700 text-xs font-semibold cursor-pointer"
                >
                  <Volume2 className="w-3.5 h-3.5" /> Nghe phát âm
                </button>
                <button
                  onClick={handleSwapCurrentVocab}
                  className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-semibold cursor-pointer"
                >
                  <RefreshCw className="w-3.5 h-3.5" /> Đổi từ khác
                </button>
              </div>

              {tileRevealed ? (
                <div className="p-3 rounded-2xl bg-indigo-50 text-indigo-950 space-y-0.5">
                  <div className="text-xl font-bold">{activeTile.vocab.hanzi}</div>
                  <div className="text-base font-semibold text-sky-600">
                    {activeTile.vocab.pinyin} —{' '}
                    <span className="text-slate-700">{activeTile.vocab.meaning}</span>
                  </div>
                </div>
              ) : (
                <button
                  onClick={() => setTileRevealed(true)}
                  className="mt-1 px-4 py-2 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 text-sm font-semibold cursor-pointer"
                >
                  Hiện đáp án (Chữ Hán, Pinyin &amp; Nghĩa)
                </button>
              )}
            </div>
          )}

          <div className="flex justify-center gap-3 pt-2">
            {activeTile.special ? (
              <button
                onClick={() => handleAwardTeam(true)}
                className="inline-flex items-center gap-1.5 px-6 py-2.5 rounded-xl bg-amber-500 hover:bg-amber-600 text-white font-semibold cursor-pointer"
              >
                <Sparkles className="w-4 h-4" /> Áp dụng &amp; Đổi lượt
              </button>
            ) : (
              <>
                <button
                  onClick={() => handleAwardTeam(true)}
                  className="px-5 py-2.5 rounded-xl bg-emerald-500 hover:bg-emerald-600 text-white font-semibold cursor-pointer"
                >
                  Trả lời đúng (+{effectivePoints})
                </button>
                <button
                  onClick={() => handleAwardTeam(false)}
                  className="px-5 py-2.5 rounded-xl bg-slate-200 hover:bg-slate-300 text-slate-800 font-semibold cursor-pointer"
                >
                  Chưa đúng / Đổi lượt
                </button>
              </>
            )}
          </div>
        </div>
      ) : (
        <>
          <div className="grid grid-cols-3 sm:grid-cols-4 gap-3.5">
            {boardTiles.map((tile) => (
              <button
                key={tile.id}
                disabled={tile.opened}
                onClick={() => handleOpenTile(tile)}
                className={`h-28 rounded-2xl font-bold text-2xl flex flex-col items-center justify-center transition ${
                  tile.opened
                    ? 'bg-slate-200/70 text-slate-400 cursor-not-allowed'
                    : 'bg-linear-to-br from-indigo-500 to-sky-500 hover:from-indigo-600 hover:to-sky-600 text-white shadow hover:-translate-y-0.5 cursor-pointer'
                }`}
              >
                {tile.opened ? (
                  <span className="text-xs font-semibold">Đã mở</span>
                ) : (
                  <>
                    <span>#{tile.number}</span>
                    <span className="text-xs font-normal opacity-85 mt-1">
                      {tile.special ? '⚡ Sự kiện' : `${tile.points} điểm`}
                    </span>
                  </>
                )}
              </button>
            ))}
          </div>

          <div className="flex flex-wrap justify-end gap-2.5">
            <button
              onClick={resetAllScores}
              className="px-4 py-2 rounded-xl bg-white border border-slate-200 hover:bg-slate-50 text-sm font-semibold text-slate-600 cursor-pointer"
            >
              Đặt lại điểm về 0
            </button>
            <button
              onClick={() => setupBoardGame(vocabPool, questionLimit)}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-white border border-slate-200 hover:bg-slate-50 text-sm font-semibold text-slate-700 cursor-pointer"
            >
              <Shuffle className="w-4 h-4" /> Xáo trộn bảng mới
            </button>
          </div>
        </>
      )}
    </div>
  );
}