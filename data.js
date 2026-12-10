// カテゴリ定義
window.APP_CATEGORIES = {
  football: {
    id: 'football',
    name: 'アメフト',
    icon: '🏈',
    color: '#ff9500',
    bg: 'rgba(255, 149, 0, 0.14)',
    subLabel: 'NFL / カレッジ'
  },
  motorsport: {
    id: 'motorsport',
    name: 'モータースポーツ',
    icon: '🏎️',
    color: '#007aff',
    bg: 'rgba(0, 122, 255, 0.13)',
    subLabel: 'F1 / MotoGP / SUPER GT / WEC'
  },
  cycling: {
    id: 'cycling',
    name: 'サイクリングロードレース',
    icon: '🚴',
    color: '#34c759',
    bg: 'rgba(52, 199, 89, 0.14)',
    subLabel: 'UCIワールドツアー / クラシック'
  },
  other: {
    id: 'other',
    name: 'その他',
    icon: '🎯',
    color: '#af52de',
    bg: 'rgba(175, 82, 222, 0.14)',
    subLabel: 'その他スポーツ・イベント'
  },
  personal: {
    id: 'personal',
    name: '自分',
    icon: '📅',
    color: '#30b0c7',
    bg: 'rgba(48, 176, 199, 0.15)',
    subLabel: 'iPhoneカレンダー・個人予定'
  }
};

// お気に入りチーム等のデフォルトキーワード（タイトルに含まれればまとめず単独表示）
window.DEFAULT_FAVORITE_KEYWORDS = ['Chiefs', '49ers'];

// シリーズ・詳細分類ごとのカラー定義（自分も複数種類用意）
window.DEFAULT_SERIES_COLORS = {
  NFL: { category: 'football', color: '#ff9500' },
  NCAA: { category: 'football', color: '#e67e22' },
  '学生アメフト': { category: 'football', color: '#e11d48' },
  F1: { category: 'motorsport', color: '#007aff' },
  F2: { category: 'motorsport', color: '#0090d0' },
  F3: { category: 'motorsport', color: '#ff4e00' },
  'Super Formula': { category: 'motorsport', color: '#dc2626' },
  'Formula E': { category: 'motorsport', color: '#00a8e8' },
  IndyCar: { category: 'motorsport', color: '#ef4444' },
  IMSA: { category: 'motorsport', color: '#1d4ed8' },
  NASCAR: { category: 'motorsport', color: '#ca8a04' },
  WRC: { category: 'motorsport', color: '#16a34a' },
  'GT race': { category: 'motorsport', color: '#7c3aed' },
  MotoGP: { category: 'motorsport', color: '#5856d6' },
  'SUPER GT': { category: 'motorsport', color: '#0ea5e9' },
  WEC: { category: 'motorsport', color: '#0284c7' },
  UCI_men: { category: 'cycling', color: '#34c759', label: 'サイクル（男子）' },
  UCI_women: { category: 'cycling', color: '#ec4899', label: 'サイクル（女子）' }
};

// 種別ごとの標準所要時間（分）
window.DEFAULT_DURATION_RULES = {
  nfl_regular: { label: 'NFL（全試合統一）', minutes: 195 },
  jp_college: { label: '学生アメフト（日本）', minutes: 150 },
  f1_fp: { label: 'モータースポーツ フリー走行', minutes: 60 },
  f1_quali: { label: 'モータースポーツ 予選', minutes: 60 },
  f1_race: { label: 'モータースポーツ 決勝', minutes: 120 },
  motogp_session: { label: 'MotoGP FP / 予選', minutes: 45 },
  motogp_sprint: { label: 'MotoGP スプリント', minutes: 45 },
  motogp_race: { label: 'MotoGP 決勝レース', minutes: 60 },
  f2_f3_fp: { label: 'F2/F3 フリー走行', minutes: 45 },
  f2_f3_quali: { label: 'F2/F3 予選', minutes: 30 },
  f2_f3_sprint: { label: 'F2/F3 スプリント', minutes: 50 },
  f2_f3_feature: { label: 'F2/F3 決勝 (Feature)', minutes: 65 },
  sf_fp: { label: 'SF フリー走行', minutes: 90 },
  sf_quali: { label: 'SF 予選 (Q1〜Q2)', minutes: 45 },
  sf_race: { label: 'SF 決勝レース', minutes: 75 },
  sgt_quali: { label: 'SUPER GT 予選', minutes: 90 },
  sgt_race: { label: 'SUPER GT 決勝', minutes: 150 },
  fe_fp: { label: 'Formula E フリー走行', minutes: 45 },
  fe_quali: { label: 'Formula E 予選', minutes: 70 },
  fe_race: { label: 'Formula E 決勝', minutes: 60 },
  wec_fp12: { label: 'WEC FP1 / FP2', minutes: 90 },
  wec_fp3: { label: 'WEC FP3', minutes: 60 },
  wec_quali: { label: 'WEC 予選 (統合)', minutes: 90 },
  wec_lm_fp_long: { label: 'ル・マン FP1 / FP3', minutes: 180 },
  wec_lm_fp_short: { label: 'ル・マン FP2 / FP4', minutes: 120 },
  wec_race_6h: { label: 'WEC 6時間決勝', minutes: 360 },
  wec_race_8h: { label: 'WEC 8時間決勝', minutes: 480 },
  wec_race_10h: { label: 'WEC 1812km決勝 (10h)', minutes: 600 },
  wec_race_24h: { label: 'ル・マン24時間決勝', minutes: 1440 },
  indy_fp: { label: 'IndyCar フリー走行', minutes: 60 },
  indy_quali: { label: 'IndyCar 予選', minutes: 90 },
  indy_race: { label: 'IndyCar 決勝', minutes: 150 },
  indy_500: { label: 'Indy 500 決勝', minutes: 240 },
  imsa_fp: { label: 'IMSA フリー走行', minutes: 60 },
  imsa_quali: { label: 'IMSA 予選', minutes: 45 },
  imsa_sprint: { label: 'IMSA スプリント決勝', minutes: 160 },
  imsa_6h: { label: 'IMSA 6時間決勝', minutes: 360 },
  imsa_10h: { label: 'IMSA 10時間決勝', minutes: 600 },
  imsa_12h: { label: 'IMSA 12時間決勝', minutes: 720 },
  imsa_24h: { label: 'IMSA デイトナ24時間決勝', minutes: 1440 },
  nascar_race: { label: 'NASCAR 決勝レース', minutes: 210 },
  gt_24h: { label: 'GT 24時間耐久決勝', minutes: 1440 },
  cycling_stage: { label: 'サイクルロードレース', minutes: 240 },
  custom: { label: '手動 / 固定時間', minutes: 90 }
};

// 種別ごとの自動更新・登録サイト設定（サイト未登録のものは「登録なし」表示）
window.DEFAULT_SYNC_SETTINGS = {
  NFL: { label: 'NFL', category: 'football', enabled: true, frequency: 'daily', lastSynced: '2026-12-10 04:00', sourceUrl: 'https://www.espn.com/nfl/schedule', sourceName: 'ESPN NFL' },
  NCAA: { label: 'NCAA', category: 'football', enabled: true, frequency: 'daily', lastSynced: '2026-12-10 04:00', sourceUrl: 'https://www.espn.com/college-football/schedule', sourceName: 'ESPN NCAA' },
  '学生アメフト': { label: '学生アメフト', category: 'football', enabled: true, frequency: 'weekly', lastSynced: '2026-12-10 04:00', sourceUrl: 'https://www.kcfa.jp/schedule_league/', sourceName: 'KCFA / 関西学生' },
  F1: { label: 'F1', category: 'motorsport', enabled: true, frequency: 'weekly', lastSynced: '2026-12-10 04:00', sourceUrl: 'https://www.formula1.com/en/racing/2027', sourceName: 'Formula1.com' },
  F2: { label: 'F2', category: 'motorsport', enabled: true, frequency: 'weekly', lastSynced: '2026-12-10 04:00', sourceUrl: 'https://www.fiaformula2.com/en/racing/2027', sourceName: 'FIA F2' },
  F3: { label: 'F3', category: 'motorsport', enabled: true, frequency: 'weekly', lastSynced: '2026-12-10 04:00', sourceUrl: 'https://www.fiaformula3.com/en/racing/2027', sourceName: 'FIA F3' },
  'Super Formula': { label: 'Super Formula', category: 'motorsport', enabled: true, frequency: 'weekly', lastSynced: '2026-12-10 04:00', sourceUrl: 'https://superformula.net/sf3/', sourceName: 'SF公式' },
  'SUPER GT': { label: 'SUPER GT', category: 'motorsport', enabled: true, frequency: 'weekly', lastSynced: '2026-12-10 04:00', sourceUrl: 'https://supergt.net/', sourceName: 'SUPER GT公式' },
  'Formula E': { label: 'Formula E', category: 'motorsport', enabled: true, frequency: 'weekly', lastSynced: '2026-12-10 04:00', sourceUrl: 'https://www.fiaformulae.com/en/calendar', sourceName: 'Formula E公式' },
  WEC: { label: 'WEC', category: 'motorsport', enabled: true, frequency: 'weekly', lastSynced: '2026-12-10 04:00', sourceUrl: 'https://www.fiawec.com/en/season/2027', sourceName: 'FIA WEC' },
  IndyCar: { label: 'IndyCar', category: 'motorsport', enabled: true, frequency: 'weekly', lastSynced: '2026-12-10 04:00', sourceUrl: 'https://www.indycar.com/Schedule', sourceName: 'IndyCar.com' },
  IMSA: { label: 'IMSA', category: 'motorsport', enabled: true, frequency: 'weekly', lastSynced: '2026-12-10 04:00', sourceUrl: 'https://www.motorsport.com/imsa/schedule/2027/', sourceName: 'Motorsport.com IMSA' },
  NASCAR: { label: 'NASCAR', category: 'motorsport', enabled: true, frequency: 'weekly', lastSynced: '2026-12-10 04:00', sourceUrl: 'https://www.nascar.com/nascar-cup-series/2027/schedule/', sourceName: 'NASCAR.com' },
  WRC: { label: 'WRC', category: 'motorsport', enabled: true, frequency: 'weekly', lastSynced: '2026-12-10 04:00', sourceUrl: 'https://www.motorsport.com/wrc/schedule/2027/', sourceName: 'Motorsport.com WRC' },
  'GT race': { label: 'GT race', category: 'motorsport', enabled: true, frequency: 'weekly', lastSynced: '2026-12-10 04:00', sourceUrl: 'https://www.gt-world-challenge-europe.com/calendar', sourceName: 'GTWC Europe' },
  MotoGP: { label: 'MotoGP', category: 'motorsport', enabled: true, frequency: 'weekly', lastSynced: '2026-12-10 04:00', sourceUrl: 'https://www.motogp.com/ja/calendar/2027?view=grid', sourceName: 'MotoGP.com' },
  cycling: { label: 'サイクルロードレース（一括）', category: 'cycling', enabled: true, frequency: 'weekly', lastSynced: '2026-12-10 04:00', sourceUrl: 'https://procyclingical.com/', sourceName: 'ProCyclingiCal' }
};

// 初期予定（すべてUTCで保持し、表示時に現在のタイムゾーンに変換）
window.INITIAL_EVENTS = [
  // Formula1.com 2026 & 2027 全GPデータ
  ...(window.F1_2026_2027_EVENTS || []),
  // FIA F2 & F3 2026 & 2027 全ラウンドデータ
  ...(window.F2_F3_2026_2027_EVENTS || []),
  // SUPER FORMULA 2027 全7大会データ
  ...(window.SF_2027_EVENTS || []),
  // SUPER GT 2027 全8戦＋鈴鹿1000kmデータ
  ...(window.SUPERGT_2027_EVENTS || []),
  // Formula E 2027 (Season 13) 全21戦データ
  ...(window.FORMULAE_2027_EVENTS || []),
  // FIA WEC 2027 全9戦データ
  ...(window.WEC_2027_EVENTS || []),
  // IndyCar 2027 全18戦データ
  ...(window.INDYCAR_2027_EVENTS || []),
  // IMSA 2027 全13戦＋Roarテストデータ
  ...(window.IMSA_2027_EVENTS || []),
  // NASCAR Cup Series 2026 & 2027 全戦決勝データ
  ...(window.NASCAR_2026_2027_EVENTS || []),
  // WRC 2027 全15戦 終日データ
  ...(window.WRC_2027_EVENTS || []),
  // GT race (GT World Challenge Europe 2027) データ
  ...(window.GT_RACE_2027_EVENTS || []),
  // UCI Road 2027 (UWT / ProSeries / Class 1) データ
  ...(window.CYCLING_2027_EVENTS || []),
  // MotoGP公式 2026 & 2027 全GPデータ
  ...(window.MOTOGP_2026_2027_EVENTS || []),
  // ESPN 2026年 NFL & NCAA 全試合データ
  ...(window.NFL_2026_EVENTS || []),
  ...(window.NCAA_2026_EVENTS || []),
  // 2026年 日本学生アメフト（関東TOP8・全日本大学選手権・入替戦・関西Div.1）
  ...(window.JP_COLLEGE_2026_EVENTS || [])
];

// 初回iPhoneカレンダー(.ics)取込テスト用の疑似データ
window.SAMPLE_ICS_ITEMS = [
  { id: 'ics-1', icsCategory: 'プライベート', title: '美容院予約', startUtc: '2026-12-12T02:00:00Z', durationMinutes: 90, location: '表参道' },
  { id: 'ics-2', icsCategory: 'プライベート', title: '忘年会（大学メンバー）', startUtc: '2026-12-18T10:00:00Z', durationMinutes: 150, location: '渋谷' },
  { id: 'ics-3', icsCategory: '仕事', title: '定例ミーティング', startUtc: '2026-12-10T01:00:00Z', durationMinutes: 60, location: 'Zoom' },
  { id: 'ics-4', icsCategory: '仕事', title: '資料提出締切', startUtc: '2026-12-14T08:00:00Z', durationMinutes: 30, location: 'オフィス' },
  { id: 'ics-5', icsCategory: '趣味', title: 'タイヤ交換・メンテ', startUtc: '2026-12-20T01:30:00Z', durationMinutes: 60, location: 'ガレージ' }
];
