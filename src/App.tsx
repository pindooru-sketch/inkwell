import React, { useState, useEffect } from 'react';
import { 
  GoogleAuthProvider, 
  signInWithPopup, 
  onAuthStateChanged, 
  User as FirebaseUser 
} from 'firebase/auth';
import { 
  doc, 
  getDoc, 
  setDoc, 
  collection, 
  query, 
  where, 
  onSnapshot, 
  updateDoc,
  addDoc,
  orderBy,
  limit
} from 'firebase/firestore';
import { auth, db } from './firebase';
import { UserProfile, Recommendation, OperationType } from './types';
import { handleFirestoreError } from './errorUtils';
import { generateSubstackRecommendation, generateTopicForArticle } from './services/substackService';
import { motion, AnimatePresence } from 'motion/react';
import { 
  BookOpen, 
  Heart, 
  History, 
  Settings, 
  LogOut, 
  Sparkles, 
  ExternalLink,
  CheckCircle2,
  ChevronRight,
  RefreshCw,
  Loader2,
  Share2,
  Moon,
  Sun,
  Flame,
  User as UserIcon,
  Calendar,
  Tag,
  Bookmark,
  BookMarked
} from 'lucide-react';
import { cn } from './lib/utils';
import { deleteDoc } from 'firebase/firestore';
import { ReadingListItem } from './types';

const TOPICS = [
  "Technology", "AI", "Business", "Finance", "Politics", 
  "Culture", "Philosophy", "Science", "Health", "Cooking",
  "Travel", "Art", "Music", "History", "Literature",
  "Productivity", "Self-Improvement", "Design", "Marketing", "Psychology"
];

export default function App() {
  return (
    <ErrorBoundary>
      <AppContent />
    </ErrorBoundary>
  );
}

function AppContent() {
  const [user, setUser] = useState<FirebaseUser | null>(null);
  const [profile, setProfile] = useState<UserProfile | null>(null);
  const [isGuest, setIsGuest] = useState(false);
  const [loading, setLoading] = useState(true);
  const [generating, setGenerating] = useState(false);
  const [recommendations, setRecommendations] = useState<Recommendation[]>([]);
  const [readingList, setReadingList] = useState<ReadingListItem[]>([]);
  const [activeTab, setActiveTab] = useState<'daily' | 'history' | 'settings' | 'reading-list'>('daily');
  const [selectedFilterTopic, setSelectedFilterTopic] = useState<string | 'All'>('All');
  const [isDark, setIsDark] = useState(() => {
    if (typeof window !== 'undefined') {
      return localStorage.getItem('theme') === 'dark';
    }
    return false;
  });

  useEffect(() => {
    if (isDark) {
      document.documentElement.classList.add('dark');
      localStorage.setItem('theme', 'dark');
    } else {
      document.documentElement.classList.remove('dark');
      localStorage.setItem('theme', 'light');
    }
  }, [isDark]);

  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, async (u) => {
      setUser(u);
      if (u) {
        await fetchProfile(u.uid);
      } else {
        setProfile(null);
        setLoading(false);
      }
    });
    return () => unsubscribe();
  }, []);

  useEffect(() => {
    if (user && profile) {
      const q = query(
        collection(db, 'recommendations'),
        where('userId', '==', user.uid),
        orderBy('date', 'desc')
      );
      
      const unsubscribe = onSnapshot(q, (snapshot) => {
        const recs = snapshot.docs.map(doc => ({
          id: doc.id,
          ...doc.data()
        } as Recommendation));
        setRecommendations(recs);
      }, (error) => {
        handleFirestoreError(error, OperationType.LIST, 'recommendations');
      });
      
      return () => unsubscribe();
    }
  }, [user, profile]);

  useEffect(() => {
    if (user && profile) {
      const q = query(
        collection(db, 'readingList'),
        where('userId', '==', user.uid),
        orderBy('addedAt', 'desc')
      );
      
      const unsubscribe = onSnapshot(q, (snapshot) => {
        const items = snapshot.docs.map(doc => ({
          id: doc.id,
          ...doc.data()
        } as ReadingListItem));
        setReadingList(items);
      }, (error) => {
        handleFirestoreError(error, OperationType.LIST, 'readingList');
      });
      
      return () => unsubscribe();
    }
  }, [user, profile]);

  const fetchProfile = async (uid: string) => {
    try {
      const docRef = doc(db, 'users', uid);
      const docSnap = await getDoc(docRef);
      if (docSnap.exists()) {
        setProfile(docSnap.data() as UserProfile);
      } else {
        // New user, profile will be created after onboarding
        setProfile(null);
      }
    } catch (error) {
      handleFirestoreError(error, OperationType.GET, `users/${uid}`);
    } finally {
      setLoading(false);
    }
  };

  const handleLogin = async () => {
    try {
      const provider = new GoogleAuthProvider();
      await signInWithPopup(auth, provider);
    } catch (error) {
      console.error("Login failed:", error);
    }
  };

  const handleLogout = () => auth.signOut();

  const handleOnboarding = async (selectedTopics: string[]) => {
    if (!user) return;
    const newProfile: UserProfile = {
      uid: user.uid,
      email: user.email || "",
      preferredTopics: selectedTopics,
      lastRecommendationDate: "",
      currentStreak: 0,
      longestStreak: 0
    };
    try {
      await setDoc(doc(db, 'users', user.uid), newProfile);
      setProfile(newProfile);
    } catch (error) {
      handleFirestoreError(error, OperationType.CREATE, `users/${user.uid}`);
    }
  };

  const generateDailyRecommendation = async () => {
    if (!user || !profile || generating) return;
    
    setGenerating(true);
    try {
      const likedThemes = recommendations
        .filter(r => r.liked)
        .map(r => r.title);
        
      const randomTopic = profile.preferredTopics[Math.floor(Math.random() * profile.preferredTopics.length)];
      const rec = await generateSubstackRecommendation(randomTopic, likedThemes);
      
      if (rec) {
        rec.userId = user.uid;
        await addDoc(collection(db, 'recommendations'), rec);
        await updateDoc(doc(db, 'users', user.uid), {
          lastRecommendationDate: new Date().toISOString()
        });
      }
    } catch (error) {
      console.error("Failed to generate recommendation:", error);
    } finally {
      setGenerating(false);
    }
  };

  const toggleLike = async (rec: Recommendation) => {
    if (!rec.id) return;
    try {
      await updateDoc(doc(db, 'recommendations', rec.id), {
        liked: !rec.liked
      });
    } catch (error) {
      handleFirestoreError(error, OperationType.UPDATE, `recommendations/${rec.id}`);
    }
  };

  const toggleReadingList = async (rec: Recommendation) => {
    if (!user) return;
    
    const existingItem = readingList.find(item => item.url === rec.url);
    
    try {
      if (existingItem) {
        if (existingItem.id) {
          await deleteDoc(doc(db, 'readingList', existingItem.id));
        }
      } else {
        const newItem: Omit<ReadingListItem, 'id'> = {
          userId: user.uid,
          title: rec.title,
          url: rec.url,
          summary: rec.summary,
          publication: rec.publication,
          author: rec.author,
          publishedDate: rec.publishedDate,
          addedAt: new Date().toISOString(),
          topic: rec.topic
        };
        await addDoc(collection(db, 'readingList'), newItem);
      }
    } catch (error) {
      handleFirestoreError(error, existingItem ? OperationType.DELETE : OperationType.CREATE, 'readingList');
    }
  };

  const handleRead = async (rec: Recommendation) => {
    if (!user || !profile) return;
    
    const now = new Date();
    const today = now.toDateString();
    const lastRead = profile.lastReadDate ? new Date(profile.lastReadDate).toDateString() : null;
    
    if (lastRead === today) return;
    
    let newStreak = profile.currentStreak || 0;
    const yesterday = new Date(now);
    yesterday.setDate(yesterday.getDate() - 1);
    const yesterdayStr = yesterday.toDateString();
    
    if (lastRead === yesterdayStr) {
      newStreak += 1;
    } else {
      newStreak = 1;
    }
    
    const newLongest = Math.max(newStreak, profile.longestStreak || 0);
    
    try {
      await updateDoc(doc(db, 'users', user.uid), {
        currentStreak: newStreak,
        longestStreak: newLongest,
        lastReadDate: now.toISOString()
      });
      setProfile({
        ...profile,
        currentStreak: newStreak,
        longestStreak: newLongest,
        lastReadDate: now.toISOString()
      });
    } catch (error) {
      handleFirestoreError(error, OperationType.UPDATE, `users/${user.uid}`);
    }
  };

  if (loading) {
    return (
      <div className="min-h-screen bg-[#F5F5F0] flex items-center justify-center">
        <Loader2 className="w-8 h-8 animate-spin text-[#5A5A40]" />
      </div>
    );
  }

  if (!user && !isGuest) {
    return <LoginView onLogin={handleLogin} onGuest={() => setIsGuest(true)} />;
  }

  const guestProfile: UserProfile = {
    uid: 'guest',
    email: 'guest@example.com',
    preferredTopics: TOPICS.slice(0, 5),
    lastRecommendationDate: '',
    currentStreak: 0,
    longestStreak: 0
  };

  const effectiveProfile = profile || guestProfile;

  if (!user && isGuest && !profile) {
    // For guests, we can skip onboarding or show it. 
    // Let's just use a default profile for now to keep it simple as requested.
  } else if (user && !profile) {
    return <OnboardingView onComplete={handleOnboarding} />;
  }

  const latestRec = recommendations[0];
  const isToday = latestRec && new Date(latestRec.date).toDateString() === new Date().toDateString();

  return (
    <div className={cn(
      "min-h-screen font-serif transition-colors duration-300",
      isDark ? "bg-[#151619] text-[#E6E6E6]" : "bg-[#F5F5F0] text-[#1a1a1a]"
    )}>
      {/* Navigation */}
      <nav className={cn(
        "sticky top-0 z-50 backdrop-blur-md border-b transition-colors",
        isDark ? "bg-[#151619]/80 border-[#E6E6E6]/10" : "bg-[#F5F5F0]/80 border-[#5A5A40]/10"
      )}>
        <div className="max-w-2xl mx-auto px-6 h-16 flex items-center justify-between">
          <div className="flex items-center gap-2">
            <Flame className={cn("w-6 h-6", isDark ? "text-orange-500" : "text-orange-600")} />
            <span className="font-bold tracking-tight text-xl">Inkwell</span>
          </div>
          <div className="flex items-center gap-4">
            {effectiveProfile.currentStreak > 0 && (
              <div className={cn(
                "flex items-center gap-1 px-3 py-1 rounded-full text-sm font-bold",
                isDark ? "bg-orange-500/10 text-orange-500" : "bg-orange-100 text-orange-600"
              )}>
                <Flame className="w-4 h-4 fill-current" />
                {effectiveProfile.currentStreak}
              </div>
            )}
            <button 
              onClick={() => setIsDark(!isDark)}
              className={cn("p-2 rounded-full transition-colors", isDark ? "hover:bg-white/10" : "hover:bg-black/5")}
            >
              {isDark ? <Sun className="w-5 h-5" /> : <Moon className="w-5 h-5" />}
            </button>
            <button 
              onClick={() => setActiveTab('daily')}
              className={cn("p-2 rounded-full transition-colors", activeTab === 'daily' ? (isDark ? "bg-white text-black" : "bg-[#5A5A40] text-white") : (isDark ? "hover:bg-white/10" : "hover:bg-[#5A5A40]/10"))}
            >
              <Sparkles className="w-5 h-5" />
            </button>
            <button 
              onClick={() => {
                if (!user) {
                  alert("Please sign in to view your reading history.");
                  return;
                }
                setActiveTab('history');
              }}
              className={cn("p-2 rounded-full transition-colors", activeTab === 'history' ? (isDark ? "bg-white text-black" : "bg-[#5A5A40] text-white") : (isDark ? "hover:bg-white/10" : "hover:bg-[#5A5A40]/10"))}
            >
              <History className="w-5 h-5" />
            </button>
            <button 
              onClick={() => {
                if (!user) {
                  alert("Please sign in to view your reading list.");
                  return;
                }
                setActiveTab('reading-list');
              }}
              className={cn("p-2 rounded-full transition-colors", activeTab === 'reading-list' ? (isDark ? "bg-white text-black" : "bg-[#5A5A40] text-white") : (isDark ? "hover:bg-white/10" : "hover:bg-[#5A5A40]/10"))}
            >
              <Bookmark className="w-5 h-5" />
            </button>
            <button 
              onClick={() => setActiveTab('settings')}
              className={cn("p-2 rounded-full transition-colors", activeTab === 'settings' ? (isDark ? "bg-white text-black" : "bg-[#5A5A40] text-white") : (isDark ? "hover:bg-white/10" : "hover:bg-[#5A5A40]/10"))}
            >
              <Settings className="w-5 h-5" />
            </button>
          </div>
        </div>
      </nav>

      <main className="max-w-2xl mx-auto px-6 py-12">
        <AnimatePresence mode="wait">
          {activeTab === 'daily' && (
            <motion.div
              key="daily"
              initial={{ opacity: 0, y: 20 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -20 }}
              className="space-y-8"
            >
              <header className="space-y-2">
                <h1 className="text-4xl font-bold italic">Today's Pick</h1>
                <p className={cn("opacity-70", isDark ? "text-[#E6E6E6]" : "text-[#5A5A40]")}>Handpicked based on your Substack taste.</p>
              </header>

              <div className="relative">
                <StreakDisplay 
                  currentStreak={profile.currentStreak || 0} 
                  longestStreak={profile.longestStreak || 0} 
                  isDark={isDark} 
                />
              </div>

              {isToday ? (
                <RecommendationCard 
                  rec={latestRec} 
                  onLike={() => {
                    if (!user) {
                      alert("Please sign in to like articles.");
                      return;
                    }
                    toggleLike(latestRec);
                  }} 
                  onRead={() => handleRead(latestRec)} 
                  onToggleReadingList={() => {
                    if (!user) {
                      alert("Please sign in to save articles.");
                      return;
                    }
                    toggleReadingList(latestRec);
                  }}
                  onTagClick={(tag) => {
                    if (!user) {
                      alert("Please sign in to filter by topic.");
                      return;
                    }
                    setSelectedFilterTopic(tag);
                    setActiveTab('history');
                  }}
                  isSaved={readingList.some(item => item.url === latestRec.url)}
                  isDark={isDark} 
                />
              ) : (
                <div className={cn(
                  "rounded-3xl p-4 flex items-center justify-between border shadow-sm transition-colors",
                  isDark ? "bg-[#1C1D21] border-white/10" : "bg-white border-[#5A5A40]/10"
                )}>
                  <div className="flex items-center gap-3">
                    <div className={cn("w-10 h-10 rounded-full flex items-center justify-center", isDark ? "bg-white/5" : "bg-[#F5F5F0]")}>
                      <Sparkles className={cn("w-5 h-5", isDark ? "text-white" : "text-[#5A5A40]")} />
                    </div>
                    <div>
                      <h2 className="font-bold">Ready for your daily read?</h2>
                      <p className={cn("text-xs opacity-50", isDark ? "text-[#E6E6E6]" : "text-[#5A5A40]")}>Freshly curated for you.</p>
                    </div>
                  </div>
                  <button
                    onClick={generateDailyRecommendation}
                    disabled={generating}
                    className={cn(
                      "px-4 py-2 rounded-full text-sm font-bold flex items-center gap-2 hover:scale-105 transition-all disabled:opacity-50 disabled:hover:scale-100 shadow-sm",
                      isDark ? "bg-white text-black" : "bg-[#5A5A40] text-white"
                    )}
                  >
                    {generating ? (
                      <RefreshCw className="w-4 h-4 animate-spin" />
                    ) : (
                      <>
                        Generate
                        <ChevronRight className="w-4 h-4" />
                      </>
                    )}
                  </button>
                </div>
              )}
            </motion.div>
          )}

          {activeTab === 'history' && (
            <motion.div
              key="history"
              initial={{ opacity: 0, y: 20 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -20 }}
              className="space-y-8"
            >
              <header className="space-y-4">
                <div className="flex items-end justify-between gap-4">
                  <div className="space-y-2">
                    <h1 className="text-4xl font-bold italic">Reading History</h1>
                    <p className={cn("opacity-70", isDark ? "text-[#E6E6E6]" : "text-[#5A5A40]")}>Your past recommendations and favorites.</p>
                  </div>
                  <div className={cn(
                    "px-4 py-2 rounded-2xl text-sm font-bold border",
                    isDark ? "bg-white/5 border-white/10 text-white/50" : "bg-[#5A5A40]/5 border-[#5A5A40]/10 text-[#5A5A40]/50"
                  )}>
                    {recommendations.filter(rec => selectedFilterTopic === 'All' || rec.topic === selectedFilterTopic).length} Articles
                  </div>
                </div>
                
                <div className="flex items-center gap-2 overflow-x-auto pb-2 no-scrollbar">
                  <button
                    onClick={() => setSelectedFilterTopic('All')}
                    className={cn(
                      "px-4 py-2 rounded-full text-sm font-medium transition-all whitespace-nowrap border",
                      selectedFilterTopic === 'All' 
                        ? (isDark ? "bg-white text-black border-white" : "bg-[#5A5A40] text-white border-[#5A5A40]") 
                        : (isDark ? "bg-[#1C1D21] border-white/10 text-white hover:bg-white/5" : "bg-white border-[#5A5A40]/10 text-[#5A5A40] hover:bg-[#5A5A40]/5")
                    )}
                  >
                    All Topics
                  </button>
                  {effectiveProfile.preferredTopics.map(topic => (
                    <button
                      key={topic}
                      onClick={() => setSelectedFilterTopic(topic)}
                      className={cn(
                        "px-4 py-2 rounded-full text-sm font-medium transition-all whitespace-nowrap border",
                        selectedFilterTopic === topic 
                          ? (isDark ? "bg-white text-black border-white" : "bg-[#5A5A40] text-white border-[#5A5A40]") 
                          : (isDark ? "bg-[#1C1D21] border-white/10 text-white hover:bg-white/5" : "bg-white border-[#5A5A40]/10 text-[#5A5A40] hover:bg-[#5A5A40]/5")
                      )}
                    >
                      {topic}
                    </button>
                  ))}
                </div>
              </header>

              <div className="grid gap-6">
                {recommendations
                  .filter(rec => selectedFilterTopic === 'All' || rec.topic === selectedFilterTopic)
                  .map((rec) => (
                    <RecommendationCard 
                      key={rec.id} 
                      rec={rec} 
                      onLike={() => toggleLike(rec)} 
                      onRead={() => handleRead(rec)} 
                      onToggleReadingList={() => toggleReadingList(rec)}
                      onTagClick={(tag) => setSelectedFilterTopic(tag)}
                      isSaved={readingList.some(item => item.url === rec.url)}
                      compact 
                      isDark={isDark} 
                    />
                  ))}
                {recommendations.filter(rec => selectedFilterTopic === 'All' || rec.topic === selectedFilterTopic).length === 0 && (
                  <p className={cn("text-center py-12 opacity-50 italic", isDark ? "text-[#E6E6E6]" : "text-[#5A5A40]")}>No recommendations found for this topic.</p>
                )}
              </div>
            </motion.div>
          )}

          {activeTab === 'settings' && (
            <motion.div
              key="settings"
              initial={{ opacity: 0, y: 20 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -20 }}
              className="space-y-8"
            >
              <header className="space-y-2">
                <h1 className="text-4xl font-bold italic">Settings</h1>
                <p className={cn("opacity-70", isDark ? "text-[#E6E6E6]" : "text-[#5A5A40]")}>Manage your profile and interests.</p>
              </header>

              <div className={cn(
                "rounded-[32px] p-8 border shadow-sm space-y-8 transition-colors",
                isDark ? "bg-[#1C1D21] border-white/10" : "bg-white border-[#5A5A40]/10"
              )}>
                <div className="space-y-4">
                  <h3 className="font-bold text-lg">Your Progress</h3>
                  <StreakDisplay 
                    currentStreak={profile.currentStreak || 0} 
                    longestStreak={profile.longestStreak || 0} 
                    isDark={isDark} 
                    compact
                  />
                </div>

                <div className="space-y-4">
                  <h3 className="font-bold text-lg">Your Interests</h3>
                  <div className="flex flex-wrap gap-2">
                    {profile.preferredTopics.map(topic => (
                      <span key={topic} className={cn("px-4 py-2 rounded-full text-sm font-medium", isDark ? "bg-white/5 text-white" : "bg-[#F5F5F0] text-[#5A5A40]")}>
                        {topic}
                      </span>
                    ))}
                  </div>
                  <button 
                    onClick={() => setProfile(null)} // Trigger onboarding again
                    className={cn("text-sm underline underline-offset-4 font-medium", isDark ? "text-white/70" : "text-[#5A5A40]")}
                  >
                    Update Interests
                  </button>
                </div>

                <div className={cn("pt-8 border-t", isDark ? "border-white/10" : "border-[#5A5A40]/10")}>
                  <button
                    onClick={handleLogout}
                    className="flex items-center gap-2 text-red-600 font-medium hover:opacity-70 transition-opacity"
                  >
                    <LogOut className="w-5 h-5" />
                    Sign Out
                  </button>
                </div>
              </div>
            </motion.div>
          )}

          {activeTab === 'reading-list' && (
            <motion.div
              key="reading-list"
              initial={{ opacity: 0, y: 20 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -20 }}
              className="space-y-8"
            >
              <header className="space-y-2">
                <h1 className="text-4xl font-bold italic">Reading List</h1>
                <p className={cn("opacity-70", isDark ? "text-[#E6E6E6]" : "text-[#5A5A40]")}>Saved for later.</p>
              </header>

              <div className="grid gap-6">
                {readingList.map((item) => (
                  <RecommendationCard 
                    key={item.id} 
                    rec={{...item, date: item.addedAt}} 
                    onLike={() => {}} 
                    onRead={() => handleRead(item as any)} 
                    onToggleReadingList={() => toggleReadingList(item as any)}
                    onTagClick={(tag) => {
                      setSelectedFilterTopic(tag);
                      setActiveTab('history');
                    }}
                    isSaved={true}
                    compact 
                    isDark={isDark} 
                  />
                ))}
                {readingList.length === 0 && (
                  <div className={cn(
                    "rounded-[32px] p-12 border border-dashed text-center space-y-4",
                    isDark ? "border-white/10" : "border-[#5A5A40]/10"
                  )}>
                    <Bookmark className="w-12 h-12 mx-auto opacity-20" />
                    <p className="opacity-50 italic">Your reading list is empty.</p>
                  </div>
                )}
              </div>
            </motion.div>
          )}
        </AnimatePresence>
      </main>
    </div>
  );
}

function LoginView({ onLogin, onGuest }: { onLogin: () => void, onGuest: () => void }) {
  return (
    <div className="min-h-screen bg-[#F5F5F0] font-serif flex items-center justify-center p-6">
      <motion.div 
        initial={{ opacity: 0, scale: 0.9 }}
        animate={{ opacity: 1, scale: 1 }}
        className="max-w-md w-full bg-white rounded-[48px] p-12 text-center shadow-xl border border-[#5A5A40]/10 space-y-8"
      >
        <div className="w-20 h-20 bg-orange-500 rounded-full flex items-center justify-center mx-auto shadow-lg">
          <Flame className="w-10 h-10 text-white fill-current" />
        </div>
        <div className="space-y-3">
          <h1 className="text-4xl font-bold tracking-tight italic">Inkwell</h1>
          <p className="text-[#5A5A40] opacity-70 leading-relaxed">
            Your daily Substack ritual. Build a reading streak and expand your mind.
          </p>
        </div>
        <div className="space-y-4">
          <button
            onClick={onLogin}
            className="w-full bg-[#5A5A40] text-white py-4 rounded-full font-bold text-lg hover:scale-105 transition-transform shadow-lg flex items-center justify-center gap-3"
          >
            <img src="https://www.google.com/favicon.ico" className="w-5 h-5 brightness-0 invert" alt="Google" />
            Sign in with Google
          </button>
          <button
            onClick={onGuest}
            className="w-full bg-white text-[#5A5A40] py-4 rounded-full font-bold text-lg border-2 border-[#5A5A40]/10 hover:border-[#5A5A40]/30 transition-all"
          >
            Continue as Guest
          </button>
        </div>
      </motion.div>
    </div>
  );
}

function OnboardingView({ onComplete }: { onComplete: (topics: string[]) => void }) {
  const [selected, setSelected] = useState<string[]>([]);

  const toggle = (topic: string) => {
    setSelected(prev => 
      prev.includes(topic) ? prev.filter(t => t !== topic) : [...prev, topic]
    );
  };

  return (
    <div className="min-h-screen bg-[#F5F5F0] font-serif py-20 px-6">
      <div className="max-w-2xl mx-auto space-y-12">
        <header className="text-center space-y-4">
          <h1 className="text-5xl font-bold italic">What do you love reading?</h1>
          <p className="text-[#5A5A40] opacity-70 text-lg">Select at least 3 topics to train your Substack algo.</p>
        </header>

        <div className="grid grid-cols-2 sm:grid-cols-3 gap-4">
          {TOPICS.map(topic => (
            <button
              key={topic}
              onClick={() => toggle(topic)}
              className={cn(
                "p-4 rounded-3xl border-2 transition-all text-left relative overflow-hidden group",
                selected.includes(topic) 
                  ? "bg-[#5A5A40] border-[#5A5A40] text-white shadow-md" 
                  : "bg-white border-[#5A5A40]/10 hover:border-[#5A5A40]/30"
              )}
            >
              <span className="font-medium relative z-10">{topic}</span>
              {selected.includes(topic) && (
                <CheckCircle2 className="w-5 h-5 absolute top-4 right-4 text-white/50" />
              )}
            </button>
          ))}
        </div>

        <div className="flex justify-center pt-8">
          <button
            onClick={() => onComplete(selected)}
            disabled={selected.length < 3}
            className="bg-[#5A5A40] text-white px-12 py-4 rounded-full font-bold text-xl hover:scale-105 transition-transform disabled:opacity-30 disabled:hover:scale-100 shadow-xl"
          >
            Start Reading
          </button>
        </div>
      </div>
    </div>
  );
}

function StreakDisplay({ currentStreak, longestStreak, isDark, compact = false }: { currentStreak: number, longestStreak: number, isDark: boolean, compact?: boolean }) {
  const milestone = 7;
  const progress = Math.min((currentStreak / milestone) * 100, 100);

  return (
    <motion.div 
      initial={{ opacity: 0, y: 10 }}
      animate={{ opacity: 1, y: 0 }}
      className={cn(
        "w-full rounded-[32px] border shadow-sm transition-all overflow-hidden",
        isDark ? "bg-[#1C1D21] border-white/10" : "bg-white border-[#5A5A40]/10",
        compact ? "p-6" : "p-8 sm:p-10"
      )}
    >
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-6">
        <div className="flex items-center gap-4 sm:gap-6">
          <div className="relative">
            {/* Circular Progress */}
            <svg className="w-20 h-20 sm:w-24 sm:h-24 transform -rotate-90">
              <circle
                cx="50%"
                cy="50%"
                r="40%"
                className={cn("fill-none stroke-current", isDark ? "text-white/5" : "text-black/5")}
                strokeWidth="8"
              />
              <motion.circle
                cx="50%"
                cy="50%"
                r="40%"
                className="fill-none stroke-orange-500"
                strokeWidth="8"
                strokeDasharray="100"
                initial={{ strokeDashoffset: 100 }}
                animate={{ strokeDashoffset: 100 - progress }}
                transition={{ duration: 1.5, ease: "easeOut" }}
                strokeLinecap="round"
              />
            </svg>
            <div className="absolute inset-0 flex items-center justify-center">
              <Flame className={cn("w-8 h-8 sm:w-10 sm:h-10", currentStreak > 0 ? "text-orange-500 fill-current" : "text-gray-300")} />
            </div>
          </div>
          
          <div className="space-y-1">
            <h3 className={cn("font-bold leading-none", compact ? "text-xl" : "text-2xl sm:text-3xl")}>
              {currentStreak} Day Streak
            </h3>
            <p className="text-sm opacity-50 font-medium uppercase tracking-wider">
              {currentStreak >= milestone ? "Goal Reached!" : `${milestone - currentStreak} days to milestone`}
            </p>
          </div>
        </div>

        {!compact && (
          <div className="flex items-center gap-8 border-t sm:border-t-0 sm:border-l pt-6 sm:pt-0 sm:pl-8 border-black/5 dark:border-white/5">
            <div className="text-center sm:text-left">
              <span className="block text-xs font-bold uppercase tracking-widest opacity-30 mb-1">Personal Best</span>
              <span className="text-2xl font-bold">{longestStreak}</span>
            </div>
            <div className="h-10 w-px bg-black/5 dark:bg-white/5 hidden sm:block" />
            <div className="text-center sm:text-left">
              <span className="block text-xs font-bold uppercase tracking-widest opacity-30 mb-1">Level</span>
              <span className="text-2xl font-bold">{Math.floor(currentStreak / 7) + 1}</span>
            </div>
          </div>
        )}
      </div>

      {!compact && (
        <div className="mt-8 space-y-3">
          <div className="flex justify-between text-xs font-bold uppercase tracking-widest opacity-40">
            <span>Weekly Progress</span>
            <span>{Math.round(progress)}%</span>
          </div>
          <div className="h-2 w-full bg-black/5 dark:bg-white/5 rounded-full overflow-hidden">
            <motion.div 
              initial={{ width: 0 }}
              animate={{ width: `${progress}%` }}
              transition={{ duration: 1.2, ease: "easeOut" }}
              className="h-full bg-gradient-to-r from-orange-400 to-orange-600 rounded-full"
            />
          </div>
        </div>
      )}
    </motion.div>
  );
}

function RecommendationCard({ rec, onLike, onRead, onToggleReadingList, onTagClick, isSaved, compact = false, isDark = false }: { rec: Recommendation, onLike: () => void, onRead: () => void, onToggleReadingList: () => void, onTagClick?: (tag: string) => void, isSaved: boolean, compact?: boolean, isDark?: boolean }) {
  const [topic, setTopic] = useState(rec.topic);

  useEffect(() => {
    if (!rec.topic) {
      generateTopicForArticle(rec.title, rec.summary).then(setTopic);
    }
  }, [rec.topic, rec.title, rec.summary]);

  const handleShare = async () => {
    if (navigator.share) {
      try {
        await navigator.share({
          title: rec.title,
          text: rec.summary,
          url: rec.url,
        });
      } catch (error) {
        console.error("Error sharing:", error);
      }
    } else {
      // Fallback: copy to clipboard
      try {
        await navigator.clipboard.writeText(rec.url);
        alert("Link copied to clipboard!");
      } catch (error) {
        console.error("Error copying to clipboard:", error);
      }
    }
  };

  // Ensure URL is absolute and handles edge cases
  const getValidUrl = (url: string) => {
    if (!url) return '#';
    
    let normalizedUrl = url.trim();
    
    // Fix common AI hallucinations like double protocols or missing protocol
    if (normalizedUrl.includes('://')) {
      // If it has a protocol, ensure it's just one and it's https
      normalizedUrl = normalizedUrl.replace(/^.*:\/\//, 'https://');
    } else {
      // If no protocol, add https
      normalizedUrl = `https://${normalizedUrl}`;
    }

    try {
      // The URL constructor automatically handles encoding, query parameters, and fragments
      const urlObj = new URL(normalizedUrl);
      return urlObj.toString();
    } catch (error) {
      console.error("Failed to normalize URL:", url, error);
      // Fallback to the normalized string if the URL constructor fails
      return normalizedUrl;
    }
  };

  return (
    <motion.div 
      layout
      initial={{ opacity: 0, y: 20 }}
      animate={{ opacity: 1, y: 0 }}
      whileHover={{ y: -4, boxShadow: "0 20px 25px -5px rgb(0 0 0 / 0.1), 0 8px 10px -6px rgb(0 0 0 / 0.1)" }}
      className={cn(
        "border transition-all duration-300 group relative",
        isDark 
          ? "bg-[#1C1D21] border-white/10 hover:border-white/20 shadow-[0_0_20px_rgba(0,0,0,0.3)]" 
          : "bg-white border-[#5A5A40]/10 hover:border-[#5A5A40]/30 shadow-sm hover:shadow-xl",
        compact ? "rounded-3xl p-5 sm:p-6" : "rounded-[32px] p-6 sm:p-10"
      )}
    >
      <div className="flex flex-col h-full space-y-5 sm:space-y-8">
        <div className="flex items-start justify-between gap-4">
          <div className="space-y-2 flex-1">
            <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
              <p className={cn("text-[10px] sm:text-xs font-bold uppercase tracking-widest opacity-50", isDark ? "text-white" : "text-[#5A5A40]")}>
                {rec.publication}
              </p>
              {rec.author && (
                <div className="flex items-center gap-1.5">
                  <span className="opacity-30 text-xs">•</span>
                  <div className="flex items-center gap-1 opacity-50">
                    <UserIcon className="w-3 h-3" />
                    <span className="text-[10px] sm:text-xs font-medium">{rec.author}</span>
                  </div>
                </div>
              )}
            </div>
            
            <h2 className={cn(
              "font-bold leading-tight tracking-tight transition-colors",
              compact ? "text-lg sm:text-xl" : "text-2xl sm:text-3xl md:text-4xl italic",
              isDark ? "text-white group-hover:text-orange-400" : "text-[#5A5A40] group-hover:text-[#5A5A40]/80"
            )}>
              {rec.title}
            </h2>

            <div className="flex flex-wrap items-center gap-2 sm:gap-3">
              {topic && (
                <button 
                  onClick={() => onTagClick?.(topic)}
                  className={cn(
                    "flex items-center gap-1.5 px-2.5 sm:px-3.5 py-1 text-[9px] sm:text-[10px] font-bold uppercase tracking-wider rounded-full border transition-all", 
                    isDark 
                      ? "bg-emerald-500/10 text-emerald-400 border-emerald-500/20 hover:border-emerald-500/40" 
                      : "bg-emerald-50 text-emerald-700 border-emerald-100 hover:border-emerald-200"
                  )}
                >
                  <Tag className="w-2.5 h-2.5" />
                  {topic}
                </button>
              )}
              {rec.publishedDate && (
                <div className="flex items-center gap-1.5 opacity-40">
                  <Calendar className="w-3 h-3" />
                  <span className="text-[9px] sm:text-[10px] font-bold uppercase tracking-wider">{rec.publishedDate}</span>
                </div>
              )}
            </div>
          </div>

          <div className="flex items-center gap-1 sm:gap-2 shrink-0">
            <motion.button 
              whileTap={{ scale: 0.9 }}
              onClick={onToggleReadingList}
              className={cn(
                "p-2 sm:p-3 rounded-full transition-all",
                isSaved 
                  ? (isDark ? "bg-orange-500/20 text-orange-500" : "bg-orange-50 text-orange-600")
                  : (isDark ? "hover:bg-white/10 text-white/30 hover:text-white" : "hover:bg-[#F5F5F0] text-[#5A5A40]/30 hover:text-[#5A5A40]")
              )}
            >
              {isSaved ? <BookMarked className="w-4 h-4 sm:w-5 sm:h-5" /> : <Bookmark className="w-4 h-4 sm:w-5 sm:h-5" />}
            </motion.button>
            <motion.button 
              whileTap={{ scale: 0.9 }}
              onClick={handleShare}
              className={cn(
                "p-2 sm:p-3 rounded-full transition-all",
                isDark ? "hover:bg-white/10 text-white/30 hover:text-white" : "hover:bg-[#F5F5F0] text-[#5A5A40]/30 hover:text-[#5A5A40]"
              )}
            >
              <Share2 className="w-4 h-4 sm:w-5 sm:h-5" />
            </motion.button>
            <motion.button 
              whileTap={{ scale: 0.9 }}
              onClick={onLike}
              className={cn(
                "p-2 sm:p-3 rounded-full transition-all",
                rec.liked 
                  ? "bg-red-50 text-red-500 shadow-inner" 
                  : (isDark ? "hover:bg-white/10 text-white/30 hover:text-red-400" : "hover:bg-[#F5F5F0] text-[#5A5A40]/30 hover:text-red-500")
              )}
            >
              <Heart className={cn("w-5 h-5 sm:w-6 sm:h-6", rec.liked && "fill-current")} />
            </motion.button>
          </div>
        </div>

        {!compact && (
          <p className={cn(
            "text-base sm:text-lg md:text-xl leading-relaxed italic opacity-80 border-l-2 pl-4 sm:pl-6", 
            isDark ? "text-white border-white/10" : "text-[#5A5A40] border-[#5A5A40]/10"
          )}>
            "{rec.summary}"
          </p>
        )}

        <div className={cn(
          "flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 pt-4 sm:pt-6 border-t", 
          isDark ? "border-white/5" : "border-[#5A5A40]/5"
        )}>
          <span className={cn("text-xs sm:text-sm font-medium opacity-40", isDark ? "text-white" : "text-[#5A5A40]")}>
            {new Date(rec.date).toLocaleDateString(undefined, { month: 'long', day: 'numeric', year: 'numeric' })}
          </span>
          <motion.a
            whileHover={{ x: 4 }}
            href={getValidUrl(rec.url)}
            target="_blank"
            rel="noopener noreferrer"
            onClick={onRead}
            className={cn(
              "flex items-center gap-2 text-sm sm:text-base font-bold hover:underline underline-offset-8 decoration-2", 
              isDark ? "text-white hover:text-orange-400" : "text-[#5A5A40]"
            )}
          >
            Read on Substack
            <ExternalLink className="w-4 h-4" />
          </motion.a>
        </div>
      </div>
    </motion.div>
  );
}

class ErrorBoundary extends React.Component<{ children: React.ReactNode }, { hasError: boolean, errorInfo: any }> {
  constructor(props: any) {
    super(props);
    this.state = { hasError: false, errorInfo: null };
  }

  static getDerivedStateFromError(error: any) {
    try {
      const info = JSON.parse(error.message);
      return { hasError: true, errorInfo: info };
    } catch {
      return { hasError: true, errorInfo: { userFriendlyMessage: error.message || "An unexpected error occurred." } };
    }
  }

  componentDidCatch(error: any, errorInfo: any) {
    console.error("Uncaught error:", error, errorInfo);
  }

  render() {
    if (this.state.hasError) {
      return (
        <div className="min-h-screen bg-[#F5F5F0] flex items-center justify-center p-6">
          <div className="max-w-md w-full bg-white rounded-[32px] p-10 shadow-xl border border-red-100 text-center space-y-6">
            <div className="w-16 h-16 bg-red-50 rounded-full flex items-center justify-center mx-auto">
              <RefreshCw className="w-8 h-8 text-red-500" />
            </div>
            <div className="space-y-2">
              <h2 className="text-2xl font-bold text-gray-900">Something went wrong</h2>
              <p className="text-gray-500 leading-relaxed">
                {this.state.errorInfo?.userFriendlyMessage || "We encountered an error while processing your request."}
              </p>
            </div>
            <button
              onClick={() => window.location.reload()}
              className="w-full py-4 bg-[#5A5A40] text-white rounded-full font-bold hover:scale-105 transition-transform shadow-lg"
            >
              Try Again
            </button>
          </div>
        </div>
      );
    }

    return this.props.children;
  }
}
