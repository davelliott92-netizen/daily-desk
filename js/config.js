// ─────────────────────────────────────────────────────────────
//  Daily Desk — configuration
//  This is the file to edit when you want to change how the app
//  behaves. Most of these can also be changed in the app's
//  Settings screen; values here are only the starting defaults.
// ─────────────────────────────────────────────────────────────

// 1. SYNC (Firebase). Leave apiKey empty to run "this device only".
//    Paste the config object from Firebase → Project settings → Your apps.
//    These values are not secret; your data is protected by sign-in
//    and the rules in firestore.rules.
export const firebaseConfig = {
  apiKey: 'AIzaSyB0D0cy7IyKE1oSfErLoUYGdVniNPVFKuk',
  authDomain: 'daily-desk-77704.firebaseapp.com',
  projectId: 'daily-desk-77704',
  storageBucket: 'daily-desk-77704.firebasestorage.app',
  messagingSenderId: '967385715726',
  appId: '1:967385715726:web:1d849ec2a54729232a185f'
};

// 2. BOARD COLUMNS (order matters). The ids are stored on tasks,
//    so rename the label freely but keep the id.
export const COLUMNS = [
  { id: 'ideas', label: 'Ideas' },
  { id: 'next', label: 'Next' },
  { id: 'doing', label: 'Doing' },
  { id: 'done', label: 'Done' }
];

// 3. PRIORITIES. "Must" = blocking or time-sensitive.
export const PRIORITIES = [
  { id: 'must', label: 'Must' },
  { id: 'should', label: 'Should' },
  { id: 'could', label: 'Could' }
];

// 4. COLOURS available for categories (defined in css/app.css).
export const CATEGORY_COLOURS = ['namib', 'sage', 'ochre', 'navy', 'grey', 'plum'];

// 5. STARTING SETTINGS (only used the very first time the app opens).
export const DEFAULT_SETTINGS = {
  appearance: 'auto',           // 'auto' | 'day' | 'night'
  skin: 'paper',                // theme: 'paper' | 'gallery' | 'biennale' | 'signal'
  appIcon: 'paper',             // Home Screen icon (same four names; applies when re-added)
  showIdeas: true,              // show the Ideas column on the Board
  busyMode: false,
  busyMustCount: 3,             // how many Musts Busy mode shows before "+N more"
  hideWorkOutsideHours: true,
  workHours: { days: [1, 2, 3, 4, 5], start: 9, end: 17 }, // 0 = Sunday
  habitCap: 6,
  // Daily rhythm
  dayPickCount: 3,              // size of "Today's 3" (the closed list)
  shutdownHour: 19,             // offer "Close the day" from this hour (null = off)
  resetDay: 0,                  // weekly reset day, 0 = Sunday
  lastReset: null,
  habits: [
    { id: 'strength', name: 'Strength', core: false },
    { id: 'cardio', name: 'Cardio', core: false },
    { id: 'read', name: 'Read', core: false },
    { id: 'water', name: 'Water', core: true },
    { id: 'phone', name: 'Phone out of bed', core: false },
    { id: 'family', name: 'Family time', core: true }
  ],
  categories: [
    { id: 'home', name: 'Home', color: 'namib' },
    { id: 'health', name: 'Health', color: 'sage' },
    { id: 'ideas', name: 'Ideas', color: 'ochre' },
    { id: 'projects', name: 'Projects', color: 'navy' },
    { id: 'work', name: 'Work', color: 'grey' }
  ],
  // Calendar helper (see worker/README.md). Filled in from Settings.
  calendar: { url: '', token: '' },
  // Plain-English rules for the daily suggestions (edited in Settings)
  suggestionRules: '',
  learnedRulesRemoved: [],
  updatedAt: 0
};

// 6. THEMES. Colours for the app itself live in css/app.css (search for
//    the theme name). These copies feed the Settings preview tiles, the
//    phone's status-bar colour and the Home Screen widget.
const GF = 'https://fonts.googleapis.com/css2?display=swap&family=';
export const THEMES = {
  paper: {
    label: 'Paper', note: 'Warm paper · Namib & navy',
    fonts: null, // Inter + JetBrains Mono are always loaded
    day: { bg: '#F5F2EC', ink: '#1E2229', muted: '#5F5C57', accent: '#A2503F', state: '#1F3A5F', hero: null },
    night: { bg: '#121212', ink: '#EDE9E3', muted: '#A6A099', accent: '#E39A84', state: '#9DB4DD', hero: null }
  },
  gallery: {
    label: 'Gallery', note: 'White wall · electric blue',
    fonts: GF + 'Schibsted+Grotesk:wght@700;800',
    day: { bg: '#FFFFFF', ink: '#0A0A0A', muted: '#5C5C5C', accent: '#2340F5', state: '#0A0A0A', hero: null },
    night: { bg: '#000000', ink: '#F5F5F3', muted: '#A3A3A0', accent: '#8C9BFF', state: '#F5F5F3', hero: null }
  },
  biennale: {
    label: 'Biennale', note: 'Ultramarine & coral · oxblood at night',
    fonts: GF + 'Hanken+Grotesk:wght@400;500;600;700&family=DM+Mono:wght@400;500',
    day: { bg: '#0B1CA0', ink: '#F4EFE6', muted: '#B8BEEB', accent: '#F07A5C', state: '#F4EFE6', hero: null },
    night: { bg: '#2B0A07', ink: '#F4E7E0', muted: '#D1A79C', accent: '#F07A5C', state: '#F4E7E0', hero: null }
  },
  signal: {
    label: 'Signal', note: 'Safety orange · condensed caps & serif',
    fonts: GF + 'Barlow+Condensed:wght@600;700&family=Source+Serif+4:opsz,wght@8..60,400;8..60,600&family=IBM+Plex+Mono:wght@400;500',
    day: { bg: '#FAF7F2', ink: '#111111', muted: '#5E5A55', accent: '#FF5A00', state: '#111111', hero: '#FF5A00' },
    night: { bg: '#0D0D0D', ink: '#F2EEE8', muted: '#A39E97', accent: '#FF6A1A', state: '#F2EEE8', hero: null }
  }
};
