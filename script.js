(() => {
  const $ = (id) => document.getElementById(id);
  const d = KARTU;
  const tenang = matchMedia("(prefers-reduced-motion: reduce)").matches;
  let adegan = null;
  try {
    adegan = buatAdegan($("adegan"), { tenang, penuh: location.search.includes("penuh") });
  } catch (e) {
    console.warn("3D tidak bisa dijalankan:", e);
  }
  window.adegan = adegan;

  $("penerima").textContent = d.penerima;
  document.title = `Untuk ${d.penerima}`;

  /* Musik: mulai dan diulang dari detik yang dipilih */
  const lagu = $("lagu");
  let mauMusik = Boolean(d.musik);
  if (d.musik) lagu.src = d.musik;
  const keAwal = () => { lagu.currentTime = d.mulaiDetik || 0; };
  const putarLagu = () => { if (mauMusik) lagu.play().catch(() => label(false)); };
  const mainkanDariAwal = () => {
    if (lagu.readyState >= 1) keAwal();
    else lagu.addEventListener("loadedmetadata", keAwal, { once: true });
    putarLagu();
  };
  const label = (nyala) => {
    mauMusik = nyala;
    $("suara").textContent = `♪ Musik: ${nyala ? "nyala" : "mati"}`;
    $("suara").setAttribute("aria-pressed", nyala);
  };
  lagu.addEventListener("ended", () => { keAwal(); putarLagu(); });
  lagu.addEventListener("error", () => { $("suara").hidden = true; });
  $("suara").onclick = () => {
    label(lagu.paused);
    if (mauMusik) putarLagu(); else lagu.pause();
  };

  /* Video YouTube Shorts */
  const idVideo = (() => {
    const m = String(d.youtube || "").match(/(?:shorts\/|youtu\.be\/|[?&]v=|embed\/)([\w-]{11})/);
    return m ? m[1] : null;
  })();
  $("tombolVideo").hidden = !idVideo;
  let laguSebelumVideo = false;
  $("tombolVideo").onclick = () => {
    laguSebelumVideo = !lagu.paused;
    lagu.pause();
    const f = document.createElement("iframe");
    f.src = `https://www.youtube.com/embed/${idVideo}?autoplay=1&playsinline=1&rel=0`;
    f.title = "Video untukmu";
    f.allow = "autoplay; encrypted-media; picture-in-picture; fullscreen";
    f.allowFullscreen = true;
    f.referrerPolicy = "strict-origin-when-cross-origin";
    $("bingkai").replaceChildren(f);
    $("diYoutube").href = `https://www.youtube.com/shorts/${idVideo}`;
    $("layarVideo").hidden = false;
    $("tutup").focus();
  };
  const tutupVideo = () => {
    if ($("layarVideo").hidden) return;
    $("bingkai").replaceChildren();
    $("layarVideo").hidden = true;
    if (laguSebelumVideo) putarLagu();
  };
  $("tutup").onclick = tutupVideo;
  addEventListener("keydown", (e) => { if (e.key === "Escape") tutupVideo(); });

  /* Alur kartu */
  let jadwal = [];
  const nanti = (fn, ms) => jadwal.push(setTimeout(fn, ms));
  const batal = () => { jadwal.forEach(clearTimeout); jadwal = []; };
  const bagian = ["salam", "pesan", "penutup", "pengirim"];

  const tulis = (n, jumlah) => {
    const huruf = [...d[n]];
    const sisa = document.createElement("span");
    sisa.style.visibility = "hidden";
    sisa.textContent = huruf.slice(jumlah).join("");
    $(n).replaceChildren(huruf.slice(0, jumlah).join(""), sisa);
  };

  function tampilSurat(langsung) {
    batal();
    adegan?.fokusKartu(true);
    $("lewati").hidden = true;
    nanti(() => {
      $("surat").hidden = false;
      bagian.forEach((n) => tulis(n, 0));
      if (langsung || tenang) {
        bagian.forEach((n) => tulis(n, Infinity));
        return selesai();
      }
      $("lewati").hidden = false;
      let jeda = 700;
      for (const n of bagian) {
        const huruf = [...d[n]];
        huruf.forEach((_, k) => nanti(() => {
          tulis(n, k + 1);
        }, (jeda += 42)));
        jeda += 350;
      }
      nanti(selesai, jeda);
    }, langsung || tenang || !adegan ? 0 : 1500);
  }
  function selesai() {
    $("lewati").hidden = true;
    $("aksi").hidden = false;
  }
  function mulai() {
    batal();
    $("pembuka").classList.add("pergi");
    $("surat").hidden = $("aksi").hidden = true;
    $("tombolBuket").textContent = "Lihat buket";
    $("suara").hidden = !d.musik;
    $("lewati").hidden = false;
    label(Boolean(d.musik));
    mainkanDariAwal();
    if (!adegan || tenang) {
      adegan?.selesaikan();
      return tampilSurat(true);
    }
    adegan.mulai();
    nanti(() => tampilSurat(false), 6200);
  }

  $("buka").onclick = mulai;
  $("ulang").onclick = mulai;
  $("lewati").onclick = () => { adegan?.selesaikan(); tampilSurat(true); };
  $("tombolBuket").onclick = () => {
    const lihatBuket = !$("surat").hidden;
    $("surat").hidden = lihatBuket;
    adegan?.fokusKartu(!lihatBuket);
    $("tombolBuket").textContent = lihatBuket ? "Baca surat" : "Lihat buket";
  };
})();
