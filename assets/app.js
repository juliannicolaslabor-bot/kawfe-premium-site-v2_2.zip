const $ = (q) => document.querySelector(q);
const $$ = (q) => Array.from(document.querySelectorAll(q));

function buildWaLink(numberE164, text){
  const digits = (numberE164 || "").replace(/[^\d]/g,'');
  return `https://wa.me/${digits}?text=${encodeURIComponent(text || "")}`;
}

function formatEuro(v){
  if (v === null || v === undefined) return "Sur devis";
  try { return new Intl.NumberFormat('fr-FR',{style:'currency',currency:'EUR'}).format(v); }
  catch { return `${v}€`; }
}

function stars(n){
  const full = "★★★★★".slice(0, Math.max(0, Math.min(5, n||0)));
  return full.padEnd(5, "☆");
}

function initCarousel(images){
  const track = $("#carouselTrack");
  const dots = $("#carouselDots");
  track.innerHTML = "";
  dots.innerHTML = "";

  images.forEach((im, idx) => {
    const s = document.createElement("div");
    s.className = "slide";
    s.innerHTML = `<img src="${im.src}" alt="${im.alt || `Photo ${idx+1}`}" loading="${idx===0?'eager':'lazy'}">`;
    track.appendChild(s);

    const d = document.createElement("div");
    d.className = "dot" + (idx===0 ? " active" : "");
    d.addEventListener("click", () => go(idx));
    dots.appendChild(d);
  });

  let current = 0;
  let timer = null;
  const total = images.length;

  function setActive(i){
    current = (i + total) % total;
    track.style.transform = `translateX(${-current*100}%)`;
    $$("#carouselDots .dot").forEach((el, k) => el.classList.toggle("active", k===current));
  }

  function go(i){ setActive(i); restart(); }
  function next(){ setActive(current+1); restart(); }
  function prev(){ setActive(current-1); restart(); }

  $("#nextBtn").addEventListener("click", next);
  $("#prevBtn").addEventListener("click", prev);

  let startX = null;
  const frame = $("#carouselFrame");
  frame.addEventListener("touchstart", (e)=>{ startX = e.touches[0].clientX; }, {passive:true});
  frame.addEventListener("touchend", (e)=>{
    if(startX===null) return;
    const endX = (e.changedTouches[0]||{}).clientX;
    const dx = endX - startX;
    if (Math.abs(dx) > 40) (dx < 0 ? next() : prev());
    startX = null;
  }, {passive:true});

  function restart(){
    if(timer) clearInterval(timer);
    timer = setInterval(()=> setActive(current+1), 4500);
  }
  restart();
}

function computeExtraFee(distanceKm, freeRadius, stepKm, feeEur){
  if (!distanceKm || isNaN(distanceKm)) return 0;
  if (distanceKm <= freeRadius) return 0;
  const extra = distanceKm - freeRadius;
  const steps = Math.ceil(extra / stepKm);
  return steps * feeEur;
}

function getConfig(){
  return window.SITE_CONFIG || null;
}

function setServiceInForm(serviceId){
  const sel = $("#serviceSelect");
  if(!sel) return;
  if(serviceId){
    sel.value = serviceId;
  }
  document.getElementById("reservation").scrollIntoView({behavior:"smooth", block:"start"});
}

async function init(){
  const cfg = getConfig() || await fetch("./config.json", {cache:"no-store"}).then(r=>r.json());

  // Brand
  $$("[data-brand]").forEach(el => el.textContent = cfg.brand_name);
  $$("[data-tagline]").forEach(el => el.textContent = cfg.tagline);

  // Badges
  $("#heroBadges").innerHTML = `
    <div class="badge">Déplacement gratuit ${cfg.service_area.free_radius_km} km</div>
    <div class="badge">+${cfg.service_area.extra_fee_eur}€ / ${cfg.service_area.extra_step_km} km au-delà</div>
    <div class="badge">Réservation WhatsApp</div>
  `;

  // WhatsApp general
  const waGeneral = buildWaLink(cfg.whatsapp_number_e164, `Bonjour, je souhaite réserver une prestation Kawfe Premium à domicile.`);
  $$("[data-wa]").forEach(a => a.href = waGeneral);

  // Carousel
  $("#carouselTitle").textContent = cfg.carousel.title || "Réalisations";
  initCarousel(cfg.carousel.images || []);

  // Services
  const grid = $("#servicesGrid");
  grid.innerHTML = "";
  (cfg.services || []).forEach(svc => {
    const isQuote = !!svc.is_quote || svc.price_eur === null || svc.price_eur === undefined;
    const grad = (svc.gradient || ["#7C5CFF","#3A1CFF"]);
    const topStyle = `background: linear-gradient(135deg, ${grad[0]}, ${grad[1]}); border-color: rgba(255,255,255,.12);`;

    const card = document.createElement("div");
    card.className = "card service";
    card.innerHTML = `
      <div class="service-top" style="${topStyle}">
        <div class="name">${svc.name}</div>
        <div class="meta">Durée ~ ${svc.duration_min} min</div>
      </div>
      <div class="service-desc">${svc.desc || ""}</div>
      <div class="price">${formatEuro(svc.price_eur)}</div>
      <div class="row">
        <button class="btn primary" type="button" data-reserve="${svc.id}">Réserver & payer</button>
        <a class="btn ghost" href="#reservation">Calendrier</a>
      </div>
      <div class="note">Déplacement gratuit ≤ ${cfg.service_area.free_radius_km} km, puis +${cfg.service_area.extra_fee_eur}€ / ${cfg.service_area.extra_step_km} km.</div>
      <div class="small" style="margin-top:10px;">
        ${isQuote ? "Paiement après devis (WhatsApp)." : "Paiement Stripe à ajouter (le bouton te guide déjà via WhatsApp + calendrier)."}
      </div>
    `;
    grid.appendChild(card);
  });

  // Attach reserve buttons
  $$("#servicesGrid [data-reserve]").forEach(btn => {
    btn.addEventListener("click", () => setServiceInForm(btn.getAttribute("data-reserve")));
  });

  // Reviews
  const rg = $("#reviewsGrid");
  rg.innerHTML = "";
  (cfg.reviews || []).forEach(r => {
    const c = document.createElement("div");
    c.className = "card review";
    c.innerHTML = `
      <div class="stars">${stars(r.rating)}</div>
      <div style="font-weight:900; margin-bottom:6px;">${r.name}</div>
      <div class="small" style="font-size:13px; color: rgba(245,245,247,.78)">${r.text}</div>
    `;
    rg.appendChild(c);
  });

  // Reservation form options
  const select = $("#serviceSelect");
  select.innerHTML = (cfg.services || []).map(s => `<option value="${s.id}">${s.name}</option>`).join("");

  // Default date today
  const d = new Date();
  const yyyy = d.getFullYear();
  const mm = String(d.getMonth()+1).padStart(2,'0');
  const dd = String(d.getDate()).padStart(2,'0');
  $("#dateInput").value = `${yyyy}-${mm}-${dd}`;

  // Fee preview
  function updateFee(){
    const dist = parseFloat($("#distanceInput").value || "");
    const fee = computeExtraFee(dist, cfg.service_area.free_radius_km, cfg.service_area.extra_step_km, cfg.service_area.extra_fee_eur);
    $("#feePreview").textContent = (fee > 0) ? `Frais déplacement estimés : +${fee}€` : `Frais déplacement : inclus (≤ ${cfg.service_area.free_radius_km} km)`;
  }
  $("#distanceInput").addEventListener("input", updateFee);
  updateFee();

  // Submit -> WhatsApp
  $("#reserveBtn").addEventListener("click", () => {
    const svcId = $("#serviceSelect").value;
    const svc = (cfg.services || []).find(s=>s.id===svcId) || {name:"Prestation"};
    const address = $("#addressInput").value.trim() || "[ADRESSE]";
    const date = $("#dateInput").value || "[DATE]";
    const time = $("#timeInput").value || "[HEURE]";
    const dist = $("#distanceInput").value || "?";
    const extra = computeExtraFee(parseFloat(dist), cfg.service_area.free_radius_km, cfg.service_area.extra_step_km, cfg.service_area.extra_fee_eur);

    const msg = cfg.whatsapp_prefill_template
      .replace("{service}", svc.name)
      .replace("{address}", address)
      .replace("{date}", date)
      .replace("{time}", time)
      .replace("{distance}", dist) + (extra>0 ? `\nFrais déplacement estimés : +${extra}€` : "");

    window.open(buildWaLink(cfg.whatsapp_number_e164, msg), "_blank", "noopener");
  });

  // Year
  $("#year").textContent = new Date().getFullYear();

  // Init Leaflet map with circles
  if (window.L && $("#leafletMap")){
    const center = cfg.service_area.center;
    const m = L.map("leafletMap", {scrollWheelZoom:false}).setView([center.lat, center.lng], 11);

    L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
      maxZoom: 18,
      attribution: '&copy; OpenStreetMap'
    }).addTo(m);

    const radii = cfg.service_area.radii_km || [10,15,20,25];
    const colors = ["#7C5CFF","#9B5CFF","#5C7CFF","#3A1CFF"];
    radii.forEach((r, idx) => {
      L.circle([center.lat, center.lng], {
        radius: r*1000,
        color: colors[idx % colors.length],
        weight: 2,
        fillColor: colors[idx % colors.length],
        fillOpacity: 0.08
      }).addTo(m).bindTooltip(`${r} km`, {sticky:true});
    });

    L.marker([center.lat, center.lng]).addTo(m).bindPopup(`${cfg.service_area.city}`).openPopup();
  }
}

document.addEventListener("DOMContentLoaded", init);