/* Format: [id, nama, bg, surface, teks, aksen, teks-di-atas-aksen] */
const THEME_GROUPS = [
  { name: "Material You", list: [
    ["you-mono", "Hitam & Putih (Default)", "#0f0f0f", "#1c1c1c", "#f5f5f5", "#ffffff", "#000000"],
    ["you-light", "Putih & Hitam", "#fbfbfb", "#efefef", "#111111", "#000000", "#ffffff"],
    ["you-amoled", "AMOLED", "#000000", "#101010", "#ffffff", "#ffffff", "#000000"],
    ["you-graphite", "Graphite", "#17181a", "#232528", "#eceef0", "#d7dade", "#16171a"],
    ["you-paper", "Kertas", "#f4f1ea", "#e8e4da", "#1d1b16", "#2b2923", "#f4f1ea"],
  ]},
  { name: "Gelap", list: [
    ["spotify", "Hijau Klasik", "#121212", "#1f1f1f", "#ffffff", "#1ed760", "#000000"],
    ["midnight", "Tengah Malam", "#0b1020", "#151c33", "#e6ebff", "#7c9cff", "#08102b"],
    ["ocean", "Samudra", "#06161d", "#0d2631", "#e0f7ff", "#38d6ee", "#00232b"],
    ["forest", "Hutan", "#0b1610", "#142419", "#e6f5ea", "#6fdc8c", "#06210f"],
    ["wine", "Anggur", "#170a10", "#27121c", "#ffe9f0", "#ff6b98", "#33000f"],
    ["ember", "Bara", "#160d09", "#271710", "#ffede4", "#ff8a4c", "#2b0d00"],
    ["gold", "Emas", "#12100a", "#201c11", "#fbf3dc", "#f2c94c", "#251c00"],
    ["violet", "Violet", "#110d1c", "#1e1830", "#efe9ff", "#b79cff", "#1d0a4d"],
    ["crimson", "Merah Delima", "#140808", "#241010", "#ffeaea", "#ff4d4d", "#2a0000"],
    ["nord", "Nord", "#2e3440", "#3b4252", "#eceff4", "#88c0d0", "#1d2430"],
    ["dracula", "Drakula", "#282a36", "#343746", "#f8f8f2", "#bd93f9", "#1c1330"],
    ["mocha", "Mocha", "#1e1a17", "#2c2521", "#f3e9e0", "#d7a982", "#2b1606"],
    ["slate", "Batu Tulis", "#0f172a", "#1e293b", "#f1f5f9", "#94a3b8", "#0f172a"],
    ["neon", "Neon", "#08080c", "#14141d", "#f0fff9", "#39ffb6", "#00180e"],
    ["cyber", "Cyberpunk", "#0d0618", "#1a0d2e", "#fdf3ff", "#ff2bd6", "#220019"],
    ["matrix", "Matrix", "#000a02", "#04170a", "#c9ffd5", "#00e63d", "#001a06"],
  ]},
  { name: "Terang", list: [
    ["snow", "Salju", "#f7f9fc", "#e9eef6", "#131a26", "#2f6bff", "#ffffff"],
    ["sakura", "Sakura", "#fff5f8", "#fde5ed", "#33121f", "#d6336c", "#ffffff"],
    ["mint", "Mint", "#f1fbf6", "#dff4e9", "#0f2b1f", "#087f5b", "#ffffff"],
    ["lavender", "Lavender", "#f8f5ff", "#ece5fd", "#20143a", "#6b46c1", "#ffffff"],
    ["peach", "Persik", "#fff6f0", "#ffe8da", "#351708", "#c2410c", "#ffffff"],
    ["sky", "Langit", "#f0f9ff", "#dbf0fd", "#082f49", "#0369a1", "#ffffff"],
    ["lemon", "Lemon", "#fefce8", "#fbf5c4", "#2b2602", "#854d0e", "#ffffff"],
    ["sand", "Pasir", "#faf6ee", "#efe6d3", "#2d2413", "#8a6d1d", "#ffffff"],
    ["rose-gold", "Rose Gold", "#fbf3f1", "#f3e1dd", "#321d1a", "#a8554a", "#ffffff"],
  ]},
  /* Tema di grup ini mengaktifkan dock & pill liquid glass */
  { name: "Liquid Glass", glass: true, list: [
    ["glass-mono", "Glass Hitam Putih", "#0a0a0c", "#1a1a1f", "#ffffff", "#ffffff", "#000000", ["#3d3d48", "#6f6f7c", "#22222a"]],
    ["glass-aurora", "Glass Aurora", "#061018", "#0f2230", "#f2fffb", "#7cf7d4", "#00241b", ["#00c2a8", "#6a5cff", "#0ea5e9"]],
    ["glass-sunset", "Glass Senja", "#1a0b14", "#2c1422", "#fff4ef", "#ffb199", "#3a0d00", ["#ff5f6d", "#ffc371", "#7b2ff7"]],
    ["glass-ocean", "Glass Laut Dalam", "#04101f", "#0b2038", "#eef8ff", "#8fd3ff", "#00243d", ["#0061ff", "#00e0c7", "#1e3a8a"]],
    ["glass-candy", "Glass Permen", "#180a22", "#2a1440", "#fff0fb", "#ff9ee5", "#35002a", ["#ff4ecd", "#7873f5", "#4ade80"]],
    ["glass-lime", "Glass Limau", "#0b1406", "#18260f", "#f7ffe9", "#c5f467", "#172400", ["#84cc16", "#facc15", "#059669"]],
    ["glass-royal", "Glass Royal", "#0c0a24", "#18153f", "#f1efff", "#b4a7ff", "#150a52", ["#4f46e5", "#c026d3", "#2563eb"]],
    ["glass-frost", "Glass Frost (Terang)", "#e9eef7", "#ffffff", "#111827", "#111827", "#ffffff", ["#93c5fd", "#f9a8d4", "#a7f3d0"]],
  ]},
];

const THEMES = THEME_GROUPS.flatMap(g => g.list.map(t => ({
  id: t[0], name: t[1], bg: t[2], surface: t[3], text: t[4], accent: t[5], onAccent: t[6],
  blobs: t[7] || null, group: g.name, glass: !!g.glass,
})));

function applyTheme(id) {
  const t = THEMES.find(x => x.id === id) || THEMES[0];
  const root = document.documentElement;
  const vars = { bg: t.bg, surface: t.surface, text: t.text, accent: t.accent, "on-accent": t.onAccent };
  for (const [k, v] of Object.entries(vars)) root.style.setProperty("--" + k, v);
  (t.blobs || [t.bg, t.bg, t.bg]).forEach((c, i) => root.style.setProperty("--blob" + (i + 1), c));
  root.dataset.glass = t.glass ? "1" : "0";
  root.dataset.theme = t.id;
  const light = parseInt(t.bg.slice(1, 3), 16) > 128;
  root.style.colorScheme = light ? "light" : "dark";
  document.querySelector('meta[name="theme-color"]').content = t.bg;
  return t;
}
