// ARIA · Programa de capacitación — navegación de las presentaciones.
// ← → / espacio: avanzar · Inicio / Fin · N: notas del orador · F: pantalla completa · clic en captura: ampliar.
(function () {
  const slides = Array.from(document.querySelectorAll(".slide"));
  const title = document.body.dataset.title || document.title;
  let current = 0;

  // chrome
  const prog = document.createElement("div");
  prog.className = "prog";
  const top = document.createElement("header");
  top.className = "top";
  top.innerHTML = `<a class="brand" href="index.html"><i></i>ARIA <span>· CAPACITACIÓN</span></a><nav class="sections"></nav>`;
  const foot = document.createElement("footer");
  foot.className = "foot";
  foot.innerHTML = `<span>${title}</span><div class="ctl"><span class="hint">N notas · F pantalla completa</span>
    <button data-go="-1" aria-label="Anterior">‹</button><span class="count"></span><button data-go="1" aria-label="Siguiente">›</button></div>`;
  const notes = document.createElement("div");
  notes.className = "notes-panel";
  const lightbox = document.createElement("div");
  lightbox.className = "lightbox";
  lightbox.innerHTML = "<img alt=''>";
  document.body.append(prog, top, foot, notes, lightbox);

  // sections nav
  const nav = top.querySelector("nav");
  const sections = [];
  slides.forEach((s, i) => {
    if (s.dataset.section) sections.push({ name: s.dataset.section, start: i });
  });
  sections.forEach((sec) => {
    const b = document.createElement("button");
    b.textContent = sec.name;
    b.onclick = () => go(sec.start);
    nav.appendChild(b);
    sec.btn = b;
  });

  // browser frames: <figure class="browser" data-src="..." data-url="...">
  document.querySelectorAll("figure.browser").forEach((f) => {
    const src = f.dataset.src;
    f.innerHTML = `<div class="bar"><i></i><i></i><i></i><span>localhost${f.dataset.url || ""}</span></div><img src="${src}" alt="${f.dataset.alt || "Captura de ARIA"}" loading="lazy">`;
    f.addEventListener("click", () => {
      lightbox.querySelector("img").src = src;
      lightbox.classList.add("on");
    });
  });
  lightbox.addEventListener("click", () => lightbox.classList.remove("on"));

  function go(i) {
    current = Math.max(0, Math.min(slides.length - 1, i));
    slides.forEach((s, k) => s.classList.toggle("active", k === current));
    prog.style.width = `${((current + 1) / slides.length) * 100}%`;
    foot.querySelector(".count").textContent = `${current + 1} / ${slides.length}`;
    const dark = slides[current].classList.contains("cover") || slides[current].classList.contains("statement");
    top.style.visibility = slides[current].classList.contains("cover") ? "hidden" : "visible";
    document.body.classList.toggle("dark", dark);
    let active = null;
    sections.forEach((sec) => { if (sec.start <= current) active = sec; });
    sections.forEach((sec) => sec.btn.classList.toggle("on", sec === active));
    const aside = slides[current].querySelector("aside.notes");
    notes.innerHTML = `<h4>Notas del orador · ${current + 1}</h4>${aside ? aside.innerHTML : "<p>Sin notas.</p>"}`;
    if (location.hash !== `#${current + 1}`) history.replaceState(null, "", `#${current + 1}`);
  }

  foot.querySelectorAll("button[data-go]").forEach((b) => (b.onclick = () => go(current + Number(b.dataset.go))));
  document.addEventListener("keydown", (e) => {
    if (lightbox.classList.contains("on")) { if (e.key === "Escape") lightbox.classList.remove("on"); return; }
    if (["ArrowRight", "PageDown", " "].includes(e.key)) { e.preventDefault(); go(current + 1); }
    else if (["ArrowLeft", "PageUp"].includes(e.key)) { e.preventDefault(); go(current - 1); }
    else if (e.key === "Home") go(0);
    else if (e.key === "End") go(slides.length - 1);
    else if (e.key.toLowerCase() === "n") notes.classList.toggle("on");
    else if (e.key.toLowerCase() === "f") {
      if (document.fullscreenElement) document.exitFullscreen(); else document.documentElement.requestFullscreen?.();
    }
  });

  const start = parseInt(location.hash.slice(1), 10);
  go(Number.isFinite(start) ? start - 1 : 0);
})();
