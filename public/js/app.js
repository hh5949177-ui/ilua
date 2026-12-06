const view = $("#view");
const scroller = $("#scroller");
const TABS = [["home", "Home"], ["search", "Search"], ["library", "Library"], ["settings", "Setting"]];
let activeTab = "home";
let renderToken = 0;

/* ================= Dock & pill ================= */
const dock = $("#dock");
const pill = h("div", { class: "pill", "aria-hidden": true }, h("i"));
dock.append(pill, ...TABS.map(([id, label]) =>
  h("a", { href: "#/" + id, "data-tab": id }, icon(id), h("span", {}, label))));

function movePill(instant = false) {
  const link = $(`a[data-tab="${activeTab}"]`, dock);
  dock.querySelectorAll("a").forEach(a => a === link ? a.setAttribute("aria-current", "page") : a.removeAttribute("aria-current"));
  const x = link.offsetLeft;
  pill.style.width = link.offsetWidth + "px";
  const M = window.Motion;
  if (!instant && canAnimate() && M?.animate) {
    M.animate(pill, { x }, { type: "spring", stiffness: 420, damping: 32 });
    M.animate(pill.firstChild, { scaleX: [1, 1.28, 1], scaleY: [1, .82, 1] }, { duration: .45 });
    M.animate($(".ico", link), { scale: [.7, 1.18, 1] }, { duration: .45 });
  } else if (M?.animate) {
    M.animate(pill, { x }, { duration: 0 }); // lewat Motion agar posisinya tetap sinkron
  } else {
    pill.style.transform = `translateX(${x}px)`;
  }
}
addEventListener("resize", () => movePill(true));

/* Geser pill dengan jari/mouse untuk pindah halaman */
let drag = null;
dock.addEventListener("pointerdown", e => { drag = { x: e.clientX, moved: false }; });
addEventListener("pointermove", e => {
  if (!drag) return;
  if (Math.abs(e.clientX - drag.x) > 8) drag.moved = true;
  if (!drag.moved) return;
  const r = dock.getBoundingClientRect();
  const max = dock.clientWidth - pill.offsetWidth - 6;
  const x = Math.min(Math.max(6, e.clientX - r.left - pill.offsetWidth / 2), max);
  window.Motion?.animate ? window.Motion.animate(pill, { x }, { duration: 0 }) : (pill.style.transform = `translateX(${x}px)`);
  pill.classList.add("dragging");
});
function endDrag(e) {
  if (!drag) return;
  if (drag.moved) {
    pill.classList.remove("dragging");
    const links = [...dock.querySelectorAll("a")];
    const nearest = links.reduce((best, a) => {
      const r = a.getBoundingClientRect();
      const dist = Math.abs(e.clientX - (r.left + r.width / 2));
      return dist < best.dist ? { a, dist } : best;
    }, { dist: Infinity }).a;
    if (nearest.dataset.tab === activeTab) movePill();
    else location.hash = "#/" + nearest.dataset.tab;
  }
  setTimeout(() => { drag = null; });
}
addEventListener("pointerup", endDrag);
addEventListener("pointercancel", () => { drag = null; pill.classList.remove("dragging"); movePill(); });
dock.addEventListener("click", e => { if (drag?.moved) e.preventDefault(); }, true);
dock.addEventListener("dragstart", e => e.preventDefault());

/* ================= Animasi & scroll ================= */
let lenis = null, raf = 0;
function setupScroll() {
  cancelAnimationFrame(raf);
  lenis?.destroy();
  lenis = null;
  if (!settings.smooth || !canAnimate() || !window.Lenis) return;
  lenis = new Lenis({ wrapper: scroller, content: view, lerp: .1 });
  const loop = t => { lenis.raf(t); raf = requestAnimationFrame(loop); };
  raf = requestAnimationFrame(loop);
}
function animateIn(root = view) {
  document.documentElement.classList.toggle("no-anim", !canAnimate());
  if (!canAnimate() || !window.gsap) return;
  const items = [...root.querySelectorAll(".reveal")].slice(0, 28);
  gsap.from(items, { y: 26, opacity: 0, duration: .6, stagger: .035, ease: "power3.out", clearProps: "transform,opacity" });
}
scroller.addEventListener("scroll", () => {
  const y = scroller.scrollTop;
  scroller.classList.toggle("scrolled", y > 20);
  const cover = $(".hero .cover", view);
  if (cover && canAnimate()) cover.style.transform = `translateY(${y * .18}px) scale(${Math.max(.82, 1 - y / 1400)})`;
}, { passive: true });

/* ================= Komponen ================= */
const loading = () => h("div", { class: "grid" }, Array.from({ length: 8 }, () => h("div", { class: "skeleton" })));
const empty = text => h("p", { class: "empty reveal" }, text);
const failed = error => h("div", { class: "empty" }, h("p", {}, error.message),
  h("button", { class: "btn", onclick: () => render() }, "Coba lagi"));
const heading = text => h("h2", { class: "reveal" }, text);

function playOne(song) { player.play([song]); }

function hrefFor(item) {
  if (item.type === "ALBUM") return "#/album/" + item.albumId;
  if (item.type === "ARTIST") return "#/artist/" + item.artistId;
  return "#/playlist/" + item.playlistId;
}
function card(item) {
  const isTrack = !!item.videoId;
  const kind = { ALBUM: "Album", ARTIST: "Artis", PLAYLIST: "Playlist", SONG: "Lagu", VIDEO: "Video" }[item.type];
  const sub = item.type === "ARTIST" ? kind : [kind, artistNames(item)].filter(Boolean).join(" · ");
  const body = [
    h("div", { class: "cover-wrap" }, art(item, 300), isTrack ? h("span", { class: "fab" }, icon("play")) : null),
    h("b", {}, item.name), h("small", {}, sub),
  ];
  const cls = `card reveal ${item.type === "ARTIST" ? "round" : ""}`;
  return isTrack
    ? h("button", { class: cls, onclick: () => playOne(item) }, body)
    : h("a", { class: cls, href: hrefFor(item) }, body);
}
function featured(item) {
  const body = [
    art(item, 544, "art feat-bg"), art(item, 300, "art feat-art"),
    h("span", { class: "feat-text" }, h("small", {}, "Pilihan untukmu"), h("b", {}, item.name), h("small", {}, artistNames(item))),
    h("span", { class: "feat-play" }, icon("play")),
  ];
  return item.videoId
    ? h("button", { class: "featured reveal", onclick: () => playOne(item) }, body)
    : h("a", { class: "featured reveal", href: hrefFor(item) }, body);
}
function shelf(title, items) {
  if (!items?.length) return null;
  return h("section", {}, heading(title), h("div", { class: "shelf", "data-lenis-prevent-touch": true }, items.map(card)));
}
function trackList(songs, { onRemove } = {}) {
  return h("div", { class: "tracks" }, songs.map((song, i) => h("div", {
    class: "track reveal" + (player.song?.videoId === song.videoId ? " current" : ""), "data-id": song.videoId,
  },
    h("button", { class: "main", onclick: () => player.play(songs, i) },
      h("span", { class: "num" }, String(i + 1)), art(song, 60),
      h("span", { class: "txt" }, h("b", {}, song.name),
        h("small", {}, song.explicit ? h("em", {}, "E") : null, artistNames(song))),
      eq()),
    h("small", { class: "dur" }, clock(song.duration)),
    isLocal(song) ? null : iconBtn("heart", "Suka", e => { toggleLike(song); e.currentTarget.classList.toggle("on"); }, "like " + (isLiked(song.videoId) ? "on" : "")),
    isLocal(song) ? null : iconBtn("plus", "Tambah ke playlist", () => addToPlaylist(song)),
    onRemove ? iconBtn("trash", "Hapus", () => onRemove(i)) : null,
  )));
}
function hero({ kind, title, sub, item, round, actions }) {
  return h("header", { class: "hero" + (round ? " round" : "") },
    art(item, 544, "cover"),
    h("div", {}, h("small", { class: "reveal" }, kind), h("h1", { class: "reveal" }, title),
      h("p", { class: "reveal" }, sub), h("div", { class: "actions reveal" }, actions)));
}
function playActions(songs) {
  return [
    h("button", { class: "btn", disabled: !songs.length, onclick: () => { player.shuffle = false; player.play(songs); } }, icon("play"), "Putar"),
    h("button", { class: "btn tonal", disabled: !songs.length, onclick: () => { player.shuffle = true; player.play(shuffled(songs)); } }, icon("shuffle"), "Acak"),
  ];
}
const backButton = () => iconBtn("back", "Kembali", () => history.length > 1 ? history.back() : (location.hash = "#/home"), "back");

function saveButton(item) {
  const href = hrefFor(item);
  const has = () => library.saved.some(s => s.href === href);
  const btn = h("button", { class: "btn tonal", onclick: () => {
    if (has()) library.saved = library.saved.filter(s => s.href !== href);
    else library.saved.unshift({ href, type: item.type, name: item.name, thumbnails: (item.thumbnails || []).slice(-3) });
    saveLibrary();
    btn.textContent = has() ? "Tersimpan ✓" : "Simpan";
  } }, has() ? "Tersimpan ✓" : "Simpan");
  return btn;
}

/* ================= Halaman ================= */
const pages = {
  async home(root, alive) {
    const hour = new Date().getHours();
    const greet = hour < 11 ? "Selamat pagi" : hour < 15 ? "Selamat siang" : hour < 18 ? "Selamat sore" : "Selamat malam";
    root.append(h("a", { class: "banner reveal", href: "#/local" }, icon("library"),
      h("span", {}, h("b", {}, "Putar di latar belakang"), h("small", {}, "Tambahkan lagu dari HP, lengkap dengan notifikasi kontrol"))),
    h("div", { class: "topbar reveal" },
      h("div", {}, h("small", {}, greet), h("h1", { class: "page-title" }, "Mau dengar apa?")),
      h("a", { class: "ib round-btn", href: "#/search", "aria-label": "Cari" }, icon("search"))));
    const quick = [
      h("a", { class: "tile reveal", href: "#/liked" }, h("div", { class: "art liked" }, icon("heart")), h("b", {}, "Lagu Disukai")),
      h("a", { class: "tile reveal", href: "#/history" }, h("div", { class: "art liked" }, icon("repeat")), h("b", {}, "Baru Diputar")),
      ...library.history.slice(0, 4).map(s => h("button", { class: "tile reveal", onclick: () => playOne(s) }, art(s, 120), h("b", {}, s.name))),
    ];
    const feed = h("div", {}, loading());
    root.append(h("div", { class: "quick" }, quick), feed);
    animateIn();
    try {
      let sections = await getJSON("/api/home");
      if (!sections.length) {
        const songs = await getJSON("/api/search?type=songs&q=" + encodeURIComponent("lagu hits indonesia"));
        sections = [{ title: "Sedang populer", contents: songs }];
      }
      if (!alive()) return;
      const pick = sections[0]?.contents[0];
      feed.replaceChildren(...[pick ? featured(pick) : null, ...sections.map(s => shelf(s.title, s.contents))].filter(Boolean));
      animateIn(feed);
    } catch (error) {
      if (alive()) feed.replaceChildren(failed(error));
    }
  },

  async search(root, alive, arg) {
    let query = arg || "", type = store.get("searchType", "all"), abort, timer, seq = 0;
    const results = h("div");
    const suggest = h("div", { class: "suggest" });
    const input = h("input", { class: "field search", type: "search", placeholder: "Lagu, artis, album, atau playlist",
      value: query, autocomplete: "off", "aria-label": "Cari", enterkeyhint: "search" });
    const chips = h("div", { class: "chips reveal" }, [["all", "Semua"], ["songs", "Lagu"], ["videos", "Video"], ["albums", "Album"], ["artists", "Artis"], ["playlists", "Playlist"]]
      .map(([id, label]) => h("button", { class: "chip" + (type === id ? " on" : ""), onclick: e => {
        type = id;
        store.set("searchType", id);
        chips.querySelectorAll(".chip").forEach(c => c.classList.remove("on"));
        e.currentTarget.classList.add("on");
        run(input.value);
      } }, label)));

    function browse() {
      const genres = ["Pop Indonesia", "Dangdut", "Koplo", "Indie", "K-Pop", "J-Pop", "Hip Hop", "R&B", "Rock", "Lo-fi", "Jazz", "EDM", "Akustik", "Religi", "Galau", "Semangat"];
      const recent = library.searches.length ? h("section", {}, heading("Pencarian terakhir"),
        h("div", { class: "chips wrap" }, library.searches.map(q => h("button", { class: "chip", onclick: () => choose(q) }, q)))) : null;
      results.replaceChildren(...[recent, heading("Jelajahi semua"),
        h("div", { class: "genres" }, genres.map((g, i) => h("button", { class: "genre reveal", style: `--hue:${i * 47 % 360}`, onclick: () => choose(g) }, g)))].filter(Boolean));
    }
    function choose(q) { input.value = q; run(q, true); }

    async function run(value, remember = false) {
      clearTimeout(timer);
      abort?.abort();
      const mine = ++seq;
      query = value.trim();
      suggest.replaceChildren();
      if (!query) { browse(); animateIn(results); return; }
      history.replaceState(null, "", "#/search/" + encodeURIComponent(query));
      if (remember) {
        library.searches = [query, ...library.searches.filter(q => q !== query)].slice(0, 8);
        saveLibrary();
      }
      abort = new AbortController();
      results.replaceChildren(loading());
      try {
        const items = await getJSON(`/api/search?type=${type}&q=${encodeURIComponent(query)}`, abort.signal);
        if (!alive() || mine !== seq) return;
        const tracks = items.filter(i => i.videoId);
        const others = items.filter(i => !i.videoId);
        results.replaceChildren(...[
          !items.length ? empty("Tidak ada hasil.") : null,
          tracks.length ? h("section", {}, heading("Lagu & video"), trackList(tracks)) : null,
          others.length ? h("div", { class: "grid" }, others.map(card)) : null,
        ].filter(Boolean));
        animateIn(results);
      } catch (error) {
        if (error.name !== "AbortError" && alive() && mine === seq) results.replaceChildren(failed(error));
      }
    }

    input.addEventListener("input", () => {
      clearTimeout(timer);
      const value = input.value.trim();
      if (!value) return run("");
      timer = setTimeout(async () => {
        run(value);
        const mine = seq;
        try {
          const list = await getJSON("/api/suggest?q=" + encodeURIComponent(value));
          if (alive() && mine === seq && input.value.trim() === value)
            suggest.replaceChildren(...list.slice(0, 6).map(s => h("button", { class: "chip ghost", onclick: () => choose(s) }, s)));
        } catch {}
      }, 450);
    });
    input.addEventListener("keydown", e => { if (e.key === "Enter") { input.blur(); run(input.value, true); } });

    root.append(h("h1", { class: "page-title reveal" }, "Search"),
      h("div", { class: "searchbar reveal" }, icon("search"), input), suggest, chips, results);
    query ? run(query) : browse();
  },

  library(root) {
    const kinds = { ALBUM: "Album", ARTIST: "Artis", PLAYLIST: "Playlist" };
    const row = (type, href, cover, name, sub) => h("a", { class: "lib-item reveal " + type.toLowerCase(), "data-type": type, href },
      cover, h("span", {}, h("b", {}, name), h("small", {}, sub)));
    const special = name => h("div", { class: "art liked" }, icon(name));
    const list = h("div", { class: "lib-list" },
      row("PLAYLIST", "#/local", special("library"), "Lagu dari HP", `Bisa di latar belakang · ${localMusic.songs.length} lagu`),
      row("PLAYLIST", "#/liked", special("heart"), "Lagu Disukai", `Playlist · ${library.liked.length} lagu`),
      row("PLAYLIST", "#/history", special("repeat"), "Baru Diputar", `Playlist · ${library.history.length} lagu`),
      library.playlists.map(pl => row("PLAYLIST", "#/mylist/" + pl.id, art(pl.songs[0], 120), pl.name, `Playlist kamu · ${pl.songs.length} lagu`)),
      library.saved.map(s => row(s.type, s.href, art(s, 120), s.name, kinds[s.type])));
    const none = h("p", { class: "empty", hidden: true }, "Belum ada yang disimpan di sini.");
    const chips = h("div", { class: "chips reveal" }, [["", "Semua"], ...Object.entries(kinds)].map(([type, label]) =>
      h("button", { class: "chip" + (type ? "" : " on"), onclick: e => {
        chips.querySelectorAll(".chip").forEach(c => c.classList.toggle("on", c === e.currentTarget));
        let shown = 0;
        list.querySelectorAll(".lib-item").forEach(el => { el.hidden = !!type && el.dataset.type !== type; shown += !el.hidden; });
        none.hidden = shown > 0;
      } }, label)));
    root.append(h("div", { class: "title-row" }, h("h1", { class: "page-title reveal" }, "Library"),
      h("button", { class: "btn reveal", onclick: () => openModal("Playlist baru",
        playlistForm(pl => { closeModal(); location.hash = "#/mylist/" + pl.id; })) }, icon("plus"), "Playlist")),
      chips, list, none);
  },

  local(root) {
    const songs = localMusic.songs;
    const picker = h("label", { class: "btn tonal" }, icon("plus"), "Tambah lagu",
      h("input", { type: "file", accept: "audio/*", multiple: true, hidden: true, onchange: async e => {
        const files = [...e.target.files];
        toast("Menambahkan lagu…");
        try {
          const added = await localMusic.add(files);
          toast(added ? `${added} lagu ditambahkan` : "Tidak ada lagu baru yang bisa diputar");
          navigator.storage?.persist?.();
        } catch { toast("Gagal menyimpan. Penyimpanan penuh atau diblokir."); }
        if (location.hash === "#/local") render();
      } }));
    localList(root, "Lagu dari HP", songs, async i => {
      await localMusic.remove(songs[i].videoId).catch(() => toast("Gagal menghapus"));
      render();
    }, picker);
    if (!songs.length) root.querySelector(".empty").textContent = "Tekan Tambah lagu, lalu pilih file musik di HP.";
  },
  liked(root) { localList(root, "Lagu Disukai", library.liked, i => { library.liked.splice(i, 1); saveLibrary(); render(); }); },
  history(root) { localList(root, "Baru Diputar", library.history); },
  mylist(root, alive, id) {
    const pl = library.playlists.find(p => p.id === id);
    if (!pl) return root.append(backButton(), empty("Playlist tidak ditemukan."));
    localList(root, pl.name, pl.songs, i => { pl.songs.splice(i, 1); saveLibrary(); render(); },
      h("button", { class: "btn tonal", onclick: () => openModal("Hapus playlist?",
        h("p", {}, `"${pl.name}" akan dihapus.`),
        h("button", { class: "btn", onclick: () => {
          library.playlists = library.playlists.filter(p => p !== pl);
          saveLibrary();
          closeModal();
          location.hash = "#/library";
        } }, "Hapus")) }, icon("trash"), "Hapus"));
  },

  async album(root, alive, id) {
    const a = await getJSON("/api/album/" + id);
    if (!alive()) return;
    const songs = a.songs.map(s => ({ ...s, thumbnails: s.thumbnails.length ? s.thumbnails : a.thumbnails }));
    root.replaceChildren(backButton(),
      hero({ kind: "Album", title: a.name, sub: [artistNames(a), a.year, `${songs.length} lagu`].filter(Boolean).join(" · "), item: a,
        actions: [...playActions(songs), saveButton(a)] }),
      trackList(songs));
  },

  async playlist(root, alive, id) {
    const { info, songs } = await getJSON("/api/playlist/" + id);
    if (!alive()) return;
    const meta = info || { type: "PLAYLIST", playlistId: id, name: "Playlist", thumbnails: songs[0]?.thumbnails || [] };
    root.replaceChildren(backButton(),
      hero({ kind: "Playlist", title: meta.name, sub: [meta.artist?.name, `${songs.length} lagu`].filter(Boolean).join(" · "), item: meta,
        actions: [...playActions(songs), saveButton(meta)] }),
      songs.length ? trackList(songs) : empty("Playlist ini kosong."));
  },

  async artist(root, alive, id) {
    const a = await getJSON("/api/artist/" + id);
    if (!alive()) return;
    root.replaceChildren(...[backButton(),
      hero({ kind: "Artis", title: a.name, sub: `${a.topSongs.length} lagu teratas`, item: a, round: true,
        actions: [...playActions(a.topSongs), saveButton(a)] }),
      a.topSongs.length ? h("section", {}, heading("Populer"), trackList(a.topSongs)) : null,
      shelf("Album", a.topAlbums), shelf("Single & EP", a.topSingles), shelf("Video", a.topVideos),
      shelf("Tampil di", a.featuredOn), shelf("Artis serupa", a.similarArtists)].filter(Boolean));
  },

  settings(root) {
    const toggle = (key, label, desc, after) => h("label", { class: "setting reveal" },
      h("span", {}, h("b", {}, label), h("small", {}, desc)),
      h("input", { type: "checkbox", class: "switch", checked: settings[key], onchange: e => {
        settings[key] = e.target.checked;
        saveSettings();
        after?.();
      } }));
    const swatch = t => h("button", {
      class: "theme reveal" + (settings.theme === t.id ? " on" : ""), "data-id": t.id,
      "aria-pressed": settings.theme === t.id,
      style: `--a:${t.accent};--b:${t.bg};--s:${t.surface};--t:${t.text};--c1:${t.blobs?.[0] || t.surface};--c2:${t.blobs?.[1] || t.bg}`,
      onclick: e => {
        const btn = e.currentTarget;
        const change = () => {
          settings.theme = t.id;
          saveSettings();
          applyTheme(t.id);
          btn.parentElement.querySelectorAll(".theme").forEach(el => {
            el.classList.toggle("on", el === btn);
            el.setAttribute("aria-pressed", el === btn);
          });
          requestAnimationFrame(() => movePill(true));
        };
        canAnimate() && document.startViewTransition ? document.startViewTransition(change) : change();
      },
    }, h("span", { class: "prev" + (t.glass ? " glassy" : "") }, h("i"), h("i"), h("i")), h("b", {}, t.name));

    root.append(h("h1", { class: "page-title reveal" }, "Setting"),
      heading(`Tema (${THEMES.length})`),
      themePicker(swatch),
      heading("Pemutaran & tampilan"),
      toggle("autoplay", "Putar otomatis", "Lanjutkan dengan lagu serupa saat antrean habis"),
      toggle("video", "Tampilkan video", "Video YouTube muncul di tempat cover pada layar pemutar"),
      toggle("anim", "Animasi", "Animasi GSAP dan Motion", () => { setupScroll(); document.documentElement.classList.toggle("no-anim", !canAnimate()); }),
      toggle("smooth", "Smooth scroll", "Guliran halus dengan Lenis", setupScroll),
      heading("Log pemutar"),
      h("p", { class: "hint reveal" }, "Dipakai untuk mencari tahu kenapa musik berhenti. Putar lagu dari HP, tinggalkan web, kembali, lalu buka sini."),
      h("pre", { class: "log reveal" }, store.get("log", []).join("\n") || "Belum ada catatan."),
      h("div", { class: "actions reveal" },
        h("button", { class: "btn tonal", onclick: () => navigator.clipboard?.writeText(store.get("log", []).join("\n")).then(() => toast("Log disalin"), () => toast("Gagal menyalin")) }, "Salin log"),
        h("button", { class: "btn tonal", onclick: () => { store.set("log", []); render(); } }, "Hapus log")),
      heading("Data"),
      h("div", { class: "actions reveal" },
        h("button", { class: "btn tonal", onclick: () => {
          const url = URL.createObjectURL(new Blob([JSON.stringify({ library, settings })], { type: "application/json" }));
          h("a", { href: url, download: "nada-backup.json" }).click();
          setTimeout(() => URL.revokeObjectURL(url), 1000);
        } }, "Ekspor"),
        h("label", { class: "btn tonal" }, "Impor", h("input", { type: "file", accept: "application/json", hidden: true, onchange: async e => {
          try {
            const data = JSON.parse(await e.target.files[0].text());
            const lib = data.library;
            const lists = ["liked", "history", "playlists", "saved", "searches"];
            if (!lib || !lists.every(k => Array.isArray(lib[k]))) throw new Error();
            // Hanya tautan internal yang diterima dari file cadangan
            lib.saved = lib.saved.filter(s => /^#\/(album|artist|playlist)\/[\w-]+$/.test(s.href));
            store.set("library", lib);
            store.set("settings", data.settings || settings);
            location.reload();
          } catch { toast("File cadangan tidak valid"); }
        } })),
        h("button", { class: "btn tonal", onclick: () => openModal("Hapus semua data?",
          h("p", {}, "Lagu disukai, playlist, riwayat, dan pengaturan akan dihapus."),
          h("button", { class: "btn", onclick: () => { store.set("library", null); store.set("settings", null); location.reload(); } }, "Hapus")) }, "Hapus data")),
      h("p", { class: "hint reveal" }, "Data tersimpan hanya di browser ini. Musik dari YouTube Music melalui ytmusic-api (tidak resmi)."));
  },
};

function themePicker(swatch) {
  let group = THEMES.find(t => t.id === settings.theme)?.group || THEME_GROUPS[0].name;
  const grid = h("div", { class: "themes" });
  const hint = h("p", { class: "hint" });
  const chips = h("div", { class: "chips" }, THEME_GROUPS.map(g => h("button", { class: "chip", "data-group": g.name, onclick: () => {
    group = g.name;
    show();
    animateIn(grid);
  } }, `${g.name} · ${g.list.length}`)));
  function show() {
    chips.querySelectorAll(".chip").forEach(c => c.classList.toggle("on", c.dataset.group === group));
    grid.replaceChildren(...THEMES.filter(t => t.group === group).map(swatch));
    hint.textContent = group === "Liquid Glass"
      ? "Tema di grup ini membuat dock dan pill menjadi kaca cair."
      : "Dock dan pill kaca cair tersedia di grup Liquid Glass.";
  }
  show();
  return h("div", { class: "panel-card reveal" }, chips, hint, grid);
}

function localList(root, title, songs, onRemove, extra) {
  root.append(backButton(),
    hero({ kind: "Playlist", title, sub: `${songs.length} lagu`, item: songs[0],
      actions: [...playActions(songs), extra].filter(Boolean) }),
    songs.length ? trackList(songs, { onRemove }) : empty("Belum ada lagu. Cari lagu lalu tekan ♡ atau +."));
}

/* ================= Router ================= */
async function render() {
  const [, name = "home", raw] = location.hash.split("/");
  let arg = "";
  try { arg = raw ? decodeURIComponent(raw) : ""; } catch {}
  const page = Object.hasOwn(pages, name) ? name : "home";
  if (TABS.some(([id]) => id === page)) activeTab = page;
  else if (["liked", "history", "mylist", "local"].includes(page)) activeTab = "library";
  const token = ++renderToken;
  const alive = () => token === renderToken;
  closeModal();
  if (document.body.classList.contains("now-open")) closeNow();

  const root = h("div", { class: "page" });
  view.replaceChildren(root);
  lenis ? lenis.scrollTo(0, { immediate: true }) : (scroller.scrollTop = 0);
  movePill();
  const remote = ["album", "artist", "playlist"].includes(page);
  if (remote) root.append(backButton(), loading());
  try {
    const job = pages[page](root, alive, arg);
    if (!remote) animateIn();
    await job;
    if (alive() && remote) animateIn();
  } catch (error) {
    if (alive()) root.replaceChildren(backButton(), failed(error));
  }
}

function renderSidebar() {
  const row = (href, cover, name, sub) => h("a", { href }, cover, h("span", {}, h("b", {}, name), h("small", {}, sub)));
  $("#sidebar").replaceChildren(
    h("div", { class: "brand" }, h("span", { class: "logo" }, icon("play")), "Nada"),
    h("h4", {}, "Pustaka kamu"),
    h("div", { class: "side-list", "data-lenis-prevent": true },
      row("#/liked", h("div", { class: "art liked" }, icon("heart")), "Lagu Disukai", `${library.liked.length} lagu`),
      library.playlists.map(p => row("#/mylist/" + p.id, art(p.songs[0], 60), p.name, `${p.songs.length} lagu`)),
      library.saved.map(s => row(s.href, art(s, 60), s.name, { ALBUM: "Album", ARTIST: "Artis", PLAYLIST: "Playlist" }[s.type]))));
}

addEventListener("keydown", e => {
  if (e.key === "Escape") { closeModal(); if (document.body.classList.contains("now-open")) closeNow(); }
  if (e.code === "Space" && !e.target.closest("input,button,a,textarea")) { e.preventDefault(); player.toggle(); }
});
document.addEventListener("library", renderSidebar);
addEventListener("hashchange", render);

applyTheme(settings.theme);
renderSidebar();
setupScroll();
localMusic.load().catch(() => {}).finally(render);
requestAnimationFrame(() => movePill(true));
document.fonts?.ready.then(() => movePill(true));
