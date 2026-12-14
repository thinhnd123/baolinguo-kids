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
  Crown,
  History,
  Link2,
  FileText,
  AlertTriangle,
  Award,
  Disc,
  Image as ImageIcon,
  Radar,
  KeyRound,
  Scale,
  Layers,
  ShieldAlert,
} from 'lucide-react';
import { INITIAL_VOCAB } from './data/vocabData';
import { INITIAL_SENTENCES } from './data/sentenceData';
import {
  DEFAULT_GAME_CONFIG,
  GAME_CONFIG_STORAGE_KEY,
  loadGameConfig,
} from './config/gameConfig';
import { AUTH_STORAGE_KEY, loadSavedAuthUser } from './config/authConfig';
import { shuffleArray } from './utils/gameHelpers';
import { pickUnseenQuestions, clearSeenByMode } from './utils/seenQuestions';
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
import MillionaireGame from './components/MillionaireGame';
import LineConnectGame from './components/LineConnectGame';
import FillBlankSentenceGame from './components/FillBlankSentenceGame';
import SpotErrorSentenceGame from './components/SpotErrorSentenceGame';
import OlympiaPeakGame from './components/OlympiaPeakGame';
import MagicWheelGame from './components/MagicWheelGame';
import PictureGuessGame from './components/PictureGuessGame';
import RadicalRadarGame from './components/RadicalRadarGame';
import PinyinCipherGame from './components/PinyinCipherGame';
import ToneTugGame from './components/ToneTugGame';
import CategoryBlitzGame from './components/CategoryBlitzGame';
import HomophoneTrapGame from './components/HomophoneTrapGame';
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

const GAME_GROUPS = [
  {
    id: 'listening_reflex',
    title: 'Nghe & Phản xạ',
    badgeClass: 'bg-sky-50 text-sky-700 border-sky-200',
    items: [
      {
        mode: 'listen',
        label: 'Nghe & Chọn',
        desc: 'Nghe phát âm, chọn chữ Hán',
        icon: Headphones,
      },
      {
        mode: 'tone',
        label: 'Nhận Diện Thanh Điệu',
        desc: 'Nghe 1 chữ, chọn thanh 1–4',
        icon: AudioWaveform,
      },
      {
        mode: 'truefalse',
        label: 'Đúng Hay Sai?',
        desc: 'Phản xạ nhanh Chữ – Pinyin – Nghĩa',
        icon: CheckSquare,
      },
      {
        mode: 'dictation',
        label: 'Nghe & Xếp Câu',
        desc: 'Nghe câu mẫu rồi ghép từ',
        icon: Ear,
      },
      {
        mode: 'tone_tug',
        label: 'Kéo Co Thanh Điệu & Nghĩa',
        desc: '2 đội / đấu Máy kéo dây qua thanh điệu & nghĩa từ',
        icon: Scale,
      },
      {
        mode: 'homophone_trap',
        label: 'Phá Bẫy Đồng Âm',
        desc: 'Nhận diện đúng từ giữa các bẫy đồng âm & lệch thanh',
        icon: ShieldAlert,
      },
    ],
  },
  {
    id: 'vocab_logic',
    title: 'Mặt chữ, Nghĩa & Tư duy',
    badgeClass: 'bg-indigo-50 text-indigo-700 border-indigo-200',
    items: [
      {
        mode: 'typing',
        label: 'Gõ Pinyin / Nghĩa',
        desc: 'Luyện gõ đối chiếu mặt chữ',
        icon: Keyboard,
      },
      {
        mode: 'matching',
        label: 'Ghép Thẻ',
        desc: 'Lật tìm cặp từ tương ứng',
        icon: Puzzle,
      },
      {
        mode: 'clue',
        label: 'Truy Tìm Manh Mối',
        desc: 'Mở dần gợi ý để đoán từ',
        icon: Search,
      },
      {
        mode: 'word_guess',
        label: 'Đoán Chữ Hán Ẩn',
        desc: 'Suy luận chữ Hán qua gợi ý',
        icon: Lightbulb,
      },
      {
        mode: 'category_sort',
        label: 'Phân Loại Chủ Đề',
        desc: 'Đưa từ vựng vào đúng rổ',
        icon: FolderKanban,
      },
      {
        mode: 'sentence',
        label: 'Sắp Xếp Câu',
        desc: 'Ghép các khối từ thành câu',
        icon: AlignLeft,
      },
      {
        mode: 'line_connect',
        label: 'Nối Cột Siêu Tốc',
        desc: 'Nối nhanh Chữ Hán với nghĩa',
        icon: Link2,
      },
      { mode: 'fill_blank', label: 'Điền Từ Vào Chỗ Trống', desc: 'Chọn từ khớp ngữ cảnh câu', icon: FileText },
      {
        mode: 'spot_error',
        label: 'Sửa Lỗi Sai Trong Câu',
        desc: 'Tìm từ sai và chọn từ sửa đúng',
        icon: AlertTriangle,
      },
      {
        mode: 'pinyin_cipher',
        label: 'Giải Mã Pinyin Dính Liền',
        desc: 'Tách chuỗi Pinyin viết liền thành âm tiết chuẩn',
        icon: KeyRound,
      },
      {
        mode: 'category_blitz',
        label: 'Truy Tìm Đúng Nhóm Từ',
        desc: 'Lọc các từ vựng thuộc đúng chủ đề mục tiêu',
        icon: Layers,
      },

    ],
  },
  {
    id: 'classroom_arena',
    title: 'Thi đấu & Sân khấu lớp học',
    badgeClass: 'bg-amber-50 text-amber-800 border-amber-200',
    items: [
      {
        mode: 'board',
        label: 'Lật Ô Thi Đấu',
        desc: 'Chia đội, lật ô & thẻ thách đấu',
        icon: Users,
      },
      {
        mode: 'bubble',
        label: 'Bắt Bong Bóng',
        desc: 'Bắt đúng bóng chữ theo nhịp',
        icon: CircleDot,
      },
      {
        mode: 'whack',
        label: 'Đập Chuột Chữ Hán',
        desc: 'Phản xạ nhanh đập đúng chữ',
        icon: Hammer,
      },
      {
        mode: 'conveyor',
        label: 'Băng Chuyền Giao Hàng',
        desc: 'Chọn đúng vật phẩm theo yêu cầu',
        icon: Truck,
      },
      {
        mode: 'millionaire',
        label: 'Triệu Phú Tiếng Trung',
        desc: '10 mốc thưởng + 3 trợ giúp',
        icon: Crown,
      },
      {
        mode: 'olympia',
        label: 'Đường Lên Đỉnh Olympia',
        desc: 'Thi cá nhân, Ngôi sao hy vọng & cướp điểm',
        icon: Award,
      },
      {
        mode: 'magic_wheel',
        label: 'Chiếc Nón Kỳ Diệu',
        desc: 'Quay nón điểm & lật ô chữ Pinyin/Hán',
        icon: Disc,
      },
      {
        mode: 'picture_guess',
        label: 'Đuổi Hình Bắt Chữ',
        desc: 'Nhìn Emoji đoán từ & ghép chữ Hán',
        icon: ImageIcon,
      },
      {
        mode: 'radical_radar',
        label: 'Máy Quét Bộ Thủ',
        desc: 'Mổ xẻ bộ thủ & thành phần chữ Hán',
        icon: Radar,
      },
    ],
  },
];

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
  const [isGamePickerOpen, setIsGamePickerOpen] = useState(true);
  const [roundNonce, setRoundNonce] = useState(0);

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

  const activeLimit =
    gameConfig.questionLimits[gameMode] ?? DEFAULT_GAME_CONFIG.questionLimits.typing;

  const unseenVocabPool = useMemo(() => {
    if (!Array.isArray(filteredVocab) || filteredVocab.length === 0) {
      return filteredVocab;
    }

    const { queue } = pickUnseenQuestions({
      modeKey: `${gameMode}::${selectedCategory}`,
      pool: filteredVocab,
      fallbackPool: vocabList,
      limit: activeLimit,
      allowRepeatIfShort: gameConfig.allowRepeatIfShort,
      shuffleArray,
    });

    return queue.length > 0 ? queue : filteredVocab;
  }, [
    activeLimit,
    filteredVocab,
    gameConfig.allowRepeatIfShort,
    gameMode,
    roundNonce,
    selectedCategory,
    vocabList,
  ]);

  const unseenSentencePool = useMemo(() => {
    if (!Array.isArray(sentenceList) || sentenceList.length === 0) {
      return sentenceList;
    }

    const { queue } = pickUnseenQuestions({
      modeKey: `${gameMode}::sentences`,
      pool: sentenceList,
      fallbackPool: sentenceList,
      limit: activeLimit,
      allowRepeatIfShort: gameConfig.allowRepeatIfShort,
      shuffleArray,
    });

    return queue.length > 0 ? queue : sentenceList;
  }, [
    activeLimit,
    gameConfig.allowRepeatIfShort,
    gameMode,
    roundNonce,
    sentenceList,
  ]);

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
    setIsGamePickerOpen(false);
    setRoundNonce((n) => n + 1);
  };

  const handleResetSeenQuestions = () => {
    const isSentenceGame =
      gameMode === 'sentence' ||
      gameMode === 'dictation' ||
      gameMode === 'fill_blank'||
      gameMode === 'spot_error';

    const targetModeKey = isSentenceGame
      ? `${gameMode}::sentences`
      : `${gameMode}::${selectedCategory}`;

    clearSeenByMode(targetModeKey);
    setRoundNonce((n) => n + 1);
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

 const handleImportSentences = (importedList = []) => {
  if (!Array.isArray(importedList) || importedList.length === 0) return;

  setSentenceList((prev) => {
    // So sánh cả mặt chữ Hán lẫn nghĩa để tránh lọc nhầm câu khác nghĩa
    const existingPairs = new Set(
      prev.map((item) => {
        const hanzi = (item.tokens || [])
          .map((t) => t.hanzi)
          .join('')
          .trim();
        const meaning = (item.meaning || '').trim().toLowerCase();
        return `${hanzi}__${meaning}`;
      })
    );

    const uniqueAdditions = importedList.filter((item, index) => {
      const hanzi = (item.tokens || [])
        .map((t) => t.hanzi)
        .join('')
        .trim();
      if (!hanzi) return false;

      const meaning = (item.meaning || '').trim().toLowerCase();
      const pairKey = `${hanzi}__${meaning}`;
      if (existingPairs.has(pairKey)) return false;

      existingPairs.add(pairKey);
      // Đảm bảo id không bị trùng với câu cũ
      item.id = item.id ? `${item.id}-${Date.now()}-${index}` : `sent-${Date.now()}-${index}`;
      return true;
    });

    //console.log('[IMPORT] số câu mới thêm vào:', uniqueAdditions.length);
    return [...prev, ...uniqueAdditions];
  });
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

  const handleUpdateModeLimit = (newLimit) => {
    setGameConfig((prev) => ({
      ...prev,
      questionLimits: {
        ...prev.questionLimits,
        [gameMode]: Number(newLimit),
      },
    }));
  };

  const activeGameItem = GAME_GROUPS.flatMap((g) => g.items).find(
    (item) => item.mode === gameMode
  );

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
              <div className="bg-white rounded-3xl p-4 sm:p-5 border border-indigo-100 shadow-sm space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex flex-wrap items-center gap-2.5">
                    <span className="text-xs font-extrabold uppercase tracking-wider text-indigo-600">
                      Chọn trò chơi ({GAME_GROUPS.reduce((acc, g) => acc + g.items.length, 0)} chế độ)
                    </span>

                    {activeGameItem && (
                      <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-indigo-50 text-indigo-700 border border-indigo-200 text-xs font-bold">
                        <span>Đang chơi:</span>
                        <span>{activeGameItem.label}</span>
                      </span>
                    )}
                  </div>

                  <div className="flex items-center gap-3">
                    {isGamePickerOpen && (
                      <span className="hidden sm:inline text-xs text-slate-500">
                        Bấm vào thẻ để mở ngay trò chơi tương ứng
                      </span>
                    )}

                    <button
                      type="button"
                      onClick={() => setIsGamePickerOpen((prev) => !prev)}
                      className="px-3 py-1.5 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-semibold transition cursor-pointer"
                    >
                      {isGamePickerOpen ? 'Thu gọn danh sách' : 'Mở rộng danh sách'}
                    </button>
                  </div>
                </div>

                {isGamePickerOpen && (
                  <div className="grid grid-cols-1 xl:grid-cols-3 gap-4">
                    {GAME_GROUPS.map((group) => (
                      <div
                        key={group.id}
                        className="rounded-2xl bg-slate-50/70 border border-slate-200/80 p-3.5 space-y-2.5"
                      >
                        <div className="flex items-center justify-between">
                          <span
                            className={`inline-flex items-center px-2.5 py-0.5 rounded-full border text-[11px] font-bold ${group.badgeClass}`}
                          >
                            {group.title}
                          </span>
                          <span className="text-[11px] font-semibold text-slate-400">
                            {group.items.length} game
                          </span>
                        </div>

                        <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-1 gap-2">
                          {group.items.map((item) => {
                            const IconComponent = item.icon;
                            const isActive = gameMode === item.mode;

                            return (
                              <button
                                key={item.mode}
                                type="button"
                                onClick={() => handleSelectMode(item.mode)}
                                className={`w-full p-2.5 rounded-xl border text-left transition flex items-center gap-3 cursor-pointer ${
                                  isActive
                                    ? 'bg-indigo-600 border-indigo-600 text-white shadow-sm'
                                    : 'bg-white border-slate-200/90 text-slate-800 hover:border-indigo-300 hover:bg-indigo-50/40'
                                }`}
                              >
                                <span
                                  className={`w-9 h-9 rounded-lg flex items-center justify-center shrink-0 ${
                                    isActive
                                      ? 'bg-white/20 text-white'
                                      : 'bg-indigo-50 text-indigo-600'
                                  }`}
                                >
                                  <IconComponent className="w-4 h-4" />
                                </span>
                                <div className="min-w-0 flex-1">
                                  <div className="text-xs sm:text-sm font-bold truncate">
                                    {item.label}
                                  </div>
                                  <div
                                    className={`text-[11px] truncate ${
                                      isActive ? 'text-indigo-100' : 'text-slate-500'
                                    }`}
                                  >
                                    {item.desc}
                                  </div>
                                </div>
                              </button>
                            );
                          })}
                        </div>
                      </div>
                    ))}
                  </div>
                )}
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

                <button
                  type="button"
                  onClick={handleResetSeenQuestions}
                  title="Xóa lịch sử câu đã xuất hiện của game và chủ đề hiện tại"
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-amber-50 hover:bg-amber-100 text-amber-800 border border-amber-200 text-xs font-semibold transition cursor-pointer"
                >
                  <History className="w-3.5 h-3.5" />
                  <span>Reset lịch sử câu</span>
                </button>
              </div>
            </div>

            {gameMode === 'listen' && (
              <ListenChooseGame
                key={`listen-${roundNonce}`}
                vocabPool={unseenVocabPool}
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
                key={`typing-${roundNonce}`}
                vocabPool={unseenVocabPool}
                questionLimit={gameConfig.questionLimits.typing}
                allowRepeatIfShort={gameConfig.allowRepeatIfShort}
                onAddScore={(pts) => setScore((s) => s + pts)}
                onChooseOtherMode={() => handleSelectMode('listen')}
              />
            )}

            {gameMode === 'board' && (
              <BoardBattleGame
                key={`board-${roundNonce}`}
                vocabPool={unseenVocabPool}
                allVocab={vocabList}
                questionLimit={gameConfig.questionLimits.listen}
                onChooseOtherMode={() => handleSelectMode('listen')}
              />
            )}

            {gameMode === 'matching' && (
              <MatchingGame
                key={`matching-${roundNonce}`}
                vocabPool={unseenVocabPool}
                allVocab={vocabList}
                questionLimit={gameConfig.questionLimits.matching}
                onAddScore={(pts) => setScore((s) => s + pts)}
                onChooseOtherMode={() => handleSelectMode('listen')}
              />
            )}

            {gameMode === 'bubble' && (
              <BubblePopGame
                key={`bubble-${roundNonce}`}
                vocabPool={unseenVocabPool}
                allVocab={vocabList}
                questionLimit={gameConfig.questionLimits.listen}
                onAddScore={(pts) => setScore((s) => Math.max(0, s + pts))}
                onChooseOtherMode={() => handleSelectMode('listen')}
              />
            )}

            {gameMode === 'sentence' && (
              <SentenceBuilderGame
                key={`sentence-${roundNonce}`}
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
                key={`tone-${roundNonce}`}
                vocabPool={unseenVocabPool}
                allVocab={vocabList}
                questionLimit={gameConfig.questionLimits.tone ?? gameConfig.questionLimits.listen}
                allowRepeatIfShort={gameConfig.allowRepeatIfShort}
                onAddScore={(pts) => setScore((s) => s + pts)}
                onChooseOtherMode={() => handleSelectMode('listen')}
              />
            )}

            {gameMode === 'clue' && (
              <ClueHuntGame
                key={`clue-${roundNonce}`}
                vocabPool={unseenVocabPool}
                allVocab={vocabList}
                questionLimit={gameConfig.questionLimits.clue ?? gameConfig.questionLimits.listen}
                allowRepeatIfShort={gameConfig.allowRepeatIfShort}
                onAddScore={(pts) => setScore((s) => s + pts)}
                onChooseOtherMode={() => handleSelectMode('listen')}
              />
            )}

            {gameMode === 'truefalse' && (
              <TrueFalseGame
                key={`truefalse-${roundNonce}`}
                vocabPool={unseenVocabPool}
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
                key={`dictation-${roundNonce}`}
                sentenceList={sentenceList}
                questionLimit={gameConfig.questionLimits.dictation ?? gameConfig.questionLimits.sentence}
                allowRepeatIfShort={gameConfig.allowRepeatIfShort}
                onAddScore={(pts) => setScore((s) => s + pts)}
                onChooseOtherMode={() => handleSelectMode('sentence')}
              />
            )}

            {gameMode === 'category_sort' && (
              <CategorySortGame
                key={`category_sort-${roundNonce}`}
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
                key={`whack-${roundNonce}`}
                vocabPool={unseenVocabPool}
                allVocab={vocabList}
                questionLimit={gameConfig.questionLimits.whack ?? gameConfig.questionLimits.listen}
                allowRepeatIfShort={gameConfig.allowRepeatIfShort}
                onAddScore={(pts) => setScore((s) => s + pts)}
                onChooseOtherMode={() => handleSelectMode('listen')}
              />
            )}

            {gameMode === 'conveyor' && (
              <ConveyorExpressGame
                key={`conveyor-${roundNonce}`}
                vocabPool={unseenVocabPool}
                allVocab={vocabList}
                questionLimit={gameConfig.questionLimits.conveyor ?? gameConfig.questionLimits.listen}
                allowRepeatIfShort={gameConfig.allowRepeatIfShort}
                onAddScore={(pts) => setScore((s) => s + pts)}
                onChooseOtherMode={() => handleSelectMode('listen')}
              />
            )}

            {gameMode === 'word_guess' && (
              <WordGuessGame
                key={`word_guess-${roundNonce}`}
                vocabPool={unseenVocabPool}
                allVocab={vocabList}
                questionLimit={gameConfig.questionLimits.word_guess ?? gameConfig.questionLimits.listen}
                allowRepeatIfShort={gameConfig.allowRepeatIfShort}
                onAddScore={(pts) => setScore((s) => s + pts)}
                onChooseOtherMode={() => handleSelectMode('listen')}
              />
            )}

            {gameMode === 'millionaire' && (
              <MillionaireGame
                key={`millionaire-${roundNonce}`}
                vocabPool={unseenVocabPool}
                allVocab={vocabList}
                onAddScore={(pts) => setScore((s) => s + pts)}
                onChooseOtherMode={() => handleSelectMode('listen')}
              />
            )}

            {gameMode === 'line_connect' && (
              <LineConnectGame
                key={`line_connect-${roundNonce}`}
                vocabPool={unseenVocabPool}
                allVocab={vocabList}
                questionLimit={
                  gameConfig.questionLimits.line_connect ?? gameConfig.questionLimits.matching
                }
                allowRepeatIfShort={gameConfig.allowRepeatIfShort}
                onAddScore={(pts) => setScore((s) => s + pts)}
                onChooseOtherMode={() => handleSelectMode('listen')}
              />
            )}

            {gameMode === 'fill_blank' && (
              <FillBlankSentenceGame
                key={`fill_blank-${roundNonce}`}
                sentenceList={unseenSentencePool}
                vocabPool={filteredVocab}
                allVocab={vocabList}
                questionLimit={
                  gameConfig.questionLimits.fill_blank ?? gameConfig.questionLimits.sentence
                }
                allowRepeatIfShort={gameConfig.allowRepeatIfShort}
                onAddScore={(pts) => setScore((s) => s + pts)}
                onChooseOtherMode={() => handleSelectMode('sentence')}
              />
            )}

            {gameMode === 'spot_error' && (
              <SpotErrorSentenceGame
                key={`spot_error-${roundNonce}`}
                sentenceList={unseenSentencePool}
                vocabPool={filteredVocab}
                allVocab={vocabList}
                questionLimit={
                  gameConfig.questionLimits.spot_error ?? gameConfig.questionLimits.sentence
                }
                allowRepeatIfShort={gameConfig.allowRepeatIfShort}
                onAddScore={(pts) => setScore((s) => s + pts)}
                onChooseOtherMode={() => handleSelectMode('sentence')}
              />
            )}

            {gameMode === 'olympia' && (
              <OlympiaPeakGame
                key={`olympia-${roundNonce}`}
                vocabPool={unseenVocabPool}
                allVocab={vocabList}
                sentenceList={unseenSentencePool}
                questionLimit={
                  gameConfig.questionLimits.olympia ?? gameConfig.questionLimits.listen
                }
                onAddScore={(pts) => setScore((s) => s + pts)}
                onChooseOtherMode={() => handleSelectMode('listen')}
              />
            )}

            {gameMode === 'magic_wheel' && (
              <MagicWheelGame
                key={`magic_wheel-${roundNonce}`}
                vocabPool={unseenVocabPool}
                allVocab={vocabList}
                sentenceList={unseenSentencePool}
                questionLimit={
                  gameConfig.questionLimits.magic_wheel ?? gameConfig.questionLimits.listen
                }
                onAddScore={(pts) => setScore((s) => s + pts)}
                onChooseOtherMode={() => handleSelectMode('listen')}
              />
            )}

            {gameMode === 'picture_guess' && (
              <PictureGuessGame
                key={`picture-guess-${roundNonce}`}
                vocabPool={unseenVocabPool}
                allVocab={vocabList}
                questionLimit={
                  gameConfig.questionLimits.picture_guess ?? gameConfig.questionLimits.listen
                }
                onAddScore={(pts) => setScore((s) => s + pts)}
                onChooseOtherMode={() => handleSelectMode('listen')}
              />
            )}
            {gameMode === 'radical_radar' && (
              <RadicalRadarGame
                key={`radical-radar-${roundNonce}`}
                vocabPool={unseenVocabPool}
                allVocab={vocabList}
                questionLimit={
                  gameConfig.questionLimits.radical_radar ?? gameConfig.questionLimits.listen
                }
                onAddScore={(pts) => setScore((s) => s + pts)}
                onChooseOtherMode={() => handleSelectMode('listen')}
              />
            )}
            {gameMode === 'pinyin_cipher' && (
              <PinyinCipherGame
                key={`pinyin-cipher-${roundNonce}`}
                vocabPool={unseenVocabPool}
                allVocab={vocabList}
                sentenceList={unseenSentencePool}
                questionLimit={
                  gameConfig.questionLimits.pinyin_cipher ?? gameConfig.questionLimits.listen
                }
                onAddScore={(pts) => setScore((s) => s + pts)}
                onChooseOtherMode={() => handleSelectMode('listen')}
              />
            )}
            {gameMode === 'tone_tug' && (
              <ToneTugGame
                key={`tone-tug-${roundNonce}`}
                vocabPool={unseenVocabPool}
                allVocab={vocabList}
                questionLimit={
                  gameConfig.questionLimits.tone_tug ?? gameConfig.questionLimits.listen
                }
                onAddScore={(pts) => setScore((s) => s + pts)}
                onChooseOtherMode={() => handleSelectMode('listen')}
              />
            )}
            {gameMode === 'category_blitz' && (
              <CategoryBlitzGame
                key={`category-blitz-${roundNonce}`}
                vocabPool={unseenVocabPool}
                allVocab={vocabList}
                questionLimit={
                  gameConfig.questionLimits.category_blitz ?? gameConfig.questionLimits.listen
                }
                onAddScore={(pts) => setScore((s) => s + pts)}
                onChooseOtherMode={() => handleSelectMode('listen')}
              />
            )}
            {gameMode === 'homophone_trap' && (
              <HomophoneTrapGame
                key={`homophone-trap-${roundNonce}`}
                vocabPool={unseenVocabPool}
                allVocab={vocabList}
                questionLimit={
                  gameConfig.questionLimits.homophone_trap ?? gameConfig.questionLimits.listen
                }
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