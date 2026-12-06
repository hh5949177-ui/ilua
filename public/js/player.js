/* Pemutar: audio diputar lewat YouTube IFrame Player. Videonya disembunyikan kecuali diaktifkan di Setting. */
const player = {
  queue: [], index: -1, playing: false, shuffle: false, repeat: "off",
  yt: null, ready: null, lyrics: null, view: "cover", errors: 0, watchdog: 0,
  get song() { return this.queue[this.index] || null; },

  load() {
    this.ready ??= new Promise((resolve, reject) => {
      const fail = () => {
        this.ready = null;
        tag.remove();
        reject(new Error("YouTube Player gagal dimuat"));
      };
      const timer = setTimeout(fail, 15000);
      const make = () => {
        this.yt = new YT.Player("yt", {
          width: "100%", height: "100%",
          playerVars: { playsinline: 1, rel: 0, controls: 1 },
          events: {
            onReady: () => { clearTimeout(timer); this.yt.setVolume(store.get("volume", 80)); resolve(); },
            onStateChange: e => this.onState(e.data),
            onError: () => this.onError(),
          },
        });
      };
      const tag = h("script", { src: "https://www.youtube.com/iframe_api", onerror: () => { clearTimeout(timer); fail(); } });
      if (window.YT?.Player) make();
      else { window.onYouTubeIframeAPIReady = make; document.head.append(tag); }
    });
    return this.ready;
  },

  play(list, index = 0) {
    const songs = list.filter(s => s.videoId);
    if (!songs.length) return toast("Tidak ada lagu yang bisa diputar");
    const target = list[index]?.videoId;
    this.queue = [...songs];
    this.index = Math.max(0, songs.findIndex(s => s.videoId === target));
    if (this.shuffle) {
      const first = this.queue.splice(this.index, 1)[0];
      this.queue = [first, ...shuffled(this.queue)];
      this.index = 0;
    }
    this.start();
  },

  async start() {
    const song = this.song;
    if (!song) return;
    this.lyrics = null;
    mediaSession(song);
    if (isLocal(song)) {
      clearTimeout(this.watchdog);
      this.yt?.pauseVideo?.();
      const audio = localMusic.audio;
      audio.src = song.file;
      audio.volume = store.get("volume", 80) / 100;
      audio.play().catch(() => { this.playing = false; renderState(); toast("Tekan tombol putar"); });
      renderPlayer();
      if (this.view === "lyrics") this.loadLyrics();
      return;
    }
    localMusic.audio.pause();
    library.history = [slim(song), ...library.history.filter(s => s.videoId !== song.videoId)].slice(0, 50);
    saveLibrary();
    renderPlayer();
    try {
      await this.load();
      if (this.song !== song) return; // pengguna sudah ganti lagu
      this.yt.loadVideoById(song.videoId);
      // Browser HP kadang menahan putar otomatis; beri tahu karena videonya tersembunyi
      clearTimeout(this.watchdog);
      this.watchdog = setTimeout(() => {
        const state = this.yt.getPlayerState?.();
        if (this.song === song && (state === -1 || state === 5)) toast("Belum berbunyi? Tekan tombol putar");
      }, 5000);
    } catch (error) {
      toast(error.message);
    }
    if (this.view === "lyrics") this.loadLyrics();
    this.extend();
  },

  /* Putar otomatis: tambah lagu serupa saat antrean hampir habis */
  async extend(force = false) {
    const song = this.song;
    if (!song || isLocal(song) || (!force && (!settings.autoplay || this.repeat === "all")) || this.index < this.queue.length - 2) return;
    try {
      const more = await getJSON(`/api/upnext/${song.videoId}`);
      const have = new Set(this.queue.map(s => s.videoId));
      this.queue.push(...more.filter(s => s.videoId && !have.has(s.videoId)).slice(0, 20));
      renderQueue();
    } catch {}
  },

  onState(state) {
    if (isLocal(this.song)) return;
    if (state === 0) {
      if (this.repeat === "one") { this.yt.seekTo(0); this.yt.playVideo(); }
      else this.next();
      return;
    }
    if (state === 1) this.errors = 0;
    if (state === 1 || state === 2) {
      this.playing = state === 1;
      try { if (navigator.mediaSession) navigator.mediaSession.playbackState = this.playing ? "playing" : "paused"; } catch {}
      renderState();
    }
  },

  onError() {
    if (isLocal(this.song)) return;
    toast("Lagu ini tidak bisa diputar di sini, dilewati");
    if (++this.errors < 4) setTimeout(() => this.next(), 1200);
  },

  toggle() {
    if (!this.song) return;
    if (isLocal(this.song)) return this.playing ? localMusic.audio.pause() : localMusic.audio.play();
    if (!this.yt?.getPlayerState) return this.start();
    this.playing ? this.yt.pauseVideo() : this.yt.playVideo();
  },
  next() {
    if (this.index < this.queue.length - 1) this.index++;
    else if (this.repeat === "all") this.index = 0;
    else { this.playing = false; renderState(); return; }
    this.start();
  },
  prev() {
    if (this.time() > 4 || this.index === 0) return this.seek(0);
    this.index--;
    this.start();
  },
  seek(s) {
    if (isLocal(this.song)) localMusic.audio.currentTime = s;
    else this.yt?.seekTo?.(s, true);
  },
  time() { return isLocal(this.song) ? localMusic.audio.currentTime : this.yt?.getCurrentTime?.() || 0; },
  duration() {
    const d = isLocal(this.song) ? localMusic.audio.duration : this.yt?.getDuration?.();
    return d || this.song?.duration || 0;
  },
  setVolume(v) {
    this.yt?.setVolume?.(v);
    localMusic.audio.volume = v / 100;
    store.set("volume", v);
  },
  toggleShuffle() {
    this.shuffle = !this.shuffle;
    if (this.shuffle) this.queue.splice(this.index + 1, Infinity, ...shuffled(this.queue.slice(this.index + 1)));
    renderPlayer();
  },
  cycleRepeat() {
    this.repeat = { off: "all", all: "one", one: "off" }[this.repeat];
    toast({ off: "Ulangi: mati", all: "Ulangi: semua", one: "Ulangi: satu lagu" }[this.repeat]);
    renderPlayer();
  },

  async loadLyrics() {
    const song = this.song;
    if (isLocal(song)) this.lyrics = {};
    if (!song || this.lyrics) return renderQueue();
    this.lyrics = { loading: true };
    renderQueue();
    let result;
    try { result = await getJSON(`/api/lyrics/${song.videoId}`); }
    catch { result = { error: true }; }
    if (this.song !== song) return;
    this.lyrics = result;
    renderQueue();
  },
};

/* ---------- Tampilan mini player & layar penuh ---------- */
function playButton(cls = "") {
  const b = iconBtn(player.playing ? "pause" : "play", "Putar / jeda", e => { e.stopPropagation(); player.toggle(); }, "play-toggle " + cls);
  return b;
}
function seekBar() {
  return h("div", { class: "seek" },
    h("span", { class: "t-now" }, "0:00"),
    h("input", { type: "range", class: "range seek-input", min: 0, max: 1000, value: 0, "aria-label": "Posisi lagu",
      oninput: e => { e.target.dataset.drag = "1"; },
      onchange: e => { player.seek(e.target.value / 1000 * player.duration()); delete e.target.dataset.drag; } }),
    h("span", { class: "t-end" }, clock(player.song?.duration)));
}
const modeButton = (name, label, active, fn) => iconBtn(name, label, fn, active ? "on" : "");
function controls() {
  return h("div", { class: "controls" },
    modeButton("shuffle", "Acak", player.shuffle, () => player.toggleShuffle()),
    iconBtn("prev", "Sebelumnya", () => player.prev()),
    playButton("big"),
    iconBtn("next", "Berikutnya", () => player.next()),
    h("span", { class: "rep" }, modeButton("repeat", "Ulangi", player.repeat !== "off", () => player.cycleRepeat()),
      player.repeat === "one" ? h("b", {}, "1") : null));
}
const likeButton = song => isLocal(song) ? null : iconBtn("heart", "Suka", e => {
  e.stopPropagation();
  toggleLike(song);
  renderPlayer();
}, "like " + (isLiked(song.videoId) ? "on" : ""));

function renderPlayer() {
  const song = player.song;
  const bar = $("#player");
  if (!song) return;
  const wasHidden = bar.hidden;
  markCurrent();
  bar.hidden = false;
  document.body.classList.add("has-player");
  bar.replaceChildren(
    h("button", { class: "meta", onclick: openNow, "aria-label": "Buka pemutar" },
      art(song, 120), h("span", {}, h("b", {}, song.name), h("small", {}, artistNames(song)))),
    h("div", { class: "center" }, controls(), seekBar()),
    h("div", { class: "side" },
      likeButton(song),
      playButton("mobile-only"),
      iconBtn("next", "Berikutnya", () => player.next(), "mobile-only"),
      h("label", { class: "vol" }, icon("volume"),
        h("input", { type: "range", class: "range", min: 0, max: 100, value: store.get("volume", 80), "aria-label": "Volume",
          oninput: e => player.setVolume(+e.target.value) })),
      iconBtn("expand", "Layar penuh", openNow, "desk-only")),
    h("i", { class: "thin" }));
  if (wasHidden && canAnimate()) window.gsap?.from(bar, { y: 90, opacity: 0, duration: .5, ease: "power3.out" });
  if (!$("#now").hidden) renderNow();
}

function renderState() {
  document.querySelectorAll(".play-toggle .ico").forEach(el =>
    el.replaceWith(icon(player.playing ? "pause" : "play")));
  document.body.classList.toggle("playing", player.playing);
}

function openNow() {
  if (!player.song) return;
  const now = $("#now");
  player.view = "cover";
  now.hidden = false;
  document.body.classList.add("now-open");
  renderNow();
  if (canAnimate() && window.gsap) {
    gsap.fromTo(now, { yPercent: 100 }, { yPercent: 0, duration: .55, ease: "expo.out", onComplete: placeVideo });
  } else requestAnimationFrame(placeVideo);
}
function closeNow() {
  const now = $("#now");
  const done = () => { now.hidden = true; };
  document.body.classList.remove("now-open");
  placeVideo();
  if (canAnimate() && window.gsap) gsap.to(now, { yPercent: 100, duration: .35, ease: "power3.in", onComplete: done });
  else done();
}

function renderNow() {
  const song = player.song;
  const view = player.view;
  const toggleView = (id, name, label) => h("button", {
    class: "pillbtn" + (view === id ? " on" : ""), "aria-pressed": view === id,
    onclick: () => setView(view === id ? "cover" : id),
  }, icon(name), label);

  let stage;
  if (view === "cover") {
    stage = h("div", { class: "stage cover-view" }, art(song, 544, "cover"));
  } else {
    stage = h("div", { class: "stage " + view + "-view" },
      view === "lyrics" ? art(song, 544, "art stage-bg") : null,
      h("div", { id: "panel", "data-lenis-prevent": true }));
  }

  $("#now").replaceChildren(
    h("div", { class: "now-bg" }, art(song, 544)),
    h("header", {}, iconBtn("down", "Tutup", closeNow),
      h("span", {}, { cover: "Sedang diputar", lyrics: "Lirik", queue: "Antrean" }[view]),
      isLocal(song) ? h("span", { class: "ib" }) : iconBtn("plus", "Tambah ke playlist", () => addToPlaylist(song))),
    h("div", { class: "now-body" },
      h("div", { class: "stage-wrap" }, stage),
      h("div", { class: "now-controls" },
        h("div", { class: "source " + (isLocal(song) ? "ok" : "warn") }, isLocal(song) ? "● Latar belakang aktif" : "YouTube Music · berhenti saat web ditinggal"),
        h("div", { class: "title" }, h("span", {}, h("h2", {}, song.name), h("p", {}, artistNames(song))), likeButton(song)),
        seekBar(), controls(),
        h("div", { class: "views" }, toggleView("lyrics", "lyrics", "Lirik"), toggleView("queue", "queue", "Antrean")))));
  renderQueue();
  renderState();
  placeVideo();
}

function setView(view) {
  player.view = view;
  renderNow();
  if (view === "lyrics") player.loadLyrics();
}

function renderQueue() {
  const panel = $("#panel");
  if (!panel || $("#now").hidden) return;
  if (player.view === "queue") {
    panel.replaceChildren(...player.queue.map((s, i) => h("button", {
      class: "q" + (i === player.index ? " on" : ""),
      onclick: () => { player.index = i; player.start(); },
    }, art(s, 60), h("span", {}, h("b", {}, s.name), h("small", {}, artistNames(s))),
      i === player.index ? eq() : h("small", {}, clock(s.duration)))));
    return;
  }
  const l = player.lyrics;
  let nodes;
  if (!l || l.loading) nodes = [h("p", { class: "empty" }, "Memuat lirik…")];
  else if (l.timed) nodes = l.timed.map(line => h("button", { class: "line", "data-start": line.startTime,
    onclick: () => player.seek(line.startTime / 1000) }, line.text || "♪"));
  else if (l.plain) nodes = l.plain.map(text => h("p", { class: "line plain" }, text));
  else nodes = [h("p", { class: "empty" }, l.error ? "Lirik gagal dimuat." : "Lirik tidak tersedia.")];
  activeLine = null;
  panel.replaceChildren(...nodes);
}

const eq = () => h("span", { class: "eq", "aria-hidden": true }, h("i"), h("i"), h("i"));

/* Video hanya tampil bila diaktifkan, di tempat cover; iframe tidak pernah dipindah di DOM */
function placeVideo() {
  const box = $("#video");
  const stage = $("#now .cover-view");
  if (settings.video && !isLocal(player.song) && document.body.classList.contains("now-open") && stage) {
    const r = stage.getBoundingClientRect();
    box.classList.add("show");
    box.removeAttribute("aria-hidden");
    Object.assign(box.style, { left: r.left + "px", top: r.top + "px", width: r.width + "px", height: r.height + "px" });
  } else {
    box.classList.remove("show");
    box.setAttribute("aria-hidden", "true");
    box.removeAttribute("style");
  }
}
addEventListener("resize", placeVideo);

/* Saat halaman kembali terlihat, coba lanjutkan pemutaran YouTube jika sebelumnya sedang main.
   Media Session sudah di-set agar notifikasi sistem tetap muncul. */
document.addEventListener("visibilitychange", () => {
  if (document.hidden) return;
  if (!player.song || isLocal(player.song)) return;
  // Jika state masih "playing" tapi YT sudah dijeda oleh browser, coba resume
  const ytState = player.yt?.getPlayerState?.();
  if (player.playing && (ytState === 2 || ytState === -1 || ytState === 5)) {
    try { player.yt.playVideo(); } catch {}
  }
  // Update Media Session state
  try {
    if (navigator.mediaSession) {
      navigator.mediaSession.playbackState = player.playing ? "playing" : "paused";
    }
  } catch {}
});

/* Saat halaman dibekukan/ditinggalkan, pastikan metadata Media Session tetap ada */
document.addEventListener("freeze", () => {
  if (player.song) mediaSession(player.song);
});
document.addEventListener("resume", () => {
  if (player.song && player.playing && !isLocal(player.song)) {
    try { player.yt?.playVideo?.(); } catch {}
  }
});
let activeLine = null;
setInterval(() => {
  if (!player.song) return;
  const t = player.time(), d = player.duration();
  const pct = d ? t / d : 0;
  document.querySelectorAll(".seek-input").forEach(el => {
    if (!el.dataset.drag) el.value = pct * 1000;
    el.style.setProperty("--p", el.value / 10 + "%");
  });
  document.querySelectorAll(".t-now").forEach(el => el.textContent = clock(t));
  document.querySelectorAll(".t-end").forEach(el => el.textContent = clock(d || null));
  $("#player .thin")?.style.setProperty("--p", pct * 100 + "%");

  const lines = [...document.querySelectorAll("#panel .line[data-start]")];
  const current = lines.filter(l => +l.dataset.start <= t * 1000).at(-1);
  if (current && current !== activeLine) {
    activeLine?.classList.remove("on");
    current.classList.add("on");
    activeLine = current;
    const panel = $("#panel");
    panel.scrollTo({ top: current.offsetTop - panel.clientHeight / 3, behavior: "smooth" });
  }
}, 300);

function markCurrent() {
  document.querySelectorAll(".track").forEach(el => el.classList.toggle("current", el.dataset.id === player.song?.videoId));
}
// Disiapkan sejak awal agar ketukan pertama langsung bisa memutar
player.load().catch(() => {});
