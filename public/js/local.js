/* Lagu dari HP: file milik pengguna, disimpan di IndexedDB, diputar dengan <audio>.
   Bisa berjalan di latar belakang dan punya kontrol di notifikasi sistem. */
const isLocal = song => !!song?.videoId?.startsWith("local:");

const localMusic = {
  songs: [],
  audio: new Audio(),
  db: null,

  open() {
    return this.db ??= new Promise((resolve, reject) => {
      const req = indexedDB.open("nada", 1);
      req.onupgradeneeded = () => req.result.createObjectStore("songs", { keyPath: "id" });
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => reject(req.error);
    });
  },
  async run(mode, action) {
    const db = await this.open();
    return new Promise((resolve, reject) => {
      const tx = db.transaction("songs", mode);
      const req = action(tx.objectStore("songs"));
      tx.oncomplete = () => resolve(req.result);
      tx.onerror = tx.onabort = () => reject(tx.error);
    });
  },
  toSong(r) {
    const artist = { artistId: null, name: r.artist || "File di HP" };
    return {
      type: "SONG", videoId: r.id, name: r.name, artist, artists: [artist], duration: r.duration,
      file: URL.createObjectURL(r.file),
      thumbnails: r.cover ? [{ url: URL.createObjectURL(r.cover), width: 544, height: 544, mime: r.cover.type }] : [],
    };
  },
  async load() {
    this.songs = (await this.run("readonly", s => s.getAll())).map(r => this.toSong(r));
  },
  async add(files) {
    let added = 0;
    for (const file of files) {
      const id = `local:${file.name}:${file.size}`;
      if (this.songs.some(s => s.videoId === id)) continue;
      const tags = await readTags(file).catch(() => ({}));
      const record = {
        id, file, cover: tags.cover || null, artist: tags.artist || "",
        name: tags.title || file.name.replace(/\.[^.]+$/, ""), duration: await readDuration(file),
      };
      if (record.duration == null) continue; // bukan audio yang bisa diputar
      await this.run("readwrite", s => s.put(record));
      this.songs.push(this.toSong(record));
      added++;
    }
    return added;
  },
  async remove(id) {
    await this.run("readwrite", s => s.delete(id));
    this.songs = this.songs.filter(s => s.videoId !== id);
  },
};

function readDuration(file) {
  return new Promise(resolve => {
    const probe = new Audio();
    const url = URL.createObjectURL(file);
    const done = value => { clearTimeout(timer); URL.revokeObjectURL(url); resolve(value); };
    const timer = setTimeout(() => done(null), 8000);
    probe.preload = "metadata";
    probe.onloadedmetadata = () => done(isFinite(probe.duration) ? Math.round(probe.duration) : 0);
    probe.onerror = () => done(null);
    probe.src = url;
  });
}

/* Pembaca tag ID3v2.3/2.4 sederhana: judul, artis, dan gambar cover */
async function readTags(file) {
  const head = new Uint8Array(await file.slice(0, 10).arrayBuffer());
  if (String.fromCharCode(...head.slice(0, 3)) !== "ID3" || head[3] < 3) return {};
  const syncsafe = (b, i) => (b[i] << 21) | (b[i + 1] << 14) | (b[i + 2] << 7) | b[i + 3];
  const data = new Uint8Array(await file.slice(10, 10 + Math.min(syncsafe(head, 6), 8e6)).arrayBuffer());
  const text = (enc, bytes) => new TextDecoder(["windows-1252", "utf-16", "utf-16be", "utf-8"][enc] || "utf-8")
    .decode(bytes).replace(/\0+$/, "").replace(/\0/g, ", ");
  const tags = {};
  for (let i = 0; i + 10 <= data.length;) {
    const id = String.fromCharCode(...data.slice(i, i + 4));
    const size = head[3] === 4 ? syncsafe(data, i + 4) : new DataView(data.buffer).getUint32(i + 4);
    if (!/^[A-Z0-9]{4}$/.test(id) || !size || i + 10 + size > data.length) break;
    const body = data.subarray(i + 10, i + 10 + size);
    if (id === "TIT2") tags.title = text(body[0], body.subarray(1));
    if (id === "TPE1") tags.artist = text(body[0], body.subarray(1));
    if (id === "APIC") {
      let p = body.indexOf(0, 1);
      const mime = String.fromCharCode(...body.subarray(1, p));
      p += 2; // lewati penutup mime dan jenis gambar
      if (body[0] === 1 || body[0] === 2) {
        while (p + 1 < body.length && (body[p] || body[p + 1])) p += 2;
        p += 2;
      } else p = body.indexOf(0, p) + 1;
      if (/^image\/(jpe?g|png|webp)$/.test(mime) && p > 0) tags.cover = new Blob([body.slice(p)], { type: mime });
    }
    i += 10 + size;
  }
  return tags;
}

/* Jembatan ke APK: notifikasi native. Tidak ada efek di browser biasa. */
const coverCache = new Map();
async function coverData(song) {
  const url = song.thumbnails[0]?.url;
  if (!url) return "";
  if (coverCache.has(url)) return coverCache.get(url);
  try {
    const bmp = await createImageBitmap(await (await fetch(url)).blob());
    const c = Object.assign(document.createElement("canvas"), { width: 256, height: 256 });
    c.getContext("2d").drawImage(bmp, 0, 0, 256, 256);
    const data = c.toDataURL("image/jpeg", .85);
    coverCache.set(url, data);
    return data;
  } catch { return ""; }
}
async function pushNative() {
  const bridge = window.NadaBridge, song = player.song;
  if (!bridge) return;
  if (!isLocal(song)) return bridge.stop();
  const data = await coverData(song);
  if (player.song === song) bridge.update(song.name, artistNames(song), !localMusic.audio.paused, data);
}
window.nadaNative = cmd => ({ toggle: () => player.toggle(), next: () => player.next(), prev: () => player.prev() })[cmd]?.();

/* Notifikasi sistem (Media Session) — aktif untuk lagu lokal & YouTube.
   Lagu lokal (<audio>) jauh lebih tahan di latar belakang.
   Lagu YouTube (iframe) tetap bisa dihentikan paksa oleh Chrome/Android. */
function mediaSession(song) {
  pushNative();
  const ms = navigator.mediaSession;
  if (!ms || !song) return;

  const artwork = (song.thumbnails || [])
    .filter(t => t?.url)
    .map(t => ({ src: t.url, sizes: t.width ? `${t.width}x${t.height || t.width}` : "544x544", type: t.mime || "image/jpeg" }));

  try {
    ms.metadata = new MediaMetadata({
      title: song.name || "Nada",
      artist: artistNames(song) || "Unknown",
      album: isLocal(song) ? "Lagu dari HP" : "YouTube Music",
      artwork: artwork.length ? artwork : undefined,
    });
  } catch {}

  const local = isLocal(song);
  const actions = {
    play: () => {
      if (local) localMusic.audio.play().catch(() => {});
      else player.yt?.playVideo?.();
    },
    pause: () => {
      if (local) localMusic.audio.pause();
      else player.yt?.pauseVideo?.();
    },
    previoustrack: () => player.prev(),
    nexttrack: () => player.next(),
    seekto: d => {
      if (d?.seekTime == null) return;
      if (local) localMusic.audio.currentTime = d.seekTime;
      else player.yt?.seekTo?.(d.seekTime, true);
    },
    seekbackward: d => {
      const offset = d?.seekOffset || 10;
      const t = Math.max(0, player.time() - offset);
      player.seek(t);
    },
    seekforward: d => {
      const offset = d?.seekOffset || 10;
      const t = Math.min(player.duration() || 1e9, player.time() + offset);
      player.seek(t);
    },
  };
  for (const [name, fn] of Object.entries(actions)) {
    try { ms.setActionHandler(name, fn); } catch {}
  }
  try { ms.playbackState = player.playing ? "playing" : "paused"; } catch {}
}

(() => {
  const audio = localMusic.audio;
  const state = playing => {
    if (!isLocal(player.song)) return;
    player.playing = playing;
    try { if (navigator.mediaSession) navigator.mediaSession.playbackState = playing ? "playing" : "paused"; } catch {}
    renderState();
    pushNative();
  };
  audio.addEventListener("play", () => state(true));
  audio.addEventListener("pause", () => state(false));
  audio.addEventListener("ended", () => {
    if (player.repeat === "one") { audio.currentTime = 0; audio.play(); }
    else player.next();
  });
})();

/* Log diagnosis: membantu mencari tahu kenapa musik berhenti di latar belakang */
const dlog = text => {
  const t = new Date().toTimeString().slice(0, 8);
  const list = store.get("log", []);
  list.push(`${t} ${text}`);
  store.set("log", list.slice(-60));
};
(() => {
  const a = localMusic.audio;
  for (const e of ["play", "pause", "ended", "stalled", "waiting", "error", "emptied", "abort"]) {
    a.addEventListener(e, () => dlog(`audio:${e}${e === "error" ? " kode=" + a.error?.code : ""} t=${a.currentTime.toFixed(0)} tab=${document.visibilityState}`));
  }
  document.addEventListener("visibilitychange", () => dlog(`halaman ${document.visibilityState}, audio ${a.paused ? "jeda" : "main"}`));
  document.addEventListener("freeze", () => dlog("halaman DIBEKUKAN Chrome"));
  document.addEventListener("resume", () => dlog("halaman dilanjutkan"));
  addEventListener("pagehide", () => dlog("pagehide"));
  dlog("aplikasi dibuka: " + navigator.userAgent.replace(/^Mozilla\/5.0 /, "").slice(0, 90));
})();
