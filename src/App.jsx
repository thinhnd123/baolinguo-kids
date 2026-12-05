import React, { useEffect, useMemo, useState } from 'react';
import {
  Sparkles,
  Trophy,
  BookOpen,
  Users,
  Keyboard,
  Headphones,
  Puzzle,
  CircleDot,
  RotateCcw,
  AlignLeft,
  LogOut,
  AudioWaveform,
  Search,
  CheckSquare,
  Ear,
  FolderKanban,
  Hammer,
  Truck,
  Lightbulb,
} from 'lucide-react';
import { INITIAL_VOCAB } from './data/vocabData';
import { INITIAL_SENTENCES } from './data/sentenceData';
import {
  DEFAULT_GAME_CONFIG,
  GAME_CONFIG_STORAGE_KEY,
  loadGameConfig,
} from './config/gameConfig';
import { AUTH_STORAGE_KEY, loadSavedAuthUser } from './config/authConfig';
import LoginScreen from './components/LoginScreen';
import ListenChooseGame from './components/ListenChooseGame';
import TypingPinyinGame from './components/TypingPinyinGame';
import BoardBattleGame from './components/BoardBattleGame';
import MatchingGame from './components/MatchingGame';
import BubblePopGame from './components/BubblePopGame';
import SentenceBuilderGame from './components/SentenceBuilderGame';
import ToneGame from './components/ToneGame';
import ClueHuntGame from './components/ClueHuntGame';
import TrueFalseGame from './components/TrueFalseGame';
import DictationBuilderGame from './components/DictationBuilderGame';
import CategorySortGame from './components/CategorySortGame';
import WhackHanziGame from './components/WhackHanziGame';
import ConveyorExpressGame from './components/ConveyorExpressGame';
import WordGuessGame from './components/WordGuessGame';
import VocabManagerTab from './components/VocabManagerTab';

const STORAGE_KEY = 'baolinguo_kids_vocab_v1';
const SENTENCE_STORAGE_KEY = 'baolinguo_kids_sentences_v1';

function loadInitialVocab() {
  if (typeof window === 'undefined') return INITIAL_VOCAB;
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return INITIAL_VOCAB;
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) && parsed.length > 0 ? parsed : INITIAL_VOCAB;
  } catch {
    return INITIAL_VOCAB;
  }
}

function loadInitialSentences() {
  if (typeof window === 'undefined') return INITIAL_SENTENCES;
  try {
    const raw = window.localStorage.getItem(SENTENCE_STORAGE_KEY);
    if (!raw) return INITIAL_SENTENCES;
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) && parsed.length > 0 ? parsed : INITIAL_SENTENCES;
  } catch {
    return INITIAL_SENTENCES;
  }
}

export default function App() {
  const [currentUser, setCurrentUser] = useState(loadSavedAuthUser);
  const [vocabList, setVocabList] = useState(loadInitialVocab);
  const [sentenceList, setSentenceList] = useState(loadInitialSentences);
  const [gameConfig, setGameConfig] = useState(loadGameConfig);
  const [activeTab, setActiveTab] = useState('game'); // 'game' | 'vocab'
  const [gameMode, setGameMode] = useState('listen'); // 'listen' | 'typing' | 'board' | 'matching' | 'bubble' | 'sentence'
  const [selectedCategory, setSelectedCategory] = useState('Tất cả');
  const [score, setScore] = useState(0);
  const [streak, setStreak] = useState(0);

  useEffect(() => {
    try {
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(vocabList));
    } catch {
      // Bỏ qua nếu bộ nhớ trình duyệt đầy hoặc bị chặn
    }
  }, [vocabList]);

  useEffect(() => {
    try {
      window.localStorage.setItem(SENTENCE_STORAGE_KEY, JSON.stringify(sentenceList));
    } catch {
      // Bỏ qua nếu bộ nhớ trình duyệt đầy hoặc bị chặn
    }
  }, [sentenceList]);

  useEffect(() => {
    try {
      window.localStorage.setItem(GAME_CONFIG_STORAGE_KEY, JSON.stringify(gameConfig));
    } catch {
      // Bỏ qua nếu bộ nhớ trình duyệt đầy hoặc bị chặn
    }
  }, [gameConfig]);

  const categories = useMemo(() => {
    const unique = Array.from(new Set(vocabList.map((v) => v.category)));
    return ['Tất cả', ...unique];
  }, [vocabList]);

  useEffect(() => {
    if (!categories.includes(selectedCategory)) {
      setSelectedCategory('Tất cả');
    }
  }, [categories, selectedCategory]);

  const filteredVocab = useMemo(() => {
    if (selectedCategory === 'Tất cả') return vocabList;
    return vocabList.filter((v) => v.category === selectedCategory);
  }, [vocabList, selectedCategory]);

  const handleLoginSuccess = (account) => {
    setCurrentUser(account);
    try {
      window.localStorage.setItem(AUTH_STORAGE_KEY, JSON.stringify(account));
    } catch {
      // Bỏ qua lỗi lưu trữ
    }
  };

  const handleLogout = () => {
    setCurrentUser(null);
    try {
      window.localStorage.removeItem(AUTH_STORAGE_KEY);
    } catch {
      // Bỏ qua lỗi lưu trữ
    }
  };

  if (!currentUser) {
    return <LoginScreen onLoginSuccess={handleLoginSuccess} />;
  }

  const handleSelectMode = (mode) => {
    setGameMode(mode);
    setActiveTab('game');
  };

  const handleAddVocab = (item) => {
    setVocabList((prev) => [item, ...prev]);
  };

  const handleEditVocab = (updatedItem) => {
    setVocabList((prev) =>
      prev.map((item) => (item.id === updatedItem.id ? updatedItem : item))
    );
  };

  const handleDeleteVocab = (id) => {
    setVocabList((prev) => prev.filter((item) => item.id !== id));
  };

  const handleImportSentences = (importedList) => {
    setSentenceList(importedList);
  };

  const handleAddSentence = (newItem) => {
    setSentenceList((prev) => [newItem, ...prev]);
  };

  const handleEditSentence = (updatedItem) => {
    setSentenceList((prev) =>
      prev.map((item) => (item.id === updatedItem.id ? updatedItem : item))
    );
  };

  const handleDeleteSentence = (id) => {
    setSentenceList((prev) => prev.filter((item) => item.id !== id));
  };

  const handleResetDefaultVocab = () => {
    setVocabList(INITIAL_VOCAB);
    setSentenceList(INITIAL_SENTENCES);
    setSelectedCategory('Tất cả');
    try {
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(INITIAL_VOCAB));
      window.localStorage.setItem(SENTENCE_STORAGE_KEY, JSON.stringify(INITIAL_SENTENCES));
    } catch {
      // Bỏ qua lỗi lưu trữ
    }
  };

  const activeLimit =
    gameConfig.questionLimits[gameMode] ?? DEFAULT_GAME_CONFIG.questionLimits.typing;

  const handleUpdateModeLimit = (newLimit) => {
    setGameConfig((prev) => ({
      ...prev,
      questionLimits: {
        ...prev.questionLimits,
        [gameMode]: Number(newLimit),
      },
    }));
  };

  return (
    <div className="min-h-screen bg-linear-to-br from-sky-50 via-indigo-50 to-amber-50 text-slate-800">
      <header className="sticky top-0 z-20 bg-white/90 backdrop-blur border-b border-indigo-100 px-4 py-3">
        <div className="max-w-5xl mx-auto flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <div className="w-10 h-10 rounded-2xl bg-linear-to-tr from-indigo-500 to-sky-400 text-white flex items-center justify-center shadow">
              <Sparkles className="w-5 h-5" />
            </div>
            <div>
              <h1 className="font-bold text-lg leading-tight text-indigo-950">App học tiếng Trung</h1>
              <p className="text-xs text-slate-500">
                Xin chào, <strong className="text-indigo-700">{currentUser.displayName}</strong>
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <div className="flex items-center gap-1.5 bg-amber-100 text-amber-800 px-3 py-1.5 rounded-full text-sm font-semibold">
              <Trophy className="w-4 h-4 text-amber-600" />
              <span>{score} điểm</span>
              {streak > 1 && (
                <span className="ml-1 text-xs bg-amber-500 text-white px-2 py-0.5 rounded-full">
                  🔥 {streak}
                </span>
              )}
            </div>

            <button
              onClick={() => setActiveTab(activeTab === 'game' ? 'vocab' : 'game')}
              className="flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-sm font-semibold bg-indigo-600 text-white hover:bg-indigo-700 transition cursor-pointer"
            >
              <BookOpen className="w-4 h-4" />
              <span>{activeTab === 'game' ? `Kho từ (${vocabList.length})` : 'Quay lại chơi'}</span>
            </button>

            <button
              type="button"
              onClick={handleLogout}
              title="Đăng xuất"
              className="flex items-center gap-1.5 px-3 py-2 rounded-xl text-sm font-semibold bg-slate-100 text-slate-700 hover:bg-rose-50 hover:text-rose-700 transition cursor-pointer"
            >
              <LogOut className="w-4 h-4" />
              <span className="hidden sm:inline">Đăng xuất</span>
            </button>
          </div>
        </div>
      </header>

      <main className="max-w-5xl mx-auto px-4 py-6">
        {activeTab === 'vocab' ? (
          <div className="space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2 bg-white/80 px-4 py-2.5 rounded-2xl border border-indigo-100 text-xs text-slate-600">
              <span>
                Kho từ vựng &amp; câu tự động lưu trên trình duyệt (<strong>localStorage</strong>).
              </span>
              <button
                type="button"
                onClick={handleResetDefaultVocab}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 font-semibold transition cursor-pointer"
              >
                <RotateCcw className="w-3.5 h-3.5" /> Khôi phục từ mẫu
              </button>
            </div>

            <VocabManagerTab
              vocabList={vocabList}
              onAddVocab={handleAddVocab}
              onEditVocab={handleEditVocab}
              onDeleteVocab={handleDeleteVocab}
            />
          </div>
        ) : (
          <section className="space-y-6">
            <div className="flex flex-wrap items-center justify-between gap-3 bg-white p-3 rounded-2xl border border-indigo-100 shadow-sm">
              <div className="flex flex-wrap gap-2">
                <button
                  onClick={() => handleSelectMode('listen')}
                  className={`flex items-center gap-2 px-4 py-2 rounded-xl text-sm font-semibold transition cursor-pointer ${
                    gameMode === 'listen'
                      ? 'bg-indigo-600 text-white shadow'
                      : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
                  }`}
                >
                  <Headphones className="w-4 h-4" /> Nghe &amp; Chọn
                </button>
                <button
                  onClick={() => handleSelectMode('typing')}
                  className={`flex items-center gap-2 px-4 py-2 rounded-xl text-sm font-semibold transition cursor-pointer ${
                    gameMode === 'typing'
                      ? 'bg-indigo-600 text-white shadow'
                      : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
                  }`}
                >
                  <Keyboard className="w-4 h-4" /> Gõ Pinyin / Nghĩa
                </button>
                <button
                  onClick={() => handleSelectMode('board')}
                  className={`flex items-center gap-2 px-4 py-2 rounded-xl text-sm font-semibold transition cursor-pointer ${
                    gameMode === 'board'
                      ? 'bg-indigo-600 text-white shadow'
                      : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
                  }`}
                >
                  <Users className="w-4 h-4" /> Lật Ô Thi Đấu
                </button>
                <button
                  onClick={() => handleSelectMode('matching')}
                  className={`flex items-center gap-2 px-4 py-2 rounded-xl text-sm font-semibold transition cursor-pointer ${
                    gameMode === 'matching'
                      ? 'bg-indigo-600 text-white shadow'
                      : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
                  }`}
                >
                  <Puzzle className="w-4 h-4" /> Ghép Thẻ
                </button>
                <button
                  onClick={() => handleSelectMode('bubble')}
                  className={`flex items-center gap-2 px-4 py-2 rounded-xl text-sm font-semibold transition cursor-pointer ${
                    gameMode === 'bubble'
                      ? 'bg-indigo-600 text-white shadow'
                      : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
                  }`}
                >
                  <CircleDot className="w-4 h-4" /> Bắt Bong Bóng
                </button>
                <button
                  onClick={() => handleSelectMode('sentence')}
                  className={`flex items-center gap-2 px-4 py-2 rounded-xl text-sm font-semibold transition cursor-pointer ${
                    gameMode === 'sentence'
                      ? 'bg-indigo-600 text-white shadow'
                      : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
                  }`}
                >
                  <AlignLeft className="w-4 h-4" /> Sắp Xếp Câu
                </button>
                <button
                  onClick={() => handleSelectMode('sentence')}
                  className={`flex items-center gap-2 px-4 py-2 rounded-xl text-sm font-semibold transition cursor-pointer ${
                    gameMode === 'sentence'
                      ? 'bg-indigo-600 text-white shadow'
                      : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
                  }`}
                >
                  <AlignLeft className="w-4 h-4" /> Sắp Xếp Câu
                </button>
                <button
                  onClick={() => handleSelectMode('tone')}
                  className={`flex items-center gap-2 px-4 py-2 rounded-xl text-sm font-semibold transition cursor-pointer ${
                    gameMode === 'tone'
                      ? 'bg-indigo-600 text-white shadow'
                      : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
                  }`}
                >
                  <AudioWaveform className="w-4 h-4" /> Nhận Diện Thanh Điệu
                </button>

                <button
                  onClick={() => handleSelectMode('clue')}
                  className={`flex items-center gap-2 px-4 py-2 rounded-xl text-sm font-semibold transition cursor-pointer ${
                    gameMode === 'clue'
                      ? 'bg-indigo-600 text-white shadow'
                      : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
                  }`}
                >
                  <Search className="w-4 h-4" /> Truy Tìm Manh Mối
                </button>

                <button
                  onClick={() => handleSelectMode('truefalse')}
                  className={`flex items-center gap-2 px-4 py-2 rounded-xl text-sm font-semibold transition cursor-pointer ${
                    gameMode === 'truefalse'
                      ? 'bg-indigo-600 text-white shadow'
                      : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
                  }`}
                >
                  <CheckSquare className="w-4 h-4" /> Đúng Hay Sai?
                </button>

                <button
                  onClick={() => handleSelectMode('dictation')}
                  className={`flex items-center gap-2 px-4 py-2 rounded-xl text-sm font-semibold transition cursor-pointer ${
                    gameMode === 'dictation'
                      ? 'bg-indigo-600 text-white shadow'
                      : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
                  }`}
                >
                  <Ear className="w-4 h-4" /> Nghe &amp; Xếp Câu
                </button>

                <button
                  onClick={() => handleSelectMode('category_sort')}
                  className={`flex items-center gap-2 px-4 py-2 rounded-xl text-sm font-semibold transition cursor-pointer ${
                    gameMode === 'category_sort'
                      ? 'bg-indigo-600 text-white shadow'
                      : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
                  }`}
                >
                  <FolderKanban className="w-4 h-4" /> Phân Loại Chủ Đề
                </button>

                <button
                  onClick={() => handleSelectMode('whack')}
                  className={`flex items-center gap-2 px-4 py-2 rounded-xl text-sm font-semibold transition cursor-pointer ${
                    gameMode === 'whack'
                      ? 'bg-indigo-600 text-white shadow'
                      : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
                  }`}
                >
                  <Hammer className="w-4 h-4" /> Đập Chuột Chữ Hán
                </button>

                <button
                  onClick={() => handleSelectMode('conveyor')}
                  className={`flex items-center gap-2 px-4 py-2 rounded-xl text-sm font-semibold transition cursor-pointer ${
                    gameMode === 'conveyor'
                      ? 'bg-indigo-600 text-white shadow'
                      : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
                  }`}
                >
                  <Truck className="w-4 h-4" /> Băng Chuyền Giao Hàng
                </button>

                <button
                  onClick={() => handleSelectMode('word_guess')}
                  className={`flex items-center gap-2 px-4 py-2 rounded-xl text-sm font-semibold transition cursor-pointer ${
                    gameMode === 'word_guess'
                      ? 'bg-indigo-600 text-white shadow'
                      : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
                  }`}
                >
                  <Lightbulb className="w-4 h-4" /> Đoán Chữ Hán Ẩn
                </button>
              </div>

              <div className="flex flex-wrap items-center gap-3">
                <div className="flex items-center gap-1.5">
                  <span className="text-xs font-medium text-slate-500">Số câu/lượt:</span>
                  <select
                    value={activeLimit}
                    onChange={(e) => handleUpdateModeLimit(e.target.value)}
                    className="px-2.5 py-1.5 rounded-xl border border-slate-200 text-xs sm:text-sm font-semibold bg-slate-50 text-indigo-700"
                  >
                    {gameConfig.presetOptions.map((opt) => (
                      <option key={opt} value={opt}>
                        {opt} câu
                      </option>
                    ))}
                  </select>
                </div>

                <div className="flex items-center gap-2">
                  <span className="text-xs font-medium text-slate-500">Chủ đề:</span>
                  <select
                    value={selectedCategory}
                    onChange={(e) => setSelectedCategory(e.target.value)}
                    className="px-3 py-1.5 rounded-xl border border-slate-200 text-sm font-medium bg-slate-50"
                  >
                    {categories.map((cat) => (
                      <option key={cat} value={cat}>
                        {cat}
                      </option>
                    ))}
                  </select>
                </div>
              </div>
            </div>

            {gameMode === 'listen' && (
              <ListenChooseGame
                vocabPool={filteredVocab}
                allVocab={vocabList}
                streak={streak}
                questionLimit={gameConfig.questionLimits.listen}
                allowRepeatIfShort={gameConfig.allowRepeatIfShort}
                onCorrectScore={(pts) => {
                  setScore((s) => s + pts);
                  setStreak((st) => st + 1);
                }}
                onWrongStreakReset={() => setStreak(0)}
                onChooseOtherMode={() => handleSelectMode('typing')}
              />
            )}

            {gameMode === 'typing' && (
              <TypingPinyinGame
                vocabPool={filteredVocab}
                questionLimit={gameConfig.questionLimits.typing}
                allowRepeatIfShort={gameConfig.allowRepeatIfShort}
                onAddScore={(pts) => setScore((s) => s + pts)}
                onChooseOtherMode={() => handleSelectMode('listen')}
              />
            )}

            {gameMode === 'board' && (
              <BoardBattleGame
                vocabPool={filteredVocab}
                allVocab={vocabList}
                questionLimit={gameConfig.questionLimits.listen}
                onChooseOtherMode={() => handleSelectMode('listen')}
              />
            )}

            {gameMode === 'matching' && (
              <MatchingGame
                vocabPool={filteredVocab}
                allVocab={vocabList}
                questionLimit={gameConfig.questionLimits.matching}
                onAddScore={(pts) => setScore((s) => s + pts)}
                onChooseOtherMode={() => handleSelectMode('listen')}
              />
            )}

            {gameMode === 'bubble' && (
              <BubblePopGame
                vocabPool={filteredVocab}
                allVocab={vocabList}
                questionLimit={gameConfig.questionLimits.listen}
                onAddScore={(pts) => setScore((s) => Math.max(0, s + pts))}
                onChooseOtherMode={() => handleSelectMode('listen')}
              />
            )}

            {gameMode === 'sentence' && (
              <SentenceBuilderGame
                sentenceList={sentenceList}
                questionLimit={gameConfig.questionLimits.sentence}
                allowRepeatIfShort={gameConfig.allowRepeatIfShort}
                onImportSentences={handleImportSentences}
                onAddSentence={handleAddSentence}
                onEditSentence={handleEditSentence}
                onDeleteSentence={handleDeleteSentence}
                onResetSentences={handleResetDefaultVocab}
                onAddScore={(pts) => setScore((s) => s + pts)}
                onChooseOtherMode={() => handleSelectMode('listen')}
              />
            )}
            {gameMode === 'tone' && (
              <ToneGame
                vocabPool={filteredVocab}
                allVocab={vocabList}
                questionLimit={gameConfig.questionLimits.tone ?? gameConfig.questionLimits.listen}
                allowRepeatIfShort={gameConfig.allowRepeatIfShort}
                onAddScore={(pts) => setScore((s) => s + pts)}
                onChooseOtherMode={() => handleSelectMode('listen')}
              />
            )}
            {gameMode === 'clue' && (
              <ClueHuntGame
                vocabPool={filteredVocab}
                allVocab={vocabList}
                questionLimit={gameConfig.questionLimits.clue ?? gameConfig.questionLimits.listen}
                allowRepeatIfShort={gameConfig.allowRepeatIfShort}
                onAddScore={(pts) => setScore((s) => s + pts)}
                onChooseOtherMode={() => handleSelectMode('listen')}
              />
            )}
            {gameMode === 'truefalse' && (
              <TrueFalseGame
                vocabPool={filteredVocab}
                allVocab={vocabList}
                streak={streak}
                questionLimit={gameConfig.questionLimits.truefalse ?? gameConfig.questionLimits.listen}
                allowRepeatIfShort={gameConfig.allowRepeatIfShort}
                onCorrectScore={(pts) => {
                  setScore((s) => s + pts);
                  setStreak((st) => st + 1);
                }}
                onWrongStreakReset={() => setStreak(0)}
                onChooseOtherMode={() => handleSelectMode('listen')}
              />
            )}
            {gameMode === 'dictation' && (
              <DictationBuilderGame
                sentenceList={sentenceList}
                questionLimit={gameConfig.questionLimits.dictation ?? gameConfig.questionLimits.sentence}
                allowRepeatIfShort={gameConfig.allowRepeatIfShort}
                onAddScore={(pts) => setScore((s) => s + pts)}
                onChooseOtherMode={() => handleSelectMode('sentence')}
              />
            )}

            {gameMode === 'category_sort' && (
              <CategorySortGame
                allVocab={vocabList}
                questionLimit={
                  gameConfig.questionLimits.category_sort ?? gameConfig.questionLimits.listen
                }
                allowRepeatIfShort={gameConfig.allowRepeatIfShort}
                onAddScore={(pts) => setScore((s) => s + pts)}
                onChooseOtherMode={() => handleSelectMode('listen')}
              />
            )}

            {gameMode === 'whack' && (
              <WhackHanziGame
                vocabPool={filteredVocab}
                allVocab={vocabList}
                questionLimit={gameConfig.questionLimits.whack ?? gameConfig.questionLimits.listen}
                allowRepeatIfShort={gameConfig.allowRepeatIfShort}
                onAddScore={(pts) => setScore((s) => s + pts)}
                onChooseOtherMode={() => handleSelectMode('listen')}
              />
            )}

            {gameMode === 'conveyor' && (
              <ConveyorExpressGame
                vocabPool={filteredVocab}
                allVocab={vocabList}
                questionLimit={gameConfig.questionLimits.conveyor ?? gameConfig.questionLimits.listen}
                allowRepeatIfShort={gameConfig.allowRepeatIfShort}
                onAddScore={(pts) => setScore((s) => s + pts)}
                onChooseOtherMode={() => handleSelectMode('listen')}
              />
            )}

            {gameMode === 'word_guess' && (
              <WordGuessGame
                vocabPool={filteredVocab}
                allVocab={vocabList}
                questionLimit={gameConfig.questionLimits.word_guess ?? gameConfig.questionLimits.listen}
                allowRepeatIfShort={gameConfig.allowRepeatIfShort}
                onAddScore={(pts) => setScore((s) => s + pts)}
                onChooseOtherMode={() => handleSelectMode('listen')}
              />
            )}
          </section>
        )}
      </main>
    </div>
  );
}