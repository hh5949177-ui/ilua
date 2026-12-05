const $ = (s, el = document) => el.querySelector(s);

/* Pembuat elemen. Teks dari API selalu masuk sebagai text node (aman dari injeksi HTML). */
function h(tag, props = {}, ...kids) {
  const el = document.createElement(tag);
  for (const [k, v] of Object.entries(props || {})) {
    if (v == null || v === false) continue;
    if (k.startsWith("on")) el.addEventListener(k.slice(2), v);
    else if (k === "class") el.className = v;
    else if (k === "html") el.innerHTML = v; // hanya untuk ikon statis
    else el.setAttribute(k, v === true ? "" : v);
  }
  el.append(...kids.flat().filter(k => k != null && k !== false));
  return el;
}

const PATHS = {
  home: '<path d="M3 11l9-7 9 7v9a1 1 0 0 1-1 1h-5v-6H9v6H4a1 1 0 0 1-1-1z"/>',
  search: '<circle cx="11" cy="11" r="7"/><path d="M20 20l-4-4"/>',
  library: '<path d="M4 4v16M9 4v16M14 5l6 15"/>',
  settings: '<circle cx="12" cy="12" r="3"/><path d="M12 2v3M12 19v3M2 12h3M19 12h3M4.9 4.9L7 7M17 17l2.1 2.1M19.1 4.9L17 7M7 17l-2.1 2.1"/>',
  play: '<path class="fill" d="M7 4l13 8-13 8z"/>',
  pause: '<path class="fill" d="M6 4h4v16H6zM14 4h4v16h-4z"/>',
  next: '<path class="fill" d="M5 4l11 8-11 8zM17 4h3v16h-3z"/>',
  prev: '<path class="fill" d="M19 4L8 12l11 8zM4 4h3v16H4z"/>',
  shuffle: '<path d="M16 3h5v5M4 20L21 3M21 16v5h-5M15 15l6 6M4 4l5 5"/>',
  repeat: '<path d="M17 2l4 4-4 4M3 11v-1a4 4 0 0 1 4-4h14M7 22l-4-4 4-4M21 13v1a4 4 0 0 1-4 4H3"/>',
  heart: '<path d="M12 21S3 15 3 8.8C3 6 5 4 7.6 4c1.8 0 3.4 1 4.4 2.6C13 5 14.6 4 16.4 4 19 4 21 6 21 8.8 21 15 12 21 12 21z"/>',
  plus: '<path d="M12 5v14M5 12h14"/>',
  down: '<path d="M6 9l6 6 6-6"/>',
  back: '<path d="M15 5l-7 7 7 7"/>',
  volume: '<path d="M4 9v6h4l5 4V5L8 9zM16 9a4 4 0 0 1 0 6M19 6a8 8 0 0 1 0 12"/>',
  close: '<path d="M6 6l12 12M18 6L6 18"/>',
  trash: '<path d="M4 7h16M9 7V4h6v3M6 7l1 13h10l1-13"/>',
  lyrics: '<path d="M4 6h16M4 12h10M4 18h13"/>',
  queue: '<path d="M3 6h13M3 12h13M3 18h8M19 10v8"/><circle cx="17" cy="18" r="2"/>',
  expand: '<path d="M6 15l6-6 6 6"/>',
};
const icon = name => h("span", { class: "ico", html: `<svg viewBox="0 0 24 24">${PATHS[name]}</svg>` });
const iconBtn = (name, label, onclick, cls = "") =>
  h("button", { class: "ib " + cls, "aria-label": label, title: label, onclick }, icon(name));

/* Penyimpanan lokal, tetap jalan jika diblokir browser */
const store = {
  get(key, fallback) {
    try { return JSON.parse(localStorage.getItem("nada." + key)) ?? fallback; } catch { return fallback; }
  },
  set(key, value) {
    try { localStorage.setItem("nada." + key, JSON.stringify(value)); } catch {}
  },
};

const settings = Object.assign(
  { theme: "you-mono", anim: true, smooth: true, autoplay: true, video: false },
  store.get("settings", {}),
);
const library = Object.assign(
  { liked: [], history: [], playlists: [], saved: [], searches: [] },
  store.get("library", {}),
);
const saveSettings = () => store.set("settings", settings);
const saveLibrary = () => {
  store.set("library", library);
  document.dispatchEvent(new Event("library"));
};

const reducedMotion = matchMedia("(prefers-reduced-motion: reduce)");
const canAnimate = () => settings.anim && !reducedMotion.matches;

async function getJSON(url, signal) {
  const res = await fetch(url, { signal });
  const data = await res.json().catch(() => null);
  if (!res.ok || data === null) throw new Error(data?.error || "Server tidak merespons");
  return data;
}

let toastTimer;
function toast(message) {
  const el = $("#toast");
  el.textContent = message;
  el.classList.add("show");
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => el.classList.remove("show"), 2600);
}

function thumb(item, size = 226) {
  const list = [...(item?.thumbnails || [])].sort((a, b) => a.width - b.width);
  return (list.find(t => t.width >= size) || list.at(-1))?.url || "";
}
function art(item, size, cls = "art") {
  const url = thumb(item, size);
  const box = h("div", { class: cls });
  if (url) box.append(h("img", {
    src: url, alt: "", loading: "lazy", referrerpolicy: "no-referrer",
    onerror: e => e.target.remove(),
  }));
  return box;
}
const artistNames = item => (item.artists?.length ? item.artists : [item.artist])
  .filter(Boolean).map(a => a.name).join(", ");
const clock = s => !isFinite(s) || s == null ? "–:––" : `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, "0")}`;
const shuffled = list => {
  const a = [...list];
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
};

/* Data lagu yang disimpan di pustaka */
const slim = s => ({
  type: s.type, videoId: s.videoId, name: s.name, artist: s.artist, artists: s.artists,
  duration: s.duration ?? null, thumbnails: (s.thumbnails || []).slice(-3),
});
const isLiked = id => library.liked.some(s => s.videoId === id);
function toggleLike(song) {
  const i = library.liked.findIndex(s => s.videoId === song.videoId);
  if (i >= 0) library.liked.splice(i, 1);
  else library.liked.unshift(slim(song));
  saveLibrary();
  toast(i >= 0 ? "Dihapus dari Lagu Disukai" : "Ditambahkan ke Lagu Disukai");
}

/* Dialog sederhana */
function openModal(title, ...content) {
  const m = $("#modal");
  const box = h("div", { class: "box", role: "dialog", "aria-label": title },
    h("header", {}, h("h3", {}, title), iconBtn("close", "Tutup", closeModal)), ...content);
  m.replaceChildren(box);
  m.hidden = false;
  m.onclick = e => { if (e.target === m) closeModal(); };
  if (canAnimate()) window.gsap?.from(box, { y: 40, opacity: 0, duration: .35, ease: "back.out(1.4)" });
}
function closeModal() { $("#modal").hidden = true; }

function newPlaylist(name, songs = []) {
  const pl = { id: Date.now().toString(36), name, songs };
  library.playlists.unshift(pl);
  saveLibrary();
  return pl;
}
function playlistForm(onDone, songs = []) {
  const input = h("input", { class: "field", placeholder: "Nama playlist", maxlength: 60, required: true });
  return h("form", { class: "row-form", onsubmit: e => {
    e.preventDefault();
    const name = input.value.trim();
    if (name) onDone(newPlaylist(name, songs.map(slim)));
  } }, input, h("button", { class: "btn" }, "Buat"));
}
function addToPlaylist(song) {
  openModal("Tambah ke playlist",
    playlistForm(pl => { closeModal(); toast(`Ditambahkan ke ${pl.name}`); }, [song]),
    h("div", { class: "choices" }, library.playlists.map(pl => h("button", { class: "choice", onclick: () => {
      if (!pl.songs.some(s => s.videoId === song.videoId)) pl.songs.push(slim(song));
      saveLibrary();
      closeModal();
      toast(`Ditambahkan ke ${pl.name}`);
    } }, `${pl.name} · ${pl.songs.length} lagu`))));
}
