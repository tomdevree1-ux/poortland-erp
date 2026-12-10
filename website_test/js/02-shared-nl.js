(function(){
/* Poortland — Nederlandse website. Gedeelde bouwstenen.
   Nav met productmenu en taalwisselaar, footer, beeldplaceholder, reveal animatie. */

const {
  Button: SButton,
  Tag: STag,
  Eyebrow: SEyebrow
} = window.PoortlandDesignSystem_6dcc8b;

/* ===== Vertaalmotor (i18n). Nederlands is de brontaal en de terugval: een nog
   niet vertaalde tekst toont gewoon het Nederlands, zodat de site nooit half
   leeg staat. Vertalingen staan in window.PL_I18N per taal, met de Nederlandse
   tekst als sleutel. t(nl) geeft de vertaling voor de actieve taal terug. ===== */
window.PL_I18N = window.PL_I18N || {
  FR: {},
  EN: {},
  DE: {}
};
window.PL_TAAL = window.PL_TAAL || 'NL';
try {
  var _opgTaal = localStorage.getItem('pl_taal');
  if (_opgTaal) window.PL_TAAL = _opgTaal;
} catch (e) {}
window.plZetTaal = function (l) {
  window.PL_TAAL = l || 'NL';
  try {
    localStorage.setItem('pl_taal', window.PL_TAAL);
  } catch (e) {}
  if (document.documentElement) document.documentElement.lang = window.PL_TAAL.toLowerCase();
  var _skip = document.querySelector('.pl-skip');
  if (_skip && window.plT) _skip.textContent = window.plT('Naar de inhoud');
};
function t(s) {
  if (s == null || window.PL_TAAL === 'NL') return s;
  var d = window.PL_I18N[window.PL_TAAL];
  return d && d[s] != null ? d[s] : s;
}
window.plT = t;

/* Achtergrond vastzetten zolang een venster open staat. Sinds de pagina zelf
   scrollt moet ook het html element mee: met enkel body blijft de achtergrond
   doorschuiven (nagekeken 10-11-2026). */
window.plVergrendelScroll = function (aan) {
  document.documentElement.style.overflow = aan ? 'hidden' : '';
  document.body.style.overflow = aan ? 'hidden' : '';
};

/* ---- Veldvalidatie in huisstijl: geen browserballonnen ----
   plToonVeldfouten(form): toont foutregels in de huisstijl onder de velden,
   schuift het eerste foute veld in beeld en geeft het een subtiele
   schud-animatie (buzzer). plSchudVeld(naam) doet hetzelfde voor een veld
   met data-veld (gebruikt door de offertewizard met eigen validatie). ---- */
function plSchud(el) {
  if (!el) return;
  try {
    el.scrollIntoView({
      behavior: 'smooth',
      block: 'center'
    });
  } catch (f) {}
  if (el.animate) el.animate([{
    transform: 'translateX(0)'
  }, {
    transform: 'translateX(-7px)'
  }, {
    transform: 'translateX(7px)'
  }, {
    transform: 'translateX(-5px)'
  }, {
    transform: 'translateX(5px)'
  }, {
    transform: 'translateX(-2px)'
  }, {
    transform: 'translateX(0)'
  }], {
    duration: 420,
    easing: 'ease-in-out'
  });
}
window.plSchudVeld = function (naam) {
  plSchud(document.querySelector('[data-veld="' + naam + '"]'));
};
window.plToonVeldfouten = function (form) {
  Array.prototype.forEach.call(form.querySelectorAll('.pl-veldfout'), function (n) {
    n.remove();
  });
  var ongeldig = Array.prototype.filter.call(form.querySelectorAll('input, textarea, select'), function (el) {
    return el.willValidate && !el.checkValidity();
  });
  ongeldig.forEach(function (el) {
    var m = document.createElement('div');
    m.className = 'pl-veldfout';
    m.textContent = el.validity.valueMissing ? 'Vul dit veld in.' : el.type === 'email' ? 'Vul een geldig emailadres in.' : el.type === 'tel' ? t('Vul een geldig telefoonnummer in, bijvoorbeeld +32 15 43 21 11.') : 'Controleer dit veld.';
    m.style.cssText = 'font-family:var(--font-sans);font-size:13px;color:#C27A57;margin-top:6px';
    (el.parentElement || el).appendChild(m);
  });
  if (ongeldig.length) {
    var eerste = ongeldig[0];
    plSchud(eerste.parentElement || eerste);
    try {
      eerste.focus({
        preventScroll: true
      });
    } catch (f) {
      eerste.focus();
    }
    return false;
  }
  return true;
};

/* ---- Reveal: zachte fade en lichte verschuiving bij het in beeld komen ---- */
/* ===== Opzoekingen voor de formulieren (Tom 10 dec 2026, TS-04 L19).
   Postcode: enkel België (vier cijfers) en Nederland (1234 AB): de gemeente vult zich in.
   Btw: controle in VIES met naam en adres van het bedrijf. Beide via de api van het platform;
   een storing blokkeert nooit het formulier. */
function plApiBasis() {
  var e = (window.POORTLAND_ERP || {}).leadEndpoint || '/api/v1/leads/webformulier';
  return e.replace(/\/leads\/webformulier.*$/, '');
}
window.plUsePostcode = function (postcode, gemeente, zetGemeente) {
  const [opties, setOpties] = React.useState([]);
  const auto = React.useRef(null);
  const huidig = React.useRef({ gemeente: gemeente, zet: zetGemeente });
  huidig.current = { gemeente: gemeente, zet: zetGemeente };
  React.useEffect(() => {
    var c = String(postcode || '').trim().toUpperCase();
    if (!/^\d{4}$/.test(c) && !/^\d{4}\s?[A-Z]{2}$/.test(c)) { setOpties([]); return; }
    var weg = false;
    var tm = setTimeout(function () {
      fetch(plApiBasis() + '/opzoeken/postcode?code=' + encodeURIComponent(c.replace(/\s/g, '')))
        .then(function (r) { return r.ok ? r.json() : null; })
        .then(function (r) {
          if (weg || !r || !r.gemeenten || !r.gemeenten.length) { if (!weg) setOpties([]); return; }
          setOpties(r.gemeenten);
          var g = String(huidig.current.gemeente || '').trim();
          if (!g || g === auto.current) { auto.current = r.gemeenten[0]; huidig.current.zet(r.gemeenten[0]); }
        })
        .catch(function () { if (!weg) setOpties([]); });
    }, 300);
    return function () { weg = true; clearTimeout(tm); };
  }, [postcode]);
  return { opties: opties, kies: function (g) { auto.current = g; huidig.current.zet(g); } };
};
window.plUseBtw = function (nummer, onGeldig) {
  const [res, setRes] = React.useState(null);
  const [bezig, setBezig] = React.useState(false);
  const terug = React.useRef(onGeldig);
  terug.current = onGeldig;
  React.useEffect(() => {
    var s = String(nummer || '').toUpperCase().replace(/[^0-9A-Z]/g, '');
    if (s.replace(/^[A-Z]{2}/, '').length < 9) { setRes(null); return; }
    var weg = false;
    var tm = setTimeout(function () {
      setBezig(true);
      fetch(plApiBasis() + '/opzoeken/btw?nummer=' + encodeURIComponent(s))
        .then(function (r) { return r.ok ? r.json() : { status: 'niet_bereikbaar' }; })
        .catch(function () { return { status: 'niet_bereikbaar' }; })
        .then(function (r) {
          if (weg) return;
          setRes(r); setBezig(false);
          if (r && r.status === 'geldig' && terug.current) terug.current(r);
        });
    }, 450);
    return function () { weg = true; clearTimeout(tm); setBezig(false); };
  }, [nummer]);
  return { res: res, bezig: bezig, ongeldig: !!res && (res.status === 'ongeldig' || res.status === 'ongeldig_formaat') };
};
/* Statusregel onder het btw veld en keuzeknoppen onder de postcode, voor licht en donker. */
window.plBtwStatus = function (b, donker) {
  if (!b.bezig && !b.res) return null;
  var r = b.res || {};
  var tekst = b.bezig ? t('Btw nummer controleren…')
    : r.status === 'geldig' ? '✓ ' + t('Gekend in VIES') + (r.naam ? ' · ' + r.naam : '')
    : r.status === 'ongeldig' ? t('Dit btw nummer is niet gekend in VIES. Kijk het nummer na.')
    : r.status === 'ongeldig_formaat' ? t('Dit is geen geldig btw nummer, bijvoorbeeld BE 0123.456.789.')
    : t('Het btw nummer kon nu niet gecontroleerd worden.');
  var kleur = r.status === 'geldig' ? (donker ? '#C9D3A4' : 'var(--olive-600, #5E6B3A)')
    : (r.status === 'ongeldig' || r.status === 'ongeldig_formaat') ? 'var(--accent-rust)' : (donker ? 'var(--text-on-dark-muted)' : 'var(--text-body)');
  return React.createElement('div', { role: b.res && b.res.status !== 'geldig' ? 'alert' : undefined,
    style: { fontFamily: 'var(--font-sans)', fontSize: 13, lineHeight: 1.5, color: kleur, marginTop: donker ? -14 : -8, marginBottom: donker ? 0 : 16 } }, tekst);
};
/* Voorkeurstaal van de klant (Tom 10 dec 2026, TS-04 L23): gaat mee naar het ERP en bepaalt de taal
   van de offerte en de mails. Standaard de taal waarin de bezoeker de site bekijkt. */
/* Telefoonnummer van elk land (TS-04 L25): + of ++ vooraan (of 0032), cijfers met spaties, punten,
   schuine strepen, haakjes of streepjes, 8 tot 17 cijfers. */
window.PL_TELEFOON_PATROON = String.raw`(?=(?:\D*\d){8,17}\D*$)\+{0,2}[\d \(\)\.\/\-]+`;
window.plGeldigTelefoon = function (t) {
  var s = String(t || '').trim();
  var n = (s.match(/\d/g) || []).length;
  return !s || (/^\+{0,2}[\d ()./-]+$/.test(s) && n >= 8 && n <= 17);
};
window.plStandaardTaal = function () {
  return ({ NL: 'nl', FR: 'fr', EN: 'en' })[String(window.PL_TAAL || 'NL').toUpperCase()] || 'nl';
};
window.plTaalKeuze = function (waarde, zet) {
  var opties = [['nl', 'Nederlands'], ['fr', 'Français'], ['en', 'English']];
  return React.createElement('div', { 'data-veld': 'taal', style: { marginBottom: 20 } },
    React.createElement('div', { style: { fontFamily: 'var(--font-label)', fontSize: 10, fontWeight: 600, letterSpacing: '0.2em',
      textTransform: 'uppercase', color: 'var(--accent-label, var(--accent))', marginBottom: 12 } }, t('Voorkeurstaal')),
    React.createElement('div', { role: 'group', 'aria-label': t('Voorkeurstaal'),
      style: { display: 'flex', gap: 6, padding: 4, borderRadius: 'var(--radius-md)', border: '1px solid var(--line-on-light)', background: '#fff' } },
      opties.map(function (o) {
        var aan = waarde === o[0];
        return React.createElement('button', { type: 'button', key: o[0], 'aria-pressed': aan, onClick: function () { zet(o[0]); },
          style: { flex: 1, padding: '10px 12px', borderRadius: 'var(--radius-sm)', border: 0, cursor: 'pointer', fontFamily: 'var(--font-sans)',
            fontSize: 15, fontWeight: 600, background: aan ? 'var(--accent)' : 'transparent', color: aan ? '#fff' : 'var(--text-body)' } }, o[1]);
      })));
};
window.plGemeenteKeuze = function (pc, gekozen, donker) {
  if (!pc.opties || pc.opties.length < 2) return null;
  return React.createElement('div', { style: { display: 'flex', flexWrap: 'wrap', gap: 6, alignItems: 'center', marginTop: donker ? -14 : -8, marginBottom: donker ? 0 : 16 } },
    pc.opties.map(function (o) {
      var aan = String(gekozen || '').toLowerCase() === o.toLowerCase();
      return React.createElement('button', { type: 'button', key: o, onClick: function () { pc.kies(o); },
        style: { fontFamily: 'var(--font-sans)', fontSize: 13, cursor: 'pointer', padding: '4px 12px', borderRadius: 999,
          border: '1px solid ' + (aan ? 'var(--accent)' : (donker ? 'var(--line-on-dark)' : 'var(--line-on-light)')),
          background: aan ? 'var(--accent)' : 'transparent', color: aan ? '#fff' : (donker ? 'var(--stone-200)' : 'var(--text-body)') } }, o);
    }));
};

function Reveal({
  children,
  delay = 0,
  y = 18,
  style,
  className
}) {
  const ref = React.useRef(null);
  const [shown, setShown] = React.useState(!!window.__PRINT__);
  React.useEffect(() => {
    if (window.__PRINT__) {
      setShown(true);
      return;
    }
    const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (reduce) {
      setShown(true);
      return;
    }
    const el = ref.current;
    if (!el) return;
    const io = new IntersectionObserver(entries => {
      entries.forEach(e => {
        if (e.isIntersecting) {
          setShown(true);
          io.disconnect();
        }
      });
    }, {
      threshold: 0.12,
      rootMargin: '0px 0px -8% 0px'
    });
    io.observe(el);
    return () => io.disconnect();
  }, []);
  return /*#__PURE__*/React.createElement("div", {
    ref: ref,
    className: className,
    style: {
      /* Hallmark polish: content is visible by default, no scroll reveal (Floor 7). */
      opacity: 1,
      ...style
    }
  }, children);
}

/* ---- Gestileerde poort als beeldplaceholder. Staat in voor echte fotografie. ---- */
function GateImage({
  tone = 'dusk',
  ratio = '4 / 3',
  label,
  radius = 6,
  slats = 9,
  zoom = false
}) {
  const grounds = {
    dusk: 'linear-gradient(165deg,#26312a 0%,#1a231c 45%,#10160f 100%)',
    stone: 'linear-gradient(165deg,#3a4038 0%,#2a302a 55%,#1c211b 100%)',
    corten: 'linear-gradient(165deg,#5a3422 0%,#3c2418 55%,#1f1611 100%)',
    morning: 'linear-gradient(165deg,#48504a 0%,#333b34 50%,#222a23 100%)'
  };
  const slatPattern = `repeating-linear-gradient(90deg,
      rgba(236,227,210,0.00) 0, rgba(236,227,210,0.00) calc(100%/${slats} - 7px),
      rgba(236,227,210,0.10) calc(100%/${slats} - 7px), rgba(236,227,210,0.10) calc(100%/${slats} - 3px),
      rgba(15,22,15,0.55) calc(100%/${slats} - 3px), rgba(15,22,15,0.55) calc(100%/${slats}))`;
  const inner = /*#__PURE__*/React.createElement("div", {
    style: {
      position: 'relative',
      aspectRatio: ratio,
      borderRadius: radius,
      overflow: 'hidden',
      background: grounds[tone] || grounds.dusk,
      height: '100%',
      transition: 'transform 620ms var(--ease-out)'
    },
    className: zoom ? 'pl-zoom-img' : undefined
  }, /*#__PURE__*/React.createElement("div", {
    style: {
      position: 'absolute',
      inset: '22% 9% 0 9%',
      background: slatPattern,
      opacity: 0.9
    }
  }), /*#__PURE__*/React.createElement("div", {
    style: {
      position: 'absolute',
      left: 0,
      right: 0,
      bottom: '6%',
      height: 1,
      background: 'rgba(236,227,210,0.18)'
    }
  }), /*#__PURE__*/React.createElement("div", {
    style: {
      position: 'absolute',
      inset: 0,
      background: 'radial-gradient(120% 80% at 70% 10%, rgba(194,163,107,0.16), transparent 60%)'
    }
  }), label && /*#__PURE__*/React.createElement("span", {
    style: {
      position: 'absolute',
      left: 14,
      bottom: 12,
      fontFamily: 'var(--font-label)',
      fontSize: 10,
      fontWeight: 600,
      letterSpacing: '0.18em',
      textTransform: 'uppercase',
      color: 'rgba(236,227,210,0.72)'
    }
  }, label));
  if (!zoom) return inner;
  return /*#__PURE__*/React.createElement("div", {
    style: {
      overflow: 'hidden',
      borderRadius: radius,
      height: '100%'
    },
    className: "pl-zoom-wrap"
  }, inner);
}

/* ---- Monogram (richting 02) ---- */
function Monogram({
  size = 32,
  dark = true
}) {
  const ink = dark ? 'var(--stone-200)' : 'var(--text-heading)';
  const inset = dark ? 'var(--line-on-dark)' : 'var(--line-on-light)';
  return /*#__PURE__*/React.createElement("span", {
    style: {
      position: 'relative',
      width: size,
      height: size,
      flex: '0 0 auto',
      display: 'inline-flex',
      alignItems: 'center',
      justifyContent: 'center',
      border: `1.5px solid ${ink}`
    }
  }, /*#__PURE__*/React.createElement("span", {
    style: {
      position: 'absolute',
      inset: Math.max(2, size * 0.09),
      border: `1px solid ${inset}`
    }
  }), /*#__PURE__*/React.createElement("span", {
    style: {
      fontFamily: 'var(--font-logo)',
      fontWeight: 500,
      fontSize: size * 0.62,
      color: ink,
      lineHeight: 1,
      marginTop: size * 0.05
    }
  }, "P"));
}

/* ---- Taalwisselaar ---- */
function TaalWisselaar({
  lang,
  onLang,
  dark = true
}) {
  const [open, setOpen] = React.useState(false);
  const sluitTimer = React.useRef(null);
  const openNu = () => {
    if (sluitTimer.current) clearTimeout(sluitTimer.current);
    setOpen(true);
  };
  const sluitStraks = () => {
    if (sluitTimer.current) clearTimeout(sluitTimer.current);
    sluitTimer.current = setTimeout(() => setOpen(false), 450);
  };
  React.useEffect(() => () => {
    if (sluitTimer.current) clearTimeout(sluitTimer.current);
  }, []);
  React.useEffect(() => {
    if (!open) return;
    const onKey = e => {
      if (e.key === 'Escape') setOpen(false);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open]);
  const talen = ['NL', 'FR', 'DE', 'EN'];
  const faint = dark ? 'var(--text-on-dark-muted)' : 'var(--text-muted)';
  const active = dark ? 'var(--stone-100)' : 'var(--text-heading)';
  return /*#__PURE__*/React.createElement("div", {
    onMouseEnter: openNu,
    onMouseLeave: sluitStraks,
    style: {
      position: 'relative',
      display: 'inline-block'
    }
  }, /*#__PURE__*/React.createElement("button", {
    "aria-haspopup": "listbox",
    "aria-expanded": open,
    onClick: () => setOpen(v => !v),
    style: {
      display: 'inline-flex',
      alignItems: 'center',
      gap: 5,
      background: 'none',
      border: 0,
      cursor: 'pointer',
      padding: '12px 10px',
      fontFamily: 'var(--font-label)',
      fontSize: 11,
      fontWeight: 600,
      letterSpacing: '0.12em',
      color: active
    }
  }, lang, /*#__PURE__*/React.createElement("span", {
    "aria-hidden": "true",
    style: {
      fontSize: 10,
      color: faint,
      transform: open ? 'rotate(180deg)' : 'none',
      transition: 'transform var(--dur) var(--ease-out)',
      display: 'inline-block'
    }
  }, /* Hallmark polish: thin chevron instead of a solid triangle glyph. */ React.createElement("svg", {
    width: 10,
    height: 10,
    viewBox: "0 0 10 10",
    focusable: "false",
    style: { display: 'block' }
  }, React.createElement("path", {
    d: "M2 3.5l3 3 3-3",
    fill: "none",
    stroke: "currentColor",
    strokeWidth: 1.5,
    strokeLinecap: "round",
    strokeLinejoin: "round"
  })))), /*#__PURE__*/React.createElement("div", {
    role: "listbox",
    style: {
      position: 'absolute',
      top: '100%',
      right: 0,
      minWidth: 58,
      background: 'var(--surface-paper)',
      border: '1px solid var(--line-on-light-soft)',
      borderRadius: 'var(--radius-sm)',
      boxShadow: 'var(--shadow-md)',
      padding: 4,
      marginTop: 4,
      opacity: open ? 1 : 0,
      visibility: open ? 'visible' : 'hidden',
      transform: open ? 'translateY(0)' : 'translateY(-4px)',
      transition: 'opacity var(--dur) var(--ease-out), transform var(--dur) var(--ease-out)',
      zIndex: 50
    }
  }, talen.map(t => /*#__PURE__*/React.createElement("button", {
    key: t,
    onClick: () => {
      onLang(t);
      setOpen(false);
    },
    "aria-selected": lang === t,
    style: {
      display: 'block',
      width: '100%',
      textAlign: 'left',
      background: lang === t ? 'var(--surface-paper-2)' : 'none',
      border: 0,
      cursor: 'pointer',
      padding: '7px 12px',
      borderRadius: 'var(--radius-xs)',
      fontFamily: 'var(--font-label)',
      fontSize: 11,
      fontWeight: 600,
      letterSpacing: '0.12em',
      color: lang === t ? 'var(--text-heading)' : 'var(--text-muted)'
    }
  }, t))));
}

/* ---- Hoofdnavigatie (structuur volgens contentspecs) ---- */
function useIsMobile(bp) {
  const [m, setM] = React.useState(typeof window !== 'undefined' && window.innerWidth <= bp);
  React.useEffect(() => {
    const on = () => setM(window.innerWidth <= bp);
    window.addEventListener('resize', on);
    on();
    return () => window.removeEventListener('resize', on);
  }, [bp]);
  return m;
}
var MENU = [{
  label: 'Poorten',
  kinderen: [{
    label: 'Metalen poorten',
    route: 'metalen',
    desc: 'Sterk en strak'
  }, {
    label: 'Combinatie hout en metaal',
    route: 'combinatie',
    desc: 'Stevig en warm'
  }, {
    label: 'Massief houten poorten',
    route: 'houten',
    desc: 'Warm en tijdloos'
  }]
}, {
  label: 'Overkappingen',
  route: 'overkappingen'
}, {
  label: 'Koopjes',
  route: 'koopjes'
}, {
  label: 'Service',
  kinderen: [{
    label: 'Plaatsing',
    route: 'plaatsing',
    desc: 'Funderingen, rails en palen'
  }, {
    label: 'Automatisering',
    route: 'automatisering',
    desc: 'Automatische poorten'
  }, {
    label: 'Onderhoud',
    route: 'onderhoud',
    desc: 'Nazorg en herstellingen'
  }]
}, {
  label: 'Over',
  kinderen: [{
    label: 'Over ons',
    route: 'atelier',
    desc: 'Ons atelier in Mechelen'
  }, {
    label: 'Garantie',
    route: 'garantie',
    desc: 'Onze waarborgen'
  }, {
    label: 'FAQ',
    route: 'faq',
    desc: 'Veelgestelde vragen'
  }, {
    label: 'Jobs',
    route: 'jobs',
    desc: 'Werken bij Poortland'
  }]
}, {
  label: 'Contact',
  route: 'contact'
}];
function MobileNav({
  route,
  onNav,
  _forceOpen
}) {
  const [open, setOpen] = React.useState(!!_forceOpen);
  // Escape sluit het menu (toegankelijkheid, audit 2026-08-11 G3)
  React.useEffect(() => {
    if (!open) return;
    const opToets = e => { if (e.key === 'Escape') setOpen(false); };
    document.addEventListener('keydown', opToets);
    return () => document.removeEventListener('keydown', opToets);
  }, [open]);
  const [exp, setExp] = React.useState('Poorten');
  React.useEffect(() => {
    if (!open) return;
    const onKey = e => {
      if (e.key === 'Escape') setOpen(false);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open]);
  const go = r => {
    onNav(r);
    setOpen(false);
  };
  const bigItem = {
    width: '100%',
    textAlign: 'left',
    display: 'block',
    padding: '22px',
    background: 'none',
    border: 0,
    borderBottom: '1px solid var(--line-on-light-soft)',
    cursor: 'pointer',
    fontFamily: 'var(--font-display)',
    fontSize: 26,
    color: 'var(--text-heading)'
  };
  return /*#__PURE__*/React.createElement("header", {
    style: {
      position: 'sticky',
      top: 0,
      zIndex: 60,
      background: 'rgba(247,243,235,0.985)',
      // Geen backdrop filter hier: dat maakt de kop het referentiekader voor
      // position fixed waardoor het menupaneel (inset 0) afgeknipt werd op de
      // hoogte van de kop en het mobiele menu onzichtbaar bleef.
      borderBottom: '1px solid var(--line-on-dark-soft)'
    }
  }, /*#__PURE__*/React.createElement("div", {
    style: {
      display: 'flex',
      alignItems: 'center',
      justifyContent: 'space-between',
      padding: '14px 20px'
    }
  }, /*#__PURE__*/React.createElement("button", {
    onClick: () => go('home'),
    "aria-label": "Naar de homepagina",
    style: {
      display: 'flex',
      alignItems: 'center',
      gap: 10,
      background: 'none',
      border: 0,
      cursor: 'pointer',
      padding: 0
    }
  }, /*#__PURE__*/React.createElement(Monogram, {
    size: 28,
    dark: true
  }), /*#__PURE__*/React.createElement("span", {
    style: {
      fontFamily: 'var(--font-label)',
      fontSize: 13,
      fontWeight: 600,
      letterSpacing: '0.3em',
      textTransform: 'uppercase',
      color: 'var(--text-heading)',
      paddingLeft: '0.3em'
    }
  }, "Poortland")), /*#__PURE__*/React.createElement("button", {
    onClick: () => setOpen(true),
    "aria-label": "Menu openen",
    "aria-expanded": open,
    style: {
      display: 'flex',
      flexDirection: 'column',
      gap: 6,
      background: 'none',
      border: 0,
      padding: 10,
      cursor: 'pointer'
    }
  }, /*#__PURE__*/React.createElement("span", {
    style: {
      width: 28,
      height: 3,
      background: 'var(--text-heading)',
      borderRadius: 2
    }
  }), /*#__PURE__*/React.createElement("span", {
    style: {
      width: 28,
      height: 3,
      background: 'var(--text-heading)',
      borderRadius: 2
    }
  }), /*#__PURE__*/React.createElement("span", {
    style: {
      width: 28,
      height: 3,
      background: 'var(--text-heading)',
      borderRadius: 2
    }
  }))), open && /*#__PURE__*/React.createElement("div", {
    style: {
      position: 'fixed',
      inset: 0,
      background: 'var(--surface-paper)',
      zIndex: 100,
      overflowY: 'auto'
    }
  }, /*#__PURE__*/React.createElement("div", {
    style: {
      display: 'flex',
      alignItems: 'center',
      justifyContent: 'space-between',
      padding: '14px 20px',
      borderBottom: '1px solid var(--line-on-light-soft)',
      position: 'sticky',
      top: 0,
      background: 'var(--surface-paper)'
    }
  }, /*#__PURE__*/React.createElement("span", {
    style: {
      fontFamily: 'var(--font-label)',
      fontSize: 13,
      fontWeight: 600,
      letterSpacing: '0.3em',
      textTransform: 'uppercase',
      color: 'var(--text-heading)'
    }
  }, "Poortland"), /*#__PURE__*/React.createElement("button", {
    onClick: () => setOpen(false),
    "aria-label": "Menu sluiten",
    style: {
      background: 'none',
      border: 0,
      cursor: 'pointer',
      fontSize: 36,
      lineHeight: 1,
      color: 'var(--text-heading)',
      padding: '0 6px'
    }
  }, "×")), /*#__PURE__*/React.createElement("div", {
    style: {
      padding: '4px 0 32px'
    }
  }, MENU.map(item => item.kinderen ? /*#__PURE__*/React.createElement("div", {
    key: item.label,
    style: {
      borderBottom: '1px solid var(--line-on-light-soft)'
    }
  }, /*#__PURE__*/React.createElement("button", {
    onClick: () => setExp(e => e === item.label ? null : item.label),
    "aria-expanded": exp === item.label,
    style: {
      width: '100%',
      display: 'flex',
      alignItems: 'center',
      justifyContent: 'space-between',
      padding: '22px',
      background: 'none',
      border: 0,
      cursor: 'pointer',
      fontFamily: 'var(--font-display)',
      fontSize: 26,
      color: 'var(--text-heading)'
    }
  }, /*#__PURE__*/React.createElement("span", null, t(item.label)), /*#__PURE__*/React.createElement("span", {
    style: {
      fontSize: 26,
      color: 'var(--accent)',
      transform: exp === item.label ? 'rotate(90deg)' : 'none',
      transition: 'transform var(--dur)'
    }
  }, "›")), exp === item.label && /*#__PURE__*/React.createElement("div", {
    style: {
      paddingBottom: 10
    }
  }, item.kinderen.map(k => /*#__PURE__*/React.createElement("button", {
    key: k.route,
    onClick: () => go(k.route),
    style: {
      width: '100%',
      textAlign: 'left',
      display: 'block',
      padding: '16px 22px 16px 34px',
      background: 'var(--surface-paper-2)',
      border: 0,
      borderTop: '1px solid var(--line-on-light-soft)',
      cursor: 'pointer'
    }
  }, /*#__PURE__*/React.createElement("div", {
    style: {
      fontFamily: 'var(--font-display)',
      fontSize: 21,
      color: 'var(--text-heading)'
    }
  }, t(k.label)), /*#__PURE__*/React.createElement("div", {
    style: {
      fontFamily: 'var(--font-sans)',
      fontSize: 14.5,
      color: 'var(--text-muted)',
      marginTop: 2
    }
  }, t(k.desc)))))) : /*#__PURE__*/React.createElement("button", {
    key: item.label,
    onClick: () => go(item.route),
    style: bigItem
  }, t(item.label))), /*#__PURE__*/React.createElement("div", {
    style: {
      padding: '26px 22px 0'
    }
  }, /*#__PURE__*/React.createElement("button", {
    onClick: () => {
      window.dispatchEvent(new CustomEvent('pl-offerte-open'));
      setOpen(false);
    },
    style: {
      width: '100%',
      background: 'var(--accent)',
      color: '#fff',
      border: 0,
      borderRadius: 'var(--radius-md)',
      padding: '18px',
      fontFamily: 'var(--font-sans)',
      fontSize: 18,
      fontWeight: 600,
      cursor: 'pointer'
    }
  }, t('Vraag een prijsraming aan')), /*#__PURE__*/React.createElement("a", {
    href: "tel:+3215432111",
    style: {
      display: 'block',
      textAlign: 'center',
      marginTop: 18,
      fontFamily: 'var(--font-sans)',
      fontSize: 19,
      fontWeight: 600,
      color: 'var(--text-heading)',
      textDecoration: 'none'
    }
  }, t('Bel ons: 015 43 21 11'))))));
}
function Nav(props) {
  if (useIsMobile(1120)) return /*#__PURE__*/React.createElement(MobileNav, {
    route: props.route,
    onNav: props.onNav
  });
  return /*#__PURE__*/React.createElement(DesktopNav, props);
}
function DesktopNav({
  route,
  onNav,
  lang,
  onLang
}) {
  const [openMenu, setOpenMenu] = React.useState(null); // 'poorten' | 'service' | 'over'
  const [activePoort, setActivePoort] = React.useState('metalen');
  const [hoverPoort, setHoverPoort] = React.useState(null);
  React.useEffect(() => {
    const onKey = e => {
      if (e.key === 'Escape') setOpenMenu(null);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);
  const fg = 'var(--stone-200)';
  const faint = 'var(--text-on-dark-muted)';
  const POORTEN = [['metalen', 'Metalen poorten', 'Sterk en strak', 'media/stalen-poort.jpg', '(staal, metaal en aluminium)'], ['combinatie', 'Combinatie hout en metaal', 'Stevig en warm', 'media/staal-hout.jpg'], ['houten', 'Massief houten poorten', 'Warm en tijdloos', 'media/houten-poort.jpg']];
  const actPoort = POORTEN.find(p => p[0] === activePoort) || POORTEN[0];
  const SERVICE = [['plaatsing', 'Plaatsing', 'Funderingen, rails en palen'], ['automatisering', 'Automatisering', 'Automatische poorten'], ['onderhoud', 'Onderhoud', 'Nazorg en herstellingen']];
  const OVER = [['atelier', 'Over ons', 'Ons atelier in Mechelen'], ['garantie', 'Garantie', 'Onze waarborgen'], ['faq', 'FAQ', 'Veelgestelde vragen'], ['jobs', 'Jobs', 'Werken bij Poortland']];
  const linkStyle = active => ({
    background: 'none',
    border: 0,
    cursor: 'pointer',
    padding: '4px 0',
    fontFamily: 'var(--font-sans)',
    fontSize: 16,
    fontWeight: active ? 600 : 400,
    color: active ? fg : faint,
    whiteSpace: 'nowrap',
    borderBottom: active ? '1px solid var(--accent)' : '1px solid transparent'
  });
  const Caret = ({
    open
  }) => /*#__PURE__*/React.createElement("span", {
    "aria-hidden": "true",
    style: {
      fontSize: 22,
      color: 'var(--accent)',
      lineHeight: 1,
      transition: 'transform var(--dur) var(--ease-out)',
      transform: open ? 'rotate(180deg)' : 'none',
      display: 'inline-block'
    }
  }, /* Hallmark polish: thin chevron instead of a solid triangle glyph. */ React.createElement("svg", {
    width: 10,
    height: 10,
    viewBox: "0 0 10 10",
    focusable: "false",
    style: { display: 'block' }
  }, React.createElement("path", {
    d: "M2 3.5l3 3 3-3",
    fill: "none",
    stroke: "currentColor",
    strokeWidth: 1.5,
    strokeLinecap: "round",
    strokeLinejoin: "round"
  })));
  const poortenActive = ['metalen', 'combinatie', 'houten'].indexOf(route) >= 0 || openMenu === 'poorten';
  const serviceActive = ['service', 'plaatsing', 'automatisering', 'onderhoud'].indexOf(route) >= 0 || openMenu === 'service';
  const overActive = ['atelier', 'garantie', 'faq', 'jobs'].indexOf(route) >= 0 || openMenu === 'over';
  const simpleMenu = (key, items) => /*#__PURE__*/React.createElement("div", {
    style: {
      maxWidth: 560
    }
  }, /*#__PURE__*/React.createElement(SEyebrow, {
    dark: true,
    tone: "muted",
    style: {
      marginBottom: 12
    }
  }, key === 'service' ? t('Service en nazorg') : t('Over Poortland')), /*#__PURE__*/React.createElement("div", null, items.map(([k, label, desc]) => /*#__PURE__*/React.createElement("button", {
    key: k,
    onClick: () => {
      onNav(k);
      setOpenMenu(null);
    },
    style: {
      width: '100%',
      textAlign: 'left',
      display: 'flex',
      alignItems: 'center',
      justifyContent: 'space-between',
      gap: 20,
      background: 'none',
      border: 0,
      cursor: 'pointer',
      padding: '15px 14px',
      borderRadius: 'var(--radius-md)',
      transition: 'background var(--dur) var(--ease-out)'
    },
    onMouseEnter: e => {
      e.currentTarget.style.background = 'var(--forest-800)';
    },
    onMouseLeave: e => {
      e.currentTarget.style.background = 'transparent';
    }
  }, /*#__PURE__*/React.createElement("span", null, /*#__PURE__*/React.createElement("span", {
    style: {
      display: 'block',
      fontFamily: 'var(--font-display)',
      fontSize: 23,
      color: 'var(--text-heading)'
    }
  }, t(label)), /*#__PURE__*/React.createElement("span", {
    style: {
      display: 'block',
      fontFamily: 'var(--font-sans)',
      fontSize: 13.5,
      color: 'var(--text-on-dark-muted)',
      marginTop: 1
    }
  }, t(desc))), /*#__PURE__*/React.createElement("span", {
    style: {
      color: 'var(--accent)',
      fontSize: 20
    }
  }, "→")))));
  return /*#__PURE__*/React.createElement("header", {
    onMouseLeave: () => setOpenMenu(null),
    style: {
      position: 'sticky',
      top: 0,
      zIndex: 40,
      background: 'rgba(247,243,235,0.86)',
      backdropFilter: 'blur(12px)',
      borderBottom: '1px solid var(--line-on-dark-soft)'
    }
  }, /*#__PURE__*/React.createElement("div", {
    style: {
      display: 'flex',
      alignItems: 'center',
      justifyContent: 'space-between',
      /* De Duitse menuteksten zijn langer dan de Nederlandse. Zonder vaste
         tussenruimte schoof het menu tot tegen het woordmerk, waardoor
         "Tore" tegen POORTLAND plakte (gemeld 2026-11-09). */
      gap: 36,
      flexWrap: 'nowrap',
      padding: '18px 44px',
      maxWidth: 1320,
      margin: '0 auto'
    }
  }, /*#__PURE__*/React.createElement("button", {
    onClick: () => {
      onNav('home');
      setOpenMenu(null);
    },
    style: {
      display: 'flex',
      alignItems: 'center',
      gap: 13,
      background: 'none',
      border: 0,
      cursor: 'pointer',
      padding: 0,
      flex: '0 0 auto'
    }
  }, /*#__PURE__*/React.createElement(Monogram, {
    size: 30,
    dark: true
  }), /*#__PURE__*/React.createElement("span", {
    style: {
      fontFamily: 'var(--font-label)',
      fontSize: 13.5,
      fontWeight: 600,
      letterSpacing: '0.34em',
      textTransform: 'uppercase',
      color: fg,
      whiteSpace: 'nowrap',
      paddingLeft: '0.34em'
    }
  }, "Poortland")), /*#__PURE__*/React.createElement("nav", {
    style: {
      display: 'flex',
      alignItems: 'center',
      /* Krimpt mee op smallere schermen en in talen met lange woorden. */
      gap: 'clamp(14px, 1.7vw, 28px)',
      flex: '0 1 auto',
      minWidth: 0
    }
  }, /*#__PURE__*/React.createElement("button", {
    onMouseEnter: () => setOpenMenu('poorten'),
    onClick: () => setOpenMenu(v => v === 'poorten' ? null : 'poorten'),
    "aria-expanded": openMenu === 'poorten',
    style: {
      ...linkStyle(poortenActive),
      display: 'inline-flex',
      alignItems: 'center',
      gap: 6
    }
  }, t('Poorten'), " ", /*#__PURE__*/React.createElement(Caret, {
    open: openMenu === 'poorten'
  })), /*#__PURE__*/React.createElement("button", {
    onMouseEnter: () => setOpenMenu(null),
    onClick: () => {
      onNav('overkappingen');
      setOpenMenu(null);
    },
    style: linkStyle(route === 'overkappingen')
  }, t('Overkappingen')), /*#__PURE__*/React.createElement("button", {
    onMouseEnter: () => setOpenMenu(null),
    onClick: () => {
      onNav('koopjes');
      setOpenMenu(null);
    },
    style: linkStyle(route === 'koopjes')
  }, t('Koopjes')), /*#__PURE__*/React.createElement("button", {
    onMouseEnter: () => setOpenMenu('service'),
    onClick: () => setOpenMenu(v => v === 'service' ? null : 'service'),
    "aria-expanded": openMenu === 'service',
    style: {
      ...linkStyle(serviceActive),
      display: 'inline-flex',
      alignItems: 'center',
      gap: 6
    }
  }, t('Service'), " ", /*#__PURE__*/React.createElement(Caret, {
    open: openMenu === 'service'
  })), /*#__PURE__*/React.createElement("button", {
    onMouseEnter: () => setOpenMenu('over'),
    onClick: () => setOpenMenu(v => v === 'over' ? null : 'over'),
    "aria-expanded": openMenu === 'over',
    style: {
      ...linkStyle(overActive),
      display: 'inline-flex',
      alignItems: 'center',
      gap: 6
    }
  }, t('Over'), " ", /*#__PURE__*/React.createElement(Caret, {
    open: openMenu === 'over'
  })), /*#__PURE__*/React.createElement("span", {
    style: {
      width: 1,
      height: 18,
      background: 'var(--line-on-dark-soft)'
    }
  }), /*#__PURE__*/React.createElement(SButton, {
    variant: "primary",
    size: "sm",
    arrow: true,
    as: "button",
    onClick: () => {
      window.dispatchEvent(new CustomEvent('pl-offerte-open'));
      setOpenMenu(null);
    }
  }, t('Vraag een prijsraming aan')), /*#__PURE__*/React.createElement("button", {
    onClick: () => {
      onNav('contact');
      setOpenMenu(null);
    },
    style: {
      /* Hallmark polish: one primary action in the header; Contact is a plain nav link. */
      background: 'none',
      border: 'none',
      cursor: 'pointer',
      padding: '11px 6px',
      fontFamily: 'var(--font-sans)',
      fontSize: 15,
      fontWeight: 500,
      color: 'var(--text-heading)',
      transition: 'color var(--dur) var(--ease-out)'
    },
    onMouseEnter: e => {
      e.currentTarget.style.color = 'var(--accent)';
    },
    onMouseLeave: e => {
      e.currentTarget.style.color = 'var(--text-heading)';
    }
  }, t('Contact')), /*#__PURE__*/React.createElement(TaalWisselaar, {
    lang: lang,
    onLang: onLang,
    dark: true
  }))), /*#__PURE__*/React.createElement("div", {
    style: {
      overflow: 'hidden',
      maxHeight: openMenu === 'poorten' ? 470 : openMenu ? 430 : 0,
      transition: 'max-height 360ms var(--ease-out)',
      borderTop: openMenu ? '1px solid var(--line-on-dark-soft)' : '1px solid transparent',
      borderBottom: openMenu ? '1px solid var(--line-on-light-soft)' : 'none',
      boxShadow: openMenu ? '0 22px 34px rgba(15,22,15,0.15)' : 'none',
      background: 'rgba(248,244,236,0.98)'
    }
  }, /*#__PURE__*/React.createElement("div", {
    style: {
      maxWidth: 1320,
      margin: '0 auto',
      padding: '26px 44px 30px'
    }
  }, openMenu === 'poorten' && /*#__PURE__*/React.createElement("div", {
    style: {
      display: 'grid',
      gridTemplateColumns: '1fr 1.05fr',
      gap: 36,
      alignItems: 'center'
    }
  }, /*#__PURE__*/React.createElement("div", null, /*#__PURE__*/React.createElement(SEyebrow, {
    dark: true,
    tone: "muted",
    style: {
      marginBottom: 10
    }
  }, t('Poorten op maat')), POORTEN.map(([key, label, desc, img, sub]) => {
    const on = hoverPoort === key;
    return /*#__PURE__*/React.createElement("button", {
      key: key,
      onMouseEnter: () => {
        setActivePoort(key);
        setHoverPoort(key);
      },
      onMouseLeave: () => setHoverPoort(null),
      onClick: () => {
        onNav(key);
        setOpenMenu(null);
      },
      style: {
        width: '100%',
        textAlign: 'left',
        background: 'none',
        border: 0,
        cursor: 'pointer',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'space-between',
        gap: 16,
        padding: '13px 6px',
        paddingLeft: on ? 14 : 6,
        borderBottom: '1px solid var(--line-on-light-soft)',
        fontFamily: 'var(--font-display)',
        fontSize: 25,
        color: on ? 'var(--text-heading)' : 'var(--stone-200)',
        transition: 'padding-left var(--dur) var(--ease-out), color var(--dur) var(--ease-out)'
      }
    }, /*#__PURE__*/React.createElement("span", null, t(label), sub ? /*#__PURE__*/React.createElement("span", {
      style: {
        fontFamily: 'var(--font-sans)',
        fontSize: 13,
        color: 'var(--stone-500)',
        marginLeft: 9,
        whiteSpace: 'nowrap'
      }
    }, t(sub)) : null), /*#__PURE__*/React.createElement("span", {
      style: {
        fontFamily: 'var(--font-sans)',
        fontSize: 13,
        letterSpacing: '0.04em',
        color: 'var(--accent)',
        opacity: on ? 1 : 0,
        transition: 'opacity var(--dur) var(--ease-out)',
        whiteSpace: 'nowrap'
      }
    }, t('Bekijk'), ""));
  })), /*#__PURE__*/React.createElement("button", {
    onClick: () => {
      onNav(actPoort[0]);
      setOpenMenu(null);
    },
    style: {
      background: 'none',
      border: 0,
      padding: 0,
      cursor: 'pointer',
      position: 'relative',
      borderRadius: 6,
      overflow: 'hidden',
      height: 300,
      boxShadow: 'var(--shadow-lg)'
    }
  }, /*#__PURE__*/React.createElement("img", {
    src: actPoort[3],
    alt: actPoort[1],
    style: {
      width: '100%',
      height: '100%',
      objectFit: 'cover',
      display: 'block'
    }
  }), /*#__PURE__*/React.createElement("div", {
    style: {
      position: 'absolute',
      inset: 0,
      background: 'linear-gradient(180deg, rgba(15,22,15,0) 50%, rgba(15,22,15,0.62) 100%)'
    }
  }), /*#__PURE__*/React.createElement("div", {
    style: {
      position: 'absolute',
      left: 18,
      right: 18,
      bottom: 16,
      display: 'flex',
      justifyContent: 'space-between',
      alignItems: 'flex-end'
    }
  }, /*#__PURE__*/React.createElement("span", {
    style: {
      fontFamily: 'var(--font-label)',
      fontSize: 10,
      fontWeight: 600,
      letterSpacing: '0.18em',
      textTransform: 'uppercase',
      color: 'rgba(236,227,210,0.92)'
    }
  }, actPoort[1]), /*#__PURE__*/React.createElement("span", {
    style: {
      fontFamily: 'var(--font-label)',
      fontSize: 10,
      fontWeight: 600,
      letterSpacing: '0.12em',
      textTransform: 'uppercase',
      color: 'var(--bronze-300)',
      background: 'rgba(15,22,15,0.4)',
      padding: '5px 10px',
      borderRadius: 3
    }
  }, actPoort[2])))), openMenu === 'service' && simpleMenu('service', SERVICE), openMenu === 'over' && simpleMenu('over', OVER))));
}

/* ---- Taalbanner voor versies in voorbereiding ---- */
function TaalBanner() {
  // De vertaling gebeurt nu rechtstreeks; niet vertaalde teksten vallen terug op
  // het Nederlands. Geen aparte banner meer nodig.
  return null;
}

/* ---- Vertrouwensbalk ---- */
function ClaimBalk({
  dark = false
}) {
  const claims = window.CLAIMS;
  const line = dark ? 'var(--line-on-dark-soft)' : 'var(--line-on-light-soft)';
  const fg = dark ? 'var(--stone-300)' : 'var(--text-body)';
  return /*#__PURE__*/React.createElement("div", {
    style: {
      display: 'grid',
      gridTemplateColumns: `repeat(${claims.length}, 1fr)`,
      borderTop: `1px solid ${line}`,
      borderBottom: `1px solid ${line}`
    },
    className: "pl-claimbalk"
  }, claims.map((c, i) => /*#__PURE__*/React.createElement("div", {
    key: c,
    style: {
      padding: '20px 22px',
      borderLeft: i > 0 ? `1px solid ${line}` : 0,
      display: 'flex',
      alignItems: 'center',
      gap: 12
    }
  }, /*#__PURE__*/React.createElement("span", {
    "aria-hidden": "true",
    style: {
      color: 'var(--accent)',
      fontFamily: 'var(--font-display)',
      fontSize: 18,
      lineHeight: 1
    }
  }, /* Hallmark polish: a short hairline instead of an em dash glyph as bullet. */ React.createElement("svg", {
    width: 12,
    height: 2,
    viewBox: "0 0 12 2",
    focusable: "false",
    "aria-hidden": "true",
    style: { display: 'inline-block', verticalAlign: 'middle' }
  }, React.createElement("rect", {
    width: 12,
    height: 1,
    y: 0.5,
    fill: "currentColor"
  }))), /*#__PURE__*/React.createElement("span", {
    style: {
      fontFamily: 'var(--font-sans)',
      fontSize: 13.5,
      lineHeight: 1.4,
      color: fg
    }
  }, t(c)))));
}

/* ---- FAQ accordeon ---- */
function FAQ({
  items,
  dark = false
}) {
  const [open, setOpen] = React.useState(0);
  const line = dark ? 'var(--line-on-dark)' : 'var(--line-on-light)';
  const head = dark ? 'var(--stone-100)' : 'var(--text-heading)';
  const body = dark ? 'var(--stone-300)' : 'var(--text-body)';
  return /*#__PURE__*/React.createElement("div", null, items.map(([q, a], i) => {
    const isOpen = open === i;
    const prijsVraag = /^wat kost/i.test(q);
    return /*#__PURE__*/React.createElement("div", {
      key: i,
      style: {
        borderTop: `1px solid ${line}`,
        borderBottom: i === items.length - 1 ? `1px solid ${line}` : 0
      }
    }, /*#__PURE__*/React.createElement("button", {
      onClick: () => setOpen(isOpen ? -1 : i),
      "aria-expanded": isOpen,
      style: {
        width: '100%',
        textAlign: 'left',
        background: 'none',
        border: 0,
        cursor: 'pointer',
        padding: '22px 0',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'space-between',
        gap: 24
      }
    }, /*#__PURE__*/React.createElement("span", {
      style: {
        fontFamily: 'var(--font-display)',
        fontSize: 23,
        color: head,
        lineHeight: 1.2
      }
    }, t(q)), /*#__PURE__*/React.createElement("span", {
      "aria-hidden": "true",
      style: {
        color: 'var(--accent)',
        fontSize: 22,
        fontFamily: 'var(--font-sans)',
        flex: '0 0 auto',
        transition: 'transform var(--dur) var(--ease-out)',
        transform: isOpen ? 'rotate(45deg)' : 'none'
      }
    }, "+")), /*#__PURE__*/React.createElement("div", {
      style: {
        overflow: 'hidden',
        maxHeight: isOpen ? prijsVraag ? 320 : 240 : 0,
        transition: 'max-height 380ms var(--ease-out)'
      }
    }, prijsVraag ? /*#__PURE__*/React.createElement("div", {
      style: {
        display: 'flex',
        gap: 28,
        alignItems: 'flex-start',
        justifyContent: 'space-between',
        flexWrap: 'wrap',
        margin: '0 0 24px'
      }
    }, /*#__PURE__*/React.createElement("p", {
      style: {
        fontFamily: 'var(--font-sans)',
        fontSize: 15.5,
        lineHeight: 1.7,
        color: body,
        margin: 0,
        flex: '1 1 320px',
        maxWidth: '52ch'
      }
    }, t(a)), /*#__PURE__*/React.createElement("button", {
      type: "button",
      onClick: () => window.dispatchEvent(new CustomEvent('pl-offerte-open')),
      style: {
        display: 'inline-flex',
        alignItems: 'center',
        gap: 8,
        flex: '0 0 auto',
        marginTop: 2,
        cursor: 'pointer',
        fontFamily: 'var(--font-label)',
        fontSize: 12,
        fontWeight: 600,
        letterSpacing: '0.1em',
        textTransform: 'uppercase',
        padding: '12px 20px',
        borderRadius: 'var(--radius-md)',
        border: 0,
        background: 'var(--accent)',
        color: '#fff'
      }
    }, t('Vraag een prijsraming aan'), " ", /*#__PURE__*/React.createElement("span", {
      "aria-hidden": "true"
    }, ""))) : /*#__PURE__*/React.createElement("p", {
      style: {
        fontFamily: 'var(--font-sans)',
        fontSize: 15.5,
        lineHeight: 1.7,
        color: body,
        margin: '0 0 24px',
        maxWidth: '62ch'
      }
    }, t(a))));
  }));
}

/* ---- Afsluitende oproep ---- */
function CTASectie({
  onNav,
  dark = true
}) {
  return /*#__PURE__*/React.createElement("section", {
    style: {
      background: dark ? 'var(--surface-deep)' : 'var(--surface-paper)',
      padding: '96px 44px',
      textAlign: 'center'
    }
  }, /*#__PURE__*/React.createElement(Reveal, null, /*#__PURE__*/React.createElement(SEyebrow, {
    dark: dark,
    style: {
      marginBottom: 18
    }
  }, t('Bespreek uw project')), /*#__PURE__*/React.createElement("h2", {
    style: {
      fontFamily: 'var(--font-display)',
      fontWeight: 500,
      fontSize: 52,
      color: dark ? 'var(--stone-100)' : 'var(--text-heading)',
      margin: '0 auto 18px',
      maxWidth: '18ch',
      lineHeight: 1.06,
      letterSpacing: '-0.01em'
    }
  }, t('Bespreek uw project met Poortland.')), /*#__PURE__*/React.createElement("p", {
    style: {
      fontFamily: 'var(--font-sans)',
      fontSize: 17,
      lineHeight: 1.65,
      color: dark ? 'var(--stone-300)' : 'var(--text-muted)',
      maxWidth: '46ch',
      margin: '0 auto 34px'
    }
  }, t('Wilt u een poort of overkapping die past bij uw woning en jarenlang vertrouwen geeft? Vraag een vrijblijvende prijsraming aan; daarna bekijken wij samen alle mogelijkheden.')), /*#__PURE__*/React.createElement("div", {
    style: {
      display: 'flex',
      gap: 16,
      justifyContent: 'center',
      flexWrap: 'wrap'
    }
  }, /*#__PURE__*/React.createElement(SButton, {
    variant: "primary",
    size: "lg",
    dark: dark,
    arrow: true,
    onClick: () => window.dispatchEvent(new CustomEvent('pl-offerte-open'))
  }, t('Vraag uw prijsraming aan')))));
}

/* ---- Footer ---- */
// SEMANU label at the bottom of every page (replaces the old "Powered by SEMANU" badge).
// The label itself lives in js/semanu-label.js, a verbatim copy of semanu-ops/snippets/semanu-label.html;
// it renders into a Shadow DOM and follows <html lang>. Only this host element belongs to the site.
function SemanuLabel() {
  React.useEffect(() => {
    // The label script scans on DOMContentLoaded; React may mount the footer later, so ask for a rescan.
    if (window.__semanuLabel) window.__semanuLabel.scan();
  }, []);
  // In inline mode the label's menu sits in the flow above the pill. Anchoring the host to the bottom
  // of a fixed height slot lets the menu grow upward over the footer instead of pushing the page down.
  return /*#__PURE__*/React.createElement("div", {
    style: {
      position: 'relative',
      height: 40,
      marginTop: 26
    }
  }, /*#__PURE__*/React.createElement("div", {
    style: {
      position: 'absolute',
      bottom: 0,
      // The label right-aligns its menu with the pill; anchoring the right edge keeps the pill
      // (about 205 px, the same in every language) centred and still when the menu opens.
      right: 'calc(50% - 102px)'
    },
    "data-semanu-label": "",
    "data-type": "website",
    "data-key": "",
    "data-lang": "",
    "data-endpoint": "",
    "data-position": "inline",
    "data-site": "https://www.semanu.eu",
    "data-email": "hello@semanu.eu",
    "data-whatsapp": "+32496045606"
  }));
}
function Footer({
  onNav,
  lang,
  onLang
}) {
  return /*#__PURE__*/React.createElement("footer", {
    style: {
      background: 'var(--surface-deep)',
      color: 'var(--text-on-dark-muted)',
      padding: '64px 44px 36px',
      borderTop: '1px solid var(--line-on-dark-soft)'
    }
  }, /*#__PURE__*/React.createElement("div", {
    style: {
      maxWidth: 1320,
      margin: '0 auto'
    }
  }, /*#__PURE__*/React.createElement("div", {
    className: "pl-footgrid",
    style: {
      display: 'grid',
      gridTemplateColumns: '1.4fr 1fr 1fr 1fr',
      gap: 40,
      borderBottom: '1px solid var(--line-on-dark-soft)',
      paddingBottom: 44
    }
  }, /*#__PURE__*/React.createElement("div", {
    style: {
      maxWidth: 320
    }
  }, /*#__PURE__*/React.createElement("div", {
    style: {
      display: 'flex',
      alignItems: 'center',
      gap: 12,
      marginBottom: 18,
      flexWrap: 'nowrap'
    }
  }, /*#__PURE__*/React.createElement(Monogram, {
    size: 34,
    dark: true
  }), /*#__PURE__*/React.createElement("span", {
    style: {
      fontFamily: 'var(--font-label)',
      fontSize: 14,
      fontWeight: 600,
      letterSpacing: '0.34em',
      textTransform: 'uppercase',
      color: 'var(--stone-100)',
      paddingLeft: '0.34em'
    }
  }, "Poortland")), /*#__PURE__*/React.createElement("p", {
    style: {
      fontFamily: 'var(--font-sans)',
      fontSize: 13.5,
      lineHeight: 1.7,
      margin: '0 0 20px'
    }
  }, t('Toegangspoorten, overkappingen en automatisatie op maat. Ontworpen, gemaakt en geplaatst in eigen atelier in Mechelen.')), /*#__PURE__*/React.createElement(TaalWisselaar, {
    lang: lang,
    onLang: onLang,
    dark: true
  })), /*#__PURE__*/React.createElement(FooterKol, {
    title: "Poorten",
    links: [['Metalen poorten', () => onNav('metalen')], ['Combinatie hout en metaal', () => onNav('combinatie')], ['Massief houten poorten', () => onNav('houten')], ['Overkappingen', () => onNav('overkappingen')], ['Koopjes', () => onNav('koopjes')]]
  }), /*#__PURE__*/React.createElement(FooterKol, {
    title: "Service en info",
    links: [['Plaatsing', () => onNav('plaatsing')], ['Automatisering', () => onNav('automatisering')], ['Onderhoud', () => onNav('onderhoud')], ['Over ons', () => onNav('atelier')], ['Garantie', () => onNav('garantie')], ['FAQ', () => onNav('faq')], ['Jobs', () => onNav('jobs')]]
  }), /*#__PURE__*/React.createElement(FooterKol, {
    title: "Atelier en showroom",
    links: [[/*#__PURE__*/React.createElement("span", null, "Hombeeksesteenweg 164-166", /*#__PURE__*/React.createElement("br", null), t('2800\xA0Mechelen'))], ['+32 (0)15 432 111', () => { window.location.href = 'tel:+3215432111'; }], ['info@poortland.be', () => { window.location.href = 'mailto:info@poortland.be'; }], [/*#__PURE__*/React.createElement("span", null, t('Ma tot vr 9 tot 17 uur'), /*#__PURE__*/React.createElement("br", null), t('Za 10 tot 16 uur'))]]
  })), /*#__PURE__*/React.createElement("div", {
    style: {
      display: 'flex',
      justifyContent: 'space-between',
      alignItems: 'center',
      paddingTop: 22,
      flexWrap: 'wrap',
      gap: 12,
      fontFamily: 'var(--font-sans)',
      fontSize: 11.5,
      color: 'var(--text-on-dark-faint)'
    }
  }, /*#__PURE__*/React.createElement("span", null, t('© 2026 Poortland — Uit eigen atelier in Mechelen sinds 1999')), /*#__PURE__*/React.createElement("div", {
    /* Deze regel liep op een telefoon zestien pixels buiten het scherm en
       veroorzaakte zijwaarts schuiven (melding testster 10-11-2026). */
    style: {
      display: 'flex',
      flexWrap: 'wrap',
      columnGap: 22,
      rowGap: 8,
      letterSpacing: '0.06em'
    }
  }, /*#__PURE__*/React.createElement("button", {
    onClick: () => onNav('voorwaarden'),
    style: {
      background: 'none',
      border: 0,
      color: 'inherit',
      cursor: 'pointer',
      fontFamily: 'inherit',
      fontSize: 'inherit'
    }
  }, t('Algemene voorwaarden')), /*#__PURE__*/React.createElement("button", {
    onClick: () => onNav('privacy'),
    style: {
      background: 'none',
      border: 0,
      color: 'inherit',
      cursor: 'pointer',
      fontFamily: 'inherit',
      fontSize: 'inherit'
    }
  }, t('Privacybeleid')), /*#__PURE__*/React.createElement("button", {
    onClick: () => onNav('cookie'),
    style: {
      background: 'none',
      border: 0,
      color: 'inherit',
      cursor: 'pointer',
      fontFamily: 'inherit',
      fontSize: 'inherit'
    }
  }, t('Cookiebeleid')), /*#__PURE__*/React.createElement("span", null, "BTW BE 0464 838 351"))), /*#__PURE__*/React.createElement(SemanuLabel, null)));
}
function FooterKol({
  title,
  links
}) {
  return /*#__PURE__*/React.createElement("div", null, /*#__PURE__*/React.createElement(SEyebrow, {
    dark: true,
    tone: "muted",
    style: {
      marginBottom: 16
    }
  }, t(title)), /*#__PURE__*/React.createElement("ul", {
    style: {
      listStyle: 'none',
      margin: 0,
      padding: 0,
      display: 'flex',
      flexDirection: 'column',
      gap: 11
    }
  }, links.map(([label, fn], i) => /*#__PURE__*/React.createElement("li", {
    key: i
  }, /*#__PURE__*/React.createElement("button", {
    onClick: () => fn && fn(),
    style: {
      background: 'none',
      border: 0,
      padding: '4px 0',
      minHeight: 26,
      cursor: fn ? 'pointer' : 'default',
      fontFamily: 'var(--font-sans)',
      fontSize: 13.5,
      color: 'var(--stone-300)',
      textAlign: 'left',
      transition: 'color var(--dur) var(--ease-out)'
    },
    onMouseEnter: e => {
      if (fn) e.currentTarget.style.color = 'var(--accent)';
    },
    onMouseLeave: e => {
      e.currentTarget.style.color = 'var(--stone-300)';
    }
  }, typeof label === 'string' ? t(label) : label)))));
}

/* ---- Sectiekop ---- */
function SectieKop({
  eyebrow,
  titel,
  intro,
  dark = false,
  align = 'left',
  max = '20ch'
}) {
  return /*#__PURE__*/React.createElement("div", {
    style: {
      textAlign: align,
      maxWidth: align === 'center' ? 760 : undefined,
      margin: align === 'center' ? '0 auto' : undefined
    }
  }, eyebrow && /*#__PURE__*/React.createElement(SEyebrow, {
    dark: dark,
    style: {
      marginBottom: 16
    }
  }, t(eyebrow)), /*#__PURE__*/React.createElement("h2", {
    style: {
      fontFamily: 'var(--font-display)',
      fontWeight: 500,
      fontSize: 42,
      color: dark ? 'var(--stone-100)' : 'var(--text-heading)',
      margin: 0,
      letterSpacing: '-0.01em',
      lineHeight: 1.08,
      maxWidth: align === 'left' ? max : undefined
    }
  }, t(titel)), intro && /*#__PURE__*/React.createElement("p", {
    style: {
      fontFamily: 'var(--font-sans)',
      fontSize: 16.5,
      lineHeight: 1.65,
      color: dark ? 'var(--stone-300)' : 'var(--text-muted)',
      marginTop: 18,
      maxWidth: '54ch',
      marginLeft: align === 'center' ? 'auto' : 0,
      marginRight: align === 'center' ? 'auto' : 0
    }
  }, t(intro)));
}

/* ---- Doorlopende fotobanner (marquee) ---- */
function FotoBanner({
  fotos
}) {
  // Sfeerband: niet klikbaar (feedback 2026-08-26). De band schuift vanzelf,
  // pauzeert zolang de bezoeker vasthoudt en kan versleept worden.
  const rij = [...fotos, ...fotos];
  const baanRef = React.useRef(null);
  const st = React.useRef({
    offset: 0,
    bezig: false,
    startX: 0,
    startOffset: 0
  });
  React.useEffect(() => {
    const s = st.current;
    let raf = 0;
    let laatst = performance.now();
    const langzaam = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    const stapje = nu => {
      const dt = Math.min(nu - laatst, 100);
      laatst = nu;
      if (!s.bezig && !langzaam) s.offset -= dt * 0.032;
      const baan = baanRef.current;
      if (baan) {
        const half = baan.scrollWidth / 2;
        if (half > 0) {
          if (s.offset <= -half) s.offset += half;
          if (s.offset > 0) s.offset -= half;
        }
        baan.style.transform = 'translateX(' + s.offset + 'px)';
      }
      raf = requestAnimationFrame(stapje);
    };
    raf = requestAnimationFrame(stapje);
    return () => cancelAnimationFrame(raf);
  }, []);
  const neer = e => {
    const s = st.current;
    s.bezig = true;
    s.startX = e.clientX;
    s.startOffset = s.offset;
    if (e.currentTarget.setPointerCapture) try {
      e.currentTarget.setPointerCapture(e.pointerId);
    } catch (f) {}
  };
  const beweeg = e => {
    const s = st.current;
    if (s.bezig) s.offset = s.startOffset + (e.clientX - s.startX);
  };
  const los = () => {
    st.current.bezig = false;
  };
  return /*#__PURE__*/React.createElement("div", {
    className: "pl-marquee",
    onPointerDown: neer,
    onPointerMove: beweeg,
    onPointerUp: los,
    onPointerCancel: los,
    style: {
      position: 'relative',
      width: '100%',
      overflow: 'hidden',
      cursor: 'grab',
      touchAction: 'pan-y',
      userSelect: 'none'
    }
  }, /*#__PURE__*/React.createElement("div", {
    ref: baanRef,
    className: "pl-marquee-track",
    style: {
      display: 'flex',
      width: 'max-content',
      animation: 'none',
      willChange: 'transform'
    }
  }, rij.map((f, i) => /*#__PURE__*/React.createElement("figure", {
    key: i,
    style: {
      margin: 0,
      marginRight: 18,
      flex: '0 0 auto',
      width: 420,
      position: 'relative',
      borderRadius: 'var(--radius-md)',
      overflow: 'hidden'
    }
  }, /*#__PURE__*/React.createElement("div", {
    style: {
      aspectRatio: '3 / 2',
      overflow: 'hidden'
    }
  }, /*#__PURE__*/React.createElement("img", {
    src: f.src,
    alt: f.label,
    loading: "lazy",
    draggable: false,
    style: {
      width: '100%',
      height: '100%',
      objectFit: 'cover',
      display: 'block',
      pointerEvents: 'none'
    }
  })), /*#__PURE__*/React.createElement("div", {
    style: {
      position: 'absolute',
      inset: 0,
      background: 'linear-gradient(180deg, rgba(15,22,15,0) 58%, rgba(15,22,15,0.6) 100%)'
    }
  }), /*#__PURE__*/React.createElement("figcaption", {
    style: {
      position: 'absolute',
      left: 16,
      bottom: 13,
      fontFamily: 'var(--font-label)',
      fontSize: 10,
      fontWeight: 600,
      letterSpacing: '0.18em',
      textTransform: 'uppercase',
      color: 'rgba(236,227,210,0.92)'
    }
  }, f.label)))));
}

/* ---- Generieke contentpagina (spec content) ---- */
function PaginaNL({
  onNav,
  content
}) {
  const {
    SectieKop,
    CTASectie,
    Reveal
  } = window;
  const c = content || {};
  React.useEffect(() => {
    if (c.title) document.title = c.title;
  }, [c]);
  const secties = c.secties || [];
  return /*#__PURE__*/React.createElement("div", null, /*#__PURE__*/React.createElement("section", {
    style: {
      background: 'var(--surface-ground)',
      color: 'var(--text-on-dark)',
      padding: '84px 44px'
    }
  }, /*#__PURE__*/React.createElement("div", {
    style: {
      maxWidth: 1320,
      margin: '0 auto',
      display: 'grid',
      gridTemplateColumns: c.beeld ? '1.05fr 0.95fr' : '1fr',
      gap: 60,
      alignItems: 'center'
    }
  }, /*#__PURE__*/React.createElement(Reveal, null, /*#__PURE__*/React.createElement(SEyebrow, {
    dark: true,
    style: {
      marginBottom: 20
    }
  }, t(c.eyebrow)), /*#__PURE__*/React.createElement("h1", {
    style: {
      fontFamily: 'var(--font-display)',
      fontWeight: 500,
      fontSize: 58,
      lineHeight: 1.04,
      letterSpacing: '-0.01em',
      color: 'var(--stone-100)',
      margin: 0
    }
  }, t(c.h1)), c.intro && /*#__PURE__*/React.createElement("p", {
    style: {
      fontFamily: 'var(--font-sans)',
      fontSize: 18,
      lineHeight: 1.6,
      color: 'var(--stone-300)',
      maxWidth: '48ch',
      margin: '24px 0 32px'
    }
  }, t(c.intro)), /*#__PURE__*/React.createElement("div", {
    style: {
      display: 'flex',
      gap: 16,
      flexWrap: 'wrap'
    }
  }, /*#__PURE__*/React.createElement(SButton, {
    variant: "primary",
    arrow: true,
    // Met wizard opent de knop meteen de prijsramingwizard, eventueel al op de
    // juiste dienst. Zonder wizard navigeert hij naar een pagina.
    onClick: () => (c.cta && c.cta.wizard)
      ? window.dispatchEvent(new CustomEvent('pl-offerte-open', {
          detail: typeof c.cta.wizard === 'string' ? { service: c.cta.wizard } : {}
        }))
      : onNav(c.cta && c.cta.route || 'contact', c.cta && c.cta.params)
  }, t(c.cta && c.cta.label || 'Vraag een prijsraming aan')), c.cta2 && /*#__PURE__*/React.createElement(SButton, {
    variant: "ghost",
    dark: true,
    arrow: true,
    onClick: () => c.cta2.wizard
      ? window.dispatchEvent(new CustomEvent('pl-offerte-open', {
          detail: typeof c.cta2.wizard === 'string' ? { service: c.cta2.wizard } : {}
        }))
      : onNav(c.cta2.route)
  }, t(c.cta2.label)))), c.beeld && /*#__PURE__*/React.createElement(Reveal, {
    delay: 80
  }, /*#__PURE__*/React.createElement("div", {
    style: {
      borderRadius: 8,
      overflow: 'hidden',
      aspectRatio: '3 / 2',
      boxShadow: 'var(--shadow-lg)'
    }
  }, /*#__PURE__*/React.createElement("img", {
    src: c.beeld,
    alt: c.h1,
    style: {
      width: '100%',
      height: '100%',
      objectFit: 'cover',
      display: 'block'
    }
  }))))), /*#__PURE__*/React.createElement("section", {
    style: {
      background: 'var(--surface-paper)',
      padding: '80px 44px'
    }
  }, /*#__PURE__*/React.createElement("div", {
    style: {
      maxWidth: 1320,
      margin: '0 auto'
    }
  }, secties.map((s, i) => /*#__PURE__*/React.createElement(Reveal, {
    key: i,
    delay: i % 3 * 60
  }, /*#__PURE__*/React.createElement("div", {
    style: {
      marginBottom: 44
    }
  }, /*#__PURE__*/React.createElement("h2", {
    style: {
      fontFamily: 'var(--font-display)',
      fontWeight: 500,
      fontSize: 30,
      color: 'var(--text-heading)',
      margin: '0 0 12px',
      letterSpacing: '-0.01em'
    }
  }, t(s.h2)), s.tekst && /*#__PURE__*/React.createElement("p", {
    style: {
      fontFamily: 'var(--font-sans)',
      fontSize: 16.5,
      lineHeight: 1.72,
      color: 'var(--text-body)',
      margin: 0,
      maxWidth: '64ch'
    }
  }, t(s.tekst)), s.faq && s.faq.map((qa, j) => /*#__PURE__*/React.createElement("div", {
    key: j,
    style: {
      marginTop: 18,
      borderTop: '1px solid var(--line-on-light-soft)',
      paddingTop: 16
    }
  }, /*#__PURE__*/React.createElement("div", {
    style: {
      fontFamily: 'var(--font-sans)',
      fontSize: 16,
      fontWeight: 600,
      color: 'var(--text-heading)'
    }
  }, t(qa.q)), /*#__PURE__*/React.createElement("p", {
    style: {
      fontFamily: 'var(--font-sans)',
      fontSize: 15.5,
      lineHeight: 1.7,
      color: 'var(--text-muted)',
      margin: '5px 0 0',
      maxWidth: '64ch'
    }
  }, t(qa.a)))), s.kaarten && /*#__PURE__*/React.createElement("div", {
    style: {
      display: 'grid',
      gridTemplateColumns: 'repeat(' + s.kaarten.length + ', 1fr)',
      gap: 18,
      marginTop: 20
    }
  }, s.kaarten.map((k, j) => /*#__PURE__*/React.createElement("button", {
    key: j,
    onClick: () => onNav(k.route),
    style: {
      textAlign: 'left',
      background: 'var(--surface-card)',
      border: '1px solid var(--line-on-light-soft)',
      borderRadius: 'var(--radius-md)',
      padding: 0,
      cursor: 'pointer',
      overflow: 'hidden'
    }
  }, k.beeld && /*#__PURE__*/React.createElement("div", {
    style: {
      aspectRatio: '3 / 2',
      overflow: 'hidden'
    }
  }, /*#__PURE__*/React.createElement("img", {
    src: k.beeld,
    alt: k.titel,
    style: {
      width: '100%',
      height: '100%',
      objectFit: 'cover',
      display: 'block'
    }
  })), /*#__PURE__*/React.createElement("div", {
    style: {
      padding: '16px 18px 20px'
    }
  }, /*#__PURE__*/React.createElement("div", {
    style: {
      fontFamily: 'var(--font-display)',
      fontSize: 21,
      color: 'var(--text-heading)'
    }
  }, t(k.titel)), /*#__PURE__*/React.createElement("div", {
    style: {
      fontFamily: 'var(--font-sans)',
      fontSize: 13.5,
      color: 'var(--text-muted)',
      marginTop: 5
    }
  }, t(k.tekst), " ", /*#__PURE__*/React.createElement("span", {
    style: {
      color: 'var(--accent)'
    }
  }, ""))))))))))), /*#__PURE__*/React.createElement(CTASectie, {
    onNav: onNav,
    dark: true
  }));
}
var PAGINAS = {
  poorten: {
    title: 'Poorten op maat in Mechelen | Poortland',
    eyebrow: 'Poorten',
    h1: 'Poorten op maat in Mechelen',
    beeld: 'media/hero.jpg',
    intro: 'Poortland ontwerpt, maakt en plaatst tuinpoorten volledig op maat. Alles gebeurt in eigen atelier in Mechelen, van het eerste ontwerp tot de plaatsing.',
    cta: {
      label: 'Vraag een prijsraming aan',
      wizard: true
    },
    cta2: {
      label: 'Bekijk onze modellen',
      route: 'metalen'
    },
    secties: [{
      h2: 'Tuinpoorten op maat voor elke woning',
      tekst: 'Van een strakke schuifpoort tot een klassieke draaipoort, elke poort past bij uw woning, uw oprit en uw dagelijks gebruik.'
    }, {
      h2: 'Kies uw type poort',
      kaarten: [{
        titel: 'Metalen poorten',
        tekst: 'Sterk en onderhoudsarm',
        route: 'metalen',
        beeld: 'media/stalen-poort.jpg'
      }, {
        titel: 'Combinatie hout en metaal',
        tekst: 'Stevig en warm',
        route: 'combinatie',
        beeld: 'media/staal-hout.jpg'
      }, {
        titel: 'Massief houten poorten',
        tekst: 'Warm en natuurlijk',
        route: 'houten',
        beeld: 'media/houten-poort.jpg'
      }]
    }, {
      h2: 'Van ontwerp tot plaatsing',
      tekst: 'Elk project start met advies en een opmeting ter plaatse. Wij tekenen uw poort op maat, maken ze in eigen atelier en plaatsen ze met een eigen team.'
    }, {
      h2: 'Poort automatiseren?',
      tekst: 'Bijna elke poort kan geautomatiseerd worden, met FAAC aandrijvingen en eventueel parlofoon of video.'
    }]
  },
  metalen: {
    title: 'Metalen poorten op maat | Poortland Mechelen',
    eyebrow: 'Metalen poorten',
    h1: 'Metalen poorten op maat',
    beeld: 'media/stalen-poort.jpg',
    intro: 'Poortland maakt metalen poorten volledig op maat, in staal van hoge kwaliteit. Sterk, strak en jarenlang betrouwbaar.',
    cta: {
      label: 'Vraag een prijsraming aan',
      wizard: true
    },
    cta2: {
      label: 'Laat automatiseren',
      route: 'automatisering'
    },
    secties: [{
      h2: 'Sterke metalen poorten voor oprit en tuin',
      tekst: 'Een metalen poort is de stevige en strakke toegang tot uw oprit of tuin, volledig op maat gemaakt.'
    }, {
      h2: 'Klassiek, modern of volledig op maat',
      tekst: 'Van klassiek met sierpunten tot strak en modern, elk model bestaat in de maat en de stijl die bij uw woning past.'
    }, {
      h2: 'Beschermd tegen roest en weersinvloeden',
      tekst: 'Elke metalen poort wordt warm verzinkt en gemetalliseerd, daarna afgewerkt met poederlak. Zo blijft ze jarenlang mooi.'
    }, {
      h2: 'Draaipoort of schuifpoort?',
      tekst: 'Een draaipoort opent naar binnen of buiten, een schuifpoort schuift opzij en is ideaal bij een korte oprit.'
    }]
  },
  houten: {
    title: 'Massief houten poorten op maat | Poortland Mechelen',
    eyebrow: 'Massief houten poorten',
    h1: 'Massief houten poorten op maat',
    beeld: 'media/houten-poort.jpg',
    intro: 'Een massief houten poort geeft uw woning een warme, natuurlijke uitstraling. Poortland maakt massief houten poorten volledig op maat.',
    cta: {
      label: 'Vraag een prijsraming aan',
      wizard: true
    },
    cta2: {
      label: 'Laat automatiseren',
      route: 'automatisering'
    },
    secties: [{
      h2: 'Massief houten poorten met karakter',
      tekst: 'Wij maken massief houten poorten met oog voor detail en afwerking, afgestemd op uw woning.'
    }, {
      h2: 'Duurzame houtsoorten zoals Padouk en Iroko',
      tekst: 'Wij werken met Padouk en Iroko, hardhoutsoorten die bekend staan om hun stabiliteit en lange levensduur.'
    }, {
      h2: 'Enkele en dubbele draaipoorten',
      tekst: 'Massief houten poorten zijn er als enkele of dubbele draaipoort met vaste panelen waar nodig.'
    }, {
      h2: 'Manueel of automatisch bediend',
      tekst: 'U bedient uw houten poort manueel of laat ze automatiseren met een aangepaste aandrijving.'
    }]
  },
  combinatie: {
    title: 'Poorten in hout en metaal op maat | Poortland',
    eyebrow: 'Combinatie hout en metaal',
    h1: 'Poorten in hout en metaal',
    beeld: 'media/staal-hout.jpg',
    intro: 'Een combinatiepoort verenigt een stevige metalen structuur met een warme houten invulling.',
    cta: {
      label: 'Vraag een prijsraming aan',
      wizard: true
    },
    cta2: {
      label: 'Bekijk onze modellen',
      route: 'metalen'
    },
    secties: [{
      h2: 'De sterkte van metaal, de uitstraling van hout',
      tekst: 'Zo krijgt u een poort die sterk oogt en toch natuurlijk aanvoelt.'
    }, {
      h2: 'Volledig op maat gemaakt',
      tekst: 'Wij tekenen en maken elke combinatiepoort op maat van uw woning, van de metalen structuur tot de houtsoort.'
    }, {
      h2: 'Houten bekleding of ingewerkte houtstructuur',
      tekst: 'U kiest voor houten panelen op een metalen frame of voor hout dat in de structuur verwerkt zit.'
    }, {
      h2: 'Duurzame afwerking',
      tekst: 'Het metaal wordt beschermd tegen roest en het hout wordt verzorgd afgewerkt, zodat de poort jarenlang mooi blijft.'
    }]
  },
  overkappingen: {
    title: 'Overkappingen op maat | Poortland Mechelen',
    eyebrow: 'Overkappingen',
    h1: 'Overkappingen op maat',
    beeld: 'media/hero.jpg',
    intro: 'Een overkapping beschermt uw buitenruimte tegen regen, zon en wind. Poortland denkt met u mee voor een oplossing op maat.',
    cta: {
      label: 'Vraag advies',
      route: 'contact'
    },
    secties: [{
      h2: 'Bescherming en comfort voor uw buitenruimte',
      tekst: 'Zo verlengt een overkapping het comfort van uw terras of oprit, het hele jaar door.'
    }, {
      h2: 'Afgestemd op uw woning',
      tekst: 'Elke overkapping wordt afgestemd op de stijl van uw woning, uw tuin of uw oprit.'
    }, {
      h2: 'Maatwerk in stijl en afwerking',
      tekst: 'Poortland maakt overkappingen op maat, onder meer in aluminium, in dezelfde stijl en met dezelfde zorg als onze poorten.'
    }, {
      h2: 'Advies, opmeting en plaatsing',
      tekst: 'Zoals bij onze poorten begeleiden wij het volledige traject, van advies en opmeting tot een verzorgde plaatsing door een eigen team.'
    }]
  },
  service: {
    title: 'Service voor poorten en automatisering | Poortland',
    eyebrow: 'Service',
    h1: 'Service voor poorten en automatisering',
    intro: 'Bij Poortland stopt het niet bij de plaatsing. Wij blijven bereikbaar voor de automatisering, het onderhoud en de herstelling van uw poort.',
    cta: {
      label: 'Vraag service aan',
      route: 'contact'
    },
    secties: [{
      h2: 'Onze diensten',
      kaarten: [{
        titel: 'Automatisering',
        tekst: 'Automatische poorten',
        route: 'automatisering'
      }, {
        titel: 'Onderhoud',
        tekst: 'Nazorg en herstellingen',
        route: 'onderhoud'
      }]
    }, {
      h2: 'Betrouwbare nazorg',
      tekst: 'U werkt met een eigen dienst na verkoop, geen onderaanneming. Zo weet u bij wie u terecht kunt, ook jaren na de plaatsing.'
    }]
  },
  automatisering: {
    title: 'Automatisering van poorten | Poortland Mechelen',
    eyebrow: 'Automatisering',
    h1: 'Automatisering van poorten',
    intro: 'Open en sluit uw poort comfortabel met een druk op de knop of op afstand. Poortland automatiseert nieuwe en bestaande poorten.',
    cta: {
      label: 'Vraag een prijsraming aan',
      wizard: true
    },
    cta2: {
      // Opende eerst de onderhoudspagina, waar de bezoeker nog eens moest
      // klikken (gemeld 2026-11-09). Nu meteen de aanvraag.
      label: 'Plan onderhoud',
      wizard: 'onderhoud'
    },
    secties: [{
      h2: 'Voor draaipoorten, schuifpoorten en garagepoorten',
      tekst: 'Voor elk type kiezen wij de aandrijving die past bij het gewicht en het gebruik van uw poort.'
    }, {
      h2: 'Parlofoon en video installatie',
      tekst: 'Combineer uw automatisering met een parlofoon of een video installatie, zodat u ziet en beslist wie u binnenlaat.'
    }, {
      h2: 'Kwalitatieve aandrijvingen',
      tekst: 'Poortland werkt met FAAC aandrijvingen, een gekende naam voor duurzame en veilige poortmotoren.'
    }]
  },
  onderhoud: {
    title: 'Onderhoud van poorten | Poortland Mechelen',
    eyebrow: 'Onderhoud',
    h1: 'Onderhoud van poorten',
    intro: 'Een poort die dagelijks opengaat verdient af en toe onderhoud. Zo blijft ze veilig, soepel en betrouwbaar.',
    cta: {
      label: 'Vraag onderhoud aan',
      route: 'contact',
      params: {
        type: 'onderhoud'
      }
    },
    secties: [{
      h2: 'Onderhoud van automatische poorten',
      tekst: 'Bij een nazicht controleren wij de motor, de scharnieren, de veiligheid en de bediening. Waar nodig stellen wij bij of vervangen wij onderdelen.'
    }, {
      h2: 'Herstellingen en nazorg',
      tekst: 'Werkt uw poort niet meer zoals het hoort? Wij herstellen poorten en aandrijvingen met een eigen dienst na verkoop.'
    }, {
      h2: 'Wanneer onderhoud aanvragen?',
      tekst: 'Wij raden een jaarlijks nazicht aan, bij voorkeur voor de winter. Met een onderhoudscontract plannen wij het nazicht automatisch in.'
    }]
  },
  garantie: {
    title: 'Garantie op uw poort | Poortland',
    eyebrow: 'Garantie',
    h1: 'Garantie op uw poort',
    intro: 'Poortland staat achter zijn werk. Op uw poort en de afwerking geven wij een duidelijke garantie.',
    cta: {
      label: 'Vraag naar uw garantie',
      route: 'contact'
    },
    secties: [{
      h2: 'Garantie op lakkwaliteit en roestvorming',
      tekst: 'Dankzij het warm verzinken, metalliseren en poederlakken beschermen wij uw metalen poort tegen roest.'
    }, {
      h2: 'Garantie op automatisering',
      tekst: 'Op de FAAC aandrijvingen en de elektronische onderdelen geldt de fabrieksgarantie.'
    }, {
      h2: 'Onderhoud en correcte plaatsing',
      tekst: 'Een correcte plaatsing en regelmatig onderhoud houden de garantie geldig en verlengen de levensduur van uw poort.'
    }]
  },
  faq: {
    title: 'Veelgestelde vragen over poorten | Poortland',
    eyebrow: 'FAQ',
    h1: 'Veelgestelde vragen over poorten',
    intro: 'Antwoorden over poorten op maat, materialen, automatisering, onderhoud en garantie.',
    cta: {
      label: 'Vraag een prijsraming aan',
      wizard: true
    },
    secties: [{
      h2: 'Poorten op maat',
      faq: [{
        q: 'Welke soorten poorten maakt Poortland?',
        a: 'Poortland maakt tuinpoorten op maat in metaal, hout en een combinatie van hout en metaal, als draaipoort of schuifpoort, ontworpen en gemaakt in eigen atelier in Mechelen.'
      }, {
        q: 'Wat is het verschil tussen een draaipoort en een schuifpoort?',
        a: 'Een draaipoort opent zoals een deur en vraagt vrije ruimte. Een schuifpoort schuift opzij langs de oprit en is ideaal wanneer er weinig plaats is.'
      }]
    }, {
      h2: 'Materialen',
      faq: [{
        q: 'Welke materialen kan ik kiezen?',
        a: 'U kiest uit metaal, hout of een combinatie van beide. Wij adviseren u graag op basis van uw woning en uw voorkeur.'
      }]
    }, {
      h2: 'Automatisering en onderhoud',
      faq: [{
        q: 'Kan mijn poort geautomatiseerd worden?',
        a: 'In de meeste gevallen wel. Poortland automatiseert draaipoorten, schuifpoorten en garagepoorten met FAAC aandrijvingen, zowel nieuwe als bestaande poorten.'
      }, {
        q: 'Bieden jullie onderhoud aan?',
        a: 'Ja. Poortland heeft een eigen dienst na verkoop voor onderhoud en herstellingen. Een onderhoudscontract is mogelijk.'
      }]
    }]
  }
};

/* ---- Offerte aanvraag modal (meerstappenformulier) ---- */
function OfferteModal({
  _forceOpen,
  _startStep,
  _startService
}) {
  const [open, setOpen] = React.useState(!!_forceOpen);
  const [step, setStep] = React.useState(_startStep || 1);
  const [service, setService] = React.useState(_startService || null);
  const [data, setData] = React.useState({});
  const [errors, setErrors] = React.useState({});
  const [bezig, setBezig] = React.useState(false);
  const [fout, setFout] = React.useState('');
  const [fotos, setFotos] = React.useState([]);
  const [modelKiezerOpen, setModelKiezerOpen] = React.useState(false);
  const [modelLijstOpen, setModelLijstOpen] = React.useState(false);
  React.useEffect(() => {
    if (!modelLijstOpen) return;
    const dicht = e => {
      if (e.target && e.target.closest && e.target.closest('[data-modellijst]')) return;
      setModelLijstOpen(false);
    };
    document.addEventListener('pointerdown', dicht);
    return () => document.removeEventListener('pointerdown', dicht);
  }, [modelLijstOpen]);
  const [modelStijlFilter, setModelStijlFilter] = React.useState('Alle');
  // Modellenaanbod per type poort, zelfde bron als de poortpagina's. Eén foto
  // per modelfamilie (feedback 2026-08-26).
  const modelAanbod = React.useMemo(() => {
    const cat = typeof CATEGORIEEN !== 'undefined' && CATEGORIEEN ? CATEGORIEEN : window.CATEGORIEEN || {};
    const perBasis = lijst => {
      const items = (lijst || []).filter(m => m && m.naam && m.foto);
      const kaart = modelBasisKaart(items.map(m => m.naam));
      const gezien = {};
      const uit = [];
      items.forEach(m => {
        const b = kaart[m.naam] || m.naam;
        if (gezien[b]) return;
        gezien[b] = true;
        uit.push({
          naam: b,
          foto: m.foto
        });
      });
      uit.sort((a, b2) => a.naam.localeCompare(b2.naam, 'nl'));
      return uit;
    };
    if (data.typePoort === 'Massief houten poort') return [{
      naam: null,
      modellen: perBasis(cat.houten && cat.houten.modellenPlat)
    }];
    if (data.typePoort === 'Combinatie hout en metaal') return [{
      naam: null,
      modellen: perBasis(cat.combinatie && cat.combinatie.modellenPlat)
    }];
    // Aluminium is een eigen keuze geworden (feedback 2026-09-13): de tab
    // Aluminium hoort bij die keuze, de overige tabs bij staal.
    const metaalGroepen = cat.metalen && cat.metalen.productenGroepen || [];
    const isAlu = g => String(g.tab || '').toLowerCase().indexOf('alumin') >= 0;
    if (data.typePoort === 'Aluminium poort') return metaalGroepen.filter(isAlu).map(g => ({
      naam: '',
      modellen: perBasis(g.types)
    })).filter(g => g.modellen.length);
    if (data.typePoort === 'Stalen poort') return metaalGroepen.filter(g => !isAlu(g)).map(g => ({
      naam: g.tab || '',
      modellen: perBasis(g.types)
    })).filter(g => g.modellen.length);
    return [];
  }, [data.typePoort]);
  React.useEffect(() => {
    const on = e => {
      const svc = e && e.detail && e.detail.service;
      setStep(svc ? 2 : 1);
      setService(svc || null);
      setData({});
      setErrors({});
      setFout('');
      setBezig(false);
      setFotos([]);
      setModelKiezerOpen(false);
      setModelLijstOpen(false);
      setModelStijlFilter('Alle');
      setOpen(true);
    };
    window.addEventListener('pl-offerte-open', on);
    return () => window.removeEventListener('pl-offerte-open', on);
  }, []);
  React.useEffect(() => {
    window.plVergrendelScroll(open);
    const onKey = e => {
      if (e.key === 'Escape') setOpen(false);
    };
    if (open) window.addEventListener('keydown', onKey);
    return () => {
      window.plVergrendelScroll(false);
      window.removeEventListener('keydown', onKey);
    };
  }, [open]);
  const scrollRef = React.useRef(null);
  const [kanScrollen, setKanScrollen] = React.useState(false);
  const meetScroll = () => {
    const el = scrollRef.current;
    if (el) setKanScrollen(el.scrollHeight - el.clientHeight - el.scrollTop > 30);
  };
  React.useEffect(() => {
    if (scrollRef.current) scrollRef.current.scrollTop = 0;
    const t1 = setTimeout(meetScroll, 80);
    return () => clearTimeout(t1);
  }, [step, open]);
  const aandacht = service === 'poorten' && !data.typeOpening;
  const close = () => setOpen(false);
  const closeReset = () => {
    setOpen(false);
    setStep(1);
    setService(null);
    setData({});
    setErrors({});
    setFout('');
    setBezig(false);
    setFotos([]);
  };
  const set = (k, v) => setData(d => {
    const n = Object.assign({}, d);
    if (v === undefined || v === null) delete n[k];else n[k] = v;
    return n;
  });
  // Gemeente uit de postcode en btw via VIES (TS-04 L19).
  const plPc = window.plUsePostcode(data.postcode, data.stad, g => set('stad', g));
  const plBtw = window.plUseBtw(data.klantType === 'bedrijf' ? data.btwNummer : '', r => setData(d => {
    const n = Object.assign({}, d);
    if (r.naam && !String(d.bedrijfsnaam || '').trim()) n.bedrijfsnaam = r.naam;
    if (!String(d.adres || '').trim() && !String(d.postcode || '').trim() && !String(d.stad || '').trim()) {
      if (r.straat) n.adres = r.straat;
      if (r.postcode) n.postcode = r.postcode;
      if (r.gemeente) n.stad = r.gemeente;
    }
    return n;
  }));
  const kies = s => {
    setService(s);
    setStep(2);
  };
  const labelSt = {
    display: 'block',
    fontFamily: 'var(--font-sans)',
    fontSize: 15,
    fontWeight: 600,
    color: 'var(--text-heading)',
    marginBottom: 8
  };
  const inputSt = {
    width: '100%',
    fontFamily: 'var(--font-sans)',
    fontSize: 16,
    color: 'var(--text-body)',
    padding: '13px 14px',
    borderRadius: 'var(--radius-md)',
    border: '1px solid var(--line-on-light)',
    background: '#fff',
    boxSizing: 'border-box'
  };
  const errSt = {
    fontFamily: 'var(--font-sans)',
    fontSize: 13.5,
    color: 'var(--accent-rust)',
    marginTop: 6
  };
  const titelSt = {
    fontFamily: 'var(--font-display)',
    fontWeight: 500,
    fontSize: 27,
    color: 'var(--text-heading)',
    margin: 0,
    lineHeight: 1.15
  };
  const primair = {
    display: 'inline-flex',
    alignItems: 'center',
    justifyContent: 'center',
    cursor: 'pointer',
    border: 0,
    background: 'var(--accent)',
    color: '#fff',
    fontFamily: 'var(--font-sans)',
    fontSize: 16,
    fontWeight: 600,
    padding: '15px 26px',
    borderRadius: 'var(--radius-md)'
  };
  const terugSt = {
    cursor: 'pointer',
    background: 'none',
    border: '1px solid var(--line-on-light)',
    color: 'var(--text-heading)',
    fontFamily: 'var(--font-sans)',
    fontSize: 15,
    fontWeight: 600,
    padding: '15px 24px',
    borderRadius: 'var(--radius-md)'
  };
  const Field = p => /*#__PURE__*/React.createElement("div", {
    key: p.name,
    "data-veld": p.name,
    style: {
      marginBottom: 20
    }
  }, /*#__PURE__*/React.createElement("label", {
    htmlFor: 'pl-veld-' + p.name,
    style: labelSt
  }, t(p.label), p.required ? /*#__PURE__*/React.createElement("span", {
    style: {
      color: 'var(--accent)'
    }
  }, " *") : null), /*#__PURE__*/React.createElement("div", {
    style: p.meterHulp ? {
      display: 'flex',
      gap: 10,
      alignItems: 'stretch'
    } : null
  }, /*#__PURE__*/React.createElement("input", {
    id: 'pl-veld-' + p.name,
    type: p.type || 'text',
    inputMode: p.inputMode,
    value: data[p.name] || '',
    placeholder: t(p.placeholder),
    onChange: e => {
      set(p.name, e.target.value);
      // Foutmelding meteen weg zodra de klant het gemelde veld aanvult (feedback 2026-12-06)
      if (errors[p.name]) {
        setErrors(prev => { const n = Object.assign({}, prev); delete n[p.name]; return n; });
        setFout('');
      }
    },
    style: Object.assign({}, inputSt, {
      borderColor: errors[p.name] ? 'var(--accent-rust)' : 'var(--line-on-light)'
    }, p.meterHulp ? { flex: 1 } : null)
  }), p.meterHulp && data[p.name] ? /*#__PURE__*/React.createElement("div", {
    // Live omrekening cm naar meter zodat een foute ingave meteen opvalt
    style: Object.assign({}, inputSt, {
      flex: '0 0 120px',
      display: 'flex',
      alignItems: 'center',
      justifyContent: 'flex-end',
      color: 'var(--text-on-dark-muted, #6E6450)',
      background: 'rgba(20,28,21,.04)'
    })
  }, (function () {
    var cm = parseFloat(String(data[p.name] || '').replace(',', '.'));
    return isFinite(cm) && cm > 0 ? '= ' + (cm / 100).toFixed(2).replace('.', ',') + ' m' : '= — m';
  })()) : null), errors[p.name] ? /*#__PURE__*/React.createElement("div", {
    role: "alert",
    style: errSt
  }, errors[p.name]) : null);
  const Area = p => /*#__PURE__*/React.createElement("div", {
    key: p.name,
    "data-veld": p.name,
    style: {
      marginBottom: 20
    }
  }, /*#__PURE__*/React.createElement("label", {
    htmlFor: 'pl-veld-' + p.name,
    style: labelSt
  }, t(p.label)), /*#__PURE__*/React.createElement("textarea", {
    id: 'pl-veld-' + p.name,
    rows: p.rows || 4,
    value: data[p.name] || '',
    placeholder: t(p.placeholder),
    onChange: e => {
      set(p.name, e.target.value);
      // Foutmelding meteen weg zodra de klant het gemelde veld aanvult (feedback 2026-12-06)
      if (errors[p.name]) {
        setErrors(prev => { const n = Object.assign({}, prev); delete n[p.name]; return n; });
        setFout('');
      }
    },
    style: Object.assign({}, inputSt, {
      minHeight: 96,
      resize: 'vertical',
      lineHeight: 1.5
    })
  }));
  const RadioKeuze = p => /*#__PURE__*/React.createElement("div", {
    key: p.name,
    "data-veld": p.name,
    style: {
      marginBottom: 22
    }
  }, p.label ? /*#__PURE__*/React.createElement("label", {
    style: labelSt
  }, t(p.label)) : null, /*#__PURE__*/React.createElement("div", {
    style: {
      display: 'flex',
      flexDirection: 'column',
      gap: 10
    }
  }, p.options.map(o => {
    const sel = data[p.name] === o;
    return /*#__PURE__*/React.createElement("button", {
      key: o,
      type: "button",
      onClick: () => set(p.name, sel ? undefined : o),
      style: {
        display: 'flex',
        alignItems: 'center',
        gap: 12,
        width: '100%',
        textAlign: 'left',
        cursor: 'pointer',
        padding: '14px 16px',
        borderRadius: 'var(--radius-md)',
        border: sel ? '1px solid var(--bronze-500)' : '1px solid var(--line-on-light)',
        background: sel ? 'rgba(138,106,60,0.08)' : '#fff',
        fontFamily: 'var(--font-sans)',
        fontSize: 15.5,
        color: 'var(--text-body)',
        transition: 'background-color var(--dur) var(--ease-out), border-color var(--dur) var(--ease-out), color var(--dur) var(--ease-out), box-shadow var(--dur) var(--ease-out), transform var(--dur) var(--ease-out)'
      }
    }, /*#__PURE__*/React.createElement("span", {
      "aria-hidden": "true",
      style: {
        flex: '0 0 auto',
        width: 20,
        height: 20,
        borderRadius: '50%',
        border: sel ? '2px solid var(--bronze-500)' : '2px solid var(--line-on-light)',
        display: 'inline-flex',
        alignItems: 'center',
        justifyContent: 'center'
      }
    }, sel ? /*#__PURE__*/React.createElement("span", {
      style: {
        width: 10,
        height: 10,
        borderRadius: '50%',
        background: 'var(--bronze-500)'
      }
    }) : null), t(o));
  })));

  const Keuze = p => /*#__PURE__*/React.createElement("div", {
    key: p.name,
    "data-veld": p.name,
    style: {
      marginBottom: 22
    }
  }, p.label ? /*#__PURE__*/React.createElement("label", {
    style: labelSt
  }, t(p.label)) : null, /*#__PURE__*/React.createElement("div", {
    // Met kolommen: 2 een vast raster van twee, dat valt op een telefoon terug
    // naar een kolom via de klasse pl-grid2 in index.html.
    className: p.kolommen ? 'pl-grid' + p.kolommen : undefined,
    style: {
      display: 'grid',
      gridTemplateColumns: p.kolommen
        ? 'repeat(' + p.kolommen + ', minmax(0, 1fr))'
        : 'repeat(auto-fit, minmax(' + (p.min || 145) + 'px, 1fr))',
      gap: 10
    }
  }, p.options.map(o => {
    const val = Array.isArray(o) ? o[0] : o;
    const sub = Array.isArray(o) ? o[1] : null;
    const sel = data[p.name] === val;
    return /*#__PURE__*/React.createElement("button", {
      key: val,
      type: "button",
      onClick: () => set(p.name, sel ? undefined : val),
      style: {
        textAlign: 'left',
        cursor: 'pointer',
        padding: '14px 16px',
        minHeight: p.hoog ? 92 : undefined,
        display: p.hoog ? 'flex' : undefined,
        alignItems: p.hoog ? 'center' : undefined,
        borderRadius: 'var(--radius-md)',
        border: sel ? '2px solid var(--accent)' : '1px solid var(--line-on-light)',
        background: sel ? 'rgba(138,106,60,0.08)' : '#fff',
        fontFamily: 'var(--font-sans)',
        fontSize: 15.5,
        fontWeight: sel ? 600 : 400,
        color: 'var(--text-heading)'
      }
    }, /*#__PURE__*/React.createElement("span", {
      style: {
        display: 'block'
      }
    }, t(val)), sub ? /*#__PURE__*/React.createElement("span", {
      style: {
        display: 'block',
        fontFamily: 'var(--font-sans)',
        fontSize: 12.5,
        fontWeight: 400,
        color: 'var(--text-muted)',
        marginTop: 3
      }
    }, t(sub)) : null);
  })));
  // Bovenaanzicht van de poortsituatie: kleedt zich aan met elke keuze
  // (blokjesconfigurator, schets Jef 2026-08-19). Puur presentatie; de
  // waarden zelf zitten in dezelfde data velden als de rest van de wizard.
  // Bovenaanzicht van de poortsituatie in illustratieve stijl (naar het
  // voorbeeld van Jef/Tom, 2026-08-24). De waarden zitten in dezelfde data
  // velden als de rest van de wizard.
  const situatieSvg = () => {
    const s = [];
    const B = 960, H = 288, midY = 168;
    const cm = parseFloat(String(data.breedte || '').replace(',', '.'));
    const openPx = Math.max(240, Math.min(430, (isFinite(cm) && cm > 0 ? cm : 350)));
    const x1 = (B - openPx) / 2, x2 = (B + openPx) / 2;
    const lijn = (a, b, c, d, kleur, dikte, dash) => s.push('<line x1="' + a + '" y1="' + b + '" x2="' + c + '" y2="' + d + '" stroke="' + kleur + '" stroke-width="' + dikte + '" stroke-linecap="round"' + (dash ? ' stroke-dasharray="' + dash + '"' : '') + '/>');
    const txt = (x, y, t2, kleur, gr, vet, sp) => s.push('<text x="' + x + '" y="' + y + '" fill="' + (kleur || '#6E6450') + '" font-size="' + (gr || 13) + '" text-anchor="middle"' + (vet ? ' font-weight="700"' : '') + (sp ? ' letter-spacing="' + sp + '"' : '') + ' font-family="var(--font-sans)">' + t2 + '</text>');
    const paalB = p => ({ 'Standaardpaal': 22, 'Brievenbuspaal': 30, 'Pakjespaal met brievenbus': 38, 'Zuil': 46 })[p] || 0;

    s.push('<defs>'
      + '<pattern id="plStip" width="26" height="26" patternUnits="userSpaceOnUse"><circle cx="3" cy="3" r="1.5" fill="#DDD3BE"/></pattern>'
      + '<marker id="plPijl" markerWidth="10" markerHeight="10" refX="6.5" refY="5" orient="auto"><path d="M1.5 1.5 L7.5 5 L1.5 8.5" fill="none" stroke="#B7A27B" stroke-width="2" stroke-linecap="round"/></marker>'
      + '</defs>');

    /* Oprit met stippenraster, enkel aan de doorgang */
    s.push('<rect x="' + (x1 + 3) + '" y="14" width="' + (openPx - 6) + '" height="' + (midY - 16) + '" rx="10" fill="#EDE6D8"/>');
    s.push('<rect x="' + (x1 + 3) + '" y="14" width="' + (openPx - 6) + '" height="' + (midY - 16) + '" rx="10" fill="url(#plStip)"/>');
    txt((x1 + x2) / 2, 44, t('OPRIT'), '#B9AD93', 14, true, '0.25em');

    /* Naamplaatjes Links en Rechts */
    const chip = (cx, tekst) => {
      s.push('<rect x="' + (cx - 46) + '" y="52" width="92" height="30" rx="8" fill="#FFFFFF" stroke="#DCD5C6"/>');
      txt(cx, 72, tekst, '#3E3A34', 13, true, '0.12em');
    };
    chip((34 + x1) / 2, t('LINKS'));
    chip((x2 + B - 34) / 2, t('RECHTS'));

    /* Struiken en zijden */
    const struiken = (xs, xe) => {
      for (let gx = xs + 26; gx < xe - 18; gx += 56) {
        s.push('<ellipse cx="' + (gx + 14) + '" cy="' + (midY - 24) + '" rx="26" ry="13" fill="#7E9469"/>');
        s.push('<ellipse cx="' + gx + '" cy="' + (midY - 18) + '" rx="20" ry="11" fill="#93A97E"/>');
        s.push('<ellipse cx="' + (gx + 26) + '" cy="' + (midY - 16) + '" rx="16" ry="9" fill="#6B8258"/>');
      }
    };
    const planken = (xs, xe, vul, rand, dash) => {
      for (let px2 = xs + 4; px2 < xe - 8; px2 += 15) s.push('<rect x="' + px2 + '" y="' + (midY - 14) + '" width="8" height="28" rx="2" fill="' + vul + '" stroke="' + rand + '" stroke-width="1.5"' + (dash ? ' stroke-dasharray="3 3"' : '') + '/>');
    };
    const zijde = links => {
      const kant = links ? data.aansluitingLinks : data.aansluitingRechts;
      const paal = links ? data.paalLinks : data.paalRechts;
      const xs = links ? 34 : x2 + paalB(paal), xe = links ? x1 - paalB(paal) : B - 34;
      if (kant === 'Woning') {
        s.push('<rect x="' + xs + '" y="' + (midY - 52) + '" width="' + (xe - xs) + '" height="66" rx="5" fill="#D8D2C6" stroke="#55504A" stroke-width="2"/>');
        lijn(xs + 14, midY - 19, xe - 14, midY - 19, '#B0A692', 1.6);
        lijn(xs, midY - 52, xs + 14, midY - 19, '#B0A692', 1.6);
        lijn(xs, midY + 14, xs + 14, midY - 19, '#B0A692', 1.6);
        lijn(xe, midY - 52, xe - 14, midY - 19, '#B0A692', 1.6);
        lijn(xe, midY + 14, xe - 14, midY - 19, '#B0A692', 1.6);
        txt((xs + xe) / 2, midY + 2, t('woning'), '#8A8070', 13, false, '0.14em');
      } else if (kant === 'Muur') {
        struiken(xs, xe);
        s.push('<rect x="' + xs + '" y="' + (midY - 12) + '" width="' + (xe - xs) + '" height="24" rx="4" fill="#DCD4C6" stroke="#B8AE9C" stroke-width="1.5"/>');
        lijn(xs + 3, midY, xe - 3, midY, '#B8AE9C', 1.2);
        for (let bx = xs + 20; bx < xe - 6; bx += 40) { lijn(bx, midY - 12, bx, midY, '#B8AE9C', 1.2); lijn(bx + 20, midY, bx + 20, midY + 12, '#B8AE9C', 1.2); }
      } else if (kant === 'Vaste afsluiting') {
        struiken(xs, xe);
        lijn(xs + 4, midY, xe - 4, midY, '#8A8070', 3);
        planken(xs, xe, '#C9BFAD', '#8A8070');
      } else if (kant === 'Aanpasbare afsluiting') {
        struiken(xs, xe);
        lijn(xs + 4, midY, xe - 4, midY, '#B0A692', 3, '10 8');
        planken(xs, xe, '#E6DFD2', '#B0A692', true);
      } else if (kant === 'Vrije ruimte') {
        lijn(xs + 4, midY, xe - 4, midY, '#B0A692', 2, '2 10');
        for (let gx = xs + 26; gx < xe - 10; gx += 60) { lijn(gx, midY - 4, gx - 5, midY - 15, '#8FA37E', 3); lijn(gx, midY - 4, gx, midY - 17, '#8FA37E', 3); lijn(gx, midY - 4, gx + 5, midY - 15, '#8FA37E', 3); }
      } else lijn(xs + 10, midY, xe - 6, midY, '#C9BFA9', 3.5, '11 11');
      if (paal && paal !== 'Geen paal') {
        const b = paalB(paal), px = links ? x1 - b : x2;
        s.push('<rect x="' + (px + 3) + '" y="' + (midY - b / 2 + 3) + '" width="' + b + '" height="' + b + '" rx="6" fill="rgba(20,28,21,0.18)"/>');
        s.push('<rect x="' + px + '" y="' + (midY - b / 2) + '" width="' + b + '" height="' + b + '" rx="6" fill="#9C9184" stroke="#55504A" stroke-width="2"/>');
        s.push('<rect x="' + (px + 3) + '" y="' + (midY - b / 2 + 3) + '" width="' + (b - 6) + '" height="' + (b / 2.6) + '" rx="4" fill="#B3A99B"/>');
        if (paal === 'Brievenbuspaal' || paal === 'Pakjespaal met brievenbus') s.push('<rect x="' + (px + 6) + '" y="' + (midY - 2) + '" width="' + (b - 12) + '" height="4" rx="2" fill="#3E3A34"/>');
        if (paal === 'Pakjespaal met brievenbus') s.push('<rect x="' + (px + 8) + '" y="' + (midY + 4) + '" width="' + (b - 16) + '" height="10" rx="2" fill="none" stroke="#3E3A34" stroke-width="2"/>');
      }
    };
    zijde(true); zijde(false);

    /* De poortvleugel als planken balk */
    const balk = (gx, gy, lang, hoek) => {
      s.push('<g transform="rotate(' + hoek + ' ' + gx + ' ' + gy + ')">');
      s.push('<rect x="' + gx + '" y="' + (gy - 9) + '" width="' + lang + '" height="18" rx="4" fill="#3E3A34" stroke="#2B2823" stroke-width="1.5"/>');
      for (let px2 = gx + 12; px2 < gx + lang - 6; px2 += 15) lijn(px2, gy - 8, px2, gy + 8, '#5A554C', 2);
      s.push('</g>');
    };
    const boog = pad => s.push('<path d="' + pad + '" fill="none" stroke="#B7A27B" stroke-width="2.5" stroke-dasharray="7 8" stroke-linecap="round" marker-end="url(#plPijl)"/>');
    const ty = data.typeOpening;
    const top = Math.min(openPx * 0.36, midY - 34);
    if (!ty) { lijn(x1 + 8, midY, x2 - 8, midY, '#B9AD93', 5.5, '5 10'); txt((x1 + x2) / 2, midY + 36, t('hier komt uw poort'), '#8A6A3C', 14.5, true); }
    else if (ty === 'Ik weet het niet') { balk(x1 + 5, midY, openPx - 10, 0); txt((x1 + x2) / 2, midY + 36, t('type nog te bepalen'), '#6E6450', 13); }
    else if (ty === 'Enkele draaipoort') {
      // Zonder richting: één vleugel als voorbeeld, met de melding dat de
      // draairichting bij het plaatsbezoek bepaald wordt.
      balk(x1, midY, openPx * 0.9, -26);
      boog('M ' + (x2 - 16) + ' ' + (midY - 10) + ' A ' + openPx * 0.82 + ' ' + openPx * 0.82 + ' 0 0 0 ' + (x1 + openPx * 0.6) + ' ' + (midY - top));
      txt((x1 + x2) / 2, midY + 36, t('draairichting bepalen wij ter plaatse'), '#9C8E72', 12);
    } else if (ty === 'Schuifpoort') {
      balk(x1 + 5, midY, openPx - 10, 0);
      txt((x1 + x2) / 2, midY + 36, t('schuifrichting bepalen wij ter plaatse'), '#9C8E72', 12);
    } else if (ty.indexOf('scharnier links') >= 0) { balk(x1, midY, openPx * 0.9, -26); boog('M ' + (x2 - 16) + ' ' + (midY - 10) + ' A ' + openPx * 0.82 + ' ' + openPx * 0.82 + ' 0 0 0 ' + (x1 + openPx * 0.6) + ' ' + (midY - top)); }
    else if (ty.indexOf('scharnier rechts') >= 0) {
      s.push('<g transform="rotate(26 ' + x2 + ' ' + midY + ')">');
      s.push('<rect x="' + (x2 - openPx * 0.9) + '" y="' + (midY - 9) + '" width="' + openPx * 0.9 + '" height="18" rx="4" fill="#3E3A34" stroke="#2B2823" stroke-width="1.5"/>');
      for (let px3 = x2 - openPx * 0.9 + 12; px3 < x2 - 6; px3 += 15) s.push('<line x1="' + px3 + '" y1="' + (midY - 8) + '" x2="' + px3 + '" y2="' + (midY + 8) + '" stroke="#5A554C" stroke-width="2"/>');
      s.push('</g>');
      boog('M ' + (x1 + 16) + ' ' + (midY - 10) + ' A ' + openPx * 0.82 + ' ' + openPx * 0.82 + ' 0 0 1 ' + (x2 - openPx * 0.6) + ' ' + (midY - top)); }
    else if (ty === 'Dubbele draaipoort') {
      const top2 = Math.min(openPx * 0.26, midY - 40);
      balk(x1, midY, openPx * 0.44, -22);
      s.push('<g transform="rotate(22 ' + x2 + ' ' + midY + ')">');
      s.push('<rect x="' + (x2 - openPx * 0.44) + '" y="' + (midY - 9) + '" width="' + openPx * 0.44 + '" height="18" rx="4" fill="#3E3A34" stroke="#2B2823" stroke-width="1.5"/>');
      for (let px4 = x2 - openPx * 0.44 + 12; px4 < x2 - 6; px4 += 15) s.push('<line x1="' + px4 + '" y1="' + (midY - 8) + '" x2="' + px4 + '" y2="' + (midY + 8) + '" stroke="#5A554C" stroke-width="2"/>');
      s.push('</g>');
      boog('M ' + ((x1 + x2) / 2 - 18) + ' ' + (midY - 10) + ' A ' + openPx * 0.44 + ' ' + openPx * 0.44 + ' 0 0 0 ' + (x1 + openPx * 0.3) + ' ' + (midY - top2));
      boog('M ' + ((x1 + x2) / 2 + 18) + ' ' + (midY - 10) + ' A ' + openPx * 0.44 + ' ' + openPx * 0.44 + ' 0 0 1 ' + (x2 - openPx * 0.3) + ' ' + (midY - top2));
    } else if (ty.indexOf('Schuifpoort') === 0) {
      const naarLinks = ty.indexOf('links') >= 0;
      balk(x1 + 5, midY, openPx - 10, 0);
      const py = midY - 26, ax = naarLinks ? x1 - 6 : x2 + 6, bx = naarLinks ? ax - 62 : ax + 62;
      s.push('<line x1="' + ax + '" y1="' + py + '" x2="' + bx + '" y2="' + py + '" stroke="#B7A27B" stroke-width="3" stroke-linecap="round" stroke-dasharray="7 8" marker-end="url(#plPijl)"/>');
    }

    /* Straatzijde met de kijkrichting */
    const sy = midY + 58;
    lijn(70, sy, (x1 + x2) / 2 - 110, sy, '#C9BFA9', 1.6, '8 8');
    lijn((x1 + x2) / 2 + 110, sy, B - 70, sy, '#C9BFA9', 1.6, '8 8');
    txt((x1 + x2) / 2, sy + 5, t('STRAATZIJDE'), '#8A8070', 14, false, '0.28em');
    s.push('<path d="M ' + ((x1 + x2) / 2 - 7) + ' ' + (sy + 32) + ' L ' + (x1 + x2) / 2 + ' ' + (sy + 22) + ' L ' + ((x1 + x2) / 2 + 7) + ' ' + (sy + 32) + ' Z" fill="#8A6A3C"/>');
    txt((x1 + x2) / 2, sy + 52, t('U STAAT HIER'), '#55504A', 12.5, true, '0.22em');
    return '<svg viewBox="0 0 ' + B + ' ' + H + '" style="display:block;width:100%" aria-label="Bovenaanzicht van uw poortsituatie">' + s.join('') + '</svg>';
  };

  /* Pictogrammen voor de keuzetegels */
  const miniIcoon = w => {
    const paal = x => '<rect x="' + x + '" y="17" width="10" height="12" rx="2" fill="#B8AC9C" stroke="#55504A" stroke-width="1.5"/>';
    const kaders = { s: '<svg width="96" height="46" viewBox="0 0 96 46" style="display:block;margin:0 auto">', e: '</svg>' };
    const kln = { s: '<svg width="82" height="42" viewBox="0 0 82 42" style="display:block;margin:0 auto">', e: '</svg>' };
    const pln = { s: '<svg width="46" height="46" viewBox="0 0 46 46" style="display:block;margin:0 auto">', e: '</svg>' };
    if (w === 't_el') return kaders.s + paal(6) + paal(80) + '<line x1="17" y1="23" x2="60" y2="7" stroke="#3E3A34" stroke-width="4" stroke-linecap="round"/><path d="M76 18 A32 32 0 0 0 60 5" fill="none" stroke="#B7A27B" stroke-width="2" stroke-dasharray="4 4"/>' + kaders.e;
    if (w === 't_er') return kaders.s + paal(6) + paal(80) + '<line x1="79" y1="23" x2="36" y2="7" stroke="#3E3A34" stroke-width="4" stroke-linecap="round"/><path d="M20 18 A32 32 0 0 1 36 5" fill="none" stroke="#B7A27B" stroke-width="2" stroke-dasharray="4 4"/>' + kaders.e;
    if (w === 't_d') return kaders.s + paal(6) + paal(80) + '<line x1="17" y1="23" x2="44" y2="10" stroke="#3E3A34" stroke-width="4" stroke-linecap="round"/><line x1="79" y1="23" x2="52" y2="10" stroke="#3E3A34" stroke-width="4" stroke-linecap="round"/>' + kaders.e;
    if (w === 't_sl') return kaders.s + '<rect x="26" y="18" width="54" height="10" rx="3" fill="#3E3A34"/><line x1="34" y1="19" x2="34" y2="27" stroke="#5A554C" stroke-width="1.5"/><line x1="44" y1="19" x2="44" y2="27" stroke="#5A554C" stroke-width="1.5"/><line x1="54" y1="19" x2="54" y2="27" stroke="#5A554C" stroke-width="1.5"/><line x1="64" y1="19" x2="64" y2="27" stroke="#5A554C" stroke-width="1.5"/><line x1="20" y1="36" x2="6" y2="36" stroke="#8A6A3C" stroke-width="2.5" stroke-linecap="round"/><path d="M10 32 L5 36 L10 40" fill="none" stroke="#8A6A3C" stroke-width="2.5" stroke-linecap="round"/>' + kaders.e;
    if (w === 't_sr') return kaders.s + '<rect x="16" y="18" width="54" height="10" rx="3" fill="#3E3A34"/><line x1="24" y1="19" x2="24" y2="27" stroke="#5A554C" stroke-width="1.5"/><line x1="34" y1="19" x2="34" y2="27" stroke="#5A554C" stroke-width="1.5"/><line x1="44" y1="19" x2="44" y2="27" stroke="#5A554C" stroke-width="1.5"/><line x1="54" y1="19" x2="54" y2="27" stroke="#5A554C" stroke-width="1.5"/><line x1="76" y1="36" x2="90" y2="36" stroke="#8A6A3C" stroke-width="2.5" stroke-linecap="round"/><path d="M86 32 L91 36 L86 40" fill="none" stroke="#8A6A3C" stroke-width="2.5" stroke-linecap="round"/>' + kaders.e;
    if (w === 't_w') return kaders.s + '<text x="48" y="32" text-anchor="middle" font-size="28" fill="#8A6A3C" font-family="var(--font-display)">?</text>' + kaders.e;
    if (w === 'p_s') return pln.s + '<rect x="14" y="8" width="18" height="30" rx="3" fill="#9C9184" stroke="#55504A" stroke-width="2"/><rect x="16" y="10" width="14" height="8" rx="2" fill="#B3A99B"/>' + pln.e;
    if (w === 'p_b') return pln.s + '<rect x="12" y="8" width="22" height="30" rx="3" fill="#9C9184" stroke="#55504A" stroke-width="2"/><rect x="16" y="18" width="14" height="4" rx="2" fill="#3E3A34"/>' + pln.e;
    if (w === 'p_p') return pln.s + '<rect x="10" y="6" width="26" height="34" rx="3" fill="#9C9184" stroke="#55504A" stroke-width="2"/><rect x="15" y="16" width="16" height="14" rx="2" fill="none" stroke="#3E3A34" stroke-width="2"/><line x1="23" y1="16" x2="23" y2="30" stroke="#3E3A34" stroke-width="1.5"/>' + pln.e;
    if (w === 'p_z') return pln.s + '<rect x="11" y="5" width="24" height="7" rx="2" fill="#C9BFAD" stroke="#55504A" stroke-width="1.8"/><rect x="16" y="12" width="14" height="22" fill="#B8AC9C" stroke="#55504A" stroke-width="1.8"/><rect x="9" y="34" width="28" height="7" rx="2" fill="#C9BFAD" stroke="#55504A" stroke-width="1.8"/>' + pln.e;
    if (w === 'p_g') return pln.s + '<rect x="13" y="8" width="20" height="30" rx="3" fill="none" stroke="#B0A692" stroke-width="2" stroke-dasharray="5 4"/>' + pln.e;
    if (w === 'k_h') return kln.s + '<path d="M14 20 L41 6 L68 20" fill="none" stroke="#55504A" stroke-width="2.5" stroke-linejoin="round"/><rect x="20" y="20" width="42" height="17" fill="#D8D2C6" stroke="#55504A" stroke-width="2"/><rect x="36" y="26" width="10" height="11" fill="#8A8070"/>' + kln.e;
    if (w === 'k_m') return kln.s + '<rect x="6" y="10" width="70" height="24" rx="3" fill="#DCD4C6" stroke="#8A8070" stroke-width="1.8"/><line x1="6" y1="22" x2="76" y2="22" stroke="#8A8070" stroke-width="1.2"/><line x1="24" y1="10" x2="24" y2="22" stroke="#8A8070" stroke-width="1.2"/><line x1="42" y1="10" x2="42" y2="22" stroke="#8A8070" stroke-width="1.2"/><line x1="60" y1="10" x2="60" y2="22" stroke="#8A8070" stroke-width="1.2"/><line x1="15" y1="22" x2="15" y2="34" stroke="#8A8070" stroke-width="1.2"/><line x1="33" y1="22" x2="33" y2="34" stroke="#8A8070" stroke-width="1.2"/><line x1="51" y1="22" x2="51" y2="34" stroke="#8A8070" stroke-width="1.2"/><line x1="69" y1="22" x2="69" y2="34" stroke="#8A8070" stroke-width="1.2"/>' + kln.e;
    if (w === 'k_v') return kln.s + '<line x1="8" y1="22" x2="74" y2="22" stroke="#8A8070" stroke-width="2.5"/><rect x="12" y="8" width="7" height="28" rx="2" fill="#C9BFAD" stroke="#8A8070" stroke-width="1.5"/><rect x="26" y="8" width="7" height="28" rx="2" fill="#C9BFAD" stroke="#8A8070" stroke-width="1.5"/><rect x="40" y="8" width="7" height="28" rx="2" fill="#C9BFAD" stroke="#8A8070" stroke-width="1.5"/><rect x="54" y="8" width="7" height="28" rx="2" fill="#C9BFAD" stroke="#8A8070" stroke-width="1.5"/><rect x="66" y="8" width="7" height="28" rx="2" fill="#C9BFAD" stroke="#8A8070" stroke-width="1.5"/>' + kln.e;
    if (w === 'k_a') return kln.s + '<line x1="8" y1="22" x2="74" y2="22" stroke="#B0A692" stroke-width="2.5" stroke-dasharray="8 6"/><rect x="14" y="8" width="7" height="28" rx="2" fill="#E6DFD2" stroke="#B0A692" stroke-width="1.5" stroke-dasharray="3 3"/><rect x="34" y="8" width="7" height="28" rx="2" fill="#E6DFD2" stroke="#B0A692" stroke-width="1.5" stroke-dasharray="3 3"/><rect x="54" y="8" width="7" height="28" rx="2" fill="#E6DFD2" stroke="#B0A692" stroke-width="1.5" stroke-dasharray="3 3"/>' + kln.e;
    if (w === 'k_g') return kln.s + '<rect x="8" y="10" width="66" height="24" rx="5" fill="none" stroke="#B0A692" stroke-width="2" stroke-dasharray="6 5"/>' + kln.e;
    return '';
  };

  /* Keuzetegels met pictogram en vinkje */
  const KeuzePlaat = p => /*#__PURE__*/React.createElement("div", {
    key: p.name,
    "data-veld": p.name,
    className: p.aandacht ? 'pl-aandacht' : undefined,
    style: {
      marginBottom: 24
    }
  }, /*#__PURE__*/React.createElement("div", {
    style: {
      fontFamily: 'var(--font-label)',
      fontSize: 11,
      fontWeight: 600,
      letterSpacing: '0.18em',
      textTransform: 'uppercase',
      color: 'var(--text-heading)',
      marginBottom: 10
    }
  }, t(p.label)), /*#__PURE__*/React.createElement("div", {
    style: {
      display: 'grid',
      gridTemplateColumns: 'repeat(auto-fit, minmax(140px, 1fr))',
      gap: 10
    }
  }, p.options.map(o => {
    const val = o[0], ic = o[1];
    const sel = data[p.name] === val;
    return /*#__PURE__*/React.createElement("button", {
      key: val,
      type: "button",
      onClick: () => set(p.name, sel ? undefined : val),
      style: {
        position: 'relative',
        textAlign: 'center',
        cursor: 'pointer',
        padding: '16px 10px 13px',
        borderRadius: 'var(--radius-md)',
        border: sel ? '2px solid var(--accent)' : '1px solid var(--line-on-light)',
        background: sel ? 'rgba(138,106,60,0.07)' : '#fff',
        fontFamily: 'var(--font-sans)',
        color: 'var(--text-heading)'
      }
    }, /*#__PURE__*/React.createElement("span", {
      dangerouslySetInnerHTML: {
        __html: miniIcoon(ic)
      }
    }), /*#__PURE__*/React.createElement("span", {
      style: {
        display: 'block',
        marginTop: 9,
        fontSize: 13.5,
        lineHeight: 1.3,
        fontWeight: sel ? 600 : 400
      }
    }, t(val)), sel ? /*#__PURE__*/React.createElement("span", {
      style: {
        position: 'absolute',
        top: -9,
        right: -9,
        width: 24,
        height: 24,
        borderRadius: '50%',
        background: 'var(--accent)',
        color: '#fff',
        fontSize: 13,
        display: 'inline-flex',
        alignItems: 'center',
        justifyContent: 'center',
        boxShadow: '0 1px 4px rgba(20,28,21,0.25)'
      }
    }, "✓") : null);
  })));
  // Hellingbeeld met twee panelen: vooraanzicht (links naar rechts) en
  // zijaanzicht (naar de poort toe). Tekent live mee met de antwoorden.
  // Hellingbeelden per vraag: vooraanzicht (links naar rechts) en zijaanzicht
  // (naar de poort toe). Elk paneel staat bij zijn eigen vraag en tekent live mee.
  const hellingSvgLR = () => hellingTweeluikLR();
  const hellingSvgNaarPoort = () => hellingTweeluikPoort();
  /* Voorbeeldbeeld bij een vraag. Bewust geen kaartlook: een gestippeld kader
     met een onderschrift maakt duidelijk dat dit uitleg is en geen keuze
     (feedback 2026-08-28). */
  const Uitlegbeeld = svg => /*#__PURE__*/React.createElement("figure", {
    "aria-hidden": "true",
    style: {
      margin: '0 0 14px',
      padding: '10px 10px 6px',
      background: 'rgba(20,28,21,0.025)',
      borderRadius: 'var(--radius-md)',
      border: '1px dashed var(--line-on-light)',
      pointerEvents: 'none'
    }
  }, /*#__PURE__*/React.createElement("div", {
    dangerouslySetInnerHTML: {
      __html: svg
    }
  }), /*#__PURE__*/React.createElement("figcaption", {
    style: {
      display: 'flex',
      alignItems: 'center',
      justifyContent: 'center',
      gap: 6,
      marginTop: 2,
      fontFamily: 'var(--font-sans)',
      fontSize: 12,
      color: 'var(--text-muted)'
    }
  }, /*#__PURE__*/React.createElement("span", {
    style: {
      display: 'inline-flex',
      width: 15,
      height: 15,
      borderRadius: '50%',
      border: '1px solid var(--text-muted)',
      fontSize: 9.5,
      fontWeight: 700,
      alignItems: 'center',
      justifyContent: 'center',
      flex: '0 0 auto'
    }
  }, "i"), t('Ter verduidelijking. Kies hieronder wat bij uw situatie past.')));
  /* Een klant mag tot vier modellen naast elkaar laten ramen, met dezelfde
     afmetingen (vraag 2026-11-05). Het eerste model blijft in data.model staan
     zodat de leadfiche en de bestaande e2e tests ongewijzigd blijven werken. */
  const MAX_MODELLEN = 4;
  const gekozenModellen = Array.isArray(data.modellen) && data.modellen.length
    ? data.modellen
    : (data.model ? [{ naam: data.model, groep: data.modelStijl }] : []);
  const bewaarModellen = lijst => {
    set('modellen', lijst.length > 1 ? lijst : undefined);
    set('model', lijst.length ? lijst[0].naam : undefined);
    set('modelStijl', lijst.length ? lijst[0].groep : undefined);
  };
  const kiesModel = (naam, groep) => {
    if (!naam) { bewaarModellen([]); return; }
    const plaats = gekozenModellen.findIndex(m => m.naam === naam);
    if (plaats >= 0) { bewaarModellen(gekozenModellen.filter((_, i) => i !== plaats)); return; }
    if (gekozenModellen.length >= MAX_MODELLEN) return;
    bewaarModellen(gekozenModellen.concat([{ naam: naam, groep: groep || undefined }]));
  };
  const ModelBlok = () => {
    if (!data.typePoort || !modelAanbod.length) return null;
    const alle = [];
    modelAanbod.forEach(g => g.modellen.forEach(m => alle.push({
      naam: m.naam,
      foto: m.foto,
      groep: g.naam
    })));
    const meerdereGroepen = modelAanbod.length > 1;
    const zichtbaar = !meerdereGroepen || modelStijlFilter === 'Alle' ? alle : alle.filter(m => m.groep === modelStijlFilter);
    const lijstItem = (naam, groep, sel) => /*#__PURE__*/React.createElement("button", {
      key: 'li_' + (groep || '') + (naam || 'geen'),
      type: "button",
      onClick: () => {
        kiesModel(naam, groep);
        setModelLijstOpen(false);
      },
      style: {
        display: 'block',
        width: '100%',
        textAlign: 'left',
        border: 0,
        cursor: 'pointer',
        background: sel ? 'rgba(138,106,60,0.1)' : 'none',
        borderRadius: 'var(--radius-sm, 6px)',
        padding: '10px 12px',
        fontFamily: 'var(--font-sans)',
        fontSize: 15,
        fontWeight: sel ? 600 : 400,
        color: 'var(--text-heading)'
      }
    }, naam || '');
    return /*#__PURE__*/React.createElement("div", {
      key: 'modelblok',
      "data-veld": "model",
      style: {
        marginBottom: 22
      }
    }, /*#__PURE__*/React.createElement("label", {
      style: labelSt
    }, t('Model'), /*#__PURE__*/React.createElement("span", {
      style: {
        color: 'var(--accent)'
      }
    }, " *")), /*#__PURE__*/React.createElement("div", {
      style: {
        display: 'flex',
        gap: 10,
        flexWrap: 'wrap',
        alignItems: 'stretch'
      }
    }, /*#__PURE__*/React.createElement("div", {
      "data-modellijst": "1",
      style: {
        position: 'relative',
        flex: '1 1 240px'
      }
    }, /*#__PURE__*/React.createElement("button", {
      type: "button",
      "aria-haspopup": "listbox",
      "aria-expanded": modelLijstOpen,
      onClick: () => setModelLijstOpen(v => !v),
      style: Object.assign({}, inputSt, {
        cursor: 'pointer',
        textAlign: 'left',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'space-between',
        gap: 10
      })
    }, /*#__PURE__*/React.createElement("span", {
      style: {
        color: gekozenModellen.length ? 'var(--text-heading)' : 'var(--text-muted)'
      }
    }, gekozenModellen.length === 0
      ? t('Kies een model')
      : (gekozenModellen.length >= MAX_MODELLEN
          ? t('Vier modellen gekozen, het maximum')
          : t('Nog een model toevoegen'))), /*#__PURE__*/React.createElement("span", {
      "aria-hidden": "true",
      style: {
        color: 'var(--text-muted)',
        fontSize: 11,
        transform: modelLijstOpen ? 'rotate(180deg)' : 'none',
        transition: 'transform 0.15s ease',
        flex: '0 0 auto'
      }
    }, /* Hallmark polish: thin chevron instead of a solid triangle glyph. */ React.createElement("svg", {
    width: 10,
    height: 10,
    viewBox: "0 0 10 10",
    focusable: "false",
    style: { display: 'block' }
  }, React.createElement("path", {
    d: "M2 3.5l3 3 3-3",
    fill: "none",
    stroke: "currentColor",
    strokeWidth: 1.5,
    strokeLinecap: "round",
    strokeLinejoin: "round"
  })))), modelLijstOpen ? /*#__PURE__*/React.createElement("div", {
      role: "listbox",
      style: {
        position: 'absolute',
        top: '100%',
        left: 0,
        right: 0,
        zIndex: 211,
        marginTop: 6,
        background: 'var(--surface-paper)',
        border: '1px solid var(--line-on-light)',
        borderRadius: 'var(--radius-md)',
        boxShadow: 'var(--shadow-md)',
        maxHeight: 320,
        overflowY: 'auto',
        padding: 6
      }
    }, meerdereGroepen ? modelAanbod.map(g => [/*#__PURE__*/React.createElement("div", {
      key: 'kop_' + g.naam,
      style: {
        fontFamily: 'var(--font-label)',
        fontSize: 10.5,
        fontWeight: 600,
        letterSpacing: '0.16em',
        textTransform: 'uppercase',
        color: 'var(--accent-label, var(--accent))',
        padding: '10px 12px 4px'
      }
    }, t(g.naam))].concat(g.modellen.map(m => lijstItem(m.naam, g.naam, gekozenModellen.some(k => k.naam === m.naam))))) : modelAanbod[0].modellen.map(m => lijstItem(m.naam, null, gekozenModellen.some(k => k.naam === m.naam)))) : null), /*#__PURE__*/React.createElement("button", {
      type: "button",
      onClick: () => setModelKiezerOpen(v => !v),
      style: {
        cursor: 'pointer',
        border: '1px solid var(--accent)',
        background: modelKiezerOpen ? 'rgba(138,106,60,0.1)' : 'none',
        color: 'var(--accent)',
        fontFamily: 'var(--font-sans)',
        fontSize: 14.5,
        fontWeight: 600,
        padding: '0 18px',
        borderRadius: 'var(--radius-md)',
        flex: '0 0 auto'
      }
    }, modelKiezerOpen ? t('Sluit de fotokiezer') : t("Kies met foto's"))),
      gekozenModellen.length ? /*#__PURE__*/React.createElement("div", {
        style: { display: 'flex', flexWrap: 'wrap', gap: 8, marginTop: 10 }
      }, gekozenModellen.map((m, i) => /*#__PURE__*/React.createElement("span", {
        key: 'gek_' + m.naam,
        style: {
          display: 'inline-flex', alignItems: 'center', gap: 8,
          border: '1px solid var(--accent)', background: 'rgba(138,106,60,0.08)',
          borderRadius: 999, padding: '6px 8px 6px 14px',
          fontFamily: 'var(--font-sans)', fontSize: 14.5, color: 'var(--text-heading)'
        }
      }, /*#__PURE__*/React.createElement("span", null, (i + 1) + '. ' + m.naam),
        /*#__PURE__*/React.createElement("button", {
          type: "button",
          "aria-label": t('Model weghalen') + ': ' + m.naam,
          onClick: () => kiesModel(m.naam, m.groep),
          style: {
            border: 0, background: 'none', cursor: 'pointer', lineHeight: 1,
            fontSize: 17, color: 'var(--text-muted)', padding: '0 4px'
          }
        }, '\u00d7')))) : null,
      gekozenModellen.length ? /*#__PURE__*/React.createElement("p", {
        style: {
          margin: '8px 0 0', fontFamily: 'var(--font-sans)', fontSize: 13.5,
          color: 'var(--text-muted)'
        }
      }, gekozenModellen.length === 1
        ? t('U mag tot vier modellen naast elkaar laten ramen. De afmetingen hieronder gelden dan voor alle gekozen modellen.')
        : '') : null,
      errors.model && !data.model ? /*#__PURE__*/React.createElement("div", {
      style: errSt
    }, t(errors.model)) : null, modelKiezerOpen ? /*#__PURE__*/React.createElement("div", {
      onClick: function (e) { if (e.target === e.currentTarget) setModelKiezerOpen(false); },
      style: {
        position: 'fixed',
        inset: 0,
        zIndex: 2147483000,
        background: 'rgba(32,24,15,0.5)',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        padding: 20
      }
    }, /*#__PURE__*/React.createElement("div", {
      role: "dialog",
      "aria-modal": "true",
      "aria-label": t('Kies een model'),
      onClick: function (e) { e.stopPropagation(); },
      style: {
        position: 'relative',
        width: 'min(900px, 100%)',
        maxHeight: '88vh',
        overflowY: 'auto',
        background: 'var(--surface-paper, #fff)',
        border: '1px solid var(--line-on-light)',
        borderRadius: 'var(--radius-lg, 16px)',
        boxShadow: '0 24px 70px rgba(20,16,10,0.38)',
        padding: '18px 20px 22px'
      }
    }, /*#__PURE__*/React.createElement("div", {
      style: {
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'space-between',
        gap: 12,
        marginBottom: 14
      }
    }, /*#__PURE__*/React.createElement("h3", {
      style: {
        margin: 0,
        fontFamily: 'var(--font-heading, var(--font-sans))',
        fontSize: 18,
        fontWeight: 600,
        color: 'var(--text-heading)'
      }
    }, t('Kies een model')), /*#__PURE__*/React.createElement("button", {
      type: "button",
      "aria-label": t('Sluiten'),
      onClick: function () { setModelKiezerOpen(false); },
      style: {
        cursor: 'pointer',
        border: '1px solid var(--line-on-light)',
        background: 'var(--surface-paper, #fff)',
        color: 'var(--text-muted)',
        width: 34,
        height: 34,
        borderRadius: '50%',
        fontSize: 18,
        lineHeight: 1,
        display: 'inline-flex',
        alignItems: 'center',
        justifyContent: 'center',
        flex: '0 0 auto'
      }
    }, '×')), meerdereGroepen ? /*#__PURE__*/React.createElement("div", {
      style: {
        display: 'flex',
        flexWrap: 'wrap',
        gap: 8,
        marginBottom: 12
      }
    }, ['Alle'].concat(modelAanbod.map(g => g.naam)).map(naam => /*#__PURE__*/React.createElement("button", {
      key: naam,
      type: "button",
      onClick: () => setModelStijlFilter(naam),
      style: {
        cursor: 'pointer',
        border: '1px solid ' + (modelStijlFilter === naam ? 'var(--accent)' : 'var(--line-on-light)'),
        background: modelStijlFilter === naam ? 'rgba(138,106,60,0.12)' : 'none',
        color: modelStijlFilter === naam ? 'var(--text-heading)' : 'var(--text-muted)',
        fontFamily: 'var(--font-sans)',
        fontSize: 13,
        fontWeight: modelStijlFilter === naam ? 600 : 400,
        padding: '7px 14px',
        borderRadius: 999
      }
    }, t(naam)))) : null, /*#__PURE__*/React.createElement("div", {
      style: {
        display: 'grid',
        gridTemplateColumns: 'repeat(auto-fill, minmax(150px, 1fr))',
        gap: 10,
        maxHeight: 380,
        overflowY: 'auto',
        paddingRight: 4
      }
    }, zichtbaar.map(m => {
      const sel = data.model === m.naam;
      return /*#__PURE__*/React.createElement("button", {
        key: (m.groep || '') + m.naam,
        type: "button",
        onClick: () => {
          kiesModel(m.naam, m.groep);
          setModelKiezerOpen(false);
        },
        style: {
          position: 'relative',
          cursor: 'pointer',
          textAlign: 'center',
          padding: 8,
          borderRadius: 'var(--radius-md)',
          border: sel ? '2px solid var(--accent)' : '1px solid var(--line-on-light)',
          background: sel ? 'rgba(138,106,60,0.07)' : '#fff',
          fontFamily: 'var(--font-sans)',
          color: 'var(--text-heading)'
        }
      }, /*#__PURE__*/React.createElement("img", {
        src: m.foto,
        alt: m.naam,
        loading: "lazy",
        style: {
          width: '100%',
          aspectRatio: '4 / 3',
          objectFit: 'cover',
          display: 'block',
          borderRadius: 8
        }
      }), /*#__PURE__*/React.createElement("span", {
        style: {
          display: 'block',
          marginTop: 7,
          fontSize: 13,
          lineHeight: 1.3,
          fontWeight: sel ? 600 : 400
        }
      }, m.naam), sel ? /*#__PURE__*/React.createElement("span", {
        style: {
          position: 'absolute',
          top: -9,
          right: -9,
          width: 24,
          height: 24,
          borderRadius: '50%',
          background: 'var(--accent)',
          color: '#fff',
          fontSize: 13,
          display: 'inline-flex',
          alignItems: 'center',
          justifyContent: 'center',
          boxShadow: '0 1px 4px rgba(20,28,21,0.25)'
        }
      }, "✓") : null);
    })))) : null);
  };
  const Toneel = () => /*#__PURE__*/React.createElement("div", {
    key: 'situatietoneel',
    style: {
      marginBottom: 4
    }
  }, /*#__PURE__*/React.createElement("div", {
    style: {
      display: 'flex',
      alignItems: 'center',
      gap: 9,
      background: 'rgba(20,28,21,0.05)',
      border: '1px solid var(--line-on-light-soft)',
      borderRadius: 8,
      padding: '10px 14px',
      fontFamily: 'var(--font-sans)',
      fontSize: 14,
      color: 'var(--text-body)',
      marginBottom: 10
    }
  }, /*#__PURE__*/React.createElement("span", {
    "aria-hidden": "true",
    style: {
      display: 'inline-flex',
      width: 18,
      height: 18,
      borderRadius: '50%',
      border: '1.5px solid var(--text-muted)',
      color: 'var(--text-muted)',
      fontSize: 11,
      fontWeight: 700,
      alignItems: 'center',
      justifyContent: 'center',
      flex: '0 0 auto'
    }
  }, "i"), t('U kijkt vanaf de straat naar uw woning.')), /*#__PURE__*/React.createElement("div", {
    style: {
      border: '1px solid var(--line-on-light)',
      borderRadius: 'var(--radius-md)',
      background: '#fff',
      padding: '6px 6px 0'
    },
    dangerouslySetInnerHTML: {
      __html: situatieSvg()
    }
  }), /*#__PURE__*/React.createElement("div", {
    style: {
      display: 'flex',
      flexWrap: 'wrap',
      gap: '6px 20px',
      marginTop: 9,
      fontFamily: 'var(--font-sans)',
      fontSize: 12.5,
      color: 'var(--text-muted)',
      alignItems: 'center'
    },
    dangerouslySetInnerHTML: {
      __html: [
        '<svg width="15" height="15" viewBox="0 0 15 15"><rect x="1" y="1" width="13" height="13" rx="3" fill="#9C9184" stroke="#55504A"/></svg> ' + t('Paal'),
        '<svg width="26" height="10" viewBox="0 0 26 10"><rect x="1" y="2" width="24" height="6" rx="3" fill="#3E3A34"/></svg> ' + t('Poortvleugel'),
        '<svg width="30" height="12" viewBox="0 0 30 12"><line x1="2" y1="6" x2="22" y2="6" stroke="#B7A27B" stroke-width="2" stroke-dasharray="4 4"/><path d="M22 2 L28 6 L22 10" fill="none" stroke="#B7A27B" stroke-width="2"/></svg> ' + t('Draairichting'),
        '<svg width="15" height="15" viewBox="0 0 15 15"><rect x="1" y="1" width="13" height="13" rx="3" fill="#EDE6D8" stroke="#DCD5C6"/></svg> ' + t('Oprit'),
        '<svg width="15" height="15" viewBox="0 0 15 15"><rect x="1" y="1" width="13" height="13" rx="3" fill="#DCD4C6" stroke="#B8AE9C"/></svg> ' + t('Muur of afsluiting')
      ].map(x => '<span style="display:inline-flex;align-items:center;gap:6px">' + x + '</span>').join('')
    }
  }));
  const verzend = () => {
    const req = {
      voornaam: 'Gelieve uw voornaam in te vullen.',
      naam: 'Gelieve uw naam in te vullen.',
      email: 'Gelieve uw emailadres in te vullen.',
      telefoon: 'Gelieve uw telefoonnummer in te vullen.',
      adres: 'Gelieve uw straat en huisnummer in te vullen.',
      stad: 'Gelieve uw stad of gemeente in te vullen.',
      postcode: 'Gelieve uw postcode in te vullen.'
    };
    if (data.klantType === 'bedrijf') {
      req.bedrijfsnaam = 'Gelieve de bedrijfsnaam in te vullen.';
      req.btwNummer = 'Gelieve het btw nummer in te vullen.';
    }
    // De klant kiest bewust een model; zo heeft hij onze modellen gezien en
    // krijgen wij geen vrijblijvende aanvragen (feedback 2026-09-13).
    if (service === 'poorten') req.model = 'Gelieve een model te kiezen.';
    const e = {};
    Object.keys(req).forEach(k => {
      if (!data[k] || !String(data[k]).trim()) e[k] = req[k];
    });
    if (data.email && !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(data.email)) e.email = 'Gelieve een geldig emailadres in te vullen.';
    if (data.telefoon && !e.telefoon && !window.plGeldigTelefoon(data.telefoon)) e.telefoon = 'Gelieve een geldig telefoonnummer in te vullen, bijvoorbeeld +32 15 43 21 11.';
    if (data.klantType === 'bedrijf' && !e.btwNummer && plBtw.ongeldig) e.btwNummer = 'Dit btw nummer is niet gekend in VIES. Kijk het nummer na.';
    setErrors(e);
    if (Object.keys(e).length > 0) {
      // Naast de melding per veld ook een duidelijke balk, zodat een ontbrekend
      // telefoonnummer of emailadres niet ongemerkt blijft (feedback 2026-09-13).
      const aantal = Object.keys(e).length;
      setFout(aantal === 1 ? t('Er ontbreekt nog een verplicht gegeven. Wij hebben uw telefoonnummer en emailadres nodig om u de prijsraming te bezorgen.') : t('Er ontbreken nog verplichte gegevens. Wij hebben uw telefoonnummer en emailadres nodig om u de prijsraming te bezorgen.'));
      const eerste = Object.keys(req).find(k => e[k]);
      if (eerste) {
        if (window.plSchudVeld) window.plSchudVeld(eerste);
        try {
          const vak = document.querySelector('[data-veld="' + eerste + '"]');
          if (vak && vak.scrollIntoView) vak.scrollIntoView({
            behavior: 'smooth',
            block: 'center'
          });
        } catch (f) {}
      }
      return;
    }
    setFout('');
    const contactKeys = ['voornaam', 'naam', 'email', 'telefoon', 'adres', 'stad', 'postcode'];
    const specifiek = {};
    Object.keys(data).forEach(k => {
      if (contactKeys.indexOf(k) < 0 && k !== 'opmerkingen' && k !== 'timing' && k !== 'klantType' && k !== 'bedrijfsnaam' && k !== 'btwNummer') specifiek[k] = data[k];
    });
    // De extra modellen zijn objecten; als leesbare regel naar de leadfiche.
    if (Array.isArray(data.modellen) && data.modellen.length > 1) {
      specifiek.modellen = data.modellen.map((m, i) => (i + 1) + '. ' + m.naam).join('  ·  ');
    } else {
      delete specifiek.modellen;
    }
    const aanvraag = {
      dienst: service,
      specifiek: specifiek,
      opmerkingen: data.opmerkingen || '',
      contact: {
        voornaam: data.voornaam,
        naam: data.naam,
        email: data.email,
        telefoon: data.telefoon,
        adres: data.adres,
        stad: data.stad,
        postcode: data.postcode
      },
      datum: new Date().toISOString()
    };
    /* ====== KOPPELPUNT: verstuur naar het Poortland ERP leadendpoint via poortland_erp_lead.js. ====== */
    const wizardGegevens = {
      stappen: [{
        titel: 'Type aanvraag',
        velden: [{
          label: 'Dienst',
          waarde: String(service || '')
        }]
      }, {
        titel: 'Details',
        velden: Object.keys(specifiek).map(k => ({
          label: k,
          waarde: String(specifiek[k])
        }))
      }]
    };
    const timingCodes = {
      'Zo snel mogelijk': 'zo-snel',
      'Binnen drie maanden': '3-maand',
      'Binnen zes maanden': '6-maand',
      'Nog in oriëntatie': 'orientatie'
    };
    const velden = {
      klantType: data.klantType || 'particulier',
      taal: data.taal || window.plStandaardTaal(),
      bedrijfsnaam: data.klantType === 'bedrijf' ? data.bedrijfsnaam || '' : '',
      btwNummer: data.klantType === 'bedrijf' ? data.btwNummer || '' : '',
      naam: data.naam || '',
      voornaam: data.voornaam || '',
      email: data.email || '',
      telefoon: data.telefoon || '',
      straat: data.adres || '',
      postcode: data.postcode || '',
      gemeente: data.stad || '',
      typeAanvraag: service === 'automatisering' ? 'automatisatie' : service || '',
      gewensteTiming: timingCodes[data.timing] || '',
      vraag: aanvraag.opmerkingen || ''
    };
    const eind = (window.POORTLAND_ERP || {}).leadEndpoint;
    if (!eind || !window.poortlandVerstuurLead) {
      if (window.console) console.log('Poortland aanvraag prijsraming', aanvraag);
      setStep(klaarStap);
      return;
    }
    setBezig(true);
    setFout('');
    window.poortlandVerstuurLead({
      endpoint: eind,
      soort: 'offerteaanvraag',
      velden: velden,
      wizardGegevens: wizardGegevens,
      fotos: fotos
    }).then(() => {
      setStep(klaarStap);
    }).catch(err => {
      setFout(err && err.message || 'Versturen mislukt. Probeer later opnieuw of bel ons op 015 43 21 11.');
    }).then(() => {
      setBezig(false);
    });
  };
  if (!open) return null;
  // Poortofferte telt vier stappen: details, bovenaanzicht, contact, klaar.
  const contactStap = service === 'poorten' ? 5 : 3;
  const klaarStap = contactStap + 1;
  const stapNr = Math.min(step, contactStap);
  return /*#__PURE__*/React.createElement("div", {
    role: "dialog",
    "aria-modal": "true",
    "aria-label": "Prijsraming aanvragen",
    onClick: close,
    style: {
      position: 'fixed',
      inset: 0,
      background: 'rgba(15,22,15,0.55)',
      zIndex: 200,
      display: 'flex',
      alignItems: 'center',
      justifyContent: 'center',
      padding: '24px 16px',
      overflowY: 'auto'
    }
  }, /*#__PURE__*/React.createElement("div", {
    onClick: e => e.stopPropagation(),
    style: {
      width: '100%',
      maxWidth: 660,
      maxHeight: '90vh',
      // Elke stap is zo hoog als zijn inhoud, hoogstens 90vh en dan scrollt de stap (Tom 8 dec).
      background: 'var(--surface-paper)',
      borderRadius: 12,
      boxShadow: 'var(--shadow-lg)',
      margin: 'auto',
      overflow: 'hidden',
      display: 'flex',
      flexDirection: 'column'
    }
  }, /*#__PURE__*/React.createElement("div", {
    style: {
      flex: '0 0 auto',
      display: 'flex',
      alignItems: 'center',
      justifyContent: 'space-between',
      padding: '18px 24px',
      borderBottom: '1px solid var(--line-on-light-soft)'
    }
  }, /*#__PURE__*/React.createElement("div", {
    style: {
      fontFamily: 'var(--font-label)',
      fontSize: 11,
      fontWeight: 600,
      letterSpacing: '0.18em',
      textTransform: 'uppercase',
      color: 'var(--accent-label, var(--accent))'
    }
  }, step <= contactStap ? t('Stap') + ' ' + stapNr + ' ' + t('van') + ' ' + contactStap : t('Klaar')), /*#__PURE__*/React.createElement("button", {
    onClick: close,
    "aria-label": "Sluiten",
    style: {
      background: 'none',
      border: 0,
      cursor: 'pointer',
      fontSize: 30,
      lineHeight: 1,
      color: 'var(--text-muted)',
      padding: '0 4px'
    }
  }, "×")), /*#__PURE__*/React.createElement("div", {
    ref: scrollRef,
    onScroll: meetScroll,
    style: {
      flex: '1 1 auto',
      overflowY: 'auto',
      padding: '26px 24px 28px'
    }
  }, step === 1 ? /*#__PURE__*/React.createElement("div", null, /*#__PURE__*/React.createElement("h2", {
    style: titelSt
  }, t('Waarvoor wenst u een prijsraming aan te vragen?')), /*#__PURE__*/React.createElement("p", {
    style: {
      fontFamily: 'var(--font-sans)',
      fontSize: 15.5,
      color: 'var(--text-muted)',
      margin: '10px 0 22px'
    }
  }, t('Kies hieronder waarvoor u ons wil contacteren.')), /*#__PURE__*/React.createElement("div", {
    style: {
      display: 'grid',
      gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))',
      gap: 14
    }
  }, [['poorten', 'Poorten', 'Nieuwe poort op maat'], ['overkappingen', 'Overkapping', 'Terras, carport of pergola'], ['automatisering', 'Automatisering', 'Bestaande poort automatiseren'], ['onderhoud', 'Onderhoud', 'Nazorg en herstelling']].map(([k, lbl, d, uit]) => uit ? /*#__PURE__*/React.createElement("div", {
    key: k,
    "aria-disabled": "true",
    style: {
      position: 'relative',
      textAlign: 'left',
      background: 'rgba(20,28,21,0.05)',
      border: '1px dashed var(--line-on-light)',
      borderRadius: 'var(--radius-md)',
      padding: '20px',
      cursor: 'not-allowed'
    }
  }, /*#__PURE__*/React.createElement("span", {
    style: {
      display: 'inline-block',
      marginBottom: 12,
      background: 'var(--accent)',
      color: '#fff',
      fontFamily: 'var(--font-sans)',
      fontWeight: 700,
      fontSize: 11,
      letterSpacing: '0.08em',
      textTransform: 'uppercase',
      padding: '5px 11px',
      borderRadius: 999,
      whiteSpace: 'nowrap'
    }
  }, t('Binnenkort online')), /*#__PURE__*/React.createElement("div", {
    style: {
      fontFamily: 'var(--font-display)',
      fontSize: 22,
      color: 'var(--text-muted)',
      opacity: 0.75
    }
  }, t(lbl)), /*#__PURE__*/React.createElement("div", {
    style: {
      fontFamily: 'var(--font-sans)',
      fontSize: 13.5,
      color: 'var(--text-muted)',
      marginTop: 5,
      opacity: 0.75
    }
  }, t(d))) : /*#__PURE__*/React.createElement("button", {
    key: k,
    onClick: () => kies(k),
    style: {
      textAlign: 'left',
      cursor: 'pointer',
      background: '#fff',
      border: '1px solid var(--line-on-light)',
      borderRadius: 'var(--radius-md)',
      padding: '20px',
      transition: 'border-color var(--dur), transform var(--dur)'
    },
    onMouseEnter: e => {
      e.currentTarget.style.borderColor = 'var(--accent)';
      e.currentTarget.style.transform = 'translateY(-2px)';
    },
    onMouseLeave: e => {
      e.currentTarget.style.borderColor = 'var(--line-on-light)';
      e.currentTarget.style.transform = 'none';
    }
  }, /*#__PURE__*/React.createElement("div", {
    style: {
      fontFamily: 'var(--font-display)',
      fontSize: 22,
      color: 'var(--text-heading)'
    }
  }, t(lbl)), /*#__PURE__*/React.createElement("div", {
    style: {
      fontFamily: 'var(--font-sans)',
      fontSize: 13.5,
      color: 'var(--text-muted)',
      marginTop: 5
    }
  }, t(d)))))) : null, step === 2 && service === 'poorten' ? /*#__PURE__*/React.createElement("div", null, /*#__PURE__*/React.createElement("h2", {
    style: titelSt
  }, t('Prijsraming voor een poort')), /*#__PURE__*/React.createElement("div", {
    style: {
      height: 18
    }
  }), Keuze({
    label: 'Type poort',
    name: 'typePoort',
    kolommen: 2,
    hoog: true,
    options: ['Massief houten poort', 'Stalen poort', 'Aluminium poort', 'Combinatie hout en metaal']
  }), ModelBlok(), /*#__PURE__*/React.createElement("div", {
    style: {
      display: 'grid',
      gridTemplateColumns: '1fr',
      rowGap: 14
    }
  }, Field({
    label: 'Totale opening breedte in cm',
    name: 'breedte',
    placeholder: '',
    inputMode: 'numeric',
    meterHulp: true,
    required: true
  }), Field({
    label: 'Zijhoogte in cm',
    name: 'zijhoogte',
    placeholder: '',
    inputMode: 'numeric',
    meterHulp: true,
    required: true
  }))) : null, step === 3 && service === 'poorten' ? /*#__PURE__*/React.createElement("div", null, /*#__PURE__*/React.createElement("h2", {
    style: titelSt
  }, t('Uitvoering en omgeving')), /*#__PURE__*/React.createElement("div", {
    style: {
      height: 18
    }
  }), /*#__PURE__*/React.createElement("label", {
    style: labelSt
  }, t('Als u voor de poort staat, loopt de oprit dan op of af van links naar rechts?')), Uitlegbeeld(hellingSvgLR()), Keuze({
    name: 'hellingLinksRechts',
    options: ['Vlak', 'Licht hellend', 'Sterk hellend']
  }), Keuze({
    label: 'Type bediening',
    name: 'bediening',
    options: ['Manueel', 'Automatisch']
  }), Keuze({
    label: 'Ondergrond aan de poort',
    name: 'ondergrond',
    kolommen: 3,
    options: ['Klinker', 'Kasseien', 'Asfalt', 'Beton', 'Kiezel of dolomiet', 'Volle grond']
  })) : null, step === 4 && service === 'poorten' ? /*#__PURE__*/React.createElement("div", null, RadioKeuze({
    label: 'Type opening',
    name: 'typeOpening',
    options: ['Enkele draaipoort', 'Dubbele draaipoort', 'Schuifpoort']
  }), RadioKeuze({
    label: 'Paal aan de poort',
    name: 'paal',
    options: ['Standaardpaal', 'Brievenbuspaal', 'Pakjespaal met brievenbus', 'Zuil', 'Geen paal']
  })) : null, step === 2 && service === 'overkappingen' ? /*#__PURE__*/React.createElement("div", null, /*#__PURE__*/React.createElement("h2", {
    style: titelSt
  }, t('Prijsraming voor een overkapping')), /*#__PURE__*/React.createElement("div", {
    style: {
      height: 18
    }
  }), /*#__PURE__*/React.createElement("div", {
    "data-veld": "uitvoering",
    style: {
      marginBottom: 22
    }
  }, /*#__PURE__*/React.createElement("label", {
    style: labelSt
  }, t('Uitvoering')), /*#__PURE__*/React.createElement("div", {
    style: {
      display: 'grid',
      gridTemplateColumns: 'repeat(auto-fit, minmax(190px, 1fr))',
      gap: 10
    }
  }, [['Aanbouw', 'Tegen de woning of een gebouw', /*#__PURE__*/React.createElement("svg", {
    key: "a",
    viewBox: "0 0 64 44",
    width: "76",
    height: "52",
    fill: "none",
    stroke: "currentColor",
    strokeWidth: "2.5",
    strokeLinecap: "round",
    strokeLinejoin: "round",
    "aria-hidden": "true"
  }, /*#__PURE__*/React.createElement("path", {
    d: "M10 4 V40",
    stroke: "var(--accent-rust)"
  }), /*#__PURE__*/React.createElement("path", {
    d: "M10 12 L54 18"
  }), /*#__PURE__*/React.createElement("path", {
    d: "M52 18 V40"
  }), /*#__PURE__*/React.createElement("path", {
    d: "M4 40 H60",
    opacity: "0.35"
  }))], ['Vrijstaand', 'Los in de tuin of op het terras', /*#__PURE__*/React.createElement("svg", {
    key: "v",
    viewBox: "0 0 64 44",
    width: "76",
    height: "52",
    fill: "none",
    stroke: "currentColor",
    strokeWidth: "2.5",
    strokeLinecap: "round",
    strokeLinejoin: "round",
    "aria-hidden": "true"
  }, /*#__PURE__*/React.createElement("path", {
    d: "M8 14 H56"
  }), /*#__PURE__*/React.createElement("path", {
    d: "M12 14 V40"
  }), /*#__PURE__*/React.createElement("path", {
    d: "M52 14 V40"
  }), /*#__PURE__*/React.createElement("path", {
    d: "M4 40 H60",
    opacity: "0.35"
  }))]].map(([naam, sub, figuur]) => {
    const sel = data.uitvoering === naam;
    return /*#__PURE__*/React.createElement("button", {
      key: naam,
      type: "button",
      onClick: () => {
        set('uitvoering', naam);
        if (naam === 'Aanbouw' && data.wanden === '3') set('wanden', '');
      },
      style: {
        textAlign: 'center',
        cursor: 'pointer',
        padding: '18px 16px 16px',
        borderRadius: 'var(--radius-md)',
        border: sel ? '2px solid var(--accent)' : '1px solid var(--line-on-light)',
        background: sel ? 'rgba(138,106,60,0.08)' : '#fff',
        color: sel ? 'var(--accent)' : 'var(--text-muted)'
      }
    }, figuur, /*#__PURE__*/React.createElement("span", {
      style: {
        display: 'block',
        fontFamily: 'var(--font-sans)',
        fontSize: 15.5,
        fontWeight: sel ? 600 : 500,
        color: 'var(--text-heading)',
        marginTop: 10
      }
    }, t(naam)), /*#__PURE__*/React.createElement("span", {
      style: {
        display: 'block',
        fontFamily: 'var(--font-sans)',
        fontSize: 12.5,
        color: 'var(--text-muted)',
        marginTop: 3
      }
    }, t(sub)));
  }))), Field({
    label: 'Lengte in cm',
    name: 'lengte',
    placeholder: 'Bijvoorbeeld: 500',
    inputMode: 'numeric',
    meterHulp: true
  }), Field({
    label: 'Breedte in cm',
    name: 'breedte',
    placeholder: 'Bijvoorbeeld: 300',
    inputMode: 'numeric',
    meterHulp: true
  }), Field({
    label: 'Hoogte in cm',
    name: 'hoogte',
    placeholder: 'Bijvoorbeeld: 250',
    inputMode: 'numeric',
    meterHulp: true
  }), Keuze({
    label: 'Aantal wanden',
    name: 'wanden',
    min: 100,
    options: data.uitvoering === 'Vrijstaand' ? ['Geen', '1', '2', '3'] : ['Geen', '1', '2']
  }), Keuze({
    label: 'Glazen schuifwand',
    name: 'glazenSchuifwand',
    options: ['Ja', 'Nee']
  }), Keuze({
    label: 'Zonnewerend glas',
    name: 'zonnewerendGlas',
    options: ['Ja', 'Nee']
  }), Area({
    label: 'Heeft u nog extra informatie of wensen?',
    name: 'opmerkingen',
    placeholder: 'Bijvoorbeeld: gewenste kleur, materiaal, plaatsing, bestaande situatie, enz.'
  })) : null, step === 2 && service === 'automatisering' ? /*#__PURE__*/React.createElement("div", null, /*#__PURE__*/React.createElement("h2", {
    style: titelSt
  }, t('Prijsraming voor automatisering van een bestaande poort')), /*#__PURE__*/React.createElement("p", {
    style: {
      fontFamily: 'var(--font-sans)',
      fontSize: 15,
      lineHeight: 1.6,
      color: 'var(--text-body)',
      margin: '12px 0 20px'
    }
  }, t('U wenst een bestaande poort te laten automatiseren. Vul hieronder zoveel mogelijk gegevens in over uw poort. We nemen daarna contact met u op voor verdere informatie.')), Area({
    label: 'Gegevens van uw poort',
    name: 'autoBeschrijving',
    rows: 3,
    placeholder: 'Bijvoorbeeld: waar de poort staat, afmetingen, materiaal, huidige bediening, enz.'
  }), Keuze({
    label: 'Type poort indien gekend',
    name: 'typePoort',
    options: ['Schuifpoort', 'Draaipoort', 'Sectionale poort']
  }), Area({
    label: 'Heeft u nog extra informatie of wensen?',
    name: 'opmerkingen',
    placeholder: 'Bijvoorbeeld: afmetingen, leeftijd van de poort, bestaande motor, problemen, gewenste bediening, enz.'
  })) : null, step === 2 && service === 'onderhoud' ? /*#__PURE__*/React.createElement("div", null, /*#__PURE__*/React.createElement("h2", {
    style: titelSt
  }, t('Onderhoud aanvragen')), /*#__PURE__*/React.createElement("div", {
    style: {
      background: 'rgba(138,106,60,0.08)',
      borderLeft: '3px solid var(--accent)',
      padding: '12px 16px',
      margin: '14px 0 20px',
      fontFamily: 'var(--font-sans)',
      fontSize: 14,
      lineHeight: 1.55,
      color: 'var(--text-body)'
    }
  }, t('Onderhoud aan automatisering is enkel mogelijk bij geautomatiseerde poorten. Heeft u een manuele poort zonder motor, dan is een onderhoud niet van toepassing.')), Field({
    label: 'Bouwjaar van de poort indien gekend',
    name: 'bouwjaar',
    placeholder: 'Bijvoorbeeld: 2018',
    inputMode: 'numeric'
  }), Field({
    label: 'Type of merk van de motor indien gekend',
    name: 'typeMotor',
    placeholder: 'Bijvoorbeeld: merk of type motor'
  }), Area({
    label: 'Beschrijf kort waarvoor u onderhoud wenst',
    name: 'opmerkingen',
    placeholder: 'Bijvoorbeeld: poort opent moeilijk, afstandsbediening werkt niet, jaarlijks onderhoud, lawaai, storing, enz.'
  })) : null, step === contactStap ? /*#__PURE__*/React.createElement("div", null, /*#__PURE__*/React.createElement("h2", {
    style: titelSt
  }, t('Uw gegevens')), /*#__PURE__*/React.createElement("p", {
    style: {
      fontFamily: 'var(--font-sans)',
      fontSize: 15,
      color: 'var(--text-muted)',
      margin: '10px 0 22px'
    }
  }, t('Laat hieronder uw gegevens achter. We contacteren u zo snel mogelijk om uw aanvraag te bespreken.')), /*#__PURE__*/React.createElement("div", {
    style: {
      marginBottom: 20
    }
  }, /*#__PURE__*/React.createElement("label", {
    style: labelSt
  }, t('Type klant')), /*#__PURE__*/React.createElement("div", {
    style: {
      display: 'flex',
      gap: 6,
      padding: 4,
      borderRadius: 'var(--radius-md)',
      border: '1px solid var(--line-on-light)',
      background: '#fff'
    }
  }, ['particulier', 'bedrijf'].map(tk => /*#__PURE__*/React.createElement("button", {
    type: "button",
    key: tk,
    onClick: () => set('klantType', tk),
    style: {
      flex: 1,
      padding: '10px 12px',
      borderRadius: 'var(--radius-sm)',
      border: 0,
      cursor: 'pointer',
      fontFamily: 'var(--font-sans)',
      fontSize: 15,
      fontWeight: 600,
      background: (data.klantType || 'particulier') === tk ? 'var(--accent)' : 'transparent',
      color: (data.klantType || 'particulier') === tk ? '#fff' : 'var(--text-body)'
    }
  }, tk === 'particulier' ? t('Particulier') : t('Bedrijf'))))), data.klantType === 'bedrijf' ? /*#__PURE__*/React.createElement("div", {
    style: {
      display: 'grid',
      gridTemplateColumns: '1fr 1fr',
      gap: '0 16px'
    }
  }, Field({
    label: 'Bedrijfsnaam',
    name: 'bedrijfsnaam',
    required: true
  }), Field({
    label: 'Btw nummer',
    name: 'btwNummer',
    required: true,
    placeholder: 'BE 0123 456 789'
  })) : null, data.klantType === 'bedrijf' && !errors.btwNummer ? window.plBtwStatus(plBtw, false) : null, /*#__PURE__*/React.createElement("div", {
    style: {
      display: 'grid',
      gridTemplateColumns: '1fr 1fr',
      gap: '0 16px'
    }
  }, Field({
    label: 'Voornaam',
    name: 'voornaam',
    required: true
  }), Field({
    label: 'Naam',
    name: 'naam',
    required: true
  })), Field({
    label: 'Emailadres',
    name: 'email',
    type: 'email',
    required: true,
    placeholder: ''
  }), Field({
    label: 'Telefoonnummer',
    name: 'telefoon',
    type: 'tel',
    required: true,
    placeholder: ''
  }), Field({
    label: 'Straat en huisnummer',
    name: 'adres',
    required: true,
    placeholder: ''
  }), /*#__PURE__*/React.createElement("div", {
    style: {
      display: 'grid',
      gridTemplateColumns: '1fr 1fr',
      gap: '0 16px'
    }
  }, Field({
    label: 'Postcode',
    name: 'postcode',
    required: true,
    inputMode: 'numeric',
    placeholder: ''
  }), Field({
    label: 'Stad of gemeente',
    name: 'stad',
    required: true,
    placeholder: ''
  })), window.plGemeenteKeuze(plPc, data.stad, false), window.plTaalKeuze(data.taal || window.plStandaardTaal(), v => set('taal', v)), /*#__PURE__*/React.createElement("div", {
    style: {
      marginBottom: 4
    }
  }, /*#__PURE__*/React.createElement("label", {
    style: labelSt
  }, t("Foto's toevoegen"), " ", /*#__PURE__*/React.createElement("span", {
    style: {
      background: 'var(--accent)',
      color: '#fff',
      fontFamily: 'var(--font-label)',
      fontSize: 10,
      fontWeight: 700,
      letterSpacing: '0.1em',
      textTransform: 'uppercase',
      padding: '3px 8px',
      borderRadius: 999,
      verticalAlign: 'middle'
    }
  }, t('Sterk aangeraden'))), /*#__PURE__*/React.createElement("p", {
    style: {
      fontFamily: 'var(--font-sans)',
      fontSize: 13.5,
      lineHeight: 1.55,
      color: 'var(--text-body)',
      margin: '-2px 0 10px'
    }
  }, t('')), /*#__PURE__*/React.createElement("label", {
    style: {
      position: 'relative',
      display: 'flex',
      alignItems: 'center',
      justifyContent: 'space-between',
      gap: 12,
      border: '2px dashed var(--accent)',
      borderRadius: 'var(--radius-md)',
      padding: '16px',
      cursor: 'pointer',
      background: 'rgba(138,106,60,0.06)'
    }
  }, /*#__PURE__*/React.createElement("span", {
    style: {
      fontFamily: 'var(--font-sans)',
      fontSize: 15,
      color: fotos.length ? 'var(--text-body)' : 'var(--text-muted)'
    }
  }, fotos.length ? fotos.length + " " + t('bestand(en) geselecteerd') : t("Sleep of kies foto's van de plek")), /*#__PURE__*/React.createElement("span", {
    style: {
      fontFamily: 'var(--font-label)',
      fontSize: 10.5,
      fontWeight: 700,
      letterSpacing: '0.12em',
      textTransform: 'uppercase',
      background: 'var(--accent)',
      color: '#fff',
      padding: '10px 16px',
      borderRadius: 999,
      flex: '0 0 auto'
    }
  }, t('Kies bestand'), ""), /*#__PURE__*/React.createElement("input", {
    type: "file",
    accept: "image/*",
    multiple: true,
    onChange: e => setFotos(e.target.files ? Array.prototype.slice.call(e.target.files, 0, 5) : []),
    style: {
      /* Hallmark polish: visually hidden but reachable by keyboard (was display: none). */
      position: 'absolute',
      width: 1,
      height: 1,
      opacity: 0,
      overflow: 'hidden'
    }
  }))), service === 'poorten' ? Area({
    label: 'Heeft u nog extra informatie of wensen?',
    name: 'opmerkingen',
    placeholder: ''
  }) : null) : null, step === klaarStap ? /*#__PURE__*/React.createElement("div", {
    style: {
      textAlign: 'center',
      padding: '20px 0 12px'
    }
  }, /*#__PURE__*/React.createElement("div", {
    style: {
      width: 60,
      height: 60,
      borderRadius: '50%',
      background: 'rgba(138,106,60,0.12)',
      color: 'var(--accent)',
      display: 'inline-flex',
      alignItems: 'center',
      justifyContent: 'center',
      fontSize: 30,
      margin: '0 auto 18px'
    }
  }, "✓"), /*#__PURE__*/React.createElement("h2", {
    style: titelSt
  }, t('Bedankt voor uw aanvraag')), /*#__PURE__*/React.createElement("p", {
    style: {
      fontFamily: 'var(--font-sans)',
      fontSize: 16,
      lineHeight: 1.6,
      color: 'var(--text-body)',
      maxWidth: '46ch',
      margin: '14px auto 0'
    }
  }, t('We hebben uw aanvraag goed ontvangen. U ontvangt zo snel mogelijk een vrijblijvende prijsraming en wij nemen persoonlijk contact met u op.'))) : null), fout ? /*#__PURE__*/React.createElement("div", {
    role: "alert",
    style: {
      flex: '0 0 auto',
      padding: '12px 24px',
      color: 'var(--accent-rust)',
      fontFamily: 'var(--font-sans)',
      fontSize: 13.5,
      borderTop: '1px solid var(--line-on-light-soft)'
    }
  }, fout) : null, /*#__PURE__*/React.createElement("div", {
    style: {
      flex: '0 0 auto',
      display: 'flex',
      alignItems: 'center',
      justifyContent: 'space-between',
      gap: 12,
      padding: '18px 24px',
      borderTop: '1px solid var(--line-on-light-soft)',
      flexWrap: 'wrap'
    }
  }, /*#__PURE__*/React.createElement("div", null, step >= 2 && step <= contactStap ? /*#__PURE__*/React.createElement("button", {
    onClick: () => setStep(step - 1),
    style: terugSt
  }, t('Terug')) : null), kanScrollen && step >= 2 && step <= contactStap ? /*#__PURE__*/React.createElement("div", {
    className: "pl-scrollhint",
    onClick: () => {
      const el = scrollRef.current;
      if (el) el.scrollBy({
        top: el.clientHeight * 0.7,
        behavior: 'smooth'
      });
    },
    style: {
      textAlign: 'center',
      color: 'var(--accent)',
      fontFamily: 'var(--font-sans)',
      fontSize: 11.5,
      fontWeight: 600,
      letterSpacing: '0.04em'
    }
  }, t('Scroll naar beneden'), /*#__PURE__*/React.createElement("span", {
    "aria-hidden": "true",
    dangerouslySetInnerHTML: {
      __html: '<svg width="18" height="9" viewBox="0 0 18 9"><path d="M1.5 1 L9 7.5 L16.5 1" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"/></svg><svg width="18" height="9" viewBox="0 0 18 9"><path d="M1.5 1 L9 7.5 L16.5 1" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"/></svg>'
    }
  })) : null, /*#__PURE__*/React.createElement("div", null, step === 1 ? /*#__PURE__*/React.createElement("button", {
    onClick: close,
    style: terugSt
  }, t('Annuleren')) : null, step >= 2 && step < contactStap ? /*#__PURE__*/React.createElement("button", {
    onClick: () => {
      // Het model is verplicht bij een poortaanvraag: zonder keuze blijven we
      // op stap 2 staan met een duidelijke melding (feedback 2026-09-13).
      if (step === 2 && service === 'poorten') {
        // Model, breedte en zijhoogte zijn alle drie nodig om te kunnen ramen.
        // Zonder maten is een prijs onmogelijk (vraag 2026-11-05).
        const getal = v => {
          const n = parseFloat(String(v == null ? '' : v).replace(',', '.'));
          return isFinite(n) && n > 0 ? n : null;
        };
        const tekort = {};
        if (!data.model) tekort.model = 'Gelieve een model te kiezen.';
        if (!getal(data.breedte)) tekort.breedte = 'Vul de breedte in, in centimeter.';
        if (!getal(data.zijhoogte)) tekort.zijhoogte = 'Vul de zijhoogte in, in centimeter.';
        const namen = Object.keys(tekort);
        if (namen.length) {
          setErrors(e => Object.assign({}, e, tekort));
          setFout(tekort.model
            ? t('Kies eerst een model en vul de breedte en de zijhoogte in. Bekijk gerust onze modellen met de fotokiezer.')
            : t('Vul de breedte en de zijhoogte in, anders kunnen wij geen prijs berekenen.'));
          if (window.plSchudVeld) window.plSchudVeld(namen[0]);
          return;
        }
      }
      setFout('');
      setStep(step + 1);
    },
    style: primair
  }, t('Volgende')) : null, step === contactStap ? /*#__PURE__*/React.createElement("button", {
    onClick: verzend,
    disabled: bezig,
    style: bezig ? Object.assign({}, primair, {
      opacity: 0.6
    }) : primair
  }, bezig ? t('Bezig met verzenden') : t('Prijsraming aanvragen')) : null, step === klaarStap ? /*#__PURE__*/React.createElement("button", {
    onClick: closeReset,
    style: primair
  }, t('Sluiten')) : null))));
}

/* ---- Premium categoriepagina (Metalen, Houten, Combinatie) ---- */
function CatIcoon({
  name
}) {
  const paden = {
    maat: /*#__PURE__*/React.createElement("path", {
      d: "M3 8h18v8H3z M7 8v3 M11 8v4 M15 8v3 M19 8v4"
    }),
    schild: /*#__PURE__*/React.createElement("path", {
      d: "M12 3l7 3v5c0 4.4-3 7.4-7 8.5-4-1.1-7-4.1-7-8.5V6z M9 12l2 2 4-4"
    }),
    atelier: /*#__PURE__*/React.createElement("path", {
      d: "M14 3l7 7-3 3-2-2-6 6-3-1-1-3 6-6-2-2z"
    }),
    afstand: /*#__PURE__*/React.createElement("path", {
      d: "M9 3h6v4H9z M12 7v3 M6 10h12v11H6z M12 15v2"
    })
  };
  return /*#__PURE__*/React.createElement("svg", {
    width: "30",
    height: "30",
    viewBox: "0 0 24 24",
    fill: "none",
    stroke: "var(--accent)",
    strokeWidth: 1.5,
    strokeLinecap: "round",
    strokeLinejoin: "round",
    "aria-hidden": "true"
  }, paden[name] || paden.maat);
}
function CatVink() {
  return /*#__PURE__*/React.createElement("svg", {
    width: "16",
    height: "16",
    viewBox: "0 0 24 24",
    fill: "none",
    stroke: "var(--accent)",
    strokeWidth: 2.2,
    strokeLinecap: "round",
    strokeLinejoin: "round",
    "aria-hidden": "true"
  }, /*#__PURE__*/React.createElement("path", {
    d: "M5 12l4 4 10-11"
  }));
}
function CatChip({
  label
}) {
  // Puur informatieve stijllabels, bewust niet klikbaar.
  return /*#__PURE__*/React.createElement("span", {
    "aria-hidden": "true",
    style: {
      fontFamily: 'var(--font-sans)',
      fontSize: 13.5,
      padding: '9px 16px',
      borderRadius: 999,
      color: 'var(--stone-200)',
      border: '1px solid var(--line-on-dark-soft)',
      cursor: 'default',
      pointerEvents: 'none',
      userSelect: 'none'
    }
  }, label);
}
var CAT_TROEVEN = ['Belgisch maatwerk', 'Duurzame afwerking', 'Professionele plaatsing'];
var CAT_VOORDELEN = [{
  icon: 'maat',
  titel: 'Volledig op maat',
  tekst: 'Elke poort wordt ontworpen op maat van uw woning, oprit en dagelijks gebruik.'
}, {
  icon: 'schild',
  titel: 'Beschermd en duurzaam',
  tekst: 'Een zorgvuldige afwerking beschermt uw poort tegen weer en slijtage.'
}, {
  icon: 'atelier',
  titel: 'Eigen atelier',
  tekst: 'Ontworpen, gemaakt en met de hand afgewerkt onder een dak.'
}, {
  icon: 'afstand',
  titel: 'Manueel of automatisch',
  tekst: 'Bedien uw poort met de hand of laat ze volledig automatiseren.'
}];
var CAT_CHIPS = ['Klassiek', 'Modern', 'Landelijk', 'Minimalistisch', 'Gesloten', 'Halfopen'];
var CAT_MATERIAAL_TEKST = 'Wij stemmen elke poort af op de architectuur van uw woning, de beschikbare ruimte, de gewenste privacy en uitstraling en de manier waarop u de poort wil bedienen. Zo krijgt u geen standaardmodel maar een poort die echt bij uw thuis past.';
var CAT_TYPES = {
  draai: {
    titel: 'Draaipoort',
    punten: ['Klassieke en elegante opening', 'Opent naar binnen of naar buiten', 'Ideaal wanneer er voldoende vrije ruimte is']
  },
  schuif: {
    titel: 'Schuifpoort',
    punten: ['Schuift zijdelings open langs de oprit', 'Ideaal bij een korte of hellende oprit', 'Ruimtebesparend en praktisch in gebruik']
  }
};
var CAT_AUTO = {
  titel: 'Comfortabel en veilig automatisch openen',
  tekst: 'Bedien uw poort met een afstandsbediening, een codeklavier, de parlofoon of uw smartphone. Poortland automatiseert nieuwe en bestaande poorten met betrouwbare FAAC aandrijvingen.',
  voordelen: ['Veilige toegang tot uw oprit', 'Eenvoudige bediening voor iedereen', 'Integratie met video parlofoon', 'Onderhoud en service door een eigen team'],
  beeld: 'media/aluminium-poort.jpg'
};
var CAT_PROCES = [{
  n: '01',
  titel: 'Advies en opmeting',
  tekst: 'Wij komen ter plaatse, luisteren naar uw wensen en meten alles nauwkeurig op.'
}, {
  n: '02',
  titel: 'Ontwerp en materiaalkeuze',
  tekst: 'U ontvangt een ontwerp op maat met de juiste materialen, stijl en afwerking.'
}, {
  n: '03',
  titel: 'Productie in het atelier',
  tekst: 'Uw poort wordt in eigen atelier gemaakt, gelast en met de hand afgewerkt.'
}, {
  n: '04',
  titel: 'Plaatsing en afstelling',
  tekst: 'Onze eigen plaatsers monteren de poort en stellen alles zorgvuldig af.'
}];
var CAT_FILTERS = ['Alle', 'Modern', 'Klassiek', 'Hout', 'Metaal'];

/* Basisnaam per model voor de filters: varianten zoals "met plaat" of codes
   zoals DV en ESR vallen weg (Veluwe dubbele cirkel wordt Veluwe), maar echte
   tweedelige namen blijven heel (Loch Lomond). */
var MODEL_STOPWOORDEN = {
  met: 1,
  zonder: 1,
  recht: 1,
  ronde: 1,
  dubbele: 1,
  special: 1,
  plane: 1,
  perfo: 1,
  laser: 1,
  vlak: 1,
  volle: 1,
  combi: 1,
  glas: 1,
  ligna: 1,
  open: 1,
  type: 1,
  staal: 1,
  boog: 1,
  cirkel: 1,
  cirkels: 1,
  middenstijl: 1,
  plaat: 1,
  punt: 1,
  punten: 1,
  sides: 1,
  side: 1,
  futuris: 1
};
function modelBasisKaart(labels) {
  var tokens = {};
  labels.forEach(function (l) {
    tokens[l] = l.replace(/\s*\(\d+\)\s*$/, '').split(/\s+/).filter(Boolean);
  });
  function codeachtig(w) {
    return /^[A-Z0-9+°().\/-]+$/.test(w) || !!MODEL_STOPWOORDEN[w.toLowerCase()];
  }
  var kaart = {};
  labels.forEach(function (l) {
    var eigen = tokens[l];
    var basis = [eigen[0] || l];
    while (true) {
      var idx = basis.length;
      var pref = basis.join(' ').toLowerCase();
      var groep = labels.filter(function (a) {
        return tokens[a].slice(0, idx).join(' ').toLowerCase() === pref;
      });
      var volgend = null,
        ok = groep.length > 0 && !!eigen[idx];
      groep.forEach(function (a) {
        var t = tokens[a][idx];
        if (!t || codeachtig(t)) {
          ok = false;
          return;
        }
        if (volgend === null) volgend = t.toLowerCase();else if (t.toLowerCase() !== volgend) ok = false;
      });
      if (ok) basis.push(eigen[idx]);else break;
    }
    kaart[l] = basis.join(' ');
  });
  return kaart;
}
function CategoriePagina({
  onNav,
  data
}) {
  const d = data || {};
  const {
    Reveal,
    SectieKop,
    FAQ,
    CTASectie
  } = window;
  const [filter, setFilter] = React.useState('Alle');
  // Start op de eerste tab die al foto's heeft (lege tabs blijven bereikbaar).
  const [modelTab, setModelTab] = React.useState(() => {
    const i = (d.productenGroepen || []).findIndex(g => (g.types || []).some(t => t.foto));
    return i >= 0 ? i : 0;
  });
  const [modelType, setModelType] = React.useState('Alle');
  const [modelFilterOpen, setModelFilterOpen] = React.useState(false);
  const [aluOpen, setAluOpen] = React.useState(false);
  // Stapsgewijs tonen (best practice op mobiel en desktop) in plaats van eindeloos scrollen.
  // 8 per keer vult de rijen netjes op elke breedte (deelt door 4, 2 en 1 kolom).
  const MODEL_STAP = 8;
  const [modelLimiet, setModelLimiet] = React.useState(MODEL_STAP);
  // Gepubliceerde ERP foto's van dit poorttype met een modelnaam hangen
  // automatisch naast dat model in de juiste tab (TS-17, realisaties).
  const [erpFotos, setErpFotos] = React.useState([]);
  React.useEffect(() => {
    const url = window.POORTLAND_ERP && window.POORTLAND_ERP.contentUrl;
    if (!url || !d.erpPoortType) return;
    let actief = true;
    fetch(url, {
      cache: 'no-store'
    }).then(r => r.ok ? r.json() : null).then(j => {
      if (!actief || !j || !j.fotos) return;
      // Materiaal moet kloppen met deze pagina; stijl en naam sturen de plaatsing.
      setErpFotos(j.fotos.filter(f => f && f.poortType === d.erpPoortType && f.url));
    }).catch(() => {/* stil falen: de catalogus blijft gewoon staan */});
    return () => {
      actief = false;
    };
  }, [d]);
  const modelGroepen = React.useMemo(() => {
    const basis = d.productenGroepen || [];
    if (!erpFotos.length) return basis;
    // Tolerante vergelijking: kleine letters, 'sier' weg, enkel letters en cijfers.
    // Zo matcht 'Klassiek met sierpunten' met 'Klassiek met punten' enzovoort.
    const nrm = s => String(s || '').toLowerCase().replace(/sier/g, '').replace(/[^a-z0-9]/g, '');
    const kopie = basis.map(g => ({
      tab: g.tab,
      types: (g.types || []).slice()
    }));
    const eersteGevuld = kopie.findIndex(g => (g.types || []).some(t => t.foto));
    erpFotos.forEach(f => {
      const naam = String(f.modelNaam || '').trim();
      const stijl = nrm(f.poortStijl);
      const nieuw = {
        naam: naam,
        foto: f.url,
        alt: f.alt || (naam ? 'Realisatie van model ' + naam + ' door Poortland' : 'Realisatie van Poortland'),
        erp: true
      };
      // 1. Plaats in de tab die met de stijl overeenkomt.
      let doelTab = stijl ? kopie.findIndex(g => nrm(g.tab) === stijl) : -1;
      if (doelTab >= 0) {
        const g = kopie[doelTab];
        let laatste = -1;
        if (naam) {
          const dn = naam.toLowerCase();
          for (let i = 0; i < g.types.length; i++) {
            const b = String(g.types[i].naam || '').toLowerCase();
            if (b === dn || b.indexOf(dn + ' ') === 0) laatste = i;
          }
        }
        if (laatste >= 0) g.types.splice(laatste + 1, 0, nieuw);else g.types.push(nieuw);
        return;
      }
      // 2. Geen stijlmatch: plaats naast een gelijknamig model, ongeacht de tab.
      if (naam) {
        const dn = naam.toLowerCase();
        for (let gi = 0; gi < kopie.length; gi++) {
          const g = kopie[gi];
          let laatste = -1;
          for (let i = 0; i < g.types.length; i++) {
            const b = String(g.types[i].naam || '').toLowerCase();
            if (b === dn || b.indexOf(dn + ' ') === 0) laatste = i;
          }
          if (laatste >= 0) {
            g.types.splice(laatste + 1, 0, nieuw);
            return;
          }
        }
      }
      // 3. Laatste redmiddel: toon de foto in de eerste gevulde tab zodat hij niet verdwijnt.
      if (eersteGevuld >= 0) kopie[eersteGevuld].types.push(nieuw);
    });
    return kopie;
  }, [d, erpFotos]);
  // Platte modellen (houten en combinatie): geen tabs, enkel filterknoppen.
  const platBasis = d.modellenPlat && d.modellenPlat.length ? d.modellenPlat : null;
  const platLijst = React.useMemo(() => {
    if (!platBasis) return null;
    const lijst = platBasis.slice();
    erpFotos.forEach(f => {
      const naam = String(f.modelNaam || '').trim();
      const nieuw = {
        naam: naam,
        foto: f.url,
        alt: f.alt || (naam ? 'Realisatie van model ' + naam + ' door Poortland' : 'Realisatie van Poortland'),
        erp: true
      };
      if (naam) {
        const dn = naam.toLowerCase();
        let laatste = -1;
        for (let i = 0; i < lijst.length; i++) {
          const b = String(lijst[i].naam || '').toLowerCase();
          if (b === dn || b.indexOf(dn + ' ') === 0) laatste = i;
        }
        if (laatste >= 0) {
          lijst.splice(laatste + 1, 0, nieuw);
          return;
        }
      }
      lijst.push(nieuw);
    });
    return lijst;
  }, [d, erpFotos]);
  const heeftModellen = !!d.productenGroepen || !!platBasis;
  const modelGroep = modelGroepen[modelTab] || {};
  const modelTypes = platBasis ? platLijst || [] : modelGroep.types || [];
  const modelKaart = modelBasisKaart(modelTypes.filter(t => t.naam).map(t => t.naam));
  const modelChips = Object.keys(modelKaart).map(k => modelKaart[k]).filter((v, i, a) => a.indexOf(v) === i).sort((a, b) => a.localeCompare(b, 'nl'));
  const modelZichtbaar = modelType === 'Alle' ? modelTypes : modelTypes.filter(t => modelKaart[t.naam] === modelType);
  React.useEffect(() => {
    if (d.title) document.title = d.title;
    if (window.scrollTo) window.scrollTo(0, 0);
  }, [d]);
  const offerte = () => window.dispatchEvent(new CustomEvent('pl-offerte-open'));
  const galRef = React.useRef(null);
  const scrollGal = dir => {
    if (galRef.current) galRef.current.scrollBy({
      left: dir * 400,
      behavior: 'smooth'
    });
  };
  const troeven = d.troeven || CAT_TROEVEN;
  const voordelen = d.voordelen || CAT_VOORDELEN;
  const chips = d.chips || CAT_CHIPS;
  const types = d.poorttypes || CAT_TYPES;
  const auto = d.automatisering || CAT_AUTO;
  const proces = d.proces || CAT_PROCES;
  const bc = {
    background: 'none',
    border: 0,
    padding: 0,
    cursor: 'pointer',
    fontFamily: 'var(--font-sans)',
    fontSize: 13,
    color: 'var(--text-muted)'
  };
  // Het kruimelpad staat sinds 2026-11-09 centraal in de app, zie Kruimelpad.
  return /*#__PURE__*/React.createElement("div", null, /*#__PURE__*/React.createElement("section", {
    style: {
      background: 'var(--surface-ground)',
      color: 'var(--text-on-dark)',
      padding: '74px 44px'
    }
  }, /*#__PURE__*/React.createElement("div", {
    className: "pl-split",
    style: {
      maxWidth: 1320,
      margin: '0 auto',
      display: 'grid',
      gridTemplateColumns: '1.02fr 0.98fr',
      gap: 60,
      // Boven uitlijnen in plaats van in het midden: bij een titel over twee
      // regels schoof de eyebrow anders omhoog en stond massief houten poorten
      // hoger dan de twee andere (gemeld 2026-11-09).
      alignItems: 'start'
    }
  }, /*#__PURE__*/React.createElement(Reveal, null, /*#__PURE__*/React.createElement(SEyebrow, {
    dark: true,
    style: {
      marginBottom: 20
    }
  }, t(d.eyebrow), " ", t('op maat')), /*#__PURE__*/React.createElement("h1", {
    style: {
      fontFamily: 'var(--font-display)',
      fontWeight: 500,
      // Meeschalend, een vaste 64 liep bij de langste titel uit het kader.
      fontSize: 'clamp(38px, 4.4vw, 64px)',
      lineHeight: 1.03,
      letterSpacing: '-0.01em',
      color: 'var(--stone-100)',
      margin: 0
    }
  }, t(d.h1)), /*#__PURE__*/React.createElement("p", {
    style: {
      fontFamily: 'var(--font-sans)',
      fontSize: 18.5,
      lineHeight: 1.6,
      color: 'var(--stone-300)',
      maxWidth: '46ch',
      margin: '24px 0 30px'
    }
  }, t(d.introKort)), /*#__PURE__*/React.createElement("div", {
    style: {
      display: 'flex',
      gap: 16,
      flexWrap: 'wrap',
      marginBottom: 30
    }
  }, /*#__PURE__*/React.createElement(SButton, {
    variant: "primary",
    arrow: true,
    as: "button",
    onClick: offerte
  }, t('Vraag een prijsraming aan')), /*#__PURE__*/React.createElement(SButton, {
    variant: "ghost",
    dark: true,
    arrow: true,
    as: "button",
    onClick: () => window.dispatchEvent(new CustomEvent('pl-advies-open'))
  }, t('Doe de poortkeuzetest'))), /*#__PURE__*/React.createElement("div", {
    style: {
      display: 'flex',
      gap: 26,
      flexWrap: 'wrap'
    }
  }, troeven.map(tr => /*#__PURE__*/React.createElement("div", {
    key: tr,
    style: {
      display: 'flex',
      alignItems: 'center',
      gap: 9
    }
  }, /*#__PURE__*/React.createElement(CatVink, null), /*#__PURE__*/React.createElement("span", {
    style: {
      fontFamily: 'var(--font-sans)',
      fontSize: 14,
      color: 'var(--stone-200)'
    }
  }, t(tr)))))), /*#__PURE__*/React.createElement(Reveal, {
    delay: 80
  }, /*#__PURE__*/React.createElement("div", {
    style: {
      position: 'relative',
      borderRadius: 10,
      overflow: 'hidden',
      aspectRatio: '3 / 2',
      boxShadow: 'var(--shadow-lg)'
    }
  }, /*#__PURE__*/React.createElement("img", {
    src: d.heroBeeld,
    alt: d.h1,
    style: {
      width: '100%',
      height: '100%',
      objectFit: 'cover',
      display: 'block'
    }
  }), /*#__PURE__*/React.createElement("div", {
    style: {
      position: 'absolute',
      left: 18,
      bottom: 18,
      background: 'rgba(251,248,241,0.94)',
      borderRadius: 999,
      padding: '9px 16px',
      fontFamily: 'var(--font-label)',
      fontSize: 11,
      fontWeight: 600,
      letterSpacing: '0.12em',
      textTransform: 'uppercase',
      color: 'var(--text-heading)'
    }
  }, t(d.heroLabel || 'Volledig op maat')))))), /*#__PURE__*/React.createElement("section", {
    style: {
      background: 'var(--surface-paper)',
      padding: '68px 44px'
    }
  }, /*#__PURE__*/React.createElement("div", {
    style: {
      maxWidth: 1320,
      margin: '0 auto'
    }
  }, /*#__PURE__*/React.createElement("div", {
    className: "pl-cards4",
    style: {
      display: 'grid',
      gridTemplateColumns: 'repeat(4, 1fr)',
      gap: 18
    }
  }, voordelen.map((v, i) => /*#__PURE__*/React.createElement(Reveal, {
    key: v.titel,
    delay: i % 4 * 70
  }, /*#__PURE__*/React.createElement("div", {
    style: {
      background: 'var(--surface-card)',
      border: '1px solid var(--line-on-light-soft)',
      borderRadius: 'var(--radius-md)',
      padding: '26px 22px',
      height: '100%'
    }
  }, /*#__PURE__*/React.createElement(CatIcoon, {
    name: v.icon
  }), /*#__PURE__*/React.createElement("div", {
    style: {
      fontFamily: 'var(--font-display)',
      fontSize: 20,
      color: 'var(--text-heading)',
      margin: '16px 0 7px'
    }
  }, t(v.titel)), /*#__PURE__*/React.createElement("div", {
    style: {
      fontFamily: 'var(--font-sans)',
      fontSize: 14.5,
      lineHeight: 1.6,
      color: 'var(--text-muted)'
    }
  }, t(v.tekst)))))))), /*#__PURE__*/React.createElement("section", {
    id: "modellen",
    style: {
      background: 'var(--surface-paper)',
      padding: '88px 44px'
    }
  }, /*#__PURE__*/React.createElement("div", {
    style: {
      maxWidth: 1320,
      margin: '0 auto'
    }
  }, /*#__PURE__*/React.createElement(Reveal, null, /*#__PURE__*/React.createElement(SectieKop, {
    align: "center",
    eyebrow: "Modellen",
    titel: d.productenTitel || 'Modellen en stijlen',
    intro: d.productenIntro || 'Van strak en modern tot klassiek en landelijk, telkens volledig op maat gemaakt.'
  })), heeftModellen ? /*#__PURE__*/React.createElement(Reveal, null, /*#__PURE__*/React.createElement("div", {
    style: {
      maxWidth: 1000,
      margin: '46px auto 0'
    }
  }, d.productenGroepen && /*#__PURE__*/React.createElement("div", {
    role: "tablist",
    "aria-label": d.productenTitel,
    className: "pl-modeltabs",
    style: {
      display: 'flex',
      flexWrap: 'wrap',
      gap: 4,
      rowGap: 4,
      justifyContent: 'center'
    }
  }, modelGroepen.map((g, i) => /*#__PURE__*/React.createElement("button", {
    key: g.tab,
    role: "tab",
    type: "button",
    "aria-selected": modelTab === i,
    onClick: () => {
      setModelTab(i);
      setModelType('Alle');
      setModelLimiet(MODEL_STAP);
    },
    style: {
      fontFamily: 'var(--font-sans)',
      fontSize: 15,
      fontWeight: 600,
      cursor: 'pointer',
      padding: '12px 22px',
      border: '1px solid var(--line-on-light-soft)',
      borderBottom: 0,
      borderRadius: '8px 8px 0 0',
      position: 'relative',
      bottom: -1,
      background: modelTab === i ? 'var(--surface-card)' : 'transparent',
      color: modelTab === i ? 'var(--text-heading)' : 'var(--text-muted)'
    }
  }, t(g.tab)))), /*#__PURE__*/React.createElement("div", {
    role: "tabpanel",
    style: {
      background: 'var(--surface-card)',
      border: '1px solid var(--line-on-light-soft)',
      borderRadius: '10px',
      padding: '30px'
    }
  }, modelChips.length > 1 ? /*#__PURE__*/React.createElement("div", {
    style: {
      marginBottom: modelFilterOpen ? 10 : 24
    }
  }, /*#__PURE__*/React.createElement("div", {
    style: {
      display: 'flex',
      justifyContent: 'center'
    }
  }, /*#__PURE__*/React.createElement("button", {
    type: "button",
    "aria-expanded": modelFilterOpen,
    onClick: () => {
      const open = !modelFilterOpen;
      setModelFilterOpen(open);
      if (!open) setModelType('Alle');
      setModelLimiet(MODEL_STAP);
    },
    style: {
      display: 'inline-flex',
      alignItems: 'center',
      gap: 9,
      fontFamily: 'var(--font-label)',
      fontSize: 11,
      fontWeight: 600,
      letterSpacing: '0.14em',
      textTransform: 'uppercase',
      padding: '9px 18px',
      borderRadius: 999,
      cursor: 'pointer',
      transition: 'background-color var(--dur) var(--ease-out), border-color var(--dur) var(--ease-out), color var(--dur) var(--ease-out), box-shadow var(--dur) var(--ease-out), transform var(--dur) var(--ease-out)',
      background: modelFilterOpen ? 'rgba(138,106,60,0.08)' : 'transparent',
      color: modelFilterOpen ? 'var(--accent)' : 'var(--text-muted)',
      border: '1px solid ' + (modelFilterOpen ? 'var(--accent)' : 'var(--line-on-light)')
    }
  }, t('Filter op model'), /*#__PURE__*/React.createElement("span", {
    "aria-hidden": "true",
    style: {
      display: 'inline-block',
      fontSize: 10,
      transition: 'transform var(--dur) var(--ease-out)',
      transform: modelFilterOpen ? 'rotate(180deg)' : 'none'
    }
  }, /* Hallmark polish: thin chevron instead of a solid triangle glyph. */ React.createElement("svg", {
    width: 10,
    height: 10,
    viewBox: "0 0 10 10",
    focusable: "false",
    style: { display: 'block' }
  }, React.createElement("path", {
    d: "M2 3.5l3 3 3-3",
    fill: "none",
    stroke: "currentColor",
    strokeWidth: 1.5,
    strokeLinecap: "round",
    strokeLinejoin: "round"
  }))))), /*#__PURE__*/React.createElement("div", {
    style: {
      overflow: 'hidden',
      maxHeight: modelFilterOpen ? 400 : 0,
      opacity: modelFilterOpen ? 1 : 0,
      transition: 'max-height 420ms var(--ease-out), opacity 320ms var(--ease-out)'
    }
  }, /*#__PURE__*/React.createElement("div", {
    style: {
      display: 'flex',
      flexWrap: 'wrap',
      gap: 8,
      justifyContent: 'center',
      padding: '18px 0 8px'
    }
  }, ['Alle'].concat(modelChips).map(chip => {
    const actief = modelType === chip;
    return /*#__PURE__*/React.createElement("button", {
      key: chip,
      type: "button",
      "aria-pressed": actief,
      onClick: () => {
        setModelType(chip);
        setModelLimiet(MODEL_STAP);
      },
      style: {
        fontFamily: 'var(--font-label)',
        fontSize: 11,
        fontWeight: 600,
        letterSpacing: '0.1em',
        textTransform: 'uppercase',
        padding: '8px 14px',
        borderRadius: 999,
        cursor: 'pointer',
        transition: 'background-color var(--dur) var(--ease-out), border-color var(--dur) var(--ease-out), color var(--dur) var(--ease-out), box-shadow var(--dur) var(--ease-out), transform var(--dur) var(--ease-out)',
        background: actief ? 'var(--accent)' : 'transparent',
        color: actief ? '#fff' : 'var(--text-body)',
        border: '1px solid ' + (actief ? 'var(--accent)' : 'var(--line-on-light)')
      }
    }, t(chip));
  })))) : null, /*#__PURE__*/React.createElement("div", null, /*#__PURE__*/React.createElement("div", {
    style: {
      display: 'grid',
      gridTemplateColumns: 'repeat(auto-fit, minmax(190px, 1fr))',
      gap: 18
    }
  }, modelZichtbaar.slice(0, modelLimiet).map((t, i) => /*#__PURE__*/React.createElement("div", {
    key: i,
    style: {
      display: 'flex',
      flexDirection: 'column'
    }
  }, /*#__PURE__*/React.createElement("div", {
    style: {
      position: 'relative',
      aspectRatio: '4 / 3',
      borderRadius: 'var(--radius-md)',
      overflow: 'hidden',
      background: 'var(--surface-paper-2)',
      border: '1px dashed var(--line-on-light)',
      display: 'flex',
      alignItems: 'center',
      justifyContent: 'center'
    }
  }, /*#__PURE__*/React.createElement("span", {
    style: {
      fontFamily: 'var(--font-label)',
      fontSize: 11,
      fontWeight: 600,
      letterSpacing: '0.14em',
      textTransform: 'uppercase',
      color: 'var(--text-muted)',
      padding: '0 12px',
      textAlign: 'center'
    }
  }, t.naam || window.plT('Type')), t.foto ? /*#__PURE__*/React.createElement("img", {
    src: t.foto,
    alt: t.alt || t.naam || 'Metalen poort',
    loading: "lazy",
    onError: e => {
      e.currentTarget.style.display = 'none';
    },
    style: {
      position: 'absolute',
      inset: 0,
      width: '100%',
      height: '100%',
      objectFit: 'cover'
    }
  }) : null, t.erp ? /*#__PURE__*/React.createElement("span", {
    style: {
      position: 'absolute',
      left: 10,
      top: 10,
      background: 'rgba(251,248,241,0.94)',
      borderRadius: 999,
      padding: '5px 11px',
      fontFamily: 'var(--font-label)',
      fontSize: 10,
      fontWeight: 600,
      letterSpacing: '0.12em',
      textTransform: 'uppercase',
      color: 'var(--text-heading)'
    }
  }, window.plT('Realisatie')) : null), t.naam ? /*#__PURE__*/React.createElement("div", {
    style: {
      fontFamily: 'var(--font-sans)',
      fontSize: 15,
      fontWeight: 600,
      color: 'var(--text-heading)',
      marginTop: 10,
      textAlign: 'center'
    }
  }, t.naam) : null))), modelZichtbaar.length > modelLimiet && /*#__PURE__*/React.createElement("div", {
    style: {
      display: 'flex',
      justifyContent: 'center',
      marginTop: 26
    }
  }, /*#__PURE__*/React.createElement("button", {
    type: "button",
    onClick: () => setModelLimiet(n => n + MODEL_STAP),
    style: {
      fontFamily: 'var(--font-label)',
      fontSize: 12,
      fontWeight: 600,
      letterSpacing: '0.12em',
      textTransform: 'uppercase',
      padding: '13px 26px',
      borderRadius: 999,
      cursor: 'pointer',
      background: 'transparent',
      color: 'var(--text-heading)',
      border: '1px solid var(--line-on-light)'
    }
  }, t('Toon meer'), " (", modelZichtbaar.length - modelLimiet, ")")))))) : /*#__PURE__*/React.createElement("div", {
    className: "pl-cards",
    style: {
      display: 'grid',
      gridTemplateColumns: 'repeat(3, 1fr)',
      gap: 20,
      marginTop: 46
    }
  }, (d.producten || []).map((p, i) => /*#__PURE__*/React.createElement(Reveal, {
    key: p.titel,
    delay: i % 3 * 80,
    style: {
      display: 'flex'
    }
  }, /*#__PURE__*/React.createElement("button", {
    className: "pl-prod-card",
    onClick: offerte,
    style: {
      width: '100%',
      textAlign: 'left',
      cursor: 'pointer',
      background: 'var(--surface-card)',
      border: '1px solid var(--line-on-light-soft)',
      borderRadius: 'var(--radius-md)',
      padding: 0,
      overflow: 'hidden',
      display: 'flex',
      flexDirection: 'column'
    }
  }, /*#__PURE__*/React.createElement("div", {
    style: {
      aspectRatio: '4 / 3',
      overflow: 'hidden'
    }
  }, /*#__PURE__*/React.createElement("img", {
    src: p.beeld,
    loading: "lazy",
    alt: p.titel,
    style: {
      width: '100%',
      height: '100%',
      objectFit: 'cover',
      display: 'block'
    }
  })), /*#__PURE__*/React.createElement("div", {
    style: {
      padding: '20px 20px 22px',
      display: 'flex',
      flexDirection: 'column',
      flex: 1
    }
  }, /*#__PURE__*/React.createElement("div", {
    style: {
      fontFamily: 'var(--font-display)',
      fontSize: 22,
      color: 'var(--text-heading)',
      lineHeight: 1.15
    }
  }, t(p.titel)), /*#__PURE__*/React.createElement("div", {
    style: {
      fontFamily: 'var(--font-sans)',
      fontSize: 14,
      lineHeight: 1.6,
      color: 'var(--text-muted)',
      marginTop: 8,
      flex: 1
    }
  }, t(p.tekst)), /*#__PURE__*/React.createElement("div", {
    style: {
      fontFamily: 'var(--font-label)',
      fontSize: 11,
      fontWeight: 600,
      letterSpacing: '0.14em',
      textTransform: 'uppercase',
      color: 'var(--accent-label, var(--accent))',
      marginTop: 16
    }
  }, t('Ontdek deze stijl'))))))))), d.aluminiumBlok && /*#__PURE__*/React.createElement(window.AluminiumMeccanoBlok, null), /*#__PURE__*/React.createElement("section", {
    style: {
      background: 'var(--surface-paper)',
      padding: '20px 44px 90px',
      borderTop: '1px solid var(--line-on-light-soft)'
    }
  }, /*#__PURE__*/React.createElement("div", {
    style: {
      maxWidth: 1100,
      margin: '0 auto'
    }
  }, /*#__PURE__*/React.createElement(Reveal, null, /*#__PURE__*/React.createElement(SectieKop, {
    align: "center",
    eyebrow: "Type opening",
    titel: "Draaipoort of schuifpoort?",
    intro: "Twee elegante oplossingen. Welke past het best hangt af van uw oprit en de beschikbare ruimte."
  })), /*#__PURE__*/React.createElement("div", {
    className: "pl-comp",
    style: {
      display: 'grid',
      gridTemplateColumns: '1fr 1fr',
      gap: 22,
      marginTop: 44
    }
  }, [types.draai, types.schuif].map(tp => /*#__PURE__*/React.createElement(Reveal, {
    key: tp.titel,
    style: {
      display: 'flex'
    }
  }, /*#__PURE__*/React.createElement("div", {
    style: {
      width: '100%',
      background: 'var(--surface-card)',
      border: '1px solid var(--line-on-light-soft)',
      borderRadius: 'var(--radius-md)',
      padding: '30px 30px 32px'
    }
  }, /*#__PURE__*/React.createElement("div", {
    style: {
      fontFamily: 'var(--font-display)',
      fontSize: 26,
      color: 'var(--text-heading)',
      marginBottom: 16
    }
  }, t(tp.titel)), /*#__PURE__*/React.createElement("div", {
    style: {
      display: 'flex',
      flexDirection: 'column',
      gap: 12
    }
  }, tp.punten.map(pt => /*#__PURE__*/React.createElement("div", {
    key: pt,
    style: {
      display: 'flex',
      gap: 12,
      alignItems: 'baseline'
    }
  }, /*#__PURE__*/React.createElement("span", {
    style: {
      color: 'var(--accent)',
      fontFamily: 'var(--font-display)',
      fontSize: 16
    }
  }, /* Hallmark polish: a short hairline instead of an em dash glyph as bullet. */ React.createElement("svg", {
    width: 12,
    height: 2,
    viewBox: "0 0 12 2",
    focusable: "false",
    "aria-hidden": "true",
    style: { display: 'inline-block', verticalAlign: 'middle' }
  }, React.createElement("rect", {
    width: 12,
    height: 1,
    y: 0.5,
    fill: "currentColor"
  }))), /*#__PURE__*/React.createElement("span", {
    style: {
      fontFamily: 'var(--font-sans)',
      fontSize: 15.5,
      lineHeight: 1.55,
      color: 'var(--text-body)'
    }
  }, t(pt))))))))), /*#__PURE__*/React.createElement("div", {
    style: {
      display: 'flex',
      gap: 14,
      justifyContent: 'center',
      flexWrap: 'wrap',
      marginTop: 34
    }
  }, /*#__PURE__*/React.createElement(SButton, {
    variant: "primary",
    arrow: true,
    as: "button",
    onClick: () => window.dispatchEvent(new CustomEvent('pl-advies-open'))
  }, t('Doe de poortkeuzetest')), /*#__PURE__*/React.createElement(SButton, {
    variant: "secondary",
    arrow: true,
    onClick: () => onNav('contact')
  }, t('Laat u adviseren'))))), /*#__PURE__*/React.createElement("section", {
    style: {
      background: 'var(--forest-900)',
      color: 'var(--text-on-dark)',
      padding: '92px 44px'
    }
  }, /*#__PURE__*/React.createElement("div", {
    className: "pl-split",
    style: {
      maxWidth: 1320,
      margin: '0 auto',
      display: 'grid',
      gridTemplateColumns: '1.05fr 0.95fr',
      gap: 56,
      alignItems: 'center'
    }
  }, /*#__PURE__*/React.createElement(Reveal, null, /*#__PURE__*/React.createElement(SEyebrow, {
    dark: true,
    style: {
      marginBottom: 16
    }
  }, t('Automatisering')), /*#__PURE__*/React.createElement("h2", {
    style: {
      fontFamily: 'var(--font-display)',
      fontWeight: 500,
      fontSize: 40,
      color: 'var(--stone-100)',
      margin: 0,
      lineHeight: 1.1,
      letterSpacing: '-0.01em'
    }
  }, t(auto.titel)), /*#__PURE__*/React.createElement("p", {
    style: {
      fontFamily: 'var(--font-sans)',
      fontSize: 16.5,
      lineHeight: 1.7,
      color: 'var(--stone-300)',
      maxWidth: '50ch',
      margin: '20px 0 26px'
    }
  }, t(auto.tekst)), /*#__PURE__*/React.createElement("div", {
    style: {
      display: 'grid',
      gridTemplateColumns: '1fr 1fr',
      gap: 14,
      marginBottom: 30
    }
  }, auto.voordelen.map(v => /*#__PURE__*/React.createElement("div", {
    key: v,
    style: {
      display: 'flex',
      gap: 10,
      alignItems: 'flex-start'
    }
  }, /*#__PURE__*/React.createElement(CatVink, null), /*#__PURE__*/React.createElement("span", {
    style: {
      fontFamily: 'var(--font-sans)',
      fontSize: 14.5,
      lineHeight: 1.45,
      color: 'var(--stone-200)'
    }
  }, t(v))))), /*#__PURE__*/React.createElement(SButton, {
    variant: "ghost",
    dark: true,
    arrow: true,
    onClick: () => onNav('automatisering')
  }, t('Ontdek poortautomatisering'))), /*#__PURE__*/React.createElement(Reveal, {
    delay: 80
  }, /*#__PURE__*/React.createElement("div", {
    style: {
      borderRadius: 10,
      overflow: 'hidden',
      aspectRatio: '4 / 3',
      boxShadow: 'var(--shadow-lg)'
    }
  }, /*#__PURE__*/React.createElement("img", {
    src: auto.beeld,
    loading: "lazy",
    alt: "Poortautomatisering",
    style: {
      width: '100%',
      height: '100%',
      objectFit: 'cover',
      display: 'block'
    }
  }))))), /*#__PURE__*/React.createElement("section", {
    style: {
      background: 'var(--surface-paper)',
      padding: '90px 44px'
    }
  }, /*#__PURE__*/React.createElement("div", {
    style: {
      maxWidth: 1200,
      margin: '0 auto'
    }
  }, /*#__PURE__*/React.createElement(Reveal, null, /*#__PURE__*/React.createElement(SectieKop, {
    align: "center",
    eyebrow: "Werkwijze",
    titel: "Van eerste advies tot perfecte plaatsing",
    intro: "Vier duidelijke stappen, telkens met persoonlijke begeleiding en eigen vakmensen."
  })), /*#__PURE__*/React.createElement("div", {
    className: "pl-proces",
    style: {
      display: 'grid',
      gridTemplateColumns: 'repeat(4, 1fr)',
      gap: 26,
      marginTop: 52
    }
  }, proces.map((s, i) => /*#__PURE__*/React.createElement(Reveal, {
    key: s.n,
    delay: i * 80
  }, /*#__PURE__*/React.createElement("div", {
    style: {
      position: 'relative'
    }
  }, i < proces.length - 1 ? /*#__PURE__*/React.createElement("div", {
    className: "pl-proces-lijn",
    style: {
      position: 'absolute',
      top: 26,
      left: 62,
      right: -26,
      height: 2,
      background: 'var(--line-on-light)'
    }
  }) : null, /*#__PURE__*/React.createElement("div", {
    style: {
      width: 54,
      height: 54,
      borderRadius: '50%',
      background: 'var(--accent)',
      color: '#fff',
      display: 'flex',
      alignItems: 'center',
      justifyContent: 'center',
      fontFamily: 'var(--font-display)',
      fontSize: 22,
      position: 'relative',
      zIndex: 1
    }
  }, s.n), /*#__PURE__*/React.createElement("h3", {
    style: {
      fontFamily: 'var(--font-display)',
      fontWeight: 500,
      fontSize: 20,
      color: 'var(--text-heading)',
      margin: '18px 0 6px',
      lineHeight: 1.2
    }
  }, t(s.titel)), /*#__PURE__*/React.createElement("p", {
    style: {
      fontFamily: 'var(--font-sans)',
      fontSize: 14.5,
      lineHeight: 1.6,
      color: 'var(--text-muted)',
      margin: 0
    }
  }, t(s.tekst)))))))), /*#__PURE__*/React.createElement("section", {
    style: {
      background: 'var(--surface-paper)',
      padding: '90px 44px'
    }
  }, /*#__PURE__*/React.createElement("div", {
    className: "pl-kwal pl-split",
    style: {
      maxWidth: 1320,
      margin: '0 auto',
      display: 'grid',
      gridTemplateColumns: '1fr 1fr',
      gap: 56,
      alignItems: 'center'
    }
  }, /*#__PURE__*/React.createElement(Reveal, null, /*#__PURE__*/React.createElement("div", {
    style: {
      borderRadius: 10,
      overflow: 'hidden',
      boxShadow: 'var(--shadow-lg)'
    }
  }, /*#__PURE__*/React.createElement("img", {
    src: d.kwaliteit && d.kwaliteit.beeld,
    loading: "lazy",
    alt: "Kwaliteit en afwerking",
    style: {
      width: '100%',
      height: 'auto',
      display: 'block'
    }
  }))), /*#__PURE__*/React.createElement(Reveal, {
    delay: 80
  }, /*#__PURE__*/React.createElement(SEyebrow, {
    style: {
      marginBottom: 16
    }
  }, t('Kwaliteit en duurzaamheid')), /*#__PURE__*/React.createElement("h2", {
    style: {
      fontFamily: 'var(--font-display)',
      fontWeight: 500,
      fontSize: 40,
      color: 'var(--text-heading)',
      margin: 0,
      lineHeight: 1.1,
      letterSpacing: '-0.01em'
    }
  }, t(d.kwaliteit && d.kwaliteit.titel || 'Gemaakt om jaren mee te gaan')), /*#__PURE__*/React.createElement("p", {
    style: {
      fontFamily: 'var(--font-sans)',
      fontSize: 16.5,
      lineHeight: 1.7,
      color: 'var(--text-body)',
      maxWidth: '52ch',
      margin: '18px 0 26px'
    }
  }, t(d.kwaliteit && d.kwaliteit.intro)), /*#__PURE__*/React.createElement("div", {
    style: {
      display: 'grid',
      gridTemplateColumns: '1fr 1fr',
      gap: 20
    }
  }, (d.kwaliteit && d.kwaliteit.kenmerken || []).map(k => /*#__PURE__*/React.createElement("div", {
    key: k.titel,
    style: {
      borderTop: '2px solid var(--accent)',
      paddingTop: 12
    }
  }, /*#__PURE__*/React.createElement("div", {
    style: {
      fontFamily: 'var(--font-sans)',
      fontSize: 15,
      fontWeight: 600,
      color: 'var(--text-heading)'
    }
  }, t(k.titel)), /*#__PURE__*/React.createElement("div", {
    style: {
      fontFamily: 'var(--font-sans)',
      fontSize: 13.5,
      lineHeight: 1.55,
      color: 'var(--text-muted)',
      marginTop: 4
    }
  }, t(k.tekst))))), /*#__PURE__*/React.createElement("div", {
    style: {
      marginTop: 32
    }
  }, /*#__PURE__*/React.createElement("p", {
    style: {
      fontFamily: 'var(--font-sans)',
      fontSize: 15,
      lineHeight: 1.6,
      color: 'var(--text-body)',
      margin: '0 0 14px'
    }
  }, t('Bekijk ook onze garantiepagina voor meer informatie over onze garanties en de anti corrosie behandeling.')), /*#__PURE__*/React.createElement(SButton, {
    variant: "secondary",
    arrow: true,
    onClick: () => onNav('garantie')
  }, t('Bekijk onze garantie')))))), /*#__PURE__*/React.createElement("section", {
    style: {
      background: 'var(--surface-ground)',
      color: 'var(--text-on-dark)',
      padding: '90px 44px'
    }
  }, /*#__PURE__*/React.createElement("div", {
    className: "pl-split",
    style: {
      maxWidth: 1200,
      margin: '0 auto',
      display: 'grid',
      gridTemplateColumns: '0.85fr 1.15fr',
      gap: 54,
      alignItems: 'center'
    }
  }, /*#__PURE__*/React.createElement(Reveal, null, /*#__PURE__*/React.createElement("div", {
    style: {
      borderRadius: 10,
      overflow: 'hidden',
      aspectRatio: '4 / 3',
      boxShadow: 'var(--shadow-lg)'
    }
  }, /*#__PURE__*/React.createElement("img", {
    src: d.testimonial && d.testimonial.beeld,
    loading: "lazy",
    alt: "Gerealiseerd project",
    style: {
      width: '100%',
      height: '100%',
      objectFit: 'cover',
      display: 'block'
    }
  }))), /*#__PURE__*/React.createElement(Reveal, {
    delay: 80
  }, /*#__PURE__*/React.createElement("div", {
    style: {
      color: 'var(--accent)',
      letterSpacing: '3px',
      fontSize: 16,
      marginBottom: 16
    }
  }, "★★★★★"), /*#__PURE__*/React.createElement("p", {
    style: {
      fontFamily: 'var(--font-display)',
      fontWeight: 400,
      fontStyle: 'italic',
      fontSize: 30,
      lineHeight: 1.34,
      color: 'var(--stone-100)',
      margin: 0,
      letterSpacing: '-0.005em'
    }
  }, "“", t(d.testimonial && d.testimonial.quote), "”"), /*#__PURE__*/React.createElement("div", {
    style: {
      marginTop: 24,
      fontFamily: 'var(--font-sans)'
    }
  }, /*#__PURE__*/React.createElement("div", {
    style: {
      fontSize: 15,
      fontWeight: 600,
      color: 'var(--stone-100)'
    }
  }, d.testimonial && d.testimonial.naam), /*#__PURE__*/React.createElement("div", {
    style: {
      fontSize: 13.5,
      color: 'var(--text-on-dark-muted)',
      marginTop: 3
    }
  }, d.testimonial && d.testimonial.gemeente, /* Hallmark polish: a thin rule instead of a middle dot. */ React.createElement("span", {
    "aria-hidden": "true",
    style: { display: 'inline-block', width: 1, height: '0.9em', background: 'currentColor', opacity: 0.35, margin: '0 10px', verticalAlign: '-0.1em' }
  }), " ", t(d.testimonial && d.testimonial.project)))))), /*#__PURE__*/React.createElement("section", {
    style: {
      background: 'var(--surface-paper)',
      padding: '90px 44px'
    }
  }, /*#__PURE__*/React.createElement("div", {
    style: {
      maxWidth: 860,
      margin: '0 auto'
    }
  }, /*#__PURE__*/React.createElement(Reveal, null, /*#__PURE__*/React.createElement(SectieKop, {
    align: "center",
    eyebrow: "Veelgestelde vragen",
    titel: "Goed om te weten"
  })), /*#__PURE__*/React.createElement("div", {
    style: {
      marginTop: 36
    }
  }, /*#__PURE__*/React.createElement(FAQ, {
    items: (d.faq || []).map(q => [q.q, q.a])
  })))), /*#__PURE__*/React.createElement(CTASectie, {
    onNav: onNav,
    dark: true
  }), /*#__PURE__*/React.createElement("button", {
    className: "pl-mobcta",
    onClick: offerte,
    style: {
      position: 'fixed',
      left: 16,
      right: 16,
      bottom: 16,
      zIndex: 60,
      alignItems: 'center',
      justifyContent: 'center',
      gap: 8,
      padding: '15px 20px',
      borderRadius: 'var(--radius-md)',
      border: 0,
      cursor: 'pointer',
      background: 'var(--accent)',
      color: '#fff',
      fontFamily: 'var(--font-label)',
      fontSize: 13,
      fontWeight: 600,
      letterSpacing: '0.1em',
      textTransform: 'uppercase',
      boxShadow: '0 6px 20px rgba(20,28,21,0.28)'
    }
  }, t('Vraag een prijsraming aan')));
}

/* materiaalFotos is de fotolijst per poorttype voor de horizontale scroll. Later te beheren vanuit het ERP of CRM. */
var CATEGORIEEN = {
  metalen: {
    title: 'Metalen poorten op maat | Poortland Mechelen',
    eyebrow: 'Metalen poorten',
    h1: 'Metalen poorten op maat',
    introKort: 'Strak, sterk en jarenlang betrouwbaar. Poortland ontwerpt en maakt metalen poorten in staal en aluminium, volledig op maat van uw woning.',
    heroBeeld: 'media/stalen-poort.jpg',
    heroLabel: 'Volledig op maat',
    materiaalFotos: ['media/stalen-poort.jpg', 'media/realisatie-metaal-1.jpeg', 'media/aluminium-poort.jpg', 'media/realisatie-metaal-2.jpeg', 'media/realisatie-alu-1.jpeg'],
    erpPoortType: 'metaal',
    productenTitel: 'Modellen in metaal',
    productenIntro: 'Hieronder ziet u onze verschillende soorten metalen poorten, ingedeeld per stijl. Kies een stijl en filter daarbinnen op model.',
    productenGroepen: [{
      tab: "Aluminium",
      types: [{
        naam: "Arras",
        foto: "media/metaal/Aluminium/Arras.jpg",
        alt: "Model Arras, aluminium poort van Poortland"
      }, {
        naam: "Azur",
        foto: "media/metaal/Aluminium/Azur%20.jpg",
        alt: "Model Azur, aluminium poort van Poortland"
      }, {
        naam: "Azur",
        foto: "media/metaal/Aluminium/Azur.jpg",
        alt: "Model Azur, aluminium poort van Poortland"
      }, {
        naam: "Beaulieu",
        foto: "media/metaal/Aluminium/Beaulieu%20.jpg",
        alt: "Model Beaulieu, aluminium poort van Poortland"
      }, {
        naam: "Beaulieu",
        foto: "media/metaal/Aluminium/Beaulieu.jpg",
        alt: "Model Beaulieu, aluminium poort van Poortland"
      }, {
        naam: "Besancon",
        foto: "media/metaal/Aluminium/Besancon.jpg",
        alt: "Model Besancon, aluminium poort van Poortland"
      }, {
        naam: "Biarritz",
        foto: "media/metaal/Aluminium/Biarritz%20%20%20.jpg",
        alt: "Model Biarritz, aluminium poort van Poortland"
      }, {
        naam: "Biarritz",
        foto: "media/metaal/Aluminium/Biarritz%20%20.jpg",
        alt: "Model Biarritz, aluminium poort van Poortland"
      }, {
        naam: "Biarritz",
        foto: "media/metaal/Aluminium/Biarritz%20.jpg",
        alt: "Model Biarritz, aluminium poort van Poortland"
      }, {
        naam: "Biarritz",
        foto: "media/metaal/Aluminium/Biarritz.jpg",
        alt: "Model Biarritz, aluminium poort van Poortland"
      }, {
        naam: "Calais",
        foto: "media/metaal/Aluminium/Calais.jpg",
        alt: "Model Calais, aluminium poort van Poortland"
      }, {
        naam: "Carcasonne",
        foto: "media/metaal/Aluminium/Carcasonne%20.jpg",
        alt: "Model Carcasonne, aluminium poort van Poortland"
      }, {
        naam: "Carcasonne",
        foto: "media/metaal/Aluminium/Carcasonne.jpg",
        alt: "Model Carcasonne, aluminium poort van Poortland"
      }, {
        naam: "Carpentras",
        foto: "media/metaal/Aluminium/Carpentras.jpg",
        alt: "Model Carpentras, aluminium poort van Poortland"
      }, {
        naam: "Cavaillon",
        foto: "media/metaal/Aluminium/Cavaillon%20%20.jpg",
        alt: "Model Cavaillon, aluminium poort van Poortland"
      }, {
        naam: "Cavaillon",
        foto: "media/metaal/Aluminium/Cavaillon%20.jpg",
        alt: "Model Cavaillon, aluminium poort van Poortland"
      }, {
        naam: "Cavaillon",
        foto: "media/metaal/Aluminium/Cavaillon.jpg",
        alt: "Model Cavaillon, aluminium poort van Poortland"
      }, {
        naam: "Cluses",
        foto: "media/metaal/Aluminium/Cluses.jpg",
        alt: "Model Cluses, aluminium poort van Poortland"
      }, {
        naam: "Colmar",
        foto: "media/metaal/Aluminium/Colmar.jpg",
        alt: "Model Colmar, aluminium poort van Poortland"
      }, {
        naam: "Fontaine",
        foto: "media/metaal/Aluminium/Fontaine.jpg",
        alt: "Model Fontaine, aluminium poort van Poortland"
      }, {
        naam: "Nancy",
        foto: "media/metaal/Aluminium/Nancy.jpg",
        alt: "Model Nancy, aluminium poort van Poortland"
      }, {
        naam: "Nimes",
        foto: "media/metaal/Aluminium/Nimes.jpg",
        alt: "Model Nimes, aluminium poort van Poortland"
      }, {
        naam: "Orinoco",
        foto: "media/metaal/Aluminium/Orinoco%20.jpg",
        alt: "Model Orinoco, aluminium poort van Poortland"
      }, {
        naam: "Orinoco",
        foto: "media/metaal/Aluminium/Orinoco.jpg",
        alt: "Model Orinoco, aluminium poort van Poortland"
      }, {
        naam: "Rochefort",
        foto: "media/metaal/Aluminium/Rochefort%20%20.jpg",
        alt: "Model Rochefort, aluminium poort van Poortland"
      }, {
        naam: "Rochefort",
        foto: "media/metaal/Aluminium/Rochefort%20.jpg",
        alt: "Model Rochefort, aluminium poort van Poortland"
      }, {
        naam: "Rochefort",
        foto: "media/metaal/Aluminium/Rochefort.%20.jpg",
        alt: "Model Rochefort, aluminium poort van Poortland"
      }, {
        naam: "Rochefort",
        foto: "media/metaal/Aluminium/Rochefort.jpg",
        alt: "Model Rochefort, aluminium poort van Poortland"
      }, {
        naam: "Valence",
        foto: "media/metaal/Aluminium/Valence.jpg",
        alt: "Model Valence, aluminium poort van Poortland"
      }]
    }, {
      tab: "Modern",
      types: [{
        naam: "Allegro",
        foto: "media/metaal/Modern/Allegro%20%20.jpg",
        alt: "Model Allegro, moderne metalen poort van Poortland"
      }, {
        naam: "Allegro",
        foto: "media/metaal/Modern/Allegro%20.jpg",
        alt: "Model Allegro, moderne metalen poort van Poortland"
      }, {
        naam: "Allegro",
        foto: "media/metaal/Modern/Allegro.jpg",
        alt: "Model Allegro, moderne metalen poort van Poortland"
      }, {
        naam: "Arno",
        foto: "media/metaal/Modern/Arno%20%20%20%20.jpg",
        alt: "Model Arno, moderne metalen poort van Poortland"
      }, {
        naam: "Arno",
        foto: "media/metaal/Modern/Arno%20%20%20.jpg",
        alt: "Model Arno, moderne metalen poort van Poortland"
      }, {
        naam: "Arno",
        foto: "media/metaal/Modern/Arno%20.jpg",
        alt: "Model Arno, moderne metalen poort van Poortland"
      }, {
        naam: "Arno",
        foto: "media/metaal/Modern/Arno.jpg",
        alt: "Model Arno, moderne metalen poort van Poortland"
      }, {
        naam: "Arno futuris",
        foto: "media/metaal/Modern/Arno%20futuris.jpg",
        alt: "Model Arno futuris, moderne metalen poort van Poortland"
      }, {
        naam: "Boogpoort",
        foto: "media/metaal/Modern/Boogpoort%20.jpg",
        alt: "Model Boogpoort, moderne metalen poort van Poortland"
      }, {
        naam: "Boogpoort",
        foto: "media/metaal/Modern/Boogpoort.jpg",
        alt: "Model Boogpoort, moderne metalen poort van Poortland"
      }, {
        naam: "Contessa",
        foto: "media/metaal/Modern/Contessa.jpg",
        alt: "Model Contessa, moderne metalen poort van Poortland"
      }, {
        naam: "Corni",
        foto: "media/metaal/Modern/Corni%20%20%20.jpg",
        alt: "Model Corni, moderne metalen poort van Poortland"
      }, {
        naam: "Corni",
        foto: "media/metaal/Modern/Corni%20.jpg",
        alt: "Model Corni, moderne metalen poort van Poortland"
      }, {
        naam: "Corni",
        foto: "media/metaal/Modern/Corni.jpg",
        alt: "Model Corni, moderne metalen poort van Poortland"
      }, {
        naam: "Ebro",
        foto: "media/metaal/Modern/Ebro.jpg",
        alt: "Model Ebro, moderne metalen poort van Poortland"
      }, {
        naam: "Espoort",
        foto: "media/metaal/Modern/Espoort%20.jpg",
        alt: "Model Espoort, moderne metalen poort van Poortland"
      }, {
        naam: "Espoort",
        foto: "media/metaal/Modern/Espoort.jpg",
        alt: "Model Espoort, moderne metalen poort van Poortland"
      }, {
        naam: "Glen Kwai",
        foto: "media/metaal/Modern/Glen%20Kwai%20%20%20%20%20%20%20.jpg",
        alt: "Model Glen Kwai, moderne metalen poort van Poortland"
      }, {
        naam: "Glen Kwai",
        foto: "media/metaal/Modern/Glen%20Kwai%20%20%20%20%20%20.jpg",
        alt: "Model Glen Kwai, moderne metalen poort van Poortland"
      }, {
        naam: "Glen Kwai",
        foto: "media/metaal/Modern/Glen%20Kwai%20%20%20%20.jpg",
        alt: "Model Glen Kwai, moderne metalen poort van Poortland"
      }, {
        naam: "Glen Kwai",
        foto: "media/metaal/Modern/Glen%20Kwai%20%20%20.jpg",
        alt: "Model Glen Kwai, moderne metalen poort van Poortland"
      }, {
        naam: "Glen Kwai",
        foto: "media/metaal/Modern/Glen%20Kwai%20%20.jpg",
        alt: "Model Glen Kwai, moderne metalen poort van Poortland"
      }, {
        naam: "Glen Kwai",
        foto: "media/metaal/Modern/Glen%20Kwai%20.jpg",
        alt: "Model Glen Kwai, moderne metalen poort van Poortland"
      }, {
        naam: "Glen Kwai",
        foto: "media/metaal/Modern/Glen%20Kwai.jpg",
        alt: "Model Glen Kwai, moderne metalen poort van Poortland"
      }, {
        naam: "Glenfiddich",
        foto: "media/metaal/Modern/Glenfiddich%20%20%20%20%20%20%20%20%20%20%20%20%20.jpg",
        alt: "Model Glenfiddich, moderne metalen poort van Poortland"
      }, {
        naam: "Glenfiddich",
        foto: "media/metaal/Modern/Glenfiddich%20%20%20%20%20%20%20%20%20%20.jpg",
        alt: "Model Glenfiddich, moderne metalen poort van Poortland"
      }, {
        naam: "Glenfiddich",
        foto: "media/metaal/Modern/Glenfiddich%20%20%20%20%20%20%20%20%20.jpg",
        alt: "Model Glenfiddich, moderne metalen poort van Poortland"
      }, {
        naam: "Glenfiddich",
        foto: "media/metaal/Modern/Glenfiddich%20%20%20%20%20%20%20.jpg",
        alt: "Model Glenfiddich, moderne metalen poort van Poortland"
      }, {
        naam: "Glenfiddich",
        foto: "media/metaal/Modern/Glenfiddich%20%20%20%20%20.jpg",
        alt: "Model Glenfiddich, moderne metalen poort van Poortland"
      }, {
        naam: "Glenfiddich",
        foto: "media/metaal/Modern/Glenfiddich%20%20%20.jpg",
        alt: "Model Glenfiddich, moderne metalen poort van Poortland"
      }, {
        naam: "Glenfiddich",
        foto: "media/metaal/Modern/Glenfiddich%20%20.jpg",
        alt: "Model Glenfiddich, moderne metalen poort van Poortland"
      }, {
        naam: "Glenfiddich",
        foto: "media/metaal/Modern/Glenfiddich%20.jpg",
        alt: "Model Glenfiddich, moderne metalen poort van Poortland"
      }, {
        naam: "Glenfiddich",
        foto: "media/metaal/Modern/Glenfiddich.jpg",
        alt: "Model Glenfiddich, moderne metalen poort van Poortland"
      }, {
        naam: "Glenfiddich plane",
        foto: "media/metaal/Modern/Glenfiddich%20plane%20%20%20.jpg",
        alt: "Model Glenfiddich plane, moderne metalen poort van Poortland"
      }, {
        naam: "Glenfiddich plane",
        foto: "media/metaal/Modern/Glenfiddich%20plane%20%20.jpg",
        alt: "Model Glenfiddich plane, moderne metalen poort van Poortland"
      }, {
        naam: "Glenfiddich plane",
        foto: "media/metaal/Modern/Glenfiddich%20plane%20.jpg",
        alt: "Model Glenfiddich plane, moderne metalen poort van Poortland"
      }, {
        naam: "Glenfiddich plane",
        foto: "media/metaal/Modern/Glenfiddich%20plane.jpg",
        alt: "Model Glenfiddich plane, moderne metalen poort van Poortland"
      }, {
        naam: "Glenfiddich Verticaal",
        foto: "media/metaal/Modern/Glenfiddich%20Verticaal.jpg",
        alt: "Model Glenfiddich Verticaal, moderne metalen poort van Poortland"
      }, {
        naam: "Japura",
        foto: "media/metaal/Modern/Japura%20.jpg",
        alt: "Model Japura, moderne metalen poort van Poortland"
      }, {
        naam: "Japura",
        foto: "media/metaal/Modern/Japura.jpg",
        alt: "Model Japura, moderne metalen poort van Poortland"
      }, {
        naam: "Kama",
        foto: "media/metaal/Modern/Kama%20%20%20%20.jpg",
        alt: "Model Kama, moderne metalen poort van Poortland"
      }, {
        naam: "Kama",
        foto: "media/metaal/Modern/Kama%20%20%20.jpg",
        alt: "Model Kama, moderne metalen poort van Poortland"
      }, {
        naam: "Kama",
        foto: "media/metaal/Modern/Kama%20%20.jpg",
        alt: "Model Kama, moderne metalen poort van Poortland"
      }, {
        naam: "Kama",
        foto: "media/metaal/Modern/Kama%20.jpg",
        alt: "Model Kama, moderne metalen poort van Poortland"
      }, {
        naam: "Kama",
        foto: "media/metaal/Modern/Kama.jpg",
        alt: "Model Kama, moderne metalen poort van Poortland"
      }, {
        naam: "Kama zonder middenstijl",
        foto: "media/metaal/Modern/Kama%20zonder%20middenstijl.jpg",
        alt: "Model Kama zonder middenstijl, moderne metalen poort van Poortland"
      }, {
        naam: "Kassai",
        foto: "media/metaal/Modern/Kassai%20.jpg",
        alt: "Model Kassai, moderne metalen poort van Poortland"
      }, {
        naam: "Kassai",
        foto: "media/metaal/Modern/Kassai.jpg",
        alt: "Model Kassai, moderne metalen poort van Poortland"
      }, {
        naam: "Killian",
        foto: "media/metaal/Modern/Killian.jpg",
        alt: "Model Killian, moderne metalen poort van Poortland"
      }, {
        naam: "Kwai",
        foto: "media/metaal/Modern/Kwai%20%20%20.jpg",
        alt: "Model Kwai, moderne metalen poort van Poortland"
      }, {
        naam: "Kwai combi glas",
        foto: "media/metaal/Modern/Kwai%20combi%20glas%20.jpg",
        alt: "Model Kwai combi glas, moderne metalen poort van Poortland"
      }, {
        naam: "Kwai combi glas",
        foto: "media/metaal/Modern/Kwai%20combi%20glas.jpg",
        alt: "Model Kwai combi glas, moderne metalen poort van Poortland"
      }, {
        naam: "Kwai met boog",
        foto: "media/metaal/Modern/Kwai%20met%20boog%20%20%20.jpg",
        alt: "Model Kwai met boog, moderne metalen poort van Poortland"
      }, {
        naam: "Kwai met boog",
        foto: "media/metaal/Modern/Kwai%20met%20boog%20.jpg",
        alt: "Model Kwai met boog, moderne metalen poort van Poortland"
      }, {
        naam: "Kwai met boog",
        foto: "media/metaal/Modern/Kwai%20met%20boog.jpg",
        alt: "Model Kwai met boog, moderne metalen poort van Poortland"
      }, {
        naam: "Kwai perfo",
        foto: "media/metaal/Modern/Kwai%20perfo%20%20%20%20%20%20%20%20%20%20.jpg",
        alt: "Model Kwai perfo, moderne metalen poort van Poortland"
      }, {
        naam: "Kwai perfo",
        foto: "media/metaal/Modern/Kwai%20perfo%20%20%20%20%20%20%20%20.jpg",
        alt: "Model Kwai perfo, moderne metalen poort van Poortland"
      }, {
        naam: "Kwai perfo",
        foto: "media/metaal/Modern/Kwai%20perfo%20%20%20%20%20%20%20.jpg",
        alt: "Model Kwai perfo, moderne metalen poort van Poortland"
      }, {
        naam: "Kwai perfo",
        foto: "media/metaal/Modern/Kwai%20perfo%20%20%20%20%20%20.jpg",
        alt: "Model Kwai perfo, moderne metalen poort van Poortland"
      }, {
        naam: "Kwai perfo",
        foto: "media/metaal/Modern/Kwai%20perfo%20%20%20%20%20.jpg",
        alt: "Model Kwai perfo, moderne metalen poort van Poortland"
      }, {
        naam: "Kwai perfo",
        foto: "media/metaal/Modern/Kwai%20perfo%20%20%20%20.jpg",
        alt: "Model Kwai perfo, moderne metalen poort van Poortland"
      }, {
        naam: "Kwai perfo",
        foto: "media/metaal/Modern/Kwai%20perfo%20%20%20.jpg",
        alt: "Model Kwai perfo, moderne metalen poort van Poortland"
      }, {
        naam: "Kwai perfo",
        foto: "media/metaal/Modern/Kwai%20perfo%20.jpg",
        alt: "Model Kwai perfo, moderne metalen poort van Poortland"
      }, {
        naam: "Kwai perfo",
        foto: "media/metaal/Modern/Kwai%20perfo.%20.jpg",
        alt: "Model Kwai perfo, moderne metalen poort van Poortland"
      }, {
        naam: "Kwai perfo",
        foto: "media/metaal/Modern/Kwai%20perfo.jpg",
        alt: "Model Kwai perfo, moderne metalen poort van Poortland"
      }, {
        naam: "Kwai plane",
        foto: "media/metaal/Modern/Kwai%20plane%20%20%20%20.jpg",
        alt: "Model Kwai plane, moderne metalen poort van Poortland"
      }, {
        naam: "Kwai plane",
        foto: "media/metaal/Modern/Kwai%20plane%20%20%20.jpg",
        alt: "Model Kwai plane, moderne metalen poort van Poortland"
      }, {
        naam: "Kwai plane",
        foto: "media/metaal/Modern/Kwai%20plane%20.jpg",
        alt: "Model Kwai plane, moderne metalen poort van Poortland"
      }, {
        naam: "Kwai plane",
        foto: "media/metaal/Modern/Kwai%20plane.%20.jpg",
        alt: "Model Kwai plane, moderne metalen poort van Poortland"
      }, {
        naam: "Kwai plane",
        foto: "media/metaal/Modern/Kwai%20plane.jpg",
        alt: "Model Kwai plane, moderne metalen poort van Poortland"
      }, {
        naam: "Kwai plane ligna",
        foto: "media/metaal/Modern/Kwai%20plane%20ligna%20%20%20%20.jpg",
        alt: "Model Kwai plane ligna, moderne metalen poort van Poortland"
      }, {
        naam: "Kwai plane ligna",
        foto: "media/metaal/Modern/Kwai%20plane%20ligna%20%20%20.jpg",
        alt: "Model Kwai plane ligna, moderne metalen poort van Poortland"
      }, {
        naam: "Kwai plane ligna",
        foto: "media/metaal/Modern/Kwai%20plane%20ligna%20%20.jpg",
        alt: "Model Kwai plane ligna, moderne metalen poort van Poortland"
      }, {
        naam: "Kwai plane ligna",
        foto: "media/metaal/Modern/Kwai%20plane%20ligna%20.jpg",
        alt: "Model Kwai plane ligna, moderne metalen poort van Poortland"
      }, {
        naam: "Kwai plane ligna",
        foto: "media/metaal/Modern/Kwai%20plane%20ligna.jpg",
        alt: "Model Kwai plane ligna, moderne metalen poort van Poortland"
      }, {
        naam: "Kwai vlak",
        foto: "media/metaal/Modern/Kwai%20vlak.jpg",
        alt: "Model Kwai vlak, moderne metalen poort van Poortland"
      }, {
        naam: "Kwai volle plaat",
        foto: "media/metaal/Modern/Kwai%20volle%20plaat.jpg",
        alt: "Model Kwai volle plaat, moderne metalen poort van Poortland"
      }, {
        naam: "Kwai volle plaat combi perfo",
        foto: "media/metaal/Modern/Kwai%20volle%20plaat%20combi%20perfo.jpg",
        alt: "Model Kwai volle plaat combi perfo, moderne metalen poort van Poortland"
      }, {
        naam: "Notec",
        foto: "media/metaal/Modern/Notec.jpg",
        alt: "Model Notec, moderne metalen poort van Poortland"
      }, {
        naam: "Po",
        foto: "media/metaal/Modern/Po.jpg",
        alt: "Model Po, moderne metalen poort van Poortland"
      }, {
        naam: "Puntpoort",
        foto: "media/metaal/Modern/Puntpoort%20%20.jpg",
        alt: "Model Puntpoort, moderne metalen poort van Poortland"
      }, {
        naam: "Puntpoort",
        foto: "media/metaal/Modern/Puntpoort%20.jpg",
        alt: "Model Puntpoort, moderne metalen poort van Poortland"
      }, {
        naam: "Puntpoort",
        foto: "media/metaal/Modern/Puntpoort.jpg",
        alt: "Model Puntpoort, moderne metalen poort van Poortland"
      }, {
        naam: "Robson met plaat",
        foto: "media/metaal/Modern/Robson%20met%20plaat.jpg",
        alt: "Model Robson met plaat, moderne metalen poort van Poortland"
      }, {
        naam: "Spijlenpoort",
        foto: "media/metaal/Modern/Spijlenpoort%20%20%20%20%20%20.jpg",
        alt: "Model Spijlenpoort, moderne metalen poort van Poortland"
      }, {
        naam: "Spijlenpoort",
        foto: "media/metaal/Modern/Spijlenpoort%20%20%20%20%20.jpg",
        alt: "Model Spijlenpoort, moderne metalen poort van Poortland"
      }, {
        naam: "Spijlenpoort",
        foto: "media/metaal/Modern/Spijlenpoort%20%20%20%20.jpg",
        alt: "Model Spijlenpoort, moderne metalen poort van Poortland"
      }, {
        naam: "Spijlenpoort",
        foto: "media/metaal/Modern/Spijlenpoort%20%20%20.jpg",
        alt: "Model Spijlenpoort, moderne metalen poort van Poortland"
      }, {
        naam: "Spijlenpoort",
        foto: "media/metaal/Modern/Spijlenpoort%20%20.jpg",
        alt: "Model Spijlenpoort, moderne metalen poort van Poortland"
      }, {
        naam: "Spijlenpoort",
        foto: "media/metaal/Modern/Spijlenpoort%20.jpg",
        alt: "Model Spijlenpoort, moderne metalen poort van Poortland"
      }, {
        naam: "Spijlenpoort",
        foto: "media/metaal/Modern/Spijlenpoort.jpg",
        alt: "Model Spijlenpoort, moderne metalen poort van Poortland"
      }, {
        naam: "Talisker",
        foto: "media/metaal/Modern/Talisker.jpg",
        alt: "Model Talisker, moderne metalen poort van Poortland"
      }, {
        naam: "Tigris",
        foto: "media/metaal/Modern/Tigris%20%20%20%20%20%20%20.jpg",
        alt: "Model Tigris, moderne metalen poort van Poortland"
      }, {
        naam: "Tigris",
        foto: "media/metaal/Modern/Tigris%20%20%20%20%20%20.jpg",
        alt: "Model Tigris, moderne metalen poort van Poortland"
      }, {
        naam: "Tigris",
        foto: "media/metaal/Modern/Tigris%20%20%20%20%20.jpg",
        alt: "Model Tigris, moderne metalen poort van Poortland"
      }, {
        naam: "Tigris",
        foto: "media/metaal/Modern/Tigris%20%20%20%20.jpg",
        alt: "Model Tigris, moderne metalen poort van Poortland"
      }, {
        naam: "Tigris",
        foto: "media/metaal/Modern/Tigris%20%20%20.jpg",
        alt: "Model Tigris, moderne metalen poort van Poortland"
      }, {
        naam: "Tigris",
        foto: "media/metaal/Modern/Tigris%20%20.jpg",
        alt: "Model Tigris, moderne metalen poort van Poortland"
      }, {
        naam: "Tigris",
        foto: "media/metaal/Modern/Tigris%20.jpg",
        alt: "Model Tigris, moderne metalen poort van Poortland"
      }, {
        naam: "Tigris",
        foto: "media/metaal/Modern/Tigris.jpg",
        alt: "Model Tigris, moderne metalen poort van Poortland"
      }]
    }, {
      tab: "Klassiek zonder sierpunten",
      types: [{
        naam: "Mississipi",
        foto: "media/metaal/Klassiek%20zonder%20punten/Mississipi%20.jpg",
        alt: "Model Mississipi, klassieke metalen poort zonder sierpunten van Poortland"
      }, {
        naam: "Mississipi",
        foto: "media/metaal/Klassiek%20zonder%20punten/Mississipi.jpg",
        alt: "Model Mississipi, klassieke metalen poort zonder sierpunten van Poortland"
      }, {
        naam: "Siret",
        foto: "media/metaal/Klassiek%20zonder%20punten/Siret.jpg",
        alt: "Model Siret, klassieke metalen poort zonder sierpunten van Poortland"
      }, {
        naam: "Taag",
        foto: "media/metaal/Klassiek%20zonder%20punten/Taag%20.jpg",
        alt: "Model Taag, klassieke metalen poort zonder sierpunten van Poortland"
      }, {
        naam: "Taag",
        foto: "media/metaal/Klassiek%20zonder%20punten/Taag.jpg",
        alt: "Model Taag, klassieke metalen poort zonder sierpunten van Poortland"
      }, {
        naam: "Taag met plaat",
        foto: "media/metaal/Klassiek%20zonder%20punten/Taag%20met%20plaat.jpg",
        alt: "Model Taag met plaat, klassieke metalen poort zonder sierpunten van Poortland"
      }, {
        naam: "Veluwe",
        foto: "media/metaal/Klassiek%20zonder%20punten/Veluwe%20.jpg",
        alt: "Model Veluwe, klassieke metalen poort zonder sierpunten van Poortland"
      }, {
        naam: "Veluwe",
        foto: "media/metaal/Klassiek%20zonder%20punten/Veluwe.%20.jpg",
        alt: "Model Veluwe, klassieke metalen poort zonder sierpunten van Poortland"
      }, {
        naam: "Veluwe",
        foto: "media/metaal/Klassiek%20zonder%20punten/Veluwe.jpg",
        alt: "Model Veluwe, klassieke metalen poort zonder sierpunten van Poortland"
      }, {
        naam: "Veluwe dubbele cirkel",
        foto: "media/metaal/Klassiek%20zonder%20punten/Veluwe%20dubbele%20cirkel.jpg",
        alt: "Model Veluwe dubbele cirkel, klassieke metalen poort zonder sierpunten van Poortland"
      }, {
        naam: "Veluwe recht met plaat",
        foto: "media/metaal/Klassiek%20zonder%20punten/Veluwe%20recht%20met%20plaat.jpg",
        alt: "Model Veluwe recht met plaat, klassieke metalen poort zonder sierpunten van Poortland"
      }, {
        naam: "Veluwe ronde boog met plaat",
        foto: "media/metaal/Klassiek%20zonder%20punten/Veluwe%20ronde%20boog%20met%20plaat.jpg",
        alt: "Model Veluwe ronde boog met plaat, klassieke metalen poort zonder sierpunten van Poortland"
      }]
    }, {
      tab: "Klassiek met sierpunten",
      types: [{
        naam: "Amstel",
        foto: "media/metaal/Klassiek%20met%20punten/Amstel.jpg",
        alt: "Model Amstel, klassieke metalen poort met sierpunten van Poortland"
      }, {
        naam: "Argesj",
        foto: "media/metaal/Klassiek%20met%20punten/Argesj.jpg",
        alt: "Model Argesj, klassieke metalen poort met sierpunten van Poortland"
      }, {
        naam: "Aveyron",
        foto: "media/metaal/Klassiek%20met%20punten/Aveyron.jpg",
        alt: "Model Aveyron, klassieke metalen poort met sierpunten van Poortland"
      }, {
        naam: "Beekvliet",
        foto: "media/metaal/Klassiek%20met%20punten/Beekvliet%20.jpg",
        alt: "Model Beekvliet, klassieke metalen poort met sierpunten van Poortland"
      }, {
        naam: "Beekvliet",
        foto: "media/metaal/Klassiek%20met%20punten/Beekvliet.%20.jpg",
        alt: "Model Beekvliet, klassieke metalen poort met sierpunten van Poortland"
      }, {
        naam: "Beekvliet",
        foto: "media/metaal/Klassiek%20met%20punten/Beekvliet.jpg",
        alt: "Model Beekvliet, klassieke metalen poort met sierpunten van Poortland"
      }, {
        naam: "Beekvliet met plaat",
        foto: "media/metaal/Klassiek%20met%20punten/Beekvliet%20met%20plaat.jpg",
        alt: "Model Beekvliet met plaat, klassieke metalen poort met sierpunten van Poortland"
      }, {
        naam: "Brenta",
        foto: "media/metaal/Klassiek%20met%20punten/Brenta%20%20.jpg",
        alt: "Model Brenta, klassieke metalen poort met sierpunten van Poortland"
      }, {
        naam: "Brenta",
        foto: "media/metaal/Klassiek%20met%20punten/Brenta%20.jpg",
        alt: "Model Brenta, klassieke metalen poort met sierpunten van Poortland"
      }, {
        naam: "Brenta",
        foto: "media/metaal/Klassiek%20met%20punten/Brenta.jpg",
        alt: "Model Brenta, klassieke metalen poort met sierpunten van Poortland"
      }, {
        naam: "Brenta met plaat",
        foto: "media/metaal/Klassiek%20met%20punten/Brenta%20met%20plaat.jpg",
        alt: "Model Brenta met plaat, klassieke metalen poort met sierpunten van Poortland"
      }, {
        naam: "Cumberland",
        foto: "media/metaal/Klassiek%20met%20punten/Cumberland%20.jpg",
        alt: "Model Cumberland, klassieke metalen poort met sierpunten van Poortland"
      }, {
        naam: "Cumberland",
        foto: "media/metaal/Klassiek%20met%20punten/Cumberland.%20%20%20.jpg",
        alt: "Model Cumberland, klassieke metalen poort met sierpunten van Poortland"
      }, {
        naam: "Cumberland",
        foto: "media/metaal/Klassiek%20met%20punten/Cumberland.%20%20.jpg",
        alt: "Model Cumberland, klassieke metalen poort met sierpunten van Poortland"
      }, {
        naam: "Cumberland",
        foto: "media/metaal/Klassiek%20met%20punten/Cumberland.%20.jpg",
        alt: "Model Cumberland, klassieke metalen poort met sierpunten van Poortland"
      }, {
        naam: "Cumberland",
        foto: "media/metaal/Klassiek%20met%20punten/Cumberland.jpg",
        alt: "Model Cumberland, klassieke metalen poort met sierpunten van Poortland"
      }, {
        naam: "Cumberland met plaat",
        foto: "media/metaal/Klassiek%20met%20punten/Cumberland%20met%20plaat%20.jpg",
        alt: "Model Cumberland met plaat, klassieke metalen poort met sierpunten van Poortland"
      }, {
        naam: "Cumberland met plaat",
        foto: "media/metaal/Klassiek%20met%20punten/Cumberland%20met%20plaat.jpg",
        alt: "Model Cumberland met plaat, klassieke metalen poort met sierpunten van Poortland"
      }, {
        naam: "Esla",
        foto: "media/metaal/Klassiek%20met%20punten/Esla%20%20.jpg",
        alt: "Model Esla, klassieke metalen poort met sierpunten van Poortland"
      }, {
        naam: "Esla",
        foto: "media/metaal/Klassiek%20met%20punten/Esla%20.jpg",
        alt: "Model Esla, klassieke metalen poort met sierpunten van Poortland"
      }, {
        naam: "Esla",
        foto: "media/metaal/Klassiek%20met%20punten/Esla.jpg",
        alt: "Model Esla, klassieke metalen poort met sierpunten van Poortland"
      }, {
        naam: "Esla met plaat",
        foto: "media/metaal/Klassiek%20met%20punten/Esla%20met%20plaat.jpg",
        alt: "Model Esla met plaat, klassieke metalen poort met sierpunten van Poortland"
      }, {
        naam: "Esla special",
        foto: "media/metaal/Klassiek%20met%20punten/Esla%20special.jpg",
        alt: "Model Esla special, klassieke metalen poort met sierpunten van Poortland"
      }, {
        naam: "Lake ontario",
        foto: "media/metaal/Klassiek%20met%20punten/Lake%20ontario.jpg",
        alt: "Model Lake ontario, klassieke metalen poort met sierpunten van Poortland"
      }, {
        naam: "Manitoba",
        foto: "media/metaal/Klassiek%20met%20punten/Manitoba%20.jpg",
        alt: "Model Manitoba, klassieke metalen poort met sierpunten van Poortland"
      }, {
        naam: "Manitoba",
        foto: "media/metaal/Klassiek%20met%20punten/Manitoba.jpg",
        alt: "Model Manitoba, klassieke metalen poort met sierpunten van Poortland"
      }, {
        naam: "Oosterschelde",
        foto: "media/metaal/Klassiek%20met%20punten/Oosterschelde%20.jpg",
        alt: "Model Oosterschelde, klassieke metalen poort met sierpunten van Poortland"
      }, {
        naam: "Oosterschelde",
        foto: "media/metaal/Klassiek%20met%20punten/Oosterschelde.jpg",
        alt: "Model Oosterschelde, klassieke metalen poort met sierpunten van Poortland"
      }, {
        naam: "Oosterschelde met plaat",
        foto: "media/metaal/Klassiek%20met%20punten/Oosterschelde%20met%20plaat.jpg",
        alt: "Model Oosterschelde met plaat, klassieke metalen poort met sierpunten van Poortland"
      }, {
        naam: "Rhone",
        foto: "media/metaal/Klassiek%20met%20punten/Rhone.jpg",
        alt: "Model Rhone, klassieke metalen poort met sierpunten van Poortland"
      }, {
        naam: "Roer",
        foto: "media/metaal/Klassiek%20met%20punten/Roer.jpg",
        alt: "Model Roer, klassieke metalen poort met sierpunten van Poortland"
      }, {
        naam: "Sado",
        foto: "media/metaal/Klassiek%20met%20punten/Sado.jpg",
        alt: "Model Sado, klassieke metalen poort met sierpunten van Poortland"
      }, {
        naam: "Siret",
        foto: "media/metaal/Klassiek%20met%20punten/Siret.jpg",
        alt: "Model Siret, klassieke metalen poort met sierpunten van Poortland"
      }, {
        naam: "Vienne",
        foto: "media/metaal/Klassiek%20met%20punten/Vienne%20.jpg",
        alt: "Model Vienne, klassieke metalen poort met sierpunten van Poortland"
      }, {
        naam: "Vienne",
        foto: "media/metaal/Klassiek%20met%20punten/Vienne.jpg",
        alt: "Model Vienne, klassieke metalen poort met sierpunten van Poortland"
      }, {
        naam: "Westerschelde",
        foto: "media/metaal/Klassiek%20met%20punten/Westerschelde.jpg",
        alt: "Model Westerschelde, klassieke metalen poort met sierpunten van Poortland"
      }, {
        naam: "Yellowstone",
        foto: "media/metaal/Klassiek%20met%20punten/Yellowstone.jpg",
        alt: "Model Yellowstone, klassieke metalen poort met sierpunten van Poortland"
      }, {
        naam: "Yukon",
        foto: "media/metaal/Klassiek%20met%20punten/Yukon.jpg",
        alt: "Model Yukon, klassieke metalen poort met sierpunten van Poortland"
      }]
    }, {
      tab: "Art Deco",
      types: [{
        naam: "Apollo",
        foto: "media/metaal/Art%20Deco/Apollo.jpg",
        alt: "Model Apollo, metalen poort in art deco stijl van Poortland"
      }, {
        naam: "Loch Lomond",
        foto: "media/metaal/Art%20Deco/Loch%20Lomond%20%20%20%20.jpg",
        alt: "Model Loch Lomond, metalen poort in art deco stijl van Poortland"
      }, {
        naam: "Loch Lomond",
        foto: "media/metaal/Art%20Deco/Loch%20Lomond%20%20.jpg",
        alt: "Model Loch Lomond, metalen poort in art deco stijl van Poortland"
      }, {
        naam: "Loch Lomond",
        foto: "media/metaal/Art%20Deco/Loch%20Lomond%20.jpg",
        alt: "Model Loch Lomond, metalen poort in art deco stijl van Poortland"
      }, {
        naam: "Loch Lomond",
        foto: "media/metaal/Art%20Deco/Loch%20Lomond.jpg",
        alt: "Model Loch Lomond, metalen poort in art deco stijl van Poortland"
      }, {
        naam: "Tweed",
        foto: "media/metaal/Art%20Deco/Tweed%20%20%20%20%20.jpg",
        alt: "Model Tweed, metalen poort in art deco stijl van Poortland"
      }, {
        naam: "Tweed",
        foto: "media/metaal/Art%20Deco/Tweed%20%20%20%20.jpg",
        alt: "Model Tweed, metalen poort in art deco stijl van Poortland"
      }, {
        naam: "Tweed",
        foto: "media/metaal/Art%20Deco/Tweed%20%20.jpg",
        alt: "Model Tweed, metalen poort in art deco stijl van Poortland"
      }, {
        naam: "Tweed",
        foto: "media/metaal/Art%20Deco/Tweed%20.jpg",
        alt: "Model Tweed, metalen poort in art deco stijl van Poortland"
      }, {
        naam: "Tweed",
        foto: "media/metaal/Art%20Deco/Tweed.jpg",
        alt: "Model Tweed, metalen poort in art deco stijl van Poortland"
      }, {
        naam: "Vleet",
        foto: "media/metaal/Art%20Deco/Vleet%20.jpg",
        alt: "Model Vleet, metalen poort in art deco stijl van Poortland"
      }, {
        naam: "Vleet",
        foto: "media/metaal/Art%20Deco/Vleet.jpg",
        alt: "Model Vleet, metalen poort in art deco stijl van Poortland"
      }]
    }, {
      tab: "Cottage",
      types: [{
        naam: "Luxus",
        foto: "media/metaal/Cottage/Luxus%20%20%20.jpg",
        alt: "Model Luxus, metalen poort in cottagestijl van Poortland"
      }, {
        naam: "Luxus",
        foto: "media/metaal/Cottage/Luxus%20.jpg",
        alt: "Model Luxus, metalen poort in cottagestijl van Poortland"
      }, {
        naam: "Luxus",
        foto: "media/metaal/Cottage/Luxus.jpg",
        alt: "Model Luxus, metalen poort in cottagestijl van Poortland"
      }, {
        naam: "Luxus met plaat",
        foto: "media/metaal/Cottage/Luxus%20met%20plaat.jpg",
        alt: "Model Luxus met plaat, metalen poort in cottagestijl van Poortland"
      }, {
        naam: "Odum",
        foto: "media/metaal/Cottage/Odum.jpg",
        alt: "Model Odum, metalen poort in cottagestijl van Poortland"
      }, {
        naam: "Orinoco",
        foto: "media/metaal/Cottage/Orinoco%20%20%20%20%20%20%20%20%20.jpg",
        alt: "Model Orinoco, metalen poort in cottagestijl van Poortland"
      }, {
        naam: "Orinoco",
        foto: "media/metaal/Cottage/Orinoco%20%20%20%20%20%20%20%20.jpg",
        alt: "Model Orinoco, metalen poort in cottagestijl van Poortland"
      }, {
        naam: "Orinoco",
        foto: "media/metaal/Cottage/Orinoco%20%20%20%20%20%20.jpg",
        alt: "Model Orinoco, metalen poort in cottagestijl van Poortland"
      }, {
        naam: "Orinoco",
        foto: "media/metaal/Cottage/Orinoco%20%20%20%20%20.jpg",
        alt: "Model Orinoco, metalen poort in cottagestijl van Poortland"
      }, {
        naam: "Orinoco",
        foto: "media/metaal/Cottage/Orinoco%20%20%20%20.jpg",
        alt: "Model Orinoco, metalen poort in cottagestijl van Poortland"
      }, {
        naam: "Orinoco",
        foto: "media/metaal/Cottage/Orinoco%20%20%20.jpg",
        alt: "Model Orinoco, metalen poort in cottagestijl van Poortland"
      }, {
        naam: "Orinoco",
        foto: "media/metaal/Cottage/Orinoco%20.jpg",
        alt: "Model Orinoco, metalen poort in cottagestijl van Poortland"
      }, {
        naam: "Orinoco",
        foto: "media/metaal/Cottage/Orinoco.jpg",
        alt: "Model Orinoco, metalen poort in cottagestijl van Poortland"
      }, {
        naam: "Orinoco met plaat",
        foto: "media/metaal/Cottage/Orinoco%20met%20plaat.jpg",
        alt: "Model Orinoco met plaat, metalen poort in cottagestijl van Poortland"
      }]
    }, {
      tab: "Uniek",
      types: [{
        naam: "Custom klassiek",
        foto: "media/metaal/Unieke%20poorten/Custom%20klassiek%20%20%20.jpg",
        alt: "Custom klassiek, unieke poort op maat van Poortland"
      }, {
        naam: "Custom klassiek",
        foto: "media/metaal/Unieke%20poorten/Custom%20klassiek%20%20.jpg",
        alt: "Custom klassiek, unieke poort op maat van Poortland"
      }, {
        naam: "Custom klassiek",
        foto: "media/metaal/Unieke%20poorten/Custom%20klassiek%20.jpg",
        alt: "Custom klassiek, unieke poort op maat van Poortland"
      }, {
        naam: "Custom klassiek",
        foto: "media/metaal/Unieke%20poorten/Custom%20klassiek.jpg",
        alt: "Custom klassiek, unieke poort op maat van Poortland"
      }, {
        naam: "Custom kwai",
        foto: "media/metaal/Unieke%20poorten/Custom%20kwai.jpg",
        alt: "Custom kwai, unieke poort op maat van Poortland"
      }, {
        naam: "Custom made klassiek",
        foto: "media/metaal/Unieke%20poorten/Custom%20made%20klassiek%20%20%20%20%20%20%20.jpg",
        alt: "Custom made klassiek, unieke poort op maat van Poortland"
      }, {
        naam: "Custom made klassiek",
        foto: "media/metaal/Unieke%20poorten/Custom%20made%20klassiek%20%20%20%20%20%20.jpg",
        alt: "Custom made klassiek, unieke poort op maat van Poortland"
      }, {
        naam: "Custom made klassiek",
        foto: "media/metaal/Unieke%20poorten/Custom%20made%20klassiek%20%20%20%20%20.jpg",
        alt: "Custom made klassiek, unieke poort op maat van Poortland"
      }, {
        naam: "Custom modern",
        foto: "media/metaal/Unieke%20poorten/Custom%20modern.jpg",
        alt: "Custom modern, unieke poort op maat van Poortland"
      }]
    }],
    producten: [{
      titel: 'Strak en modern',
      tekst: 'Gesloten of halfopen poorten met rustige, horizontale lijnen.',
      beeld: 'media/aluminium-poort.jpg'
    }, {
      titel: 'Klassiek sierwerk',
      tekst: 'Verticale spijlen en verfijnde details voor een tijdloze look.',
      beeld: 'media/realisatie-metaal-2.jpeg'
    }, {
      titel: 'Volledig gepersonaliseerd',
      tekst: 'Een uniek ontwerp, van patroon tot afwerking, helemaal naar uw wens.',
      beeld: 'media/stalen-poort.jpg'
    }],
    realisaties: {
      filters: ['Alle', 'Modern', 'Klassiek', 'Metaal'],
      items: [{
        beeld: 'media/realisatie-metaal-1.jpeg',
        type: 'Schuifpoort in staal',
        plaats: 'Mechelen',
        tags: ['Modern', 'Metaal'],
        ratio: '4 / 3'
      }, {
        beeld: 'media/realisatie-metaal-2.jpeg',
        type: 'Klassieke sierpoort',
        plaats: 'Bonheiden',
        tags: ['Klassiek', 'Metaal'],
        ratio: '3 / 4'
      }, {
        beeld: 'media/aluminium-poort.jpg',
        type: 'Aluminium latwerk',
        plaats: 'Kontich',
        tags: ['Modern', 'Metaal'],
        ratio: '1 / 1'
      }, {
        beeld: 'media/stalen-poort.jpg',
        type: 'Strakke staalpoort',
        plaats: 'Duffel',
        tags: ['Modern', 'Metaal'],
        ratio: '4 / 3'
      }, {
        beeld: 'media/realisatie-alu-1.jpeg',
        type: 'Aluminium draaipoort',
        plaats: 'Lier',
        tags: ['Modern', 'Metaal'],
        ratio: '4 / 3'
      }, {
        beeld: 'media/realisatie-metaal-1.jpeg',
        type: 'Poort met automatisering',
        plaats: 'Sint-Katelijne-Waver',
        tags: ['Modern', 'Metaal'],
        ratio: '3 / 4'
      }]
    },
    aluminiumBlok: {
      eyebrow: 'Exclusief patent voor de Benelux',
      titel: 'Zoek je de charme van hout met de ultieme kracht van metaal?',
      titel2: 'Ontdek aluminium.',
      alinea: ['Wist je dat onze aluminium meccano poorten op een heel unieke manier worden gebouwd? De profielen zijn er speciaal voor ontworpen: inwendig zitten meerdere verstevigingen en waar scharnieren of motorbevestigingen komen kunnen extra verstevigingsprofielen geplaatst worden. In ons gespecialiseerde atelier lassen we niet: alle profielen worden eerst gelakt in een automatische lakstraat, dan met CNC op maat gefreesd, in elkaar gestoken en bevestigd met inoxschroeven die na montage onzichtbaar zijn. Poortland heeft hiervoor het exclusieve patent voor de Benelux. Het resultaat: zeer sterke, duurzame verbindingen en bij schade kan elk profiel afzonderlijk vervangen worden.', 'Doordat elk profiel eerst afzonderlijk wordt gelakt en pas daarna gemonteerd, krijgt uitzetting door het weer geen kans om de lak te beschadigen.'],
      puntenKop: 'Waarom een geschroefde aluminium poort de slimste keuze is:',
      punten: [['Oersterk', 'Tot wel 2,5 keer sterker dan een traditionele gelaste poort.'], ['Geen lakschade', 'De lak blijft intact, ook als de temperatuur schommelt.'], ['Duurzame bevestigingen', 'Geen risico op uitgescheurde scharnieren of motorophangingen.'], ['Slim te herstellen', 'Bij eventuele schade vervangen we eenvoudig één afzonderlijk profiel.']]
    },
    kwaliteit: {
      titel: 'Beschermd tegen roest en weer',
      beeld: 'media/stalen-poort.jpg',
      intro: 'Elke metalen poort krijgt een meerlaagse bescherming, zodat ze jarenlang mooi en sterk blijft, ook in weer en wind.',
      kenmerken: [{
        titel: 'Warm verzinkt',
        tekst: 'Een zinklaag beschermt het staal grondig tegen roest.'
      }, {
        titel: 'Gemetalliseerd',
        tekst: 'Een extra hechtlaag voor een duurzame afwerking.'
      }, {
        titel: 'Hoogwaardige poederlak',
        tekst: 'Een strak en slijtvast kleuroppervlak naar keuze.'
      }, {
        titel: 'Weerbestendig',
        tekst: 'Bestand tegen zon, regen en temperatuurschommelingen.'
      }]
    },
    testimonial: {
      quote: 'Onze stalen schuifpoort is strak, stevig en werkt na jaren nog perfect. Van advies tot plaatsing verliep alles verzorgd.',
      naam: 'Familie D.',
      gemeente: 'Mechelen',
      project: 'Schuifpoort in staal',
      beeld: 'media/realisatie-metaal-2.jpeg'
    },
    faq: [{
      q: 'Wat kost een metalen poort op maat?',
      a: 'De prijs hangt af van de afmetingen, het model, de afwerking en eventuele automatisering. Na een opmeting krijgt u een duidelijke offerte zonder verrassingen.'
    }, {
      q: 'Roest een metalen poort niet na verloop van tijd?',
      a: 'Dankzij het warm verzinken, metalliseren en poederlakken is uw poort grondig beschermd tegen roest en weersinvloeden.'
    }, {
      q: 'Welke poort past bij een korte oprit?',
      a: 'Bij een korte of hellende oprit is een schuifpoort vaak de beste keuze, omdat ze zijdelings opent en geen zwenkruimte nodig heeft.'
    }, {
      q: 'Kan een metalen poort geautomatiseerd worden?',
      a: 'Ja, zowel nieuwe als bestaande metalen poorten kunnen wij automatiseren met betrouwbare FAAC aandrijvingen.'
    }, {
      q: 'Hoe onderhoud ik een metalen poort?',
      a: 'Een metalen poort vraagt weinig onderhoud. Af en toe reinigen en een jaarlijks nazicht van de automatisering volstaan meestal.'
    }, {
      q: 'Is de opmeting inbegrepen?',
      a: 'Ja, wij komen steeds ter plaatse voor advies en een nauwkeurige opmeting voor we een poort maken.'
    }]
  },
  houten: {
    title: 'Massief houten poorten op maat | Poortland Mechelen',
    eyebrow: 'Massief houten poorten',
    h1: 'Massief houten poorten op maat',
    introKort: 'Warm, natuurlijk en vol karakter. Poortland maakt massief houten poorten in duurzame hardhoutsoorten, volledig op maat en met oog voor detail.',
    heroBeeld: 'media/hout/Custom%20Padoek.jpg',
    heroLabel: 'Natuurlijk maatwerk',
    materiaalFotos: ['media/houten-poort.jpg', 'media/realisatie-hout-1.jpeg', 'media/staal-hout.jpg', 'media/realisatie-hout-2.jpeg', 'media/hero.jpg'],
    erpPoortType: 'hout',
    modellenPlat: [{
      naam: "Custom Padoek",
      foto: "media/hout/Custom%20Padoek%20.jpg",
      alt: "Model Custom Padoek, houten poort van Poortland"
    }, {
      naam: "Custom Padoek",
      foto: "media/hout/Custom%20Padoek.jpg",
      alt: "Model Custom Padoek, houten poort van Poortland"
    }, {
      naam: "Essen Padoek",
      foto: "media/hout/Essen%20Padoek%20%20%20%20%20%20.jpg",
      alt: "Model Essen Padoek, houten poort van Poortland"
    }, {
      naam: "Essen Padoek",
      foto: "media/hout/Essen%20Padoek%20%20%20%20%20.jpg",
      alt: "Model Essen Padoek, houten poort van Poortland"
    }, {
      naam: "Essen Padoek",
      foto: "media/hout/Essen%20Padoek%20%20%20%20.jpg",
      alt: "Model Essen Padoek, houten poort van Poortland"
    }, {
      naam: "Essen Padoek",
      foto: "media/hout/Essen%20Padoek%20%20%20.jpg",
      alt: "Model Essen Padoek, houten poort van Poortland"
    }, {
      naam: "Essen Padoek",
      foto: "media/hout/Essen%20Padoek%20%20.jpg",
      alt: "Model Essen Padoek, houten poort van Poortland"
    }, {
      naam: "Essen Padoek",
      foto: "media/hout/Essen%20Padoek%20.jpg",
      alt: "Model Essen Padoek, houten poort van Poortland"
    }, {
      naam: "Essen Padoek",
      foto: "media/hout/Essen%20Padoek.jpg",
      alt: "Model Essen Padoek, houten poort van Poortland"
    }, {
      naam: "Hamburg Padoek",
      foto: "media/hout/Hamburg%20Padoek%20.jpg",
      alt: "Model Hamburg Padoek, houten poort van Poortland"
    }, {
      naam: "Hamburg Padoek",
      foto: "media/hout/Hamburg%20Padoek.jpg",
      alt: "Model Hamburg Padoek, houten poort van Poortland"
    }, {
      naam: "Keulen",
      foto: "media/hout/Keulen%20%20.jpg",
      alt: "Model Keulen, houten poort van Poortland"
    }, {
      naam: "Keulen",
      foto: "media/hout/Keulen%20.jpg",
      alt: "Model Keulen, houten poort van Poortland"
    }, {
      naam: "Keulen",
      foto: "media/hout/Keulen.jpg",
      alt: "Model Keulen, houten poort van Poortland"
    }, {
      naam: "Orinoco",
      foto: "media/hout/Orinoco.jpg",
      alt: "Model Orinoco, houten poort van Poortland"
    }],
    productenTitel: 'Modellen in hout',
    producten: [{
      titel: 'Tijdloos massief hout',
      tekst: 'Volle houten panelen met een warme, natuurlijke uitstraling.',
      beeld: 'media/houten-poort.jpg'
    }, {
      titel: 'Modern horizontaal latwerk',
      tekst: 'Strakke, horizontale latten voor een eigentijdse look.',
      beeld: 'media/staal-hout.jpg'
    }, {
      titel: 'Landelijk en klassiek',
      tekst: 'Klassieke modellen die passen bij een landelijke woning.',
      beeld: 'media/realisatie-hout-2.jpeg'
    }],
    realisaties: {
      filters: ['Alle', 'Modern', 'Klassiek', 'Hout'],
      items: [{
        beeld: 'media/hero.jpg',
        type: 'Houten draaipoort',
        plaats: 'Bonheiden',
        tags: ['Klassiek', 'Hout'],
        ratio: '4 / 3'
      }, {
        beeld: 'media/realisatie-hout-1.jpeg',
        type: 'Modern latwerk',
        plaats: 'Mechelen',
        tags: ['Modern', 'Hout'],
        ratio: '3 / 4'
      }, {
        beeld: 'media/houten-poort.jpg',
        type: 'Massief houten poort',
        plaats: 'Keerbergen',
        tags: ['Klassiek', 'Hout'],
        ratio: '1 / 1'
      }, {
        beeld: 'media/staal-hout.jpg',
        type: 'Horizontaal latwerk',
        plaats: 'Duffel',
        tags: ['Modern', 'Hout'],
        ratio: '4 / 3'
      }, {
        beeld: 'media/realisatie-hout-2.jpeg',
        type: 'Landelijke poort',
        plaats: 'Putte',
        tags: ['Klassiek', 'Hout'],
        ratio: '4 / 3'
      }, {
        beeld: 'media/realisatie-hout-1.jpeg',
        type: 'Houten poort met detail',
        plaats: 'Lier',
        tags: ['Modern', 'Hout'],
        ratio: '3 / 4'
      }]
    },
    kwaliteit: {
      titel: 'Hout dat mooi veroudert',
      beeld: 'media/staal-hout.jpg',
      intro: 'Wij werken met zorgvuldig geselecteerde hardhoutsoorten die gemaakt zijn voor buitengebruik en jarenlang meegaan.',
      kenmerken: [{
        titel: 'Duurzame houtsoorten',
        tekst: 'Padouk en Iroko, gekend om hun stabiliteit en lange levensduur.'
      }, {
        titel: 'Behandeld voor buiten',
        tekst: 'Een verzorgde afwerking beschermt tegen vocht en zon.'
      }, {
        titel: 'Natuurlijke veroudering',
        tekst: 'Hout leeft en krijgt met de jaren een mooi karakter.'
      }, {
        titel: 'Stevige constructie',
        tekst: 'Massieve verbindingen zorgen voor een stabiele poort.'
      }]
    },
    testimonial: {
      quote: 'De houten poort geeft ons huis meteen warmte en karakter. Het advies over de houtsoort was echt deskundig.',
      naam: 'Familie V.',
      gemeente: 'Keerbergen',
      project: 'Houten draaipoort',
      beeld: 'media/realisatie-hout-1.jpeg'
    },
    faq: [{
      q: 'Wat kost een houten poort op maat?',
      a: 'De prijs hangt af van de houtsoort, het model, de afmetingen en eventuele automatisering. Na een opmeting krijgt u een heldere offerte.'
    }, {
      q: 'Welke houtsoorten gebruikt Poortland?',
      a: 'Wij werken vooral met Padouk en Iroko, hardhoutsoorten die bekend staan om hun stabiliteit en lange levensduur buiten.'
    }, {
      q: 'Hoeveel onderhoud vraagt een houten poort?',
      a: 'Hout leeft en verkleurt natuurlijk. Met een periodieke behandeling blijft de poort mooi. Ook zonder blijft ze stevig en functioneel.'
    }, {
      q: 'Kan een houten poort geautomatiseerd worden?',
      a: 'Ja, wij automatiseren houten draaipoorten en schuifpoorten met een aandrijving die past bij het gewicht en het gebruik.'
    }, {
      q: 'Verkleurt het hout na verloop van tijd?',
      a: 'Onbehandeld hout krijgt een natuurlijke, grijzere tint. Wenst u de originele kleur te behouden, dan adviseren wij een regelmatige behandeling.'
    }, {
      q: 'Is de opmeting inbegrepen?',
      a: 'Ja, wij komen steeds ter plaatse voor advies en een nauwkeurige opmeting.'
    }]
  },
  combinatie: {
    title: 'Poorten in hout en metaal op maat | Poortland',
    eyebrow: 'Combinatie hout en metaal',
    h1: 'Poorten in hout en metaal',
    introKort: 'De sterkte van metaal met de warmte van hout. Poortland maakt exclusieve combinatiepoorten waarin beide materialen perfect samenkomen.',
    heroBeeld: 'media/staal-hout.jpg',
    heroLabel: 'Hout en metaal op maat',
    materiaalFotos: ['media/staal-hout.jpg', 'media/hero.jpg', 'media/realisatie-hout-1.jpeg', 'media/stalen-poort.jpg', 'media/realisatie-metaal-1.jpeg'],
    automatisering: Object.assign({}, CAT_AUTO, {
      beeld: 'media/staal-hout.jpg'
    }),
    erpPoortType: 'hout_metaal',
    modellenPlat: [{
      naam: "Kwai afrormosia ESR",
      foto: "media/combinatie/Kwai%20afrormosia%20ESR.jpeg",
      alt: "Model Kwai afrormosia ESR, poort in hout en metaal van Poortland"
    }, {
      naam: "Kwai afrormosia verticaal ESR+VH",
      foto: "media/combinatie/Kwai%20afrormosia%20verticaal%20ESR%2BVH.jpeg",
      alt: "Model Kwai afrormosia verticaal ESR+VH, poort in hout en metaal van Poortland"
    }, {
      naam: "Kwai ceder DV",
      foto: "media/combinatie/Kwai%20ceder%20DV.jpeg",
      alt: "Model Kwai ceder DV, poort in hout en metaal van Poortland"
    }, {
      naam: "Kwai ceder DV ingeolied",
      foto: "media/combinatie/Kwai%20ceder%20DV%20ingeolied.jpeg",
      alt: "Model Kwai ceder DV ingeolied, poort in hout en metaal van Poortland"
    }, {
      naam: "Kwai ceder DV+VH",
      foto: "media/combinatie/Kwai%20ceder%20DV%2BVH.jpeg",
      alt: "Model Kwai ceder DV+VH, poort in hout en metaal van Poortland"
    }, {
      naam: "Kwai ceder ESR schuin",
      foto: "media/combinatie/Kwai%20ceder%20ESR%20schuin.jpeg",
      alt: "Model Kwai ceder ESR schuin, poort in hout en metaal van Poortland"
    }, {
      naam: "Kwai ceder ESR+EV",
      foto: "media/combinatie/Kwai%20ceder%20ESR%2BEV.jpeg",
      alt: "Model Kwai ceder ESR+EV, poort in hout en metaal van Poortland"
    }, {
      naam: "Kwai ceder ESR+VH",
      foto: "media/combinatie/Kwai%20ceder%20ESR%2BVH.jpeg",
      alt: "Model Kwai ceder ESR+VH, poort in hout en metaal van Poortland"
    }, {
      naam: "Kwai ceder ESR+VH (2)",
      foto: "media/combinatie/Kwai%20ceder%20ESR%2BVH%20%282%29.jpeg",
      alt: "Model Kwai ceder ESR+VH (2), poort in hout en metaal van Poortland"
    }, {
      naam: "Kwai ceder ESV",
      foto: "media/combinatie/Kwai%20ceder%20ESV.jpeg",
      alt: "Model Kwai ceder ESV, poort in hout en metaal van Poortland"
    }, {
      naam: "Kwai ceder ESV+EV",
      foto: "media/combinatie/Kwai%20ceder%20ESV%2BEV.jpeg",
      alt: "Model Kwai ceder ESV+EV, poort in hout en metaal van Poortland"
    }, {
      naam: "Kwai ceder ESV+VH",
      foto: "media/combinatie/Kwai%20ceder%20ESV%2BVH.jpeg",
      alt: "Model Kwai ceder ESV+VH, poort in hout en metaal van Poortland"
    }, {
      naam: "Kwai ceder EV",
      foto: "media/combinatie/Kwai%20ceder%20EV.jpeg",
      alt: "Model Kwai ceder EV, poort in hout en metaal van Poortland"
    }, {
      naam: "Kwai ceder hangende ESV",
      foto: "media/combinatie/Kwai%20ceder%20hangende%20ESV.jpeg",
      alt: "Model Kwai ceder hangende ESV, poort in hout en metaal van Poortland"
    }, {
      naam: "Kwai ceder hangende ESV (2)",
      foto: "media/combinatie/Kwai%20ceder%20hangende%20ESV%20%282%29.jpeg",
      alt: "Model Kwai ceder hangende ESV (2), poort in hout en metaal van Poortland"
    }, {
      naam: "Kwai ceder inleg DV",
      foto: "media/combinatie/Kwai%20ceder%20inleg%20DV.jpeg",
      alt: "Model Kwai ceder inleg DV, poort in hout en metaal van Poortland"
    }, {
      naam: "Kwai ceder inleg ESR",
      foto: "media/combinatie/Kwai%20ceder%20inleg%20ESR.jpeg",
      alt: "Model Kwai ceder inleg ESR, poort in hout en metaal van Poortland"
    }, {
      naam: "Kwai ceder VH",
      foto: "media/combinatie/Kwai%20ceder%20VH.jpeg",
      alt: "Model Kwai ceder VH, poort in hout en metaal van Poortland"
    }, {
      naam: "Kwai ligna 70-120",
      foto: "media/combinatie/Kwai%20ligna%2070-120.jpeg",
      alt: "Model Kwai ligna 70-120, poort in hout en metaal van Poortland"
    }, {
      naam: "Kwai wood 1-side padouk vertical 70mm",
      foto: "media/combinatie/Kwai%20wood%201-side%20padouk%20vertical%2070mm.jpeg",
      alt: "Model Kwai wood 1-side padouk vertical 70mm, poort in hout en metaal van Poortland"
    }, {
      naam: "Kwai wood 1-side padouk vertical 70mm (2)",
      foto: "media/combinatie/Kwai%20wood%201-side%20padouk%20vertical%2070mm%20%282%29.jpeg",
      alt: "Model Kwai wood 1-side padouk vertical 70mm (2), poort in hout en metaal van Poortland"
    }, {
      naam: "Tigris wood 30-40-30 padouk",
      foto: "media/combinatie/Tigris%20wood%2030-40-30%20padouk.jpeg",
      alt: "Model Tigris wood 30-40-30 padouk, poort in hout en metaal van Poortland"
    }, {
      naam: "Tigris wood padoek 70mm",
      foto: "media/combinatie/Tigris%20wood%20padoek%2070mm.jpeg",
      alt: "Model Tigris wood padoek 70mm, poort in hout en metaal van Poortland"
    }],
    productenTitel: 'Combinaties in hout en metaal',
    producten: [{
      titel: 'Warmte van hout',
      tekst: 'Houten panelen die het geheel een natuurlijke uitstraling geven.',
      beeld: 'media/staal-hout.jpg'
    }, {
      titel: 'Sterkte van metaal',
      tekst: 'Een stevige metalen structuur als betrouwbare basis.',
      beeld: 'media/stalen-poort.jpg'
    }, {
      titel: 'Unieke combinaties',
      tekst: 'Hout ingewerkt in een metalen kader, volledig op maat.',
      beeld: 'media/hero.jpg'
    }],
    realisaties: {
      filters: ['Alle', 'Modern', 'Hout', 'Metaal'],
      items: [{
        beeld: 'media/staal-hout.jpg',
        type: 'Hout in metalen kader',
        plaats: 'Mechelen',
        tags: ['Modern', 'Hout', 'Metaal'],
        ratio: '4 / 3'
      }, {
        beeld: 'media/hero.jpg',
        type: 'Combinatiepoort',
        plaats: 'Bonheiden',
        tags: ['Modern', 'Hout'],
        ratio: '3 / 4'
      }, {
        beeld: 'media/realisatie-hout-1.jpeg',
        type: 'Houten invulling',
        plaats: 'Lier',
        tags: ['Modern', 'Hout'],
        ratio: '1 / 1'
      }, {
        beeld: 'media/realisatie-metaal-1.jpeg',
        type: 'Metalen structuur',
        plaats: 'Duffel',
        tags: ['Modern', 'Metaal'],
        ratio: '4 / 3'
      }, {
        beeld: 'media/stalen-poort.jpg',
        type: 'Strak met houtaccent',
        plaats: 'Kontich',
        tags: ['Modern', 'Metaal'],
        ratio: '4 / 3'
      }, {
        beeld: 'media/realisatie-hout-2.jpeg',
        type: 'Warm en strak',
        plaats: 'Putte',
        tags: ['Modern', 'Hout'],
        ratio: '3 / 4'
      }]
    },
    kwaliteit: {
      titel: 'Twee materialen, een geheel',
      beeld: 'media/staal-hout.jpg',
      intro: 'Een combinatiepoort verenigt het beste van twee werelden. Wij stemmen structuur, hout en afwerking zorgvuldig op elkaar af.',
      kenmerken: [{
        titel: 'Stabiele draagstructuur',
        tekst: 'Een metalen frame zorgt voor kracht en stabiliteit.'
      }, {
        titel: 'Warme uitstraling',
        tekst: 'Houten panelen geven een natuurlijke, warme look.'
      }, {
        titel: 'Duurzame verbindingen',
        tekst: 'Hout en metaal worden solide en verzorgd verbonden.'
      }, {
        titel: 'Afgestemd op onderhoud',
        tekst: 'Materiaalkeuze op maat van gebruik en onderhoud.'
      }]
    },
    testimonial: {
      quote: 'De combinatie van hout en metaal maakt onze poort echt uniek. Precies wat we voor ogen hadden, tot in het detail.',
      naam: 'Familie S.',
      gemeente: 'Bonheiden',
      project: 'Combinatiepoort hout en metaal',
      beeld: 'media/realisatie-hout-1.jpeg'
    },
    faq: [{
      q: 'Wat kost een combinatiepoort in hout en metaal?',
      a: 'De prijs hangt af van de structuur, de houtsoort, de afmetingen en eventuele automatisering. Na een opmeting krijgt u een duidelijke offerte.'
    }, {
      q: 'Waarom hout en metaal combineren?',
      a: 'Zo krijgt u de kracht en stabiliteit van metaal met de warmte en uitstraling van hout, in een poort die volledig op maat is.'
    }, {
      q: 'Zit het hout op of in de structuur?',
      a: 'Beide zijn mogelijk. U kiest voor houten panelen op een metalen frame of voor hout dat in de structuur is verwerkt.'
    }, {
      q: 'Kan een combinatiepoort geautomatiseerd worden?',
      a: 'Ja, wij automatiseren combinatiepoorten met een aandrijving die past bij het gewicht en het gebruik.'
    }, {
      q: 'Hoe onderhoud ik een combinatiepoort?',
      a: 'Het metaal vraagt weinig onderhoud, het hout mag u periodiek behandelen om de kleur te behouden. Een jaarlijks nazicht houdt alles soepel.'
    }, {
      q: 'Is de opmeting inbegrepen?',
      a: 'Ja, wij komen steeds ter plaatse voor advies en een nauwkeurige opmeting.'
    }]
  }
};

/* ---- Over ons pagina ---- */
function Teller({
  eind,
  suffix,
  plat
}) {
  const [w, setW] = React.useState(0);
  const ref = React.useRef(null);
  React.useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const reduce = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (reduce || typeof IntersectionObserver === 'undefined') {
      setW(eind);
      return;
    }
    var gedaan = false;
    const io = new IntersectionObserver(function (entries) {
      entries.forEach(function (e) {
        if (e.isIntersecting && !gedaan) {
          gedaan = true;
          var start = null;
          var stap = function (nu) {
            if (start === null) start = nu;
            var t = Math.min(1, (nu - start) / 1500);
            setW(Math.round(eind * (1 - Math.pow(1 - t, 3))));
            if (t < 1) requestAnimationFrame(stap);
          };
          requestAnimationFrame(stap);
        }
      });
    }, {
      threshold: 0.4
    });
    io.observe(el);
    return function () {
      io.disconnect();
    };
  }, [eind]);
  return /*#__PURE__*/React.createElement("span", {
    ref: ref
  }, (plat ? String(w) : w.toLocaleString('nl-BE')) + (suffix || ''));
}

/* ---- Overkappingen (eigen pagina in de huisstijl van de site) ---- */
function OverkappingenNL({
  onNav
}) {
  const sectieRef = React.useRef(null);
  React.useEffect(() => {
    document.title = 'Overkappingen op maat | Poortland Mechelen';
    if (window.scrollTo) window.scrollTo(0, 0);
  }, []);
  const offerte = () => window.dispatchEvent(new CustomEvent('pl-offerte-open'));
  const naarSecties = () => {
    if (sectieRef.current) sectieRef.current.scrollIntoView({
      behavior: 'smooth'
    });
  };
  const secties = [{
    eyebrow: 'Comfort',
    label: 'Terrasoverkapping',
    h2: 'Een buitenruimte die u vaker gebruikt',
    beeld: 'media/overkappingen/overkapping-2.jpg',
    alinea: ['Een overkapping beschut uw terras tegen regen en felle zon. Zo hoeft een onverwachte bui uw plannen niet te onderbreken en wordt uw buitenruimte een volwaardig verlengstuk van uw woning.', 'Van een compacte terrasoverkapping tot een ruime, vrijstaande constructie: iedere oplossing wordt op maat samengesteld.']
  }, {
    eyebrow: 'Op maat',
    label: 'Afgestemd op de woning',
    h2: 'Ontworpen voor uw woning',
    beeld: 'media/overkappingen/overkapping-6.jpg',
    alinea: ['Een overkapping moet niet alleen praktisch zijn. Ze moet ook passen bij de architectuur van uw woning en de inrichting van uw tuin.', 'Daarom kunt u kiezen uit verschillende modellen, kleuren en afwerkingen. Een strak aluminium ontwerp sluit mooi aan bij zowel moderne woningen als gerenoveerde gevels. Afhankelijk van het gekozen systeem is een uitvoering als aanbouw of als vrijstaande overkapping mogelijk.', 'Sommige modellen kunnen met slechts twee staanders een breedte tot zeven meter overspannen. Zo blijft het uitzicht open en krijgt u maximale bewegingsruimte onder de overkapping.']
  }, {
    eyebrow: 'Licht en beschutting',
    label: 'Glas of polycarbonaat',
    h2: 'Licht, beschutting en comfort op maat',
    beeld: 'media/overkappingen/overkapping-4.jpg',
    alinea: ['De dakbedekking bepaalt in grote mate de uitstraling en de lichtinval. Naargelang het model en uw voorkeur kan de overkapping worden uitgevoerd met polycarbonaat of glas.', 'Wilt u meer beschutting? Dan kan de constructie verder worden aangevuld met onder meer:'],
    lijst: ['glazen schuifwanden', 'aluminium of polycarbonaat zijwanden', 'zijwanden in steellook', 'geïntegreerde zipscreens', 'ingebouwde ledverlichting'],
    slot: 'Met beweegbare glazen wanden opent of sluit u de ruimte volgens het weer. Zo verandert uw terras in enkele ogenblikken van een open buitenruimte in een beschutte tuinkamer.'
  }, {
    eyebrow: 'Afwerking',
    label: 'Verzorgd detail',
    h2: 'Afgewerkt tot in de details',
    beeld: 'media/overkappingen/overkapping-5.jpg',
    alinea: ['De aluminium profielen combineren een strakke vormgeving met een verzorgde technische afwerking. De hemelwaterafvoer wordt in de staanders geïntegreerd, zodat regenwater discreet wordt afgevoerd.', 'Ook de bevestigingen worden zo veel mogelijk aan het zicht onttrokken. Dat zorgt voor een rustige, hoogwaardige uitstraling zonder storende montageschroeven.', 'Voor extra sfeer en comfort kan ledverlichting in de constructie worden geïntegreerd. Zo blijft uw terras ook na zonsondergang een aangename plek om samen te zitten.']
  }];
  const traject = ['Een goede overkapping begint met de juiste keuzes. Hoe groot mag de constructie worden? Welke dakbedekking past bij de gewenste lichtinval? Is een open terras voldoende, of wilt u ook bescherming tegen wind?', 'Poortland bekijkt samen met u de mogelijkheden, meet de situatie nauwkeurig op en werkt een voorstel uit dat past bij uw woning en budget. Vervolgens zorgt ons eigen team voor een zorgvuldige plaatsing en een nette oplevering.'];
  const keuzes = [['Aanbouw of vrijstaand', 'Laat de overkapping aansluiten op uw gevel of kies voor een vrijstaande constructie elders in de tuin.'], ['Glas of polycarbonaat', 'Kies de dakbedekking op basis van de gewenste uitstraling, lichtinval en het gekozen model.'], ['Open of afsluitbaar', 'Voeg glazen schuifwanden, zijwanden of screens toe voor meer beschutting, privacy en comfort.'], ['Verlichting', "Geïntegreerde ledstrips of inbouwspots zorgen 's avonds voor functioneel en sfeervol licht."]];
  const alinea = (tekst, i, donker) => /*#__PURE__*/React.createElement("p", {
    key: i,
    style: {
      fontFamily: 'var(--font-sans)',
      fontSize: 16.5,
      lineHeight: 1.72,
      color: donker ? 'var(--stone-300)' : 'var(--text-body)',
      margin: i ? '14px 0 0' : 0
    }
  }, t(tekst));
  const fotoBlok = (src, label) => /*#__PURE__*/React.createElement("div", {
    style: {
      position: 'relative',
      borderRadius: 8,
      overflow: 'hidden',
      aspectRatio: '4 / 3',
      boxShadow: 'var(--shadow-lg)'
    }
  }, /*#__PURE__*/React.createElement("img", {
    src: src,
    alt: label,
    loading: "lazy",
    style: {
      width: '100%',
      height: '100%',
      objectFit: 'cover',
      display: 'block'
    }
  }), /*#__PURE__*/React.createElement("div", {
    style: {
      position: 'absolute',
      left: 16,
      bottom: 16,
      background: 'rgba(251,248,241,0.94)',
      borderRadius: 999,
      padding: '8px 15px',
      fontFamily: 'var(--font-label)',
      fontSize: 10.5,
      fontWeight: 600,
      letterSpacing: '0.12em',
      textTransform: 'uppercase',
      color: 'var(--text-heading)'
    }
  }, t(label)));
  return /*#__PURE__*/React.createElement("div", null, /*#__PURE__*/React.createElement("section", {
    style: {
      background: 'var(--surface-ground)',
      color: 'var(--text-on-dark)',
      padding: '84px 44px'
    }
  }, /*#__PURE__*/React.createElement("div", {
    className: "pl-split",
    style: {
      maxWidth: 1320,
      margin: '0 auto',
      display: 'grid',
      gridTemplateColumns: '1.02fr 0.98fr',
      gap: 60,
      alignItems: 'center'
    }
  }, /*#__PURE__*/React.createElement(Reveal, null, /*#__PURE__*/React.createElement(SEyebrow, {
    dark: true,
    style: {
      marginBottom: 20
    }
  }, t('Aluminium overkappingen')), /*#__PURE__*/React.createElement("h1", {
    style: {
      fontFamily: 'var(--font-display)',
      fontWeight: 500,
      fontSize: 62,
      lineHeight: 1.03,
      letterSpacing: '-0.01em',
      color: 'var(--stone-100)',
      margin: 0
    }
  }, t('Meer buitenleven, in elk seizoen')), /*#__PURE__*/React.createElement("p", {
    style: {
      fontFamily: 'var(--font-sans)',
      fontSize: 18.5,
      lineHeight: 1.6,
      color: 'var(--stone-300)',
      maxWidth: '46ch',
      margin: '24px 0 32px'
    }
  }, t('Met een aluminium overkapping geniet u langer van uw terras. Poortland stemt het ontwerp, de afmetingen en de afwerking zorgvuldig af op uw woning en uw manier van leven.')), /*#__PURE__*/React.createElement("div", {
    style: {
      display: 'flex',
      gap: 16,
      flexWrap: 'wrap'
    }
  }, /*#__PURE__*/React.createElement(SButton, {
    variant: "primary",
    arrow: true,
    onClick: () => window.dispatchEvent(new CustomEvent('pl-offerte-open'))
  }, t('Vraag een prijsraming aan'))), /*#__PURE__*/React.createElement("div", {
    style: {
      display: 'flex',
      gap: 26,
      flexWrap: 'wrap',
      marginTop: 30
    }
  }, ['Aluminium maatwerk', 'Eigen plaatsing', 'Advies en opmeting'].map(tr => /*#__PURE__*/React.createElement("div", {
    key: tr,
    style: {
      display: 'flex',
      alignItems: 'center',
      gap: 9
    }
  }, /*#__PURE__*/React.createElement("span", {
    style: {
      color: 'var(--accent)',
      fontSize: 15
    }
  }, "✓"), /*#__PURE__*/React.createElement("span", {
    style: {
      fontFamily: 'var(--font-sans)',
      fontSize: 14,
      color: 'var(--stone-200)'
    }
  }, t(tr)))))), /*#__PURE__*/React.createElement(Reveal, {
    delay: 80
  }, /*#__PURE__*/React.createElement("div", {
    style: {
      position: 'relative',
      borderRadius: 8,
      overflow: 'hidden',
      boxShadow: 'var(--shadow-lg)'
    }
  }, /*#__PURE__*/React.createElement("img", {
    src: "media/overkappingen/overkapping-1.jpg",
    alt: "Aluminium terrasoverkapping op maat",
    style: {
      width: '100%',
      height: 'auto',
      display: 'block'
    }
  }), /*#__PURE__*/React.createElement("div", {
    style: {
      position: 'absolute',
      left: 16,
      bottom: 16,
      background: 'rgba(251,248,241,0.94)',
      borderRadius: 999,
      padding: '8px 15px',
      fontFamily: 'var(--font-label)',
      fontSize: 10.5,
      fontWeight: 600,
      letterSpacing: '0.12em',
      textTransform: 'uppercase',
      color: 'var(--text-heading)'
    }
  }, t('Terrasoverkapping op maat')))))), /*#__PURE__*/React.createElement("div", {
    ref: sectieRef
  }, secties.map((s, i) => {
    const donker = i % 2 === 1;
    const tekst = /*#__PURE__*/React.createElement("div", null, /*#__PURE__*/React.createElement(SEyebrow, {
      dark: donker,
      style: {
        marginBottom: 14
      }
    }, t(s.eyebrow)), /*#__PURE__*/React.createElement("h2", {
      style: {
        fontFamily: 'var(--font-display)',
        fontWeight: 500,
        fontSize: 36,
        lineHeight: 1.1,
        letterSpacing: '-0.01em',
        color: donker ? 'var(--stone-100)' : 'var(--text-heading)',
        margin: '0 0 16px'
      }
    }, t(s.h2)), s.alinea.map((al, j) => alinea(al, j, donker)), s.lijst && /*#__PURE__*/React.createElement("ul", {
      style: {
        margin: '16px 0 0',
        padding: 0,
        listStyle: 'none',
        display: 'flex',
        flexDirection: 'column',
        gap: 9
      }
    }, s.lijst.map(li => /*#__PURE__*/React.createElement("li", {
      key: li,
      style: {
        display: 'flex',
        gap: 12,
        alignItems: 'baseline',
        fontFamily: 'var(--font-sans)',
        fontSize: 16,
        lineHeight: 1.5,
        color: donker ? 'var(--stone-300)' : 'var(--text-body)'
      }
    }, /*#__PURE__*/React.createElement("span", {
      style: {
        color: 'var(--accent)',
        flex: '0 0 auto'
      }
    }, /* Hallmark polish: a short hairline instead of an em dash glyph as bullet. */ React.createElement("svg", {
    width: 12,
    height: 2,
    viewBox: "0 0 12 2",
    focusable: "false",
    "aria-hidden": "true",
    style: { display: 'inline-block', verticalAlign: 'middle' }
  }, React.createElement("rect", {
    width: 12,
    height: 1,
    y: 0.5,
    fill: "currentColor"
  }))), /*#__PURE__*/React.createElement("span", null, t(li))))), s.slot && alinea(s.slot, 1, donker));
    return /*#__PURE__*/React.createElement("section", {
      key: i,
      style: {
        background: donker ? 'var(--forest-900)' : 'var(--surface-paper)',
        padding: '90px 44px'
      }
    }, /*#__PURE__*/React.createElement(Reveal, null, /*#__PURE__*/React.createElement("div", {
      className: "pl-split",
      style: {
        maxWidth: 1220,
        margin: '0 auto',
        display: 'grid',
        gridTemplateColumns: '1fr 1fr',
        gap: 56,
        alignItems: 'center'
      }
    }, donker ? /*#__PURE__*/React.createElement(React.Fragment, null, fotoBlok(s.beeld, s.label), tekst) : /*#__PURE__*/React.createElement(React.Fragment, null, tekst, fotoBlok(s.beeld, s.label)))));
  })), /*#__PURE__*/React.createElement("section", {
    style: {
      background: 'var(--surface-paper)',
      padding: '90px 44px'
    }
  }, /*#__PURE__*/React.createElement("div", {
    style: {
      maxWidth: 820,
      margin: '0 auto',
      textAlign: 'center'
    }
  }, /*#__PURE__*/React.createElement(Reveal, null, /*#__PURE__*/React.createElement(SectieKop, {
    align: "center",
    eyebrow: "Traject",
    titel: "Van eerste advies tot verzorgde plaatsing."
  })), /*#__PURE__*/React.createElement(Reveal, {
    delay: 60
  }, /*#__PURE__*/React.createElement("div", {
    style: {
      marginTop: 20
    }
  }, traject.map((txt, j) => /*#__PURE__*/React.createElement("p", {
    key: j,
    style: {
      fontFamily: 'var(--font-sans)',
      fontSize: 16.5,
      lineHeight: 1.72,
      color: 'var(--text-body)',
      margin: j ? '14px auto 0' : '0 auto',
      maxWidth: '60ch'
    }
  }, t(txt))))))), /*#__PURE__*/React.createElement("section", {
    style: {
      background: 'var(--forest-900)',
      padding: '90px 44px',
      color: 'var(--text-on-dark)'
    }
  }, /*#__PURE__*/React.createElement("div", {
    style: {
      maxWidth: 1220,
      margin: '0 auto'
    }
  }, /*#__PURE__*/React.createElement(Reveal, null, /*#__PURE__*/React.createElement(SectieKop, {
    dark: true,
    align: "center",
    eyebrow: "Keuzemogelijkheden",
    titel: "Stel uw overkapping samen."
  })), /*#__PURE__*/React.createElement("div", {
    className: "pl-cards4",
    style: {
      display: 'grid',
      gridTemplateColumns: 'repeat(4, 1fr)',
      gap: 18,
      marginTop: 46
    }
  }, keuzes.map(([titel, tekst], i) => /*#__PURE__*/React.createElement(Reveal, {
    key: titel,
    delay: i % 4 * 70
  }, /*#__PURE__*/React.createElement("div", {
    style: {
      background: 'var(--forest-850)',
      border: '1px solid var(--line-on-dark-soft)',
      borderRadius: 'var(--radius-md)',
      padding: '26px 24px',
      height: '100%'
    }
  }, /*#__PURE__*/React.createElement("div", {
    style: {
      fontFamily: 'var(--font-display)',
      fontSize: 22,
      color: 'var(--stone-100)',
      marginBottom: 9,
      lineHeight: 1.15
    }
  }, t(titel)), /*#__PURE__*/React.createElement("div", {
    style: {
      fontFamily: 'var(--font-sans)',
      fontSize: 14.5,
      lineHeight: 1.65,
      color: 'var(--text-on-dark-muted)'
    }
  }, t(tekst)))))))), /*#__PURE__*/React.createElement("section", {
    style: {
      background: 'var(--surface-deep)',
      padding: '96px 44px',
      textAlign: 'center'
    }
  }, /*#__PURE__*/React.createElement(Reveal, null, /*#__PURE__*/React.createElement(SEyebrow, {
    dark: true,
    style: {
      marginBottom: 18
    }
  }, t('Overkappingen op maat')), /*#__PURE__*/React.createElement("h2", {
    style: {
      fontFamily: 'var(--font-display)',
      fontWeight: 500,
      fontSize: 52,
      color: 'var(--stone-100)',
      margin: '0 auto 18px',
      maxWidth: '20ch',
      lineHeight: 1.06,
      letterSpacing: '-0.01em'
    }
  }, t('Maak van uw terras een plek voor elk seizoen')), /*#__PURE__*/React.createElement("p", {
    style: {
      fontFamily: 'var(--font-sans)',
      fontSize: 17,
      lineHeight: 1.65,
      color: 'var(--stone-300)',
      maxWidth: '52ch',
      margin: '0 auto 34px'
    }
  }, t('Benieuwd welke overkapping het best bij uw woning past? Bespreek uw wensen met Poortland. We begeleiden u van de eerste ideeën en de opmeting tot de uiteindelijke plaatsing.')), /*#__PURE__*/React.createElement("div", {
    style: {
      display: 'flex',
      gap: 16,
      justifyContent: 'center',
      flexWrap: 'wrap'
    }
  }, /*#__PURE__*/React.createElement(SButton, {
    variant: "primary",
    size: "lg",
    dark: true,
    arrow: true,
    onClick: offerte
  }, t('Vraag uw prijsraming aan'))))));
}

/* ---- Garantie en kwaliteit ---- */
function GarantieNL({
  onNav
}) {
  React.useEffect(() => {
    document.title = 'Garantie en kwaliteit | Poortland';
    if (window.scrollTo) window.scrollTo(0, 0);
  }, []);
  const faac = [['5 jaar', 'Hydraulische FAAC aandrijvingen'], ['3 jaar', 'FAAC schuifpoortmotoren'], ['2 jaar', 'Elektromechanische FAAC aandrijvingen'], ['2 jaar', 'Elektronische toebehoren']];
  const kwaliteit = [['Snel geholpen met ruilmotoren', 'Bij een defect aan een motor hoeft u niet onnodig lang op een herstelling te wachten. Poortland werkt met een systeem van ruilmotoren. Waar nodig vervangen we de motor onmiddellijk door een geschikt exemplaar, zodat uw poort zo snel mogelijk opnieuw werkt.'], ['Duurzame materialen', 'Voor de montage gebruiken wij uitsluitend bouten, schroeven en scharnieren in roestvrij staal. Zo beperken we slijtage en corrosie en verhogen we de levensduur van uw poort of overkapping.'], ['Volledige afwerking na plaatsing', 'Onze dienstverlening stopt niet bij de installatie. Na de plaatsing zorgen wij voor een nette en volledige afwerking. Waar nodig werken we de bestrating opnieuw aan en ruimen we de werf zorgvuldig op.']];
  const [tab, setTab] = React.useState(0);
  const corrosie = [{
    titel: 'Metalliseren',
    foto: 'media/anti-corrosie-metalliseren.jpg',
    tekst: 'Het vlamverzinken of metalliseren bestaat erin het staal met een variabele beschermlaag van zink en aluminium te bedekken. Bij het metallisatieproces met zink of een legering van zink en aluminium wordt het zinkmateriaal, onder de vorm van een draad, gesmolten met een vlamspuitpistool en perslucht en op het te behandelen oppervlak gespoten. Het proces wordt steeds voorafgegaan door het stralen van het stalen oppervlak, enerzijds om elk spoor van roest of vuil te verwijderen en zo een zuiverheidsgraad gelijk aan de norm SA2,5 tot Sa3 te bereiken, en anderzijds om de ruwheidsgraad te bekomen die nodig is voor de hechting van de metallisatie.'
  }, {
    titel: 'Thermisch verzinken',
    foto: 'media/anti-corrosie-verzinken.jpg',
    tekst: 'De toepassing op industriële schaal van het thermisch verzinken is weldra 200 jaar oud. Toch blijft het een zeer efficiënte manier om staal te vrijwaren van roest. Het proces bestaat uit het onderdompelen van staal in een bad van gesmolten zink van 450 °C.'
  }];
  return /*#__PURE__*/React.createElement("div", null, /*#__PURE__*/React.createElement("section", {
    style: {
      background: 'var(--surface-ground)',
      color: 'var(--text-on-dark)',
      padding: '84px 44px'
    }
  }, /*#__PURE__*/React.createElement("div", {
    style: {
      maxWidth: 1320,
      margin: '0 auto'
    }
  }, /*#__PURE__*/React.createElement(Reveal, null, /*#__PURE__*/React.createElement(SEyebrow, {
    dark: true,
    style: {
      marginBottom: 18
    }
  }, t('Garantie en service')), /*#__PURE__*/React.createElement("h1", {
    style: {
      fontFamily: 'var(--font-display)',
      fontWeight: 500,
      fontSize: 56,
      lineHeight: 1.04,
      letterSpacing: '-0.01em',
      color: 'var(--stone-100)',
      margin: 0
    }
  }, t('Garantie en kwaliteit')), /*#__PURE__*/React.createElement("p", {
    style: {
      fontFamily: 'var(--font-sans)',
      fontSize: 18,
      lineHeight: 1.6,
      color: 'var(--stone-300)',
      maxWidth: '58ch',
      margin: '22px 0 32px'
    }
  }, t('Bij Poortland kiezen we voor duidelijke garanties, duurzame materialen en een professionele plaatsing. Zo weet u vooraf precies waarop u kunt rekenen.')), /*#__PURE__*/React.createElement("div", {
    style: {
      display: 'flex',
      gap: 16,
      flexWrap: 'wrap'
    }
  }, /*#__PURE__*/React.createElement(SButton, {
    variant: "primary",
    arrow: true,
    onClick: () => window.dispatchEvent(new CustomEvent('pl-offerte-open'))
  }, t('Vraag een prijsraming aan')), /*#__PURE__*/React.createElement(SButton, {
    variant: "ghost",
    dark: true,
    arrow: true,
    onClick: () => onNav('voorwaarden')
  }, t('Bekijk verkoopsvoorwaarden')))))), /*#__PURE__*/React.createElement("section", {
    style: {
      background: 'var(--surface-paper)',
      padding: '90px 44px'
    }
  }, /*#__PURE__*/React.createElement("div", {
    className: "pl-split",
    style: {
      maxWidth: 1320,
      margin: '0 auto',
      display: 'grid',
      gridTemplateColumns: '0.72fr 1.28fr',
      gap: 56,
      alignItems: 'center'
    }
  }, /*#__PURE__*/React.createElement(Reveal, null, /*#__PURE__*/React.createElement("div", {
    style: {
      display: 'flex',
      flexDirection: 'column',
      alignItems: 'flex-start'
    }
  }, /*#__PURE__*/React.createElement("div", {
    style: {
      fontFamily: 'var(--font-display)',
      fontWeight: 500,
      fontSize: 92,
      lineHeight: 0.9,
      color: 'var(--accent)'
    }
  }, "10"), /*#__PURE__*/React.createElement("div", {
    style: {
      fontFamily: 'var(--font-label)',
      fontSize: 12,
      fontWeight: 600,
      letterSpacing: '0.18em',
      textTransform: 'uppercase',
      color: 'var(--text-muted)',
      marginTop: 10
    }
  }, t('jaar garantie')))), /*#__PURE__*/React.createElement(Reveal, {
    delay: 80
  }, /*#__PURE__*/React.createElement("div", null, /*#__PURE__*/React.createElement(SEyebrow, {
    style: {
      marginBottom: 12
    }
  }, t('Lakkwaliteit en roestvorming')), /*#__PURE__*/React.createElement("h2", {
    style: {
      fontFamily: 'var(--font-display)',
      fontWeight: 500,
      fontSize: 34,
      lineHeight: 1.1,
      letterSpacing: '-0.01em',
      color: 'var(--text-heading)',
      margin: '0 0 16px'
    }
  }, t('10 jaar garantie op lakkwaliteit en roestvorming')), /*#__PURE__*/React.createElement("p", {
    style: {
      fontFamily: 'var(--font-sans)',
      fontSize: 16.5,
      lineHeight: 1.72,
      color: 'var(--text-body)',
      margin: 0
    }
  }, t('Op de lakkwaliteit van onze poorten en overkappingen bieden wij een effectieve garantie van 10 jaar die haar volledige waarde behoudt. De waarde van de garantie vermindert tijdens deze periode dus niet jaarlijks.')), /*#__PURE__*/React.createElement("p", {
    style: {
      fontFamily: 'var(--font-sans)',
      fontSize: 16.5,
      lineHeight: 1.72,
      color: 'var(--text-body)',
      margin: '14px 0 0'
    }
  }, t('Wij vinden transparantie belangrijk. Daarom raden we aan om bij de keuze van een leverancier niet alleen naar de duur van de garantie te kijken, maar ook naar de concrete voorwaarden, de ervaring van het bedrijf en de continuïteit van de onderneming.')))))), /*#__PURE__*/React.createElement("section", {
    style: {
      background: 'var(--surface-paper-2)',
      padding: '90px 44px',
      borderTop: '1px solid var(--line-on-light-soft)'
    }
  }, /*#__PURE__*/React.createElement("div", {
    style: {
      maxWidth: 1320,
      margin: '0 auto'
    }
  }, /*#__PURE__*/React.createElement(Reveal, null, /*#__PURE__*/React.createElement(SEyebrow, {
    style: {
      marginBottom: 12
    }
  }, t('Roestbescherming')), /*#__PURE__*/React.createElement("h2", {
    style: {
      fontFamily: 'var(--font-display)',
      fontWeight: 500,
      fontSize: 34,
      lineHeight: 1.1,
      letterSpacing: '-0.01em',
      color: 'var(--text-heading)',
      margin: '0 0 16px'
    }
  }, t('Anti corrosie behandeling')), /*#__PURE__*/React.createElement("p", {
    style: {
      fontFamily: 'var(--font-sans)',
      fontSize: 16.5,
      lineHeight: 1.72,
      color: 'var(--text-body)',
      maxWidth: '68ch',
      margin: 0
    }
  }, t('Om een lange levensduur te verzekeren worden alle stalen poorten en constructies van Poortland tegen roest behandeld. Hiervoor gebruiken wij twee technieken, namelijk thermisch verzinken en metalliseren, gevolgd door een afwerking met twee lagen poederlak. Aluminium en inox hebben deze behandeling niet nodig; onze overkappingen zijn uit aluminium.'))), /*#__PURE__*/React.createElement(Reveal, {
    delay: 80
  }, /*#__PURE__*/React.createElement("div", {
    style: {
      marginTop: 36
    }
  }, /*#__PURE__*/React.createElement("div", {
    role: "tablist",
    "aria-label": "Anti corrosie technieken",
    style: {
      display: 'flex',
      gap: 4
    }
  }, corrosie.map((c, i) => /*#__PURE__*/React.createElement("button", {
    key: c.titel,
    role: "tab",
    type: "button",
    "aria-selected": tab === i,
    onClick: () => setTab(i),
    style: {
      fontFamily: 'var(--font-sans)',
      fontSize: 15,
      fontWeight: 600,
      cursor: 'pointer',
      padding: '12px 22px',
      border: '1px solid var(--line-on-light-soft)',
      borderBottom: 0,
      borderRadius: '8px 8px 0 0',
      position: 'relative',
      bottom: -1,
      background: tab === i ? 'var(--surface-card)' : 'transparent',
      color: tab === i ? 'var(--text-heading)' : 'var(--text-muted)'
    }
  }, t(c.titel)))), /*#__PURE__*/React.createElement("div", {
    role: "tabpanel",
    style: {
      background: 'var(--surface-card)',
      border: '1px solid var(--line-on-light-soft)',
      borderRadius: '0 10px 10px 10px',
      padding: '32px'
    }
  }, /*#__PURE__*/React.createElement("div", {
    className: "pl-split",
    style: {
      display: 'grid',
      gridTemplateColumns: '1.25fr 0.75fr',
      gap: 36,
      alignItems: 'center'
    }
  }, /*#__PURE__*/React.createElement("div", null, /*#__PURE__*/React.createElement("h3", {
    style: {
      fontFamily: 'var(--font-display)',
      fontWeight: 500,
      fontSize: 24,
      color: 'var(--text-heading)',
      margin: '0 0 14px',
      lineHeight: 1.2
    }
  }, t(corrosie[tab].titel)), /*#__PURE__*/React.createElement("p", {
    style: {
      fontFamily: 'var(--font-sans)',
      fontSize: 15.5,
      lineHeight: 1.75,
      color: 'var(--text-body)',
      margin: 0
    }
  }, t(corrosie[tab].tekst))), /*#__PURE__*/React.createElement("div", {
    style: {
      position: 'relative',
      aspectRatio: '4 / 3',
      borderRadius: 'var(--radius-md)',
      overflow: 'hidden',
      background: 'var(--surface-paper-2)',
      border: '1px dashed var(--line-on-light)',
      display: 'flex',
      alignItems: 'center',
      justifyContent: 'center'
    }
  }, /*#__PURE__*/React.createElement("span", {
    style: {
      fontFamily: 'var(--font-label)',
      fontSize: 11,
      fontWeight: 600,
      letterSpacing: '0.14em',
      textTransform: 'uppercase',
      color: 'var(--text-muted)',
      padding: '0 16px',
      textAlign: 'center'
    }
  }, t('Foto'), " ", t(corrosie[tab].titel).toLowerCase()), /*#__PURE__*/React.createElement("img", {
    src: corrosie[tab].foto,
    alt: corrosie[tab].titel,
    loading: "lazy",
    onError: e => {
      e.currentTarget.style.display = 'none';
    },
    style: {
      position: 'absolute',
      inset: 0,
      width: '100%',
      height: '100%',
      objectFit: 'cover'
    }
  })))))))), /*#__PURE__*/React.createElement("section", {
    style: {
      background: 'var(--forest-900)',
      padding: '90px 44px',
      color: 'var(--text-on-dark)'
    }
  }, /*#__PURE__*/React.createElement("div", {
    style: {
      maxWidth: 1320,
      margin: '0 auto'
    }
  }, /*#__PURE__*/React.createElement(Reveal, null, /*#__PURE__*/React.createElement(SectieKop, {
    dark: true,
    align: "center",
    eyebrow: "Automatisatie",
    titel: "Garantie op FAAC aandrijvingen en motoren",
    intro: "Poortland werkt met betrouwbare aandrijvingen en motoren van FAAC. Afhankelijk van het type installatie gelden de volgende garantieperiodes."
  })), /*#__PURE__*/React.createElement("div", {
    className: "pl-cards4",
    style: {
      display: 'grid',
      gridTemplateColumns: 'repeat(4, 1fr)',
      gap: 18,
      marginTop: 46
    }
  }, faac.map(([jaar, wat], i) => /*#__PURE__*/React.createElement(Reveal, {
    key: wat,
    delay: i % 4 * 70
  }, /*#__PURE__*/React.createElement("div", {
    style: {
      background: 'var(--forest-850)',
      border: '1px solid var(--line-on-dark-soft)',
      borderRadius: 'var(--radius-md)',
      padding: '26px 24px',
      height: '100%'
    }
  }, /*#__PURE__*/React.createElement("div", {
    style: {
      fontFamily: 'var(--font-display)',
      fontWeight: 500,
      fontSize: 30,
      color: 'var(--accent)',
      lineHeight: 1
    }
  }, t(jaar)), /*#__PURE__*/React.createElement("div", {
    style: {
      fontFamily: 'var(--font-sans)',
      fontSize: 14.5,
      lineHeight: 1.55,
      color: 'var(--text-on-dark-muted)',
      marginTop: 10
    }
  }, t(wat)))))), /*#__PURE__*/React.createElement(Reveal, {
    delay: 80
  }, /*#__PURE__*/React.createElement("p", {
    style: {
      fontFamily: 'var(--font-sans)',
      fontSize: 15.5,
      lineHeight: 1.7,
      color: 'var(--stone-300)',
      textAlign: 'center',
      maxWidth: '60ch',
      margin: '30px auto 0'
    }
  }, t('Daarnaast kunt u kiezen uit verschillende onderhoudscontracten, afgestemd op uw installatie en gebruik.'))))), /*#__PURE__*/React.createElement("section", {
    style: {
      background: 'var(--surface-paper)',
      padding: '90px 44px'
    }
  }, /*#__PURE__*/React.createElement("div", {
    style: {
      maxWidth: 1320,
      margin: '0 auto'
    }
  }, /*#__PURE__*/React.createElement(Reveal, null, /*#__PURE__*/React.createElement(SectieKop, {
    align: "center",
    eyebrow: "Kwaliteit en nazorg",
    titel: "Meer dan alleen een garantietermijn."
  })), /*#__PURE__*/React.createElement("div", {
    className: "pl-cards",
    style: {
      display: 'grid',
      gridTemplateColumns: 'repeat(3, 1fr)',
      gap: 20,
      marginTop: 46
    }
  }, kwaliteit.map(([titel, tekst], i) => /*#__PURE__*/React.createElement(Reveal, {
    key: titel,
    delay: i % 3 * 80
  }, /*#__PURE__*/React.createElement("div", {
    style: {
      background: 'var(--surface-card)',
      border: '1px solid var(--line-on-light-soft)',
      borderRadius: 'var(--radius-md)',
      padding: '28px 26px',
      height: '100%'
    }
  }, /*#__PURE__*/React.createElement("h3", {
    style: {
      fontFamily: 'var(--font-display)',
      fontWeight: 500,
      fontSize: 22,
      color: 'var(--text-heading)',
      margin: '0 0 10px',
      lineHeight: 1.2
    }
  }, t(titel)), /*#__PURE__*/React.createElement("p", {
    style: {
      fontFamily: 'var(--font-sans)',
      fontSize: 15,
      lineHeight: 1.7,
      color: 'var(--text-muted)',
      margin: 0
    }
  }, t(tekst)))))))), /*#__PURE__*/React.createElement("section", {
    style: {
      background: 'var(--surface-deep)',
      padding: '90px 44px',
      textAlign: 'center'
    }
  }, /*#__PURE__*/React.createElement(Reveal, null, /*#__PURE__*/React.createElement(SEyebrow, {
    dark: true,
    style: {
      marginBottom: 18
    }
  }, t('Verkoopsvoorwaarden')), /*#__PURE__*/React.createElement("h2", {
    style: {
      fontFamily: 'var(--font-display)',
      fontWeight: 500,
      fontSize: 44,
      color: 'var(--stone-100)',
      margin: '0 auto 16px',
      maxWidth: '22ch',
      lineHeight: 1.08,
      letterSpacing: '-0.01em'
    }
  }, t('De volledige voorwaarden op een rij')), /*#__PURE__*/React.createElement("p", {
    style: {
      fontFamily: 'var(--font-sans)',
      fontSize: 17,
      lineHeight: 1.65,
      color: 'var(--stone-300)',
      maxWidth: '56ch',
      margin: '0 auto 32px'
    }
  }, t('De volledige garantievoorwaarden en verkoopsvoorwaarden vindt u terug in onze algemene verkoopsvoorwaarden.')), /*#__PURE__*/React.createElement(SButton, {
    variant: "primary",
    size: "lg",
    arrow: true,
    onClick: () => onNav('voorwaarden')
  }, t('Bekijk onze verkoopsvoorwaarden')))));
}

/* ---- Algemene voorwaarden (versies 2026, B2C en B2B) ----
   De bezoeker kiest zelf of hij particulier dan wel zakelijk klant is; de
   bijhorende voorwaarden en pdf verschijnen dan. De keuze blijft in de url
   staan (?klant=zakelijk) zodat een link naar de juiste versie deelbaar is. */
var VOORWAARDEN_2026 = {
  particulier: {
    knop: 'Ik ben particuliere klant',
    kort: 'Particulieren',
    versie: 'versie 26 augustus 2026',
    intro: 'Deze voorwaarden gelden voor klanten die kopen buiten hun beroeps of bedrijfsactiviteit. Dwingend Belgisch consumentenrecht heeft altijd voorrang op een strijdige bepaling.',
    pdf: '/documenten/Poortland_verkoopsvoorwaarden_2026_particulieren.pdf',
    secties: [{
      nr: '1',
      titel: 'Algemene bepalingen',
      clausules: [['1.1', 'Deze algemene voorwaarden zijn van toepassing op offertes, bestellingen, verkopen, leveringen en plaatsingen door Poortland nv aan consumenten, voor zover niet schriftelijk anders is overeengekomen. De offerte of bestelbon en eventuele bijzondere voorwaarden hebben voorrang op deze algemene voorwaarden.'], ['1.2', 'U ontvangt deze voorwaarden vóór of uiterlijk bij het sluiten van de overeenkomst op papier of op een duurzame drager. Zij zijn slechts tegenwerpelijk wanneer u redelijkerwijs kennis kon nemen van de inhoud en de voorwaarden heeft aanvaard, bijvoorbeeld door ondertekening van de offerte of bestelbon.'], ['1.3', 'Alle prijzen voor consumenten zijn totaalprijzen inclusief btw en andere verplichte lasten, tenzij een prijs om objectieve redenen vooraf niet volledig kan worden berekend. Leverings, plaatsings of andere bijkomende kosten worden vóór het sluiten van de overeenkomst meegedeeld.'], ['1.4', 'Indien een wettelijk afwijkend btw tarief kan worden toegepast, bezorgt u tijdig de wettelijk vereiste informatie of attesten. Een wettelijk verplichte fiscale regularisatie wordt doorgevoerd volgens de toepasselijke wetgeving.'], ['1.5', 'De geldigheidsduur van de offerte en van de prijs staat in de offerte. Na het verstrijken daarvan is Poortland niet gebonden zolang u de offerte niet heeft aanvaard. Na de totstandkoming van de overeenkomst kan de prijs alleen wijzigen wanneer dat wettelijk is toegestaan en een objectieve, vooraf meegedeelde prijsherzieningsformule geldt, of wanneer beide partijen schriftelijk akkoord gaan over een wijziging van de opdracht.']]
    }, {
      nr: '2',
      titel: 'Bestelling en technische gegevens',
      clausules: [['2.1', 'Monsters, tekeningen, kleuren, afbeeldingen, afmetingen, gewichten en technische gegevens dienen ter beschrijving van het product. Kleine, technisch onvermijdelijke of gebruikelijke afwijkingen die de conformiteit, het normale gebruik en de uitdrukkelijk overeengekomen kenmerken niet aantasten, gelden niet als gebrek.'], ['2.2', 'Wanneer u zelf maten, plannen, technische gegevens of instructies verstrekt, staat u in voor de juistheid en volledigheid ervan voor zover Poortland daar redelijkerwijs op mocht vertrouwen. Poortland blijft aansprakelijk voor eigen meet, reken, productie of plaatsingsfouten.'], ['2.3', 'Wanneer Poortland maten berekent op basis van een plan van u of van een derde zonder de werkelijke toestand te kunnen controleren, meldt Poortland kennelijke inconsistenties. Gevolgen van onjuiste of onvolledige plannen komen slechts ten laste van u voor zover zij niet aan een fout van Poortland zijn toe te schrijven.'], ['2.4', 'Na een opmeting door Poortland meldt u vóór productie of plaatsing iedere wijziging van de situatie die de maatvoering, uitvoering of kostprijs kan beïnvloeden. Noodzakelijke meerkosten worden vooraf zoveel mogelijk begroot en pas aangerekend na informatie aan u en, waar vereist, uw akkoord.']]
    }, {
      nr: '3',
      titel: 'Levering en afhaling',
      clausules: [['3.1', 'Goederen uit voorraad kunnen op het overeengekomen tijdstip worden afgehaald tegen betaling volgens de overeengekomen modaliteiten.'], ['3.2', 'Levering aan huis gebeurt tegen de vóór het sluiten van de overeenkomst meegedeelde vergoeding en op de overeengekomen datum of binnen de overeengekomen termijn.'], ['3.3', 'Kan een levering of plaatsing door een objectieve omstandigheid buiten de redelijke controle van Poortland niet doorgaan op de afgesproken datum, dan brengt Poortland u zo spoedig mogelijk op de hoogte en stelt zij een nieuwe redelijke datum voor. Uw wettelijke rechten blijven behouden.'], ['3.4', 'Kan levering of plaatsing niet doorgaan door een omstandigheid die aan u of uw aannemer is toe te rekenen, dan kan Poortland de aantoonbare bijkomende kosten aanrekenen nadat u daarover bent geïnformeerd. Reeds conform de overeenkomst geproduceerde of gereedstaande goederen kunnen volgens de overeengekomen betalingsschijven worden gefactureerd voor zover dat redelijk is in verhouding tot de uitgevoerde prestatie.'], ['3.5', 'De leveringstermijn of uitvoeringsperiode staat zo nauwkeurig mogelijk in de offerte of bestelbon. Is voor een verkoop van roerende goederen geen termijn overeengekomen, dan gelden de wettelijke leveringstermijnen. Bij een toerekenbare vertraging beschikt u over de wettelijke remedies, waaronder waar toepasselijk een aanvullende redelijke termijn en vervolgens beëindiging van de overeenkomst.'], ['3.6', 'Voor zover juridisch mogelijk blijven geleverde goederen eigendom van Poortland tot volledige betaling van de prijs. Het risico van verlies of beschadiging gaat over volgens de dwingende wettelijke regels. Een eigendomsvoorbehoud doet geen afbreuk aan uw wettelijke garantierechten.']]
    }, {
      nr: '4',
      titel: 'Plaatsingen',
      clausules: [['4.1', 'Tenzij uitdrukkelijk schriftelijk opgenomen in de offerte, staat u in voor het tijdig aanvragen en verkrijgen van de vergunningen en toelatingen die uitsluitend verband houden met uw terrein, woning of keuze van uitvoering. Poortland verstrekt op verzoek de technische informatie waarover zij beschikt. Dit geldt niet voor vergunningen, erkenningen of wettelijke verplichtingen die volgens de wet door Poortland zelf moeten worden vervuld.'], ['4.2', 'Plaatsingen worden uitgevoerd tegen de overeengekomen prijs of het vooraf meegedeelde tarief en op de afgesproken datum of binnen de afgesproken periode. Bij vertraging gelden de artikelen 3.3 en 3.5.'], ['4.3', 'U zorgt ervoor dat de plaats van uitvoering tijdig toegankelijk en redelijkerwijs vrijgemaakt is. Is er niet voorziene ontruimings of wachttijd nodig door een aan u toe te rekenen omstandigheid, dan kan Poortland de redelijke bijkomende kosten aanrekenen nadat u daarover bent geïnformeerd.'], ['4.4', 'De prijs voor grondwerken is gebaseerd op de informatie in de offerte en op de door u meegedeelde of bij normale inspectie waarneembare toestand van de ondergrond. Blijkt tijdens de uitvoering een niet voorzienbare, wezenlijk moeilijkere ondergrond, dan stopt Poortland zo nodig de betrokken werken, informeert zij u en legt zij vóór bijkomende werkzaamheden een voorstel voor de meerprijs en de eventuele termijnverlenging voor.'], ['4.5', 'U deelt vóór de werken alle u bekende informatie mee over ondergrondse leidingen, kabels, tanks, funderingen en andere verborgen voorwerpen. Schade die uitsluitend voortvloeit uit onjuiste of verzwegen informatie kan aan u worden toegerekend. Poortland blijft aansprakelijk voor schade door haar eigen fout of door een wettelijke controleverplichting die zij niet is nagekomen.']]
    }, {
      nr: '5',
      titel: 'Garantie, waarborg en gebreken',
      clausules: [['5.1', 'Wanneer de overeenkomst juridisch kwalificeert als een verkoop van roerende goederen aan een consument, wat bij bouwelementen zoals poorten inclusief installatie doorgaans het geval kan zijn, geldt de wettelijke conformiteitsgarantie. Voor nieuwe goederen kan een conformiteitsgebrek dat binnen twee jaar vanaf de levering wordt vastgesteld onder deze wettelijke garantie vallen. Deze wettelijke rechten kunnen niet door een commerciële garantie worden beperkt.'], ['5.2', 'Bij een gebrek waarvoor de wettelijke conformiteitsgarantie geldt, heeft u recht op de wettelijk voorziene kosteloze remedies, in de wettelijke volgorde en onder de wettelijke voorwaarden, waaronder herstel of vervanging en, wanneer de wet dat toelaat, prijsvermindering of ontbinding.'], ['5.3', 'Poortland verleent daarnaast, voor zover bevestigd in de offerte of het garantiecertificaat, een commerciële garantie van 10 jaar tegen doorroesten en op de lakkwaliteit van door Poortland geleverde en geplaatste metalen constructies die door Poortland tegen roest zijn behandeld en gelakt. Uitgesloten zijn normale slijtage, oppervlakkige roestvorming zonder doorroesten, roest aan slijtage of bewegingspunten zoals scharnieren en sloten, ondergrondse corrosie, mechanische beschadiging, gebrek aan normaal onderhoud en schade door externe oorzaken. Deze commerciële garantie laat uw wettelijke rechten onverlet.'], ['5.4', 'De wettelijke conformiteitsgarantie begint te lopen vanaf de levering. Een commerciële garantie begint op de datum vermeld in de offerte of het garantiecertificaat en kan de wettelijke termijn nooit verkorten.'], ['5.5', 'Herstellingen onder de wettelijke conformiteitsgarantie gebeuren kosteloos volgens de wet; daarvoor worden geen verplaatsings, arbeids of administratiekosten aangerekend. Voor interventies die uitsluitend onder een commerciële garantie vallen nadat de wettelijke garantie is verstreken, kunnen vooraf meegedeelde verplaatsings en arbeidskosten worden aangerekend indien het garantiecertificaat dat uitdrukkelijk bepaalt.'], ['5.6', 'Schade door verkeerd of abnormaal gebruik, ongeoorloofde wijzigingen of herstellingen door derden, aanrijding, externe beschadiging, grondverzakking, overstroming, aardbeving, uitzonderlijke storm of andere externe oorzaken is niet gedekt door een commerciële garantie, tenzij de schade mede het gevolg is van een fout waarvoor Poortland wettelijk aansprakelijk is.'], ['5.7', 'Wij vragen u zichtbare beschadigingen bij levering of plaatsing zo snel mogelijk en bij voorkeur binnen acht kalenderdagen schriftelijk te melden. Dit is geen vervaltermijn voor dwingende wettelijke rechten. Een gebrek onder de wettelijke conformiteitsgarantie meldt u zo spoedig mogelijk en in ieder geval binnen de wettelijk toepasselijke termijn na vaststelling.']]
    }, {
      nr: '6',
      titel: 'Prijzen en wijzigingen van de opdracht',
      clausules: [['6.1', 'De totaalprijs en de inbegrepen goederen en werkzaamheden staan in de offerte of bestelbon. De prijs is inclusief btw en andere verplichte lasten. Bijkomende werken of leveringen worden alleen aangerekend wanneer u ze heeft gevraagd of wanneer zij noodzakelijk blijken door omstandigheden die vóór het sluiten van de overeenkomst redelijkerwijs niet konden worden vastgesteld, en nadat u vooraf over aard en prijs bent geïnformeerd en, waar vereist, akkoord heeft gegeven.'], ['6.2', 'Een prijsherziening tijdens de uitvoering is alleen mogelijk wanneer de offerte of bestelbon een duidelijke en objectieve berekeningsmethode bevat die steunt op parameters buiten de loutere wil van Poortland, de werkelijke kostenevolutie weerspiegelt en wettelijk is toegestaan. Zonder zo een vooraf overeengekomen formule blijft de overeengekomen prijs gelden, behoudens een latere uitdrukkelijke overeenkomst of een wettelijk recht op heronderhandeling wegens onvoorzienbare gewijzigde omstandigheden.']]
    }, {
      nr: '7',
      titel: 'Betalingen',
      clausules: [['7.1', 'Betalingen gebeuren op het bankrekeningnummer vermeld in de offerte of factuur. Wij vragen u wijzigingen van bankgegevens steeds te verifiëren via een gekend communicatiekanaal.'], ['7.2', 'Een betwisting schorst niet automatisch het volledige factuurbedrag. U betaalt het niet betwiste gedeelte op de vervaldag. Voor het redelijk en gemotiveerd betwiste gedeelte behouden beide partijen hun wettelijke rechten, waaronder waar toepasselijk het recht op proportionele opschorting.'], ['7.3', 'Tenzij de offerte of bestelbon anders bepaalt, is bij de bestelling een voorschot van 30% van de totaalprijs verschuldigd. De verdere betalingsschijven en vervaldata staan in de offerte, bestelbon of factuur.'], ['7.4', 'Bij niet tijdige betaling past Poortland Boek XIX van het Wetboek van economisch recht toe. De eerste betalingsherinnering is kosteloos. Pas na het verstrijken van de wettelijke wachttermijn van minstens 14 kalenderdagen kunnen, indien contractueel verschuldigd, verwijlinteresten en een forfaitaire vergoeding worden aangerekend. De interest is beperkt tot het wettelijke maximum. De forfaitaire vergoeding bedraagt maximaal 20 euro bij een saldo tot en met 150 euro, 30 euro plus 10% op de schijf tussen 150,01 en 500 euro, en 65 euro plus 5% op de schijf boven 500 euro met een maximum van 2.000 euro. Legt de wet strengere maxima of voorwaarden op, dan gelden die automatisch.'], ['7.5', 'Is Poortland u een opeisbaar bedrag verschuldigd en betaalt zij dat niet binnen 14 kalenderdagen na een schriftelijke ingebrekestelling, dan heeft u, voor zover wettelijk toegestaan, recht op dezelfde maximale verwijlinterest en dezelfde forfaitaire vergoedingsschijven als in artikel 7.4.'], ['7.6', 'Een foutief toegepast btw tarief wordt geregulariseerd wanneer de fiscale wetgeving dat vereist.'], ['7.7', 'Voor interventies die niet onder een wettelijke of toepasselijke commerciële garantie vallen, worden eventuele diagnose, verplaatsings, arbeids of administratiekosten vooraf duidelijk meegedeeld. Voor wettelijke garantiewerken worden zulke kosten niet aangerekend.']]
    }, {
      nr: '8',
      titel: 'Annulatie, beëindiging, klachten en geschillen',
      clausules: [['8.1', 'Buiten een wettelijk herroepingsrecht of een beëindiging wegens een tekortkoming van Poortland kunt u vragen de overeenkomst geheel of gedeeltelijk te beëindigen. Stemt Poortland in of kunt u krachtens de wet eenzijdig beëindigen, dan kan Poortland aanspraak maken op een redelijke vergoeding voor reeds uitgevoerde prestaties, reeds bestelde of op maat vervaardigde goederen, niet recupereerbare kosten en, waar wettelijk toegestaan, gederfde winst, telkens verminderd met de door de beëindiging bespaarde kosten en nooit meer dan het bedrag dat bij volledige uitvoering verschuldigd zou zijn.'], ['8.2', 'Klachten kunt u melden via info@poortland.be of per brief aan Poortland nv, Hombeeksesteenweg 164-166, 2800 Mechelen. Poortland behandelt klachten binnen een redelijke termijn. Een klachtregeling beperkt uw toegang tot de bevoegde rechtbank of tot een wettelijk bevoegde buitengerechtelijke geschilleninstantie niet.'], ['8.3', 'Op de overeenkomst is Belgisch recht van toepassing, zonder dat u daardoor bescherming verliest die u op grond van dwingende bepalingen toekomt. Geschillen worden voorgelegd aan de rechtbank die volgens de toepasselijke dwingende bevoegdheidsregels bevoegd is.']]
    }, {
      nr: '9',
      titel: 'Herroepingsrecht bij overeenkomsten op afstand of buiten verkoopruimten',
      clausules: [['9.1', 'Wordt de overeenkomst op afstand of buiten de verkoopruimten van Poortland gesloten en geldt geen wettelijke uitzondering, dan beschikt u over het wettelijke herroepingsrecht van 14 kalenderdagen. Voor verkoopovereenkomsten begint die termijn in beginsel op de dag na de levering, voor dienstenovereenkomsten in beginsel op de dag na het sluiten van de overeenkomst.'], ['9.2', 'U kunt herroepen met het modelformulier in bijlage bij de pdf of met iedere andere ondubbelzinnige verklaring aan Poortland. U hoeft uw beslissing niet te motiveren. De wettelijke regels over terugbetaling, eventuele retourkosten, waardevermindering en reeds aangevatte dienstverlening zijn van toepassing.'], ['9.3', 'Vraagt u uitdrukkelijk dat een dienst tijdens de herroepingstermijn begint, dan kan bij herroeping een evenredig bedrag verschuldigd zijn voor de reeds uitgevoerde prestatie, voor zover Poortland de wettelijk vereiste informatie heeft verstrekt en u de wettelijk vereiste uitdrukkelijke aanvraag heeft gedaan.'], ['9.4', 'Het herroepingsrecht kan wettelijk uitgesloten zijn voor goederen die volgens uw specificaties zijn vervaardigd of duidelijk voor een specifieke persoon bestemd zijn. Deze uitzondering wordt restrictief toegepast: een keuze uit vooraf bepaalde standaardopties maakt een product niet noodzakelijk tot een uniek maatwerkproduct. Beroept Poortland zich op een uitzondering, dan wordt u daarover vóór het sluiten van de overeenkomst duidelijk geïnformeerd.']]
    }, {
      nr: '10',
      titel: 'Overmacht en onvoorziene omstandigheden',
      clausules: [['10.1', 'Een partij is niet aansprakelijk voor een tijdelijke niet nakoming die uitsluitend het gevolg is van een onvoorzienbare en onvermijdbare gebeurtenis buiten haar redelijke controle, voor zover die gebeurtenis de uitvoering daadwerkelijk verhindert en de partij redelijke maatregelen neemt om de gevolgen te beperken.'], ['10.2', 'De getroffen partij informeert de andere partij zo spoedig mogelijk over de aard en de vermoedelijke duur van de verhindering. De verplichtingen worden slechts geschorst voor zover en zolang de uitvoering onmogelijk is. Wordt de verhindering duurzaam of de vertraging voor u onredelijk lang, dan behouden partijen de wettelijke rechten om de overeenkomst geheel of gedeeltelijk te beëindigen.'], ['10.3', 'Bij een onvoorzienbare wijziging van omstandigheden die de uitvoering buitensporig bezwarend maakt, kunnen partijen te goeder trouw een redelijke aanpassing bespreken voor zover de wettelijke voorwaarden daarvoor zijn vervuld. Zonder akkoord kan Poortland de prijs niet eenzijdig wijzigen buiten artikel 6.2.']]
    }]
  },
  zakelijk: {
    knop: 'Ik ben zakelijke klant',
    kort: 'Ondernemingen',
    versie: 'versie 18 augustus 2026',
    intro: 'Deze voorwaarden gelden uitsluitend voor klanten die handelen in het kader van hun handels, bedrijfs, ambachts of beroepsactiviteit. Zij houden rekening met de Belgische B2B regels over onrechtmatige bedingen en betalingsachterstand.',
    pdf: '/documenten/Poortland_verkoopsvoorwaarden_2026_zakelijk.pdf',
    secties: [{
      nr: '1',
      titel: 'Algemene bepalingen',
      clausules: [['1.1', 'Deze algemene voorwaarden zijn van toepassing op alle offertes, bestellingen, verkopen, leveringen en plaatsingen van Poortland nv aan professionele klanten. Bijzondere voorwaarden in de offerte of bestelbon hebben voorrang op deze algemene voorwaarden.'], ['1.2', 'Deze voorwaarden zijn slechts tegenwerpelijk wanneer zij vóór of bij het sluiten van de overeenkomst aan de klant werden meegedeeld en door de klant werden aanvaard. De algemene of aankoopvoorwaarden van de klant gelden slechts voor zover Poortland ze voorafgaand en uitdrukkelijk schriftelijk heeft aanvaard. Geen enkele bepaling creëert een onweerlegbaar vermoeden van kennisname of aanvaarding.'], ['1.3', 'Alle prijzen zijn exclusief btw en andere belastingen of heffingen, tenzij uitdrukkelijk anders vermeld.'], ['1.4', 'Wordt een bijzonder btw regime of verlaagd tarief gevraagd, dan verstrekt de klant tijdig de wettelijk vereiste gegevens en bewijsstukken. Een wettelijk verplichte fiscale regularisatie wordt doorgerekend aan de partij die de belasting volgens de wet verschuldigd is.'], ['1.5', 'De offerte is geldig gedurende de daarin vermelde termijn. Na aanvaarding blijft de overeengekomen prijs gelden, behoudens een uitdrukkelijk overeengekomen prijsherzieningsmechanisme, een schriftelijke wijziging van de opdracht of de wettelijke regeling inzake gewijzigde omstandigheden.']]
    }, {
      nr: '2',
      titel: 'Bestelling',
      clausules: [['2.1', 'Monsters, tekeningen, afmetingen, gewichten, afbeeldingen en technische gegevens zijn beschrijvend. Beperkte technisch onvermijdelijke of gebruikelijke afwijkingen die de overeengekomen functionaliteit of essentiële kenmerken niet aantasten, geven geen recht op weigering of schadevergoeding. Poortland blijft aansprakelijk voor afwijkingen die een contractuele tekortkoming vormen.'], ['2.2', 'Door de klant opgegeven maten, plannen, specificaties en technische gegevens worden gebruikt als productie en uitvoeringsbasis. De klant is aansprakelijk voor de gevolgen van onjuiste of onvolledige gegevens voor zover Poortland de fout niet kende en redelijkerwijs niet behoorde te kennen.'], ['2.3', 'Berekent Poortland maten op basis van door de klant aangeleverde plannen zonder controle van de werkelijke toestand, dan draagt de klant het risico van afwijkingen tussen plan en werkelijkheid, behalve wanneer de schade het gevolg is van een eigen fout van Poortland.'], ['2.4', 'Na een opmeting door Poortland meldt de klant onmiddellijk iedere wijziging van de toestand die de maatvoering, productie of plaatsing kan beïnvloeden. Redelijke meerkosten en termijnverlengingen die daaruit rechtstreeks voortvloeien, worden aan de klant toegerekend nadat Poortland hem daarover heeft geïnformeerd.']]
    }, {
      nr: '3',
      titel: 'Levering en afhaling',
      clausules: [['3.1', 'Bij verkoop uit voorraad kunnen goederen op het overeengekomen tijdstip worden afgehaald tegen betaling volgens de overeengekomen betalingsmodaliteiten.'], ['3.2', 'Levering op locatie gebeurt tegen de overeengekomen vergoeding en volgens de overeengekomen planning.'], ['3.3', 'Kan levering of plaatsing door overmacht of een andere niet aan Poortland toerekenbare verhindering niet op de geplande datum gebeuren, dan stelt Poortland de klant zo spoedig mogelijk in kennis en wordt een nieuwe redelijke datum overeengekomen. Artikel 10 is van toepassing.'], ['3.4', 'Kan levering of plaatsing niet doorgaan door een aan de klant, diens aangestelden of andere door hem ingeschakelde aannemers toe te rekenen oorzaak, dan kan Poortland de reeds geproduceerde of gereserveerde materialen en de aantoonbare bijkomende kosten factureren. Eventuele opslag, wachttijd of herplanningskosten moeten redelijk zijn en verband houden met de werkelijk ontstane last.'], ['3.5', 'Leverings en uitvoeringstermijnen zijn bindend wanneer zij uitdrukkelijk als bindend zijn vermeld. Andere planningen zijn redelijke streefdata. Een overschrijding geeft pas aanleiding tot ontbinding of schadevergoeding wanneer zij aan Poortland toerekenbaar en wezenlijk is en Poortland na een passende ingebrekestelling en redelijke hersteltermijn in gebreke blijft, behoudens wanneer een hersteltermijn volgens de wet of de aard van de verbintenis niet vereist is.'], ['3.6', 'Alle geleverde goederen blijven, voor zover juridisch mogelijk, eigendom van Poortland tot volledige betaling van alle bedragen die voor de betrokken goederen verschuldigd zijn. De klant bewaart goederen onder eigendomsvoorbehoud zorgvuldig en vervreemdt of bezwaart ze niet. De risico overgang gebeurt volgens de overeengekomen Incoterm of, bij gebrek daaraan, bij levering aan de klant.']]
    }, {
      nr: '4',
      titel: 'Plaatsingen',
      clausules: [['4.1', 'Tenzij schriftelijk anders overeengekomen staat de klant in voor vergunningen, meldingen en toelatingen die verband houden met zijn terrein, gebouw of exploitatie. Poortland blijft verantwoordelijk voor vergunningen, erkenningen en wettelijke verplichtingen die volgens de wet specifiek op haar rusten.'], ['4.2', 'Plaatsingen worden uitgevoerd tegen de overeengekomen prijs of het overeengekomen tarief en volgens de afgesproken planning. Wijzigingen in planning of uitvoering worden zo spoedig mogelijk gecommuniceerd.'], ['4.3', 'De klant zorgt voor vrije, veilige en tijdige toegang tot de werkzone, voor de noodzakelijke nutsvoorzieningen indien overeengekomen en voor de coördinatie met andere aannemers. Extra wachttijd, ontruiming of herplanning door een aan de klant toerekenbare oorzaak kan tegen een redelijk vooraf meegedeeld of gebruikelijk tarief worden aangerekend.'], ['4.4', 'De offerte voor grondwerken is gebaseerd op de meegedeelde en redelijk waarneembare toestand van de ondergrond. Blijkt de werkelijke ondergrond wezenlijk moeilijker door niet vooraf kenbare obstakels, dan informeert Poortland de klant en worden de noodzakelijke bijkomende werken en de prijsimpact in beginsel vooraf afgestemd.'], ['4.5', 'De klant verstrekt alle beschikbare informatie over leidingen, kabels, tanks, funderingen en andere ondergrondse of verborgen elementen. Schade door onjuiste of ontbrekende informatie komt voor rekening van de klant voor zover Poortland geen eigen fout heeft begaan en geen wettelijke verificatieplicht heeft geschonden.']]
    }, {
      nr: '5',
      titel: 'Waarborg en gebreken',
      clausules: [['5.1', 'Door Poortland geleverde en geplaatste metalen constructies die door Poortland tegen roest zijn behandeld en gelakt, genieten een commerciële garantie van 10 jaar tegen doorroesten en op de lakkwaliteit, te rekenen vanaf levering of plaatsing. Uitgesloten zijn normale slijtage, oppervlakkige roest zonder doorroesten, corrosie aan scharnieren, sloten en andere slijtagepunten, ondergrondse corrosie, mechanische beschadiging, onvoldoende onderhoud en externe schadeoorzaken.'], ['5.2', 'Door Poortland geplaatste elektrische leidingen genieten, tenzij de offerte of bestelbon een langere termijn vermeldt, een commerciële garantie van één jaar vanaf levering of plaatsing.'], ['5.3', 'Door Poortland geplaatste aandrijvingen en elektrische of elektronische materialen genieten, tenzij de offerte, bestelbon of fabrieksgarantie anders bepaalt, een commerciële garantie van twee jaar vanaf levering of plaatsing.'], ['5.4', 'Een garantie dekt herstel of vervanging van het gebrekkige onderdeel volgens de daarin vermelde voorwaarden en beperkt geen aansprakelijkheid die op grond van dwingend recht niet kan worden uitgesloten.'], ['5.5', 'Voor interventies binnen de commerciële garantie kan Poortland verplaatsings en arbeidskosten aanrekenen wanneer het gebrek niet aan Poortland of het geleverde product is toe te rekenen of wanneer de garantievoorwaarden dat uitdrukkelijk bepalen. Vooraf wordt zoveel mogelijk meegedeeld welke kosten kunnen ontstaan.'], ['5.6', 'Niet gedekt zijn gebreken of schade door verkeerd gebruik, onvoldoende onderhoud, ongeoorloofde wijzigingen of herstellingen door derden, externe beschadiging, grondverzakking, overstroming, aardbeving, extreme weersomstandigheden of andere externe oorzaken, behalve voor zover Poortland wettelijk aansprakelijk is voor een eigen fout.'], ['5.7', 'Zichtbare gebreken of transportschade worden bij levering of plaatsing onmiddellijk en uiterlijk binnen acht kalenderdagen schriftelijk gemeld. Verborgen gebreken worden schriftelijk gemeld binnen een redelijke termijn na ontdekking. Een laattijdige melding kan slechts tot verlies van rechten leiden voor zover Poortland daardoor daadwerkelijk in haar bewijs of herstelmogelijkheden is benadeeld of voor zover een geldige wettelijke of contractuele vervaltermijn van toepassing is.']]
    }, {
      nr: '6',
      titel: 'Prijzen',
      clausules: [['6.1', 'De prijs wordt bepaald in de offerte en bestelbon en omvat uitsluitend de daarin omschreven goederen en prestaties. Meerwerken, wijzigingen of bijkomende prestaties worden afzonderlijk aangerekend volgens vooraf overeengekomen of, bij gebrek daaraan, redelijke marktconforme tarieven.'], ['6.2', 'Een prijsherziening kan alleen worden toegepast wanneer zij uitdrukkelijk in de offerte of bestelbon is overeengekomen en steunt op objectieve parameters die de werkelijke evolutie van relevante materiaal, energie, transport of loonkosten weerspiegelen. Poortland verstrekt op verzoek een redelijke toelichting over de berekening. Een eenzijdige prijswijziging zonder geldige reden is uitgesloten.']]
    }, {
      nr: '7',
      titel: 'Betalingen',
      clausules: [['7.1', 'Betalingen gebeuren uitsluitend op een door Poortland schriftelijk meegedeeld bankrekeningnummer. Wijzigingen van bankgegevens moeten door de klant worden geverifieerd via een gekend communicatiekanaal.'], ['7.2', 'Een betwisting schorst uitsluitend het ernstig en gemotiveerd betwiste gedeelte van een factuur. Het niet betwiste gedeelte blijft betaalbaar op de vervaldag. De klant mag geen kennelijk disproportioneel bedrag opschorten in verhouding tot het betwiste gebrek.'], ['7.3', 'Tenzij schriftelijk anders overeengekomen is bij de bestelling een voorschot van 30% van de totaalprijs verschuldigd. De overige betalingsschijven en vervaldata staan in de offerte, bestelbon of factuur. Is geen betalingstermijn vermeld, dan geldt de wettelijk toepasselijke termijn voor handelstransacties.'], ['7.4', 'Bij niet tijdige betaling is, zonder afbreuk aan dwingende regels, van rechtswege en zonder ingebrekestelling de wettelijke interest voor betalingsachterstand bij handelstransacties verschuldigd overeenkomstig de wet van 2 augustus 2002, berekend op het onbetaalde bedrag. Daarnaast is de wettelijk voorziene forfaitaire vergoeding voor invorderingskosten van 40 euro verschuldigd, zonder afbreuk aan het recht van Poortland op vergoeding van redelijke bijkomende invorderingskosten voor zover wettelijk toegestaan en aantoonbaar.'], ['7.5', 'Een foutief toegepast btw tarief wordt geregulariseerd wanneer de fiscale wetgeving dat vereist.'], ['7.6', 'Voor interventies buiten garantie met een netto interventiewaarde van minder dan 150 euro kan een administratiekost van 15 euro exclusief btw worden aangerekend, mits deze kost vóór de interventie aan de klant is meegedeeld.']]
    }, {
      nr: '8',
      titel: 'Annulatie, verbreking, klachten en algemeen',
      clausules: [['8.1', 'Annuleert de klant een bestelling zonder tekortkoming van Poortland, dan is Poortland gerechtigd tot vergoeding van de redelijk voorzienbare schade, waaronder reeds gemaakte kosten, niet annuleerbare bestellingen, reeds geproduceerd maatwerk en gederfde marge, verminderd met de door de annulatie bespaarde kosten. Partijen kunnen in de offerte een redelijke forfaitaire annuleringsvergoeding bepalen. Is maatwerk reeds volledig geproduceerd, dan kan de vergoeding oplopen tot de contractprijs voor dat maatwerk, verminderd met aantoonbaar bespaarde kosten of realiseerbare restwaarde.'], ['8.2', 'Klachten worden zo spoedig mogelijk schriftelijk gemeld via info@poortland.be of per brief aan de maatschappelijke zetel. Partijen streven eerst naar een praktische oplossing, zonder dat dit het recht op gerechtelijke stappen beperkt.'], ['8.3', 'Op de overeenkomst is Belgisch recht van toepassing. Behoudens dwingende bevoegdheidsregels zijn de rechtbanken van het gerechtelijk arrondissement Antwerpen, afdeling Mechelen, bevoegd. Partijen kunnen na het ontstaan van een geschil schriftelijk een andere bevoegde rechtbank of een vorm van bemiddeling overeenkomen.']]
    }, {
      nr: '9',
      titel: 'Aansprakelijkheid',
      clausules: [['9.1', 'Elke partij is aansprakelijk voor de directe en redelijk voorzienbare schade die het gevolg is van een aan haar toerekenbare contractuele tekortkoming. De benadeelde partij neemt redelijke maatregelen om haar schade te beperken.'], ['9.2', 'Voor zover wettelijk toegestaan is Poortland niet aansprakelijk voor zuiver indirecte gevolgschade zoals verlies van productie, winst, omzet of contracten, behalve wanneer die schade het gevolg is van opzet, zware fout of een tekortkoming aan een essentiële verbintenis waarvan uitsluiting de overeenkomst zou uithollen.'], ['9.3', 'Voor zover wettelijk toegestaan is de totale contractuele aansprakelijkheid van Poortland voor een schadegeval beperkt tot de netto contractwaarde van het deel van de levering of werken waarop de schade betrekking heeft. Deze beperking geldt niet bij opzet, zware fout, aantasting van de lichamelijke integriteit of in andere gevallen waarin een aansprakelijkheidsbeperking wettelijk verboden of kennelijk onrechtmatig is.'], ['9.4', 'Poortland is niet aansprakelijk voor schade die uitsluitend voortvloeit uit foutieve instructies, gegevens of materialen van de klant, uit ingrepen van derden of uit gebruik in strijd met de meegedeelde voorschriften, voor zover Poortland de risico’s niet kende of redelijkerwijs behoorde te kennen.']]
    }, {
      nr: '10',
      titel: 'Overmacht en gewijzigde omstandigheden',
      clausules: [['10.1', 'Onder overmacht wordt verstaan een onvoorzienbare en onvermijdbare gebeurtenis buiten de redelijke controle van de getroffen partij die de uitvoering van een verbintenis tijdelijk of definitief onmogelijk maakt. De getroffen partij meldt de gebeurtenis en de vermoedelijke gevolgen zo spoedig mogelijk en neemt redelijke maatregelen om de schade te beperken.'], ['10.2', 'Tijdens tijdelijke overmacht worden de getroffen verplichtingen geschorst voor zover uitvoering onmogelijk is. Duurt de verhindering langer dan redelijkerwijs aanvaardbaar, dan treden partijen in overleg; bij een blijvende onmogelijkheid gelden de wettelijke gevolgen van overmacht.'], ['10.3', 'Doen zich na contractsluiting onvoorzienbare omstandigheden voor die de uitvoering buitensporig bezwarend maken en aan de wettelijke voorwaarden voor imprevisie voldoen, dan kan de getroffen partij om heronderhandeling verzoeken. Partijen onderhandelen te goeder trouw; tijdens de onderhandelingen blijven de verbintenissen in beginsel gelden, behoudens een andersluidende wettelijke regel of een schriftelijk akkoord.']]
    }]
  }
};
function VoorwaardenNL({
  onNav
}) {
  // De keuze staat in de url zodat een link naar de juiste versie deelbaar is.
  var beginKeuze = 'particulier';
  try {
    if (typeof window !== 'undefined' && /klant=zakelijk/.test(window.location.search)) beginKeuze = 'zakelijk';
  } catch (f) {}
  var [soort, setSoort] = React.useState(beginKeuze);
  var v = VOORWAARDEN_2026[soort];
  React.useEffect(() => {
    document.title = 'Algemene voorwaarden | Poortland';
    if (window.scrollTo) window.scrollTo(0, 0);
  }, []);
  var kiesSoort = function (nieuw) {
    setSoort(nieuw);
    try {
      var url = window.location.pathname + (nieuw === 'zakelijk' ? '?klant=zakelijk' : '');
      window.history.replaceState(null, '', url);
    } catch (f) {}
  };
  var keuzeKnop = function (sleutel) {
    var actief = soort === sleutel;
    return /*#__PURE__*/React.createElement("button", {
      key: sleutel,
      type: "button",
      "aria-pressed": actief,
      onClick: function () {
        kiesSoort(sleutel);
      },
      style: {
        flex: '1 1 240px',
        cursor: 'pointer',
        textAlign: 'left',
        padding: '18px 22px',
        borderRadius: 'var(--radius-md)',
        border: actief ? '2px solid var(--accent)' : '1px solid var(--line-on-light)',
        background: actief ? 'rgba(138,106,60,0.08)' : '#fff',
        fontFamily: 'var(--font-sans)',
        color: 'var(--text-heading)'
      }
    }, /*#__PURE__*/React.createElement("span", {
      style: {
        display: 'block',
        fontSize: 17,
        fontWeight: actief ? 700 : 600
      }
    }, t(VOORWAARDEN_2026[sleutel].knop)), /*#__PURE__*/React.createElement("span", {
      style: {
        display: 'block',
        marginTop: 4,
        fontSize: 13.5,
        color: 'var(--text-muted)'
      }
    }, t(VOORWAARDEN_2026[sleutel].versie)));
  };
  return /*#__PURE__*/React.createElement("div", null, /*#__PURE__*/React.createElement("section", {
    style: {
      background: 'var(--surface-ground)',
      color: 'var(--text-on-dark)',
      padding: '84px 44px 64px'
    }
  }, /*#__PURE__*/React.createElement("div", {
    style: {
      maxWidth: 900,
      margin: '0 auto'
    }
  }, /*#__PURE__*/React.createElement(Reveal, null, /*#__PURE__*/React.createElement(SEyebrow, {
    dark: true,
    style: {
      marginBottom: 18
    }
  }, t('Verkoopsvoorwaarden')), /*#__PURE__*/React.createElement("h1", {
    style: {
      fontFamily: 'var(--font-display)',
      fontWeight: 500,
      fontSize: 54,
      lineHeight: 1.05,
      letterSpacing: '-0.01em',
      color: 'var(--stone-100)',
      margin: 0
    }
  }, t('Algemene voorwaarden')), /*#__PURE__*/React.createElement("p", {
    style: {
      fontFamily: 'var(--font-sans)',
      fontSize: 17,
      lineHeight: 1.7,
      color: 'var(--stone-300)',
      maxWidth: '62ch',
      margin: '22px 0 0'
    }
  }, t('Poortland hanteert aparte voorwaarden voor particuliere en voor zakelijke klanten. Kies hieronder welke op u van toepassing zijn.'))))), /*#__PURE__*/React.createElement("section", {
    style: {
      background: 'var(--surface-paper)',
      padding: '40px 44px 20px'
    }
  }, /*#__PURE__*/React.createElement("div", {
    style: {
      maxWidth: 900,
      margin: '0 auto'
    }
  }, /*#__PURE__*/React.createElement("div", {
    style: {
      display: 'flex',
      flexWrap: 'wrap',
      gap: 14
    }
  }, keuzeKnop('particulier'), keuzeKnop('zakelijk')), /*#__PURE__*/React.createElement("div", {
    style: {
      display: 'flex',
      flexWrap: 'wrap',
      alignItems: 'center',
      justifyContent: 'space-between',
      gap: 16,
      marginTop: 26,
      padding: '18px 20px',
      background: 'rgba(20,28,21,0.04)',
      borderRadius: 'var(--radius-md)'
    }
  }, /*#__PURE__*/React.createElement("p", {
    style: {
      fontFamily: 'var(--font-sans)',
      fontSize: 15,
      lineHeight: 1.6,
      color: 'var(--text-body)',
      margin: 0,
      maxWidth: '58ch'
    }
  }, t(v.intro)), /*#__PURE__*/React.createElement("a", {
    href: v.pdf,
    download: true,
    style: {
      flex: '0 0 auto',
      display: 'inline-block',
      padding: '12px 20px',
      background: 'var(--accent)',
      borderRadius: 'var(--radius-md)',
      fontFamily: 'var(--font-label)',
      fontSize: 11,
      fontWeight: 700,
      letterSpacing: '0.14em',
      textTransform: 'uppercase',
      color: '#fff',
      textDecoration: 'none'
    }
  }, t('Download als pdf'))))), /*#__PURE__*/React.createElement("section", {
    style: {
      background: 'var(--surface-paper)',
      padding: '20px 44px 90px'
    }
  }, /*#__PURE__*/React.createElement("div", {
    style: {
      maxWidth: 900,
      margin: '0 auto'
    }
  }, v.secties.map(function (s) {
    return /*#__PURE__*/React.createElement("div", {
      key: soort + s.nr,
      style: {
        marginBottom: 40
      }
    }, /*#__PURE__*/React.createElement("div", {
      style: {
        display: 'flex',
        alignItems: 'baseline',
        gap: 14,
        marginBottom: 14
      }
    }, /*#__PURE__*/React.createElement("span", {
      style: {
        fontFamily: 'var(--font-display)',
        fontSize: 26,
        color: 'var(--accent)',
        flex: '0 0 auto'
      }
    }, s.nr), /*#__PURE__*/React.createElement("h2", {
      style: {
        fontFamily: 'var(--font-display)',
        fontWeight: 500,
        fontSize: 26,
        color: 'var(--text-heading)',
        margin: 0
      }
    }, t(s.titel))), /*#__PURE__*/React.createElement("div", {
      style: {
        borderTop: '1px solid var(--line-on-light-soft)'
      }
    }, s.clausules.map(function (c) {
      return /*#__PURE__*/React.createElement("div", {
        key: c[0],
        style: {
          display: 'flex',
          gap: 16,
          padding: '14px 0',
          borderBottom: '1px solid var(--line-on-light-soft)'
        }
      }, /*#__PURE__*/React.createElement("span", {
        style: {
          flex: '0 0 46px',
          fontFamily: 'var(--font-label)',
          fontSize: 12.5,
          fontWeight: 600,
          color: 'var(--text-muted)',
          paddingTop: 3
        }
      }, c[0]), /*#__PURE__*/React.createElement("p", {
        style: {
          fontFamily: 'var(--font-sans)',
          fontSize: 15.5,
          lineHeight: 1.72,
          color: 'var(--text-body)',
          margin: 0
        }
      }, t(c[1])));
    })));
  }), /*#__PURE__*/React.createElement("div", {
    style: {
      marginTop: 10,
      padding: '22px 24px',
      background: 'var(--surface-card)',
      border: '1px solid var(--line-on-light)',
      borderRadius: 'var(--radius-md)'
    }
  }, /*#__PURE__*/React.createElement("div", {
    style: {
      fontFamily: 'var(--font-sans)',
      fontSize: 15,
      fontWeight: 600,
      color: 'var(--text-heading)'
    }
  }, "Poortland nv"), /*#__PURE__*/React.createElement("p", {
    style: {
      fontFamily: 'var(--font-sans)',
      fontSize: 14,
      lineHeight: 1.7,
      color: 'var(--text-muted)',
      margin: '6px 0 0'
    }
  }, "Hombeeksesteenweg 164-166, 2800 Mechelen · Tel +32 (0)15 432 111 · info@poortland.be", /*#__PURE__*/React.createElement("br", null), "BTW BE 0464 838 351 · KBC BE38 7330 0060 5672 · Belfius BE85 0682 4455 4306 · Reg.nr. 02.23.01")))), /*#__PURE__*/React.createElement(CTASectie, {
    onNav: onNav
  }));
}
function OverOnsNL({
  onNav
}) {
  const {
    Reveal,
    SectieKop,
    CTASectie
  } = window;
  const offerte = () => window.dispatchEvent(new CustomEvent('pl-offerte-open'));
  React.useEffect(() => {
    document.title = 'Over Poortland | vakmanschap in eigen beheer sinds 1999';
    if (window.scrollTo) window.scrollTo(0, 0);
  }, []);
  const bc = {
    background: 'none',
    border: 0,
    padding: 0,
    cursor: 'pointer',
    fontFamily: 'var(--font-sans)',
    fontSize: 13,
    color: 'var(--text-muted)'
  };
  const stats = [{
    getal: '1999',
    label: 'Opgericht'
  }, {
    teller: 3000,
    suffix: '+',
    label: 'Projecten gerealiseerd'
  }, {
    getal: 'Mechelen',
    label: 'Eigen atelier'
  }, {
    getal: '6/7',
    label: 'Dagen bereikbaar'
  }, {
    getal: '100%',
    label: 'In eigen beheer'
  }];
  const mijlpalen = [['1999', 'De start van Poortland NV', 'Poortland NV gaat van start. We nemen materiaal, materieel en ervaren vakmensen over van een stopgezette zaak en zetten de dienstverlening zonder onderbreking verder. Een volledig nieuw bedrijf met een eigen visie, los van het verleden.'], ['2000', 'Eigen transport en plaatsing', 'Een eerste grote investering: een vrachtwagen met hydraulische kraan en een laadbak van 9 meter. Zo plaatsen we ook grotere poorten volledig in eigen beheer.'], ['2001–2003', 'Een sterker atelier', 'Nieuwe las- en bewerkingsmachines, van halfautomaat en TIG tot profielwals, lintzaag en freesmachine. Meer capaciteit, meer precisie en een fijnere afwerking.'], ['2004', 'Meer hefkracht', 'Een krachtiger kraanvoertuig heft 750 kilogram op 10 meter afstand, zodat ook grotere en zwaardere poorten vlot geplaatst worden.'], ['2005', 'Eigen gebouwen en FAAC', 'We kopen de gehuurde gebouwen en terreinen, samen zo\'n 3.000 m². Tegelijk breiden we de samenwerking uit met FAAC, een wereldspeler in professionele poortautomatisering.'], ['2006', 'Ontwerpen met CAD', 'Een professioneel CAD-programma doet zijn intrede. Complexe projecten worden vooraf tot in detail uitgetekend, met nauwkeurige productietekeningen voor het atelier.'], ['Vanaf 2007', 'Van staal naar aluminium', 'Geleidelijk verschuift het accent van staal naar aluminium, voor onderhoudsgemak en corrosiebestendigheid. Waar staal begin de jaren 2000 nog overheerste, is die verhouding vandaag omgekeerd. Toch blijft Poortland een van de weinige Belgische makers van klassieke sierpoorten, van landelijke stijl tot kasteelpoort.'], ['Doorlopend', 'Blijven vernieuwen', 'De atelieruitrusting wordt voortdurend vernieuwd waar nodig, zodat kwaliteit en afwerking mee blijven evolueren.'], ['2024', 'Laserlassen', 'Een laserlasser levert veel fijnere lasnaden op: een strakkere, mooiere afwerking met nauwelijks zichtbare lassen en veel minder nabewerking.'], ['2026', 'Nieuwe kraanwagen', 'Een nieuwe Euro 6 vrachtwagen met een kraan tot 11,5 meter en een mobiele werkunit. Nauwkeuriger plaatsen, ook op moeilijk bereikbare werven, en lichter werk voor het team.']];
  const beheer = [['Eigen productie', 'Poortland beschikt over een eigen atelier in Mechelen. Alle poorten en overkappingen worden er door ervaren vakmensen gemaakt, met voortdurende aandacht voor kwaliteit en afwerking.'], ['Eigen plaatsingsdienst', 'Poortland heeft een eigen plaatsingsteam en professioneel transport en plaatsingsmaterieel. Zo zetten wij onder meer een telescopische kraan in die tot 1.500 kilogram heft op 10 meter afstand. Elke poort wordt veilig en duurzaam geplaatst.'], ['Eigen techniekers', 'Onze eigen techniekers verzorgen de automatisatie van de poorten. Zij staan ook in voor technische ondersteuning, onderhoud en naverkoop.'], ['Afwerking van de werf', 'Na de plaatsing werken wij de werf netjes af. Waar nodig herstellen wij de bestrating en ruimen wij de volledige werkzone op.']];
  const kwaliteit = [['Sterke constructie', 'Poortland verwerkt staal, aluminium en inox. Voor stalen constructies gebruiken wij dikwandig staal, afhankelijk van de toepassing en de constructie van 2 tot 5 millimeter.'], ['Roestvrije bevestiging', 'Bouten, schroeven en scharnieren voert Poortland uit in roestvrij staal, zodat de bevestiging betrouwbaar blijft.'], ['Kwaliteitsgerichte leveranciers', 'Poortland kiest leveranciers op de verhouding tussen kwaliteit en prijs, niet enkel op de laagste aankoopprijs.']];
  // Het kruimelpad staat sinds 2026-11-09 centraal in de app, zie Kruimelpad.
  return /*#__PURE__*/React.createElement("div", null, /*#__PURE__*/React.createElement("section", {
    style: {
      background: 'var(--surface-ground)',
      color: 'var(--text-on-dark)',
      padding: '74px 44px'
    }
  }, /*#__PURE__*/React.createElement("div", {
    className: "pl-split",
    style: {
      maxWidth: 1320,
      margin: '0 auto',
      display: 'grid',
      gridTemplateColumns: '1.02fr 0.98fr',
      gap: 60,
      alignItems: 'center'
    }
  }, /*#__PURE__*/React.createElement(Reveal, null, /*#__PURE__*/React.createElement(SEyebrow, {
    dark: true,
    style: {
      marginBottom: 20
    }
  }, t('Over Poortland NV')), /*#__PURE__*/React.createElement("h1", {
    style: {
      fontFamily: 'var(--font-display)',
      fontWeight: 500,
      fontSize: 60,
      lineHeight: 1.04,
      letterSpacing: '-0.01em',
      color: 'var(--stone-100)',
      margin: 0
    }
  }, t('Vakmanschap in eigen beheer, sinds 1999')), /*#__PURE__*/React.createElement("p", {
    style: {
      fontFamily: 'var(--font-sans)',
      fontSize: 18,
      lineHeight: 1.65,
      color: 'var(--stone-300)',
      maxWidth: '48ch',
      margin: '24px 0 30px'
    }
  }, t('Poortland NV werd opgericht in 1999. Van bij de start werkt het bedrijf met mensen die jarenlange ervaring hebben in het maken en plaatsen van poorten. Ondertussen realiseerde Poortland meer dan 3.000 poorten en overkappingen. U rekent daardoor op ruime ervaring, bewezen vakmanschap en een professionele dienstverlening.')), /*#__PURE__*/React.createElement("div", {
    style: {
      display: 'flex',
      gap: 16,
      flexWrap: 'wrap'
    }
  }, /*#__PURE__*/React.createElement(SButton, {
    variant: "primary",
    arrow: true,
    as: "button",
    onClick: offerte
  }, t('Vraag een vrijblijvende prijsraming aan')), /*#__PURE__*/React.createElement(SButton, {
    variant: "ghost",
    dark: true,
    arrow: true,
    onClick: () => onNav('metalen')
  }, t('Bekijk onze poorten')))), /*#__PURE__*/React.createElement(Reveal, {
    delay: 80
  }, /*#__PURE__*/React.createElement("div", {
    style: {
      borderRadius: 10,
      overflow: 'hidden',
      aspectRatio: '3 / 2',
      boxShadow: 'var(--shadow-lg)'
    }
  }, /*#__PURE__*/React.createElement("img", {
    src: "media/hero.jpg",
    alt: "Poort van Poortland, gemaakt in eigen atelier",
    style: {
      width: '100%',
      height: '100%',
      objectFit: 'cover',
      display: 'block'
    }
  }))))), /*#__PURE__*/React.createElement("section", {
    style: {
      background: 'var(--surface-paper)',
      padding: '60px 44px',
      borderBottom: '1px solid var(--line-on-light-soft)'
    }
  }, /*#__PURE__*/React.createElement("div", {
    className: "pl-stats",
    style: {
      maxWidth: 1320,
      margin: '0 auto',
      display: 'grid',
      gridTemplateColumns: 'repeat(5, 1fr)',
      gap: 20
    }
  }, stats.map((s, i) => /*#__PURE__*/React.createElement(Reveal, {
    key: i,
    delay: i % 5 * 60
  }, /*#__PURE__*/React.createElement("div", {
    style: {
      borderLeft: '2px solid var(--accent)',
      paddingLeft: 16
    }
  }, /*#__PURE__*/React.createElement("div", {
    style: {
      fontFamily: 'var(--font-display)',
      fontSize: 38,
      color: 'var(--text-heading)',
      lineHeight: 1
    }
  }, s.teller ? /*#__PURE__*/React.createElement(Teller, {
    eind: s.teller,
    suffix: s.suffix
  }) : t(s.getal)), /*#__PURE__*/React.createElement("div", {
    style: {
      fontFamily: 'var(--font-sans)',
      fontSize: 13.5,
      lineHeight: 1.4,
      color: 'var(--text-muted)',
      marginTop: 8
    }
  }, t(s.label))))))), /*#__PURE__*/React.createElement("section", {
    style: {
      background: 'var(--surface-ground)',
      color: 'var(--text-on-dark)',
      padding: '90px 44px'
    }
  }, /*#__PURE__*/React.createElement("div", {
    style: {
      maxWidth: 1100,
      margin: '0 auto'
    }
  }, /*#__PURE__*/React.createElement(Reveal, null, /*#__PURE__*/React.createElement(SectieKop, {
    dark: true,
    align: "center",
    eyebrow: "Onze weg",
    titel: "Van oprichting tot vandaag",
    intro: "Een korte geschiedenis van Poortland, van 1999 tot vandaag."
  })), /*#__PURE__*/React.createElement(Reveal, {
    delay: 40
  }, /*#__PURE__*/React.createElement("div", {
    className: "pl-tlc",
    style: {
      marginTop: 56
    }
  }, mijlpalen.map((m, i) => /*#__PURE__*/React.createElement("div", {
    key: i,
    className: 'pl-tlc-row ' + (i % 2 === 0 ? 'links' : 'rechts')
  }, /*#__PURE__*/React.createElement("span", {
    "aria-hidden": "true",
    className: "pl-tlc-dot"
  }), /*#__PURE__*/React.createElement("div", {
    style: {
      fontFamily: 'var(--font-display)',
      fontWeight: 500,
      fontSize: 20,
      color: 'var(--accent)',
      marginBottom: 6
    }
  }, t(m[0])), /*#__PURE__*/React.createElement("h3", {
    style: {
      fontFamily: 'var(--font-display)',
      fontWeight: 500,
      fontSize: 22,
      color: 'var(--stone-100)',
      margin: '0 0 8px',
      lineHeight: 1.2
    }
  }, t(m[1])), /*#__PURE__*/React.createElement("p", {
    style: {
      fontFamily: 'var(--font-sans)',
      fontSize: 15,
      lineHeight: 1.7,
      color: 'var(--stone-300)',
      margin: 0
    }
  }, t(m[2])))))))), /*#__PURE__*/React.createElement("section", {
    style: {
      background: 'var(--surface-paper)',
      padding: '90px 44px'
    }
  }, /*#__PURE__*/React.createElement("div", {
    style: {
      maxWidth: 1320,
      margin: '0 auto'
    }
  }, /*#__PURE__*/React.createElement(Reveal, null, /*#__PURE__*/React.createElement(SectieKop, {
    align: "center",
    eyebrow: "Alles onder een dak",
    titel: "Alles in eigen beheer",
    intro: "Van het eerste ontwerp tot de naverkoop houdt Poortland alles in eigen handen."
  })), /*#__PURE__*/React.createElement("div", {
    className: "pl-cards4",
    style: {
      display: 'grid',
      gridTemplateColumns: 'repeat(4, 1fr)',
      gap: 18,
      marginTop: 46
    }
  }, beheer.map((b, i) => /*#__PURE__*/React.createElement(Reveal, {
    key: b[0],
    delay: i % 4 * 70
  }, /*#__PURE__*/React.createElement("div", {
    style: {
      background: 'var(--surface-card)',
      border: '1px solid var(--line-on-light-soft)',
      borderRadius: 'var(--radius-md)',
      padding: '26px 22px',
      height: '100%'
    }
  }, /*#__PURE__*/React.createElement("div", {
    style: {
      fontFamily: 'var(--font-display)',
      fontSize: 20,
      color: 'var(--text-heading)',
      marginBottom: 8
    }
  }, t(b[0])), /*#__PURE__*/React.createElement("div", {
    style: {
      fontFamily: 'var(--font-sans)',
      fontSize: 14.5,
      lineHeight: 1.6,
      color: 'var(--text-muted)'
    }
  }, t(b[1])))))))), /*#__PURE__*/React.createElement("section", {
    style: {
      background: 'var(--surface-ground)',
      color: 'var(--text-on-dark)',
      padding: '84px 44px'
    }
  }, /*#__PURE__*/React.createElement("div", {
    className: "pl-split",
    style: {
      maxWidth: 1200,
      margin: '0 auto',
      display: 'grid',
      gridTemplateColumns: '1fr 1fr',
      gap: 56,
      alignItems: 'center'
    }
  }, /*#__PURE__*/React.createElement(Reveal, null, /*#__PURE__*/React.createElement(SEyebrow, {
    dark: true,
    style: {
      marginBottom: 16
    }
  }, t('Bereikbaarheid en naverkoop')), /*#__PURE__*/React.createElement("h2", {
    style: {
      fontFamily: 'var(--font-display)',
      fontWeight: 500,
      fontSize: 38,
      color: 'var(--stone-100)',
      margin: 0,
      lineHeight: 1.1,
      letterSpacing: '-0.01em'
    }
  }, t('Zes dagen per week bereikbaar')), /*#__PURE__*/React.createElement("p", {
    style: {
      fontFamily: 'var(--font-sans)',
      fontSize: 16.5,
      lineHeight: 1.7,
      color: 'var(--stone-300)',
      maxWidth: '48ch',
      margin: '18px 0 24px'
    }
  }, t('Poortland is zes dagen per week open en bereikbaar. Ook tijdens vakantieperiodes blijft het bedrijf operationeel. Zo rekent u steeds op een snelle en betrouwbare naverkoopdienst.')), /*#__PURE__*/React.createElement("div", {
    style: {
      display: 'flex',
      gap: 8,
      flexWrap: 'wrap'
    }
  }, ['Ma', 'Di', 'Wo', 'Do', 'Vr', 'Za', 'Zo'].map((d, i) => /*#__PURE__*/React.createElement("span", {
    key: d,
    style: {
      width: 42,
      height: 42,
      borderRadius: '50%',
      display: 'inline-flex',
      alignItems: 'center',
      justifyContent: 'center',
      fontFamily: 'var(--font-label)',
      fontSize: 12,
      fontWeight: 600,
      letterSpacing: '0.04em',
      background: i < 6 ? 'var(--accent)' : 'transparent',
      color: i < 6 ? '#fff' : 'var(--text-on-dark-muted)',
      border: '1px solid ' + (i < 6 ? 'var(--accent)' : 'var(--line-on-dark)')
    }
  }, t(d))))), /*#__PURE__*/React.createElement(Reveal, {
    delay: 80
  }, /*#__PURE__*/React.createElement("div", {
    style: {
      borderRadius: 10,
      overflow: 'hidden',
      aspectRatio: '4 / 3',
      boxShadow: 'var(--shadow-lg)'
    }
  }, /*#__PURE__*/React.createElement("img", {
    src: "media/staal-hout.jpg",
    loading: "lazy",
    alt: "Detail van een poort van Poortland",
    style: {
      width: '100%',
      height: '100%',
      objectFit: 'cover',
      display: 'block'
    }
  }))))), /*#__PURE__*/React.createElement("section", {
    style: {
      background: 'var(--surface-paper)',
      padding: '90px 44px'
    }
  }, /*#__PURE__*/React.createElement("div", {
    style: {
      maxWidth: 940,
      margin: '0 auto',
      textAlign: 'center'
    }
  }, /*#__PURE__*/React.createElement(Reveal, null, /*#__PURE__*/React.createElement(SEyebrow, {
    style: {
      marginBottom: 16
    }
  }, t('Duidelijk en transparant')), /*#__PURE__*/React.createElement("h2", {
    style: {
      fontFamily: 'var(--font-display)',
      fontWeight: 500,
      fontSize: 46,
      color: 'var(--text-heading)',
      margin: '0 auto',
      maxWidth: '18ch',
      lineHeight: 1.08,
      letterSpacing: '-0.01em'
    }
  }, t('Een vaste prijs, zonder verrassingen')), /*#__PURE__*/React.createElement("p", {
    style: {
      fontFamily: 'var(--font-sans)',
      fontSize: 17,
      lineHeight: 1.7,
      color: 'var(--text-body)',
      maxWidth: '58ch',
      margin: '20px auto 8px'
    }
  }, t('Poortland vermeldt in elke offerte een duidelijke totaalprijs waarin alles is inbegrepen. U wordt achteraf niet verrast door onverwachte kosten.')), /*#__PURE__*/React.createElement("p", {
    style: {
      fontFamily: 'var(--font-sans)',
      fontSize: 17,
      lineHeight: 1.7,
      color: 'var(--text-body)',
      maxWidth: '58ch',
      margin: '0 auto 30px'
    }
  }, t('Wilt u eerst zien wat wij maken? Vraag gerust referentieadressen op en bekijk reeds geplaatste poorten om de kwaliteit zelf te beoordelen.')), /*#__PURE__*/React.createElement("div", {
    style: {
      display: 'flex',
      gap: 14,
      justifyContent: 'center',
      flexWrap: 'wrap'
    }
  }, /*#__PURE__*/React.createElement(SButton, {
    variant: "primary",
    size: "lg",
    arrow: true,
    as: "button",
    onClick: offerte
  }, t('Vraag een vrijblijvende prijsraming aan')), /*#__PURE__*/React.createElement(SButton, {
    variant: "secondary",
    size: "lg",
    arrow: true,
    onClick: () => onNav('metalen')
  }, t('Ontdek onze poorten')))))), /*#__PURE__*/React.createElement("section", {
    style: {
      background: 'var(--surface-ground)',
      color: 'var(--text-on-dark)',
      padding: '90px 44px'
    }
  }, /*#__PURE__*/React.createElement("div", {
    style: {
      maxWidth: 1320,
      margin: '0 auto'
    }
  }, /*#__PURE__*/React.createElement(Reveal, null, /*#__PURE__*/React.createElement(SectieKop, {
    dark: true,
    align: "center",
    eyebrow: "Materialen en kwaliteit",
    titel: "Gemaakt om jaren mee te gaan"
  })), /*#__PURE__*/React.createElement("div", {
    className: "pl-split",
    style: {
      display: 'grid',
      gridTemplateColumns: '1fr 1fr',
      gap: 18,
      marginTop: 46,
      alignItems: 'start'
    }
  }, /*#__PURE__*/React.createElement(Reveal, null, /*#__PURE__*/React.createElement("div", {
    style: {
      background: 'var(--forest-850)',
      border: '1px solid var(--line-on-dark-soft)',
      borderRadius: 'var(--radius-md)',
      padding: '28px 26px',
      height: '100%'
    }
  }, /*#__PURE__*/React.createElement("div", {
    style: {
      fontFamily: 'var(--font-display)',
      fontSize: 21,
      color: 'var(--stone-100)',
      marginBottom: 8
    }
  }, t('Duurzame poederlak')), /*#__PURE__*/React.createElement("div", {
    style: {
      fontFamily: 'var(--font-sans)',
      fontSize: 14.5,
      lineHeight: 1.65,
      color: 'var(--stone-300)',
      marginBottom: 18
    }
  }, t('Elke poort krijgt twee lagen poederlak. Een grondlaag in epoxy voor een sterke hechting en een afwerklaag in polyester die UV bestendig is en zorgt voor een duurzame afwerking.')), /*#__PURE__*/React.createElement("div", {
    style: {
      display: 'flex',
      flexDirection: 'column',
      alignItems: 'center',
      gap: 18
    }
  }, /*#__PURE__*/React.createElement("svg", {
    viewBox: "0 0 200 200",
    width: "184",
    height: "184",
    fill: "none",
    "aria-hidden": "true",
    style: {
      maxWidth: '100%'
    }
  }, /*#__PURE__*/React.createElement("rect", {
    x: "26",
    y: "26",
    width: "148",
    height: "148",
    rx: "13",
    fill: "#B3A791"
  }), /*#__PURE__*/React.createElement("rect", {
    x: "34",
    y: "34",
    width: "132",
    height: "132",
    rx: "10",
    fill: "#8C806A"
  }), /*#__PURE__*/React.createElement("rect", {
    x: "42",
    y: "42",
    width: "116",
    height: "116",
    rx: "7",
    fill: "#3B3F3C"
  }), /*#__PURE__*/React.createElement("g", {
    stroke: "#2C302D",
    strokeWidth: 2.5
  }, /*#__PURE__*/React.createElement("line", {
    x1: "72",
    y1: "52",
    x2: "72",
    y2: "148"
  }), /*#__PURE__*/React.createElement("line", {
    x1: "100",
    y1: "52",
    x2: "100",
    y2: "148"
  }), /*#__PURE__*/React.createElement("line", {
    x1: "128",
    y1: "52",
    x2: "128",
    y2: "148"
  }))), /*#__PURE__*/React.createElement("div", {
    style: {
      display: 'flex',
      flexDirection: 'column',
      gap: 9,
      width: '100%'
    }
  }, [['#B3A791', 'Afwerklaag polyester', 'UV bestendig'], ['#8C806A', 'Grondlaag epoxy', 'Sterke hechting'], ['#3B3F3C', 'Kern in staal of aluminium', 'Antraciet']].map(r => /*#__PURE__*/React.createElement("div", {
    key: r[1],
    style: {
      display: 'flex',
      alignItems: 'center',
      gap: 10
    }
  }, /*#__PURE__*/React.createElement("span", {
    style: {
      width: 13,
      height: 13,
      borderRadius: 3,
      background: r[0],
      flex: '0 0 auto',
      border: '1px solid rgba(20,28,21,0.15)'
    }
  }), /*#__PURE__*/React.createElement("span", {
    style: {
      fontFamily: 'var(--font-sans)',
      fontSize: 13.5,
      fontWeight: 600,
      color: 'var(--stone-100)'
    }
  }, t(r[1])), /*#__PURE__*/React.createElement("span", {
    style: {
      fontFamily: 'var(--font-sans)',
      fontSize: 12,
      color: 'var(--text-on-dark-muted)',
      marginLeft: 'auto'
    }
  }, t(r[2])))))))), /*#__PURE__*/React.createElement("div", {
    style: {
      display: 'flex',
      flexDirection: 'column',
      gap: 18
    }
  }, kwaliteit.map((k, i) => /*#__PURE__*/React.createElement(Reveal, {
    key: k[0],
    delay: i % 3 * 70
  }, /*#__PURE__*/React.createElement("div", {
    style: {
      background: 'var(--forest-850)',
      border: '1px solid var(--line-on-dark-soft)',
      borderRadius: 'var(--radius-md)',
      padding: '28px 26px'
    }
  }, /*#__PURE__*/React.createElement("div", {
    style: {
      fontFamily: 'var(--font-display)',
      fontSize: 21,
      color: 'var(--stone-100)',
      marginBottom: 8
    }
  }, t(k[0])), /*#__PURE__*/React.createElement("div", {
    style: {
      fontFamily: 'var(--font-sans)',
      fontSize: 14.5,
      lineHeight: 1.65,
      color: 'var(--stone-300)'
    }
  }, t(k[1]))))))))), /*#__PURE__*/React.createElement(CTASectie, {
    onNav: onNav,
    dark: true
  }), /*#__PURE__*/React.createElement("button", {
    className: "pl-mobcta",
    onClick: offerte,
    style: {
      position: 'fixed',
      left: 16,
      right: 16,
      bottom: 16,
      zIndex: 60,
      alignItems: 'center',
      justifyContent: 'center',
      gap: 8,
      padding: '15px 20px',
      borderRadius: 'var(--radius-md)',
      border: 0,
      cursor: 'pointer',
      background: 'var(--accent)',
      color: '#fff',
      fontFamily: 'var(--font-label)',
      fontSize: 13,
      fontWeight: 600,
      letterSpacing: '0.1em',
      textTransform: 'uppercase',
      boxShadow: '0 6px 20px rgba(20,28,21,0.28)'
    }
  }, t('Vraag een prijsraming aan')));
}

/* ---- Gedeelde beleidpagina (privacy en cookies) in de huisstijl ---- */
function BeleidPagina({
  eyebrow,
  titel,
  intro,
  secties,
  onNav
}) {
  return /*#__PURE__*/React.createElement("div", null, /*#__PURE__*/React.createElement("section", {
    style: {
      background: 'var(--surface-ground)',
      color: 'var(--text-on-dark)',
      padding: '78px 44px'
    }
  }, /*#__PURE__*/React.createElement("div", {
    style: {
      maxWidth: 900,
      margin: '0 auto'
    }
  }, /*#__PURE__*/React.createElement(Reveal, null, /*#__PURE__*/React.createElement(SEyebrow, {
    dark: true,
    style: {
      marginBottom: 18
    }
  }, eyebrow), /*#__PURE__*/React.createElement("h1", {
    style: {
      fontFamily: 'var(--font-display)',
      fontWeight: 500,
      fontSize: 54,
      lineHeight: 1.04,
      letterSpacing: '-0.01em',
      color: 'var(--stone-100)',
      margin: 0
    }
  }, titel), /*#__PURE__*/React.createElement("p", {
    style: {
      fontFamily: 'var(--font-sans)',
      fontSize: 17,
      lineHeight: 1.6,
      color: 'var(--stone-300)',
      maxWidth: '62ch',
      margin: '22px 0 0'
    }
  }, intro)))), /*#__PURE__*/React.createElement("section", {
    style: {
      background: 'var(--surface-paper)',
      padding: '68px 44px 92px'
    }
  }, /*#__PURE__*/React.createElement("div", {
    style: {
      maxWidth: 900,
      margin: '0 auto'
    }
  }, secties.map((s, i) => /*#__PURE__*/React.createElement(Reveal, {
    key: s.nr,
    delay: i % 3 * 40
  }, /*#__PURE__*/React.createElement("div", {
    style: {
      marginBottom: 40,
      paddingTop: i ? 34 : 0,
      borderTop: i ? '1px solid var(--line-on-light-soft)' : 'none'
    }
  }, /*#__PURE__*/React.createElement("div", {
    style: {
      display: 'flex',
      alignItems: 'baseline',
      gap: 14,
      marginBottom: 20
    }
  }, /*#__PURE__*/React.createElement("span", {
    style: {
      fontFamily: 'var(--font-display)',
      fontSize: 30,
      fontWeight: 500,
      color: 'var(--accent)',
      lineHeight: 1
    }
  }, s.nr), /*#__PURE__*/React.createElement("h2", {
    style: {
      fontFamily: 'var(--font-display)',
      fontWeight: 500,
      fontSize: 26,
      color: 'var(--text-heading)',
      margin: 0,
      letterSpacing: '-0.01em'
    }
  }, s.titel)), /*#__PURE__*/React.createElement("div", {
    style: {
      display: 'flex',
      flexDirection: 'column',
      gap: 15
    }
  }, s.clausules.map(([nr, tekst]) => /*#__PURE__*/React.createElement("div", {
    key: nr,
    style: {
      display: 'grid',
      gridTemplateColumns: '48px 1fr',
      gap: 6,
      alignItems: 'baseline'
    }
  }, /*#__PURE__*/React.createElement("span", {
    style: {
      fontFamily: 'var(--font-label)',
      fontSize: 13,
      fontWeight: 600,
      color: 'var(--accent)'
    }
  }, nr), /*#__PURE__*/React.createElement("p", {
    style: {
      fontFamily: 'var(--font-sans)',
      fontSize: 15.5,
      lineHeight: 1.72,
      color: 'var(--text-body)',
      margin: 0
    }
  }, tekst))))))), /*#__PURE__*/React.createElement("div", {
    style: {
      marginTop: 8,
      paddingTop: 28,
      borderTop: '1px solid var(--line-on-light-soft)'
    }
  }, /*#__PURE__*/React.createElement("div", {
    style: {
      fontFamily: 'var(--font-label)',
      fontSize: 11,
      fontWeight: 600,
      letterSpacing: '0.18em',
      textTransform: 'uppercase',
      color: 'var(--text-heading)',
      marginBottom: 10
    }
  }, "Poortland nv"), /*#__PURE__*/React.createElement("p", {
    style: {
      fontFamily: 'var(--font-sans)',
      fontSize: 13.5,
      lineHeight: 1.8,
      color: 'var(--text-muted)',
      margin: 0
    }
  }, "Hombeeksesteenweg 164-166, 2800 Mechelen · Tel +32 (0)15 432 111 · info@poortland.be", /*#__PURE__*/React.createElement("br", null), "BTW BE 0464 838 351")))), /*#__PURE__*/React.createElement(CTASectie, {
    onNav: onNav,
    dark: true
  }));
}
function PrivacyNL({
  onNav
}) {
  React.useEffect(() => {
    document.title = 'Privacybeleid | Poortland';
    if (window.scrollTo) window.scrollTo(0, 0);
  }, []);
  const secties = [{
    nr: '1',
    titel: 'Wie verwerkt uw gegevens',
    clausules: [['1.1', 'Poortland nv, met zetel te Hombeeksesteenweg 164-166, 2800 Mechelen, is verantwoordelijk voor de verwerking van uw persoonsgegevens. U bereikt ons via info@poortland.be of +32 (0)15 432 111.'], ['1.2', 'In dit beleid leest u welke gegevens wij verwerken, waarom, hoe lang en welke rechten u heeft. Wij verwerken uw gegevens volgens de Algemene Verordening Gegevensbescherming.']]
  }, {
    nr: '2',
    titel: 'Welke gegevens wij verwerken',
    clausules: [['2.1', 'Identiteits en contactgegevens die u zelf doorgeeft: naam, voornaam, emailadres, telefoonnummer en adres.'], ['2.2', 'Projectgegevens: uw vraag of omschrijving, het type aanvraag, de gewenste timing en eventuele fotos die u toevoegt.'], ['2.3', 'Voor bedrijven verwerken wij ook de bedrijfsnaam en het btw nummer.'], ['2.4', 'Technische gegevens die nodig zijn om uw aanvraag veilig te verwerken, zoals uw ip adres op het moment van verzending.']]
  }, {
    nr: '3',
    titel: 'Waarvoor en op welke grond',
    clausules: [['3.1', 'Wij gebruiken uw gegevens om uw aanvraag te beantwoorden, een offerte op te maken en uw project uit te voeren. De grondslag is de uitvoering van een overeenkomst of stappen op uw verzoek voor de sluiting ervan.'], ['3.2', 'Voor klantenbeheer, facturatie en boekhouding verwerken wij uw gegevens op grond van onze wettelijke verplichtingen en ons gerechtvaardigd belang bij een correcte bedrijfsvoering.'], ['3.3', 'Wij gebruiken uw gegevens niet voor geautomatiseerde besluitvorming of profilering.']]
  }, {
    nr: '4',
    titel: 'Hoe lang wij uw gegevens bewaren',
    clausules: [['4.1', 'Wij bewaren uw gegevens niet langer dan nodig voor de doeleinden hierboven.'], ['4.2', 'Aanvragen die niet tot een opdracht leiden bewaren wij maximaal twee jaar. Gegevens die verband houden met een overeenkomst of factuur bewaren wij zolang de wettelijke bewaarplicht dit vereist, voor de boekhouding zeven jaar.']]
  }, {
    nr: '5',
    titel: 'Met wie wij uw gegevens delen',
    clausules: [['5.1', 'Wij verkopen uw gegevens nooit. Wij delen ze enkel met dienstverleners die ons helpen, zoals een hostingpartij of een verzenddienst voor email, en enkel voor zover dat nodig is.'], ['5.2', 'Deze partijen verwerken uw gegevens in onze opdracht en onder een verwerkersovereenkomst, binnen de Europese Economische Ruimte.'], ['5.3', 'Wij geven gegevens enkel door aan overheden of derden wanneer een wettelijke verplichting ons daartoe verplicht.']]
  }, {
    nr: '6',
    titel: 'Hoe wij uw gegevens beveiligen',
    clausules: [['6.1', 'Wij nemen passende technische en organisatorische maatregelen om uw gegevens te beschermen tegen verlies, misbruik en ongeoorloofde toegang. Fotos worden bij verzending ontdaan van verborgen locatiegegevens.']]
  }, {
    nr: '7',
    titel: 'Uw rechten',
    clausules: [['7.1', 'U heeft recht op inzage, verbetering en verwijdering van uw gegevens. U kan de verwerking laten beperken, bezwaar maken en uw gegevens laten overdragen.'], ['7.2', 'U oefent deze rechten uit via info@poortland.be. Wij antwoorden binnen de wettelijke termijn.'], ['7.3', 'Bent u niet tevreden over hoe wij met uw gegevens omgaan, dan kan u klacht indienen bij de Gegevensbeschermingsautoriteit, Drukpersstraat 35, 1000 Brussel, via contact@apd-gba.be.']]
  }, {
    nr: '8',
    titel: 'Cookies',
    clausules: [['8.1', 'Onze website gebruikt een beperkt aantal cookies. Meer daarover leest u in ons cookiebeleid.']]
  }, {
    nr: '9',
    titel: 'Wijzigingen',
    clausules: [['9.1', 'Wij kunnen dit privacybeleid aanpassen. De meest recente versie staat steeds op deze pagina.']]
  }];
  return /*#__PURE__*/React.createElement(BeleidPagina, {
    eyebrow: "Privacy",
    titel: "Privacybeleid",
    intro: "Poortland nv respecteert uw privacy en gaat zorgvuldig om met uw persoonsgegevens. Hieronder leest u hoe wij dat doen.",
    secties: secties,
    onNav: onNav
  });
}
function CookieNL({
  onNav
}) {
  React.useEffect(() => {
    document.title = 'Cookiebeleid | Poortland';
    if (window.scrollTo) window.scrollTo(0, 0);
  }, []);
  const secties = [{
    nr: '1',
    titel: 'Wat zijn cookies',
    clausules: [['1.1', 'Een cookie is een klein tekstbestand dat een website op uw toestel plaatst wanneer u de site bezoekt. Cookies laten de site onder meer toe om te werken en uw voorkeuren te onthouden.']]
  }, {
    nr: '2',
    titel: 'Welke cookies wij gebruiken',
    clausules: [['2.1', 'Wij gebruiken enkel strikt noodzakelijke cookies die de website laten werken. Deze onthouden bijvoorbeeld uw taalkeuze en beveiligen het contactformulier tegen misbruik.'], ['2.2', 'Wij plaatsen geen cookies voor advertenties en wij volgen uw surfgedrag niet voor marketingdoeleinden.'], ['2.3', 'Voor de beveiliging van onze formulieren kan een dienst van een derde partij een technische cookie plaatsen, enkel om geautomatiseerd misbruik tegen te gaan.']]
  }, {
    nr: '3',
    titel: 'Uw cookies beheren',
    clausules: [['3.1', 'U kan cookies steeds beheren of verwijderen via de instellingen van uw browser. Het uitschakelen van noodzakelijke cookies kan de werking van de site beperken.']]
  }, {
    nr: '4',
    titel: 'Wijzigingen',
    clausules: [['4.1', 'Wij kunnen dit cookiebeleid aanpassen. De meest recente versie staat steeds op deze pagina.']]
  }, {
    nr: '5',
    titel: 'Contact',
    clausules: [['5.1', 'Heeft u vragen over dit cookiebeleid, mail dan naar info@poortland.be.']]
  }];
  return /*#__PURE__*/React.createElement(BeleidPagina, {
    eyebrow: "Cookies",
    titel: "Cookiebeleid",
    intro: "Onze website gebruikt een beperkt aantal cookies. Hieronder leest u welke en waarom.",
    secties: secties,
    onNav: onNav
  });
}

/* ---- Automatisering: techniekers, fabrikanten en foto's in de huisstijl ---- */
function AutomatiseringNL({
  onNav
}) {
  const offerte = () => window.dispatchEvent(new CustomEvent('pl-offerte-open', {
    detail: {
      service: 'automatisering'
    }
  }));
  React.useEffect(() => {
    document.title = 'Automatisering van poorten | Poortland Mechelen';
    if (window.scrollTo) window.scrollTo(0, 0);
  }, []);
  const groepenA = [['Aandrijvingen draai en schuifmotoren', ['Faac', 'Gibidi', 'Tousek']], ['Elektronische sturingskasten', ['Faac', 'V2', 'Gibidi', 'Tousek']], ['Garagepoortmotoren', ['Faac', 'Seip']]];
  const groepenB = [['Zenders en ontvangers', ['Faac', 'MAC', 'V2', 'Gibidi', 'Seip', 'Cardin', 'Hormann', 'Sommer', 'Nice', 'Came', 'Marantec', 'Novoferm']], ['Parlofonie en videofonie', ['Fasttel', 'Entrya']]];
  const Groep = ({
    titel,
    merken
  }) => /*#__PURE__*/React.createElement("div", {
    style: {
      marginBottom: 26
    }
  }, /*#__PURE__*/React.createElement("div", {
    style: {
      fontFamily: 'var(--font-label)',
      fontSize: 11,
      fontWeight: 600,
      letterSpacing: '0.16em',
      textTransform: 'uppercase',
      color: 'var(--accent-label, var(--accent))',
      marginBottom: 12
    }
  }, t(titel)), /*#__PURE__*/React.createElement("div", {
    style: {
      display: 'flex',
      flexWrap: 'wrap',
      gap: 8
    }
  }, merken.map(m => /*#__PURE__*/React.createElement("span", {
    key: m,
    style: {
      fontFamily: 'var(--font-sans)',
      fontSize: 14,
      color: 'var(--text-body)',
      background: 'var(--surface-card)',
      border: '1px solid var(--line-on-light-soft)',
      borderRadius: 999,
      padding: '6px 14px'
    }
  }, m))));
  const Foto = ({
    src,
    alt
  }) => /*#__PURE__*/React.createElement("div", {
    style: {
      position: 'relative',
      borderRadius: 'var(--radius-md)',
      overflow: 'hidden',
      border: '1px solid var(--line-on-light-soft)',
      boxShadow: 'var(--shadow-lg)',
      aspectRatio: '4 / 3',
      background: 'var(--surface-paper-2)',
      display: 'flex',
      alignItems: 'center',
      justifyContent: 'center'
    }
  }, /*#__PURE__*/React.createElement("span", {
    style: {
      fontFamily: 'var(--font-label)',
      fontSize: 11,
      fontWeight: 600,
      letterSpacing: '0.14em',
      textTransform: 'uppercase',
      color: 'var(--text-muted)',
      padding: '0 16px',
      textAlign: 'center'
    }
  }, t(alt)), /*#__PURE__*/React.createElement("img", {
    src: src,
    alt: alt,
    loading: "lazy",
    onError: e => {
      e.currentTarget.style.display = 'none';
    },
    style: {
      position: 'absolute',
      inset: 0,
      width: '100%',
      height: '100%',
      objectFit: 'cover',
      display: 'block'
    }
  }));
  return /*#__PURE__*/React.createElement("div", null, /*#__PURE__*/React.createElement("section", {
    style: {
      background: 'var(--surface-ground)',
      color: 'var(--text-on-dark)',
      padding: '84px 44px'
    }
  }, /*#__PURE__*/React.createElement("div", {
    style: {
      maxWidth: 1320,
      margin: '0 auto'
    }
  }, /*#__PURE__*/React.createElement(Reveal, null, /*#__PURE__*/React.createElement(SEyebrow, {
    dark: true,
    style: {
      marginBottom: 20
    }
  }, t('Automatisering')), /*#__PURE__*/React.createElement("h1", {
    style: {
      fontFamily: 'var(--font-display)',
      fontWeight: 500,
      fontSize: 58,
      lineHeight: 1.04,
      letterSpacing: '-0.01em',
      color: 'var(--stone-100)',
      margin: 0
    }
  }, t('Automatisering van poorten')), /*#__PURE__*/React.createElement("p", {
    style: {
      fontFamily: 'var(--font-sans)',
      fontSize: 18,
      lineHeight: 1.6,
      color: 'var(--stone-300)',
      maxWidth: '48ch',
      margin: '24px 0 32px'
    }
  }, t('Open en sluit uw poort comfortabel met een druk op de knop of op afstand. Poortland automatiseert nieuwe en bestaande poorten.')), /*#__PURE__*/React.createElement("div", {
    style: {
      display: 'flex',
      gap: 16,
      flexWrap: 'wrap'
    }
  }, /*#__PURE__*/React.createElement(SButton, {
    variant: "primary",
    arrow: true,
    as: "button",
    onClick: offerte
  }, t('Vraag een prijsraming aan')), /*#__PURE__*/React.createElement(SButton, {
    variant: "ghost",
    dark: true,
    arrow: true,
    onClick: () => onNav('onderhoud')
  }, t('Plan onderhoud')))))), /*#__PURE__*/React.createElement("section", {
    style: {
      background: 'var(--surface-paper)',
      padding: '64px 44px 20px'
    }
  }, /*#__PURE__*/React.createElement("div", {
    style: {
      maxWidth: 1320,
      margin: '0 auto'
    }
  }, /*#__PURE__*/React.createElement(Reveal, null, /*#__PURE__*/React.createElement("p", {
    style: {
      fontFamily: 'var(--font-sans)',
      fontSize: 17,
      lineHeight: 1.75,
      color: 'var(--text-body)',
      margin: 0,
      maxWidth: '72ch'
    }
  }, t('Poortland beschikt over vakkundige techniekers die uw poorten voorzien van automatische opening en sluiting op afstand, voor draaipoorten, schuifpoorten en garagepoorten. Zij installeren ook hoogwaardige installaties voor parlofonie en videofonie. Poortland werkt uitsluitend met kwalitatieve materialen die een lange levensduur garanderen, omdat een geautomatiseerde poort uw comfort hoort te verhogen. Ook het automatiseren van garagepoorten behoort tot het werkterrein van onze techniekers. Wij automatiseren bovendien bestaande poorten, ongeacht wie ze ooit plaatste. Hieronder een overzicht van onze samenwerking met verschillende fabrikanten.'))))), /*#__PURE__*/React.createElement("section", {
    style: {
      background: 'var(--surface-paper)',
      padding: '40px 44px'
    }
  }, /*#__PURE__*/React.createElement("div", {
    className: "pl-split",
    style: {
      maxWidth: 1320,
      margin: '0 auto',
      display: 'grid',
      gridTemplateColumns: '1fr 1fr',
      gap: 56,
      alignItems: 'center'
    }
  }, /*#__PURE__*/React.createElement(Reveal, null, /*#__PURE__*/React.createElement(Foto, {
    src: "media/automatisering-1.jpg",
    alt: "Geautomatiseerde schuifpoort van Poortland"
  })), /*#__PURE__*/React.createElement(Reveal, {
    delay: 80
  }, /*#__PURE__*/React.createElement("div", null, groepenA.map(([t, m]) => /*#__PURE__*/React.createElement(Groep, {
    key: t,
    titel: t,
    merken: m
  })))))), /*#__PURE__*/React.createElement("section", {
    style: {
      background: 'var(--surface-paper)',
      padding: '20px 44px 84px'
    }
  }, /*#__PURE__*/React.createElement("div", {
    className: "pl-split",
    style: {
      maxWidth: 1320,
      margin: '0 auto',
      display: 'grid',
      gridTemplateColumns: '1fr 1fr',
      gap: 56,
      alignItems: 'center'
    }
  }, /*#__PURE__*/React.createElement(Reveal, null, /*#__PURE__*/React.createElement("div", null, groepenB.map(([t, m]) => /*#__PURE__*/React.createElement(Groep, {
    key: t,
    titel: t,
    merken: m
  })))), /*#__PURE__*/React.createElement(Reveal, {
    delay: 80
  }, /*#__PURE__*/React.createElement(Foto, {
    src: "media/automatisering-2.jpg",
    alt: "Automatische sierpoort in smeedijzer van Poortland"
  })))), /*#__PURE__*/React.createElement(CTASectie, {
    onNav: onNav,
    dark: true
  }));
}
function OnderhoudNL({
  onNav
}) {
  const offerte = () => window.dispatchEvent(new CustomEvent('pl-offerte-open', {
    detail: {
      service: 'onderhoud'
    }
  }));
  React.useEffect(() => {
    document.title = 'Onderhoud van poorten | Poortland Mechelen';
    if (window.scrollTo) window.scrollTo(0, 0);
  }, []);
  const nazicht = [['Motor en aandrijving', 'Wij controleren de werking, de kracht en de eindposities van draai-, schuif- en garagepoortmotoren.'], ['Veiligheidsdetectie', 'Test van de fotocellen en de obstakelbeveiliging, zodat de poort veilig stopt wanneer nodig.'], ['Bediening en zenders', 'Controle van de afstandsbediening, parlofonie en videofonie, met vervanging van zwakke batterijen.'], ['Afstelling', 'Bijregelen van snelheid, kracht en sluitpunt voor een betrouwbare werking, ook in koud weer.']];
  const zorg = [['Herstellingen en nazorg', 'Werkt uw poort niet meer zoals het hoort? Onze eigen dienst na verkoop herstelt poorten en aandrijvingen en vervangt versleten onderdelen door kwaliteitsmateriaal.'], ['Onderhoudscontract', 'Met een onderhoudscontract plannen wij het jaarlijkse nazicht automatisch in, bij voorkeur voor de winter. Zo blijft uw poort betrouwbaar en behoudt u de garantie.'], ['Wanneer onderhoud aanvragen?', 'Wij raden een nazicht aan zodra u meer weerstand, geluid of haperingen merkt, en sowieso een keer per jaar. Vraag gerust vrijblijvend advies.']];
  const Punt = ({
    titel,
    tekst
  }) => /*#__PURE__*/React.createElement("div", {
    style: {
      borderTop: '2px solid var(--accent)',
      paddingTop: 14,
      marginBottom: 22
    }
  }, /*#__PURE__*/React.createElement("div", {
    style: {
      fontFamily: 'var(--font-sans)',
      fontSize: 16,
      fontWeight: 600,
      color: 'var(--text-heading)'
    }
  }, t(titel)), /*#__PURE__*/React.createElement("div", {
    style: {
      fontFamily: 'var(--font-sans)',
      fontSize: 14.5,
      lineHeight: 1.6,
      color: 'var(--text-muted)',
      marginTop: 5
    }
  }, t(tekst)));
  const Foto = ({
    src,
    alt
  }) => /*#__PURE__*/React.createElement("div", {
    style: {
      position: 'relative',
      borderRadius: 'var(--radius-md)',
      overflow: 'hidden',
      border: '1px solid var(--line-on-light-soft)',
      boxShadow: 'var(--shadow-lg)',
      aspectRatio: '4 / 3',
      background: 'var(--surface-paper-2)',
      display: 'flex',
      alignItems: 'center',
      justifyContent: 'center'
    }
  }, /*#__PURE__*/React.createElement("span", {
    style: {
      fontFamily: 'var(--font-label)',
      fontSize: 11,
      fontWeight: 600,
      letterSpacing: '0.14em',
      textTransform: 'uppercase',
      color: 'var(--text-muted)',
      padding: '0 16px',
      textAlign: 'center'
    }
  }, t(alt)), /*#__PURE__*/React.createElement("img", {
    src: src,
    alt: alt,
    loading: "lazy",
    onError: e => {
      e.currentTarget.style.display = 'none';
    },
    style: {
      position: 'absolute',
      inset: 0,
      width: '100%',
      height: '100%',
      objectFit: 'cover',
      display: 'block'
    }
  }));
  return /*#__PURE__*/React.createElement("div", null, /*#__PURE__*/React.createElement("section", {
    style: {
      background: 'var(--surface-ground)',
      color: 'var(--text-on-dark)',
      padding: '84px 44px'
    }
  }, /*#__PURE__*/React.createElement("div", {
    style: {
      maxWidth: 1320,
      margin: '0 auto'
    }
  }, /*#__PURE__*/React.createElement(Reveal, null, /*#__PURE__*/React.createElement(SEyebrow, {
    dark: true,
    style: {
      marginBottom: 20
    }
  }, t('Onderhoud')), /*#__PURE__*/React.createElement("h1", {
    style: {
      fontFamily: 'var(--font-display)',
      fontWeight: 500,
      fontSize: 58,
      lineHeight: 1.04,
      letterSpacing: '-0.01em',
      color: 'var(--stone-100)',
      margin: 0
    }
  }, t('Onderhoud van poorten')), /*#__PURE__*/React.createElement("p", {
    style: {
      fontFamily: 'var(--font-sans)',
      fontSize: 18,
      lineHeight: 1.6,
      color: 'var(--stone-300)',
      maxWidth: '48ch',
      margin: '24px 0 32px'
    }
  }, t('Een poort die dagelijks opengaat verdient af en toe een nazicht. Met regelmatig onderhoud blijft ze veilig, soepel en betrouwbaar, jaar na jaar.')), /*#__PURE__*/React.createElement("div", {
    style: {
      display: 'flex',
      gap: 16,
      flexWrap: 'wrap'
    }
  }, /*#__PURE__*/React.createElement(SButton, {
    variant: "primary",
    arrow: true,
    as: "button",
    onClick: offerte
  }, t('Vraag onderhoud aan')), /*#__PURE__*/React.createElement(SButton, {
    variant: "ghost",
    dark: true,
    arrow: true,
    onClick: () => onNav('automatisering')
  }, t('Automatiseer uw poort')))))), /*#__PURE__*/React.createElement("section", {
    style: {
      background: 'var(--surface-paper)',
      padding: '64px 44px 20px'
    }
  }, /*#__PURE__*/React.createElement("div", {
    style: {
      maxWidth: 1320,
      margin: '0 auto'
    }
  }, /*#__PURE__*/React.createElement(Reveal, null, /*#__PURE__*/React.createElement("p", {
    style: {
      fontFamily: 'var(--font-sans)',
      fontSize: 17,
      lineHeight: 1.75,
      color: 'var(--text-body)',
      margin: 0,
      maxWidth: '72ch'
    }
  }, t('Poortland heeft een eigen dienst na verkoop met vakkundige techniekers. Wij onderhouden en herstellen zowel automatische als handbediende poorten, ook wanneer ze niet door ons geplaatst zijn. Bij een nazicht controleren wij de volledige installatie, van de motor tot de veiligheidsdetectie, en stellen wij bij waar nodig. Zo verlengt u de levensduur van uw poort en voorkomt u onverwachte storingen.'))))), /*#__PURE__*/React.createElement("section", {
    style: {
      background: 'var(--surface-paper)',
      padding: '20px 44px 20px'
    }
  }, /*#__PURE__*/React.createElement(Reveal, null, /*#__PURE__*/React.createElement("div", {
    className: "pl-grid3",
    style: {
      maxWidth: 1320,
      margin: '0 auto',
      display: 'grid',
      gridTemplateColumns: 'repeat(3, 1fr)',
      gap: 1,
      background: 'var(--line-on-light-soft)',
      border: '1px solid var(--line-on-light-soft)',
      borderRadius: 'var(--radius-md)',
      overflow: 'hidden'
    }
  }, [['20+', 'Controlepunten', 'Van motor tot veiligheidsdetectie.'], ['±1 uur', 'Volledig onderhoud', 'Controle, smering en afstelling in één afspraak.'], ['1× per jaar', 'Aanbevolen nazicht', 'Voor een veilige en betrouwbare werking van uw automatische poort.']].map(([cijfer, label, tekst]) => /*#__PURE__*/React.createElement("div", {
    key: label,
    style: {
      background: 'var(--surface-card)',
      padding: '30px 28px',
      textAlign: 'center'
    }
  }, /*#__PURE__*/React.createElement("div", {
    style: {
      fontFamily: 'var(--font-display)',
      fontSize: 40,
      lineHeight: 1,
      color: 'var(--accent)'
    }
  }, t(cijfer)), /*#__PURE__*/React.createElement("div", {
    style: {
      fontFamily: 'var(--font-sans)',
      fontSize: 15.5,
      fontWeight: 600,
      color: 'var(--text-heading)',
      marginTop: 12
    }
  }, t(label)), /*#__PURE__*/React.createElement("div", {
    style: {
      fontFamily: 'var(--font-sans)',
      fontSize: 14,
      lineHeight: 1.55,
      color: 'var(--text-muted)',
      marginTop: 6
    }
  }, t(tekst))))))), /*#__PURE__*/React.createElement("section", {
    style: {
      background: 'var(--surface-paper)',
      padding: '40px 44px'
    }
  }, /*#__PURE__*/React.createElement("div", {
    className: "pl-split",
    style: {
      maxWidth: 1320,
      margin: '0 auto',
      display: 'grid',
      gridTemplateColumns: '1fr 1fr',
      gap: 56,
      alignItems: 'center'
    }
  }, /*#__PURE__*/React.createElement(Reveal, null, /*#__PURE__*/React.createElement(Foto, {
    src: "media/automatisering-1.jpg",
    alt: "Technieker van Poortland bij een geautomatiseerde poort"
  })), /*#__PURE__*/React.createElement(Reveal, {
    delay: 80
  }, /*#__PURE__*/React.createElement("div", null, /*#__PURE__*/React.createElement(SEyebrow, {
    style: {
      marginBottom: 16
    }
  }, t('Wat een nazicht omvat')), nazicht.map(([nt, tk]) => /*#__PURE__*/React.createElement(Punt, {
    key: nt,
    titel: nt,
    tekst: tk
  })))))), /*#__PURE__*/React.createElement("section", {
    style: {
      background: 'var(--surface-paper)',
      padding: '10px 44px 20px'
    }
  }, /*#__PURE__*/React.createElement("div", {
    style: {
      display: 'flex',
      gap: 14,
      justifyContent: 'center',
      flexWrap: 'wrap',
      maxWidth: 1320,
      margin: '0 auto'
    }
  }, /*#__PURE__*/React.createElement(SButton, {
    variant: "primary",
    arrow: true,
    as: "button",
    onClick: offerte
  }, t('Vraag onderhoud aan')), /*#__PURE__*/React.createElement(SButton, {
    variant: "secondary",
    arrow: true,
    onClick: () => onNav('contact')
  }, t('Neem contact op met onze experts')))), /*#__PURE__*/React.createElement("section", {
    style: {
      background: 'var(--surface-paper)',
      padding: '20px 44px 84px'
    }
  }, /*#__PURE__*/React.createElement("div", {
    className: "pl-split",
    style: {
      maxWidth: 1320,
      margin: '0 auto',
      display: 'grid',
      gridTemplateColumns: '1fr 1fr',
      gap: 56,
      alignItems: 'center'
    }
  }, /*#__PURE__*/React.createElement(Reveal, null, /*#__PURE__*/React.createElement("div", null, /*#__PURE__*/React.createElement(SEyebrow, {
    style: {
      marginBottom: 16
    }
  }, t('Herstellingen en nazorg')), zorg.map(([zt, tk]) => /*#__PURE__*/React.createElement(Punt, {
    key: zt,
    titel: zt,
    tekst: tk
  })))), /*#__PURE__*/React.createElement(Reveal, {
    delay: 80
  }, /*#__PURE__*/React.createElement(Foto, {
    src: "media/realisatie-metaal-1.jpeg",
    alt: "Verzorgd afgewerkte metalen poort van Poortland"
  })))), /*#__PURE__*/React.createElement(CTASectie, {
    onNav: onNav,
    dark: true
  }));
}

/* =========================================================================
   Advieswizard draaipoort of schuifpoort. Puur informatief: geen leadverplichting,
   geen persoonsgegevens, geen opslag buiten de actieve sessie. De vragen staan in
   ADVIES_STAPPEN, de regels in beoordeelPoort (pure functie), de presentatie in
   PoortAdviesModal. Opent via het event pl-advies-open.
   ========================================================================= */
var ADVIES_WEETNIET = {
  w: 'weet_niet',
  l: 'Ik weet het niet'
};
var ADVIES_STAPPEN = [{
  id: 'systeem',
  titel: 'Uw poorttype',
  waarom: 'U kiest zelf het systeem. De volgende vragen gaan na of uw situatie daar goed bij past en waar wij bij plaatsing op moeten letten.',
  velden: [{
    sleutel: 'systeem',
    label: 'Wenst u een enkele draaipoort, dubbele draaipoort of schuifpoort?',
    type: 'enkel',
    opties: [{
      w: 'enkel',
      l: 'Enkele draaipoort'
    }, {
      w: 'dubbel',
      l: 'Dubbele draaipoort'
    }, {
      w: 'schuif',
      l: 'Schuifpoort'
    }, ADVIES_WEETNIET]
  }]
}, {
  id: 'helling',
  titel: 'Helling en terrein',
  waarom: 'Een oprit die stijgt naar de openingskant kan draaivleugels de grond doen raken. Een schuifpoort vraagt dan weer een stabiele en waterpas schuifzone naast de oprit.',
  velden: [{
    beeld: 'lr',
    sleutel: 'hellingLR',
    label: 'Als u voor de poort staat, loopt de oprit dan op of af van links naar rechts?',
    type: 'enkel',
    opties: [{
      w: 'vlak',
      l: 'Vlak'
    }, {
      w: 'licht',
      l: 'Licht hellend'
    }, {
      w: 'sterk',
      l: 'Sterk hellend'
    }]
  }, {
    beeld: 'poort',
    sleutel: 'hellingOpening',
    label: 'Als u voor de poort staat, loopt de oprit dan op of af naar de poort toe?',
    type: 'enkel',
    indien: function (a) {
      return a.systeem !== 'schuif';
    },
    opties: [{
      w: 'vlak',
      l: 'Vlak'
    }, {
      w: 'stijgt',
      l: 'Stijgt naar de poort toe'
    }, {
      w: 'daalt',
      l: 'Daalt naar de poort toe'
    }, {
      w: 'sterk',
      l: 'Sterk of onregelmatig'
    }]
  }, {
    sleutel: 'hellingNaast',
    label: 'Helt het terrein naast de oprit, waar de poort naartoe schuift?',
    type: 'enkel',
    indien: function (a) {
      return a.systeem === 'schuif' || adviesWeet(a.systeem);
    },
    opties: [{
      w: 'vlak',
      l: 'Vlak'
    }, {
      w: 'licht',
      l: 'Licht hellend'
    }, {
      w: 'sterk',
      l: 'Sterk hellend'
    }, ADVIES_WEETNIET]
  }]
}, {
  id: 'obstakels',
  titel: 'Obstakels en omgeving',
  waarom: 'Vaste elementen kunnen de draaicirkel of de schuifzone blokkeren.',
  velden: [{
    sleutel: 'obstakels',
    label: 'Welke elementen staan er in de buurt van de doorgang?',
    type: 'multi',
    opties: [{
      w: 'muur',
      l: 'Muur'
    }, {
      w: 'haag',
      l: 'Haag of begroeiing'
    }, {
      w: 'boom',
      l: 'Boom'
    }, {
      w: 'brievenbus',
      l: 'Brievenbus'
    }, {
      w: 'paal',
      l: 'Verlichtingspaal'
    }, {
      w: 'kast',
      l: 'Technische kast'
    }, {
      w: 'leidingen',
      l: 'Nutsleidingen'
    }, {
      w: 'geen',
      l: 'Geen gekende obstakels'
    }]
  }]
}, {
  id: 'ondergrond',
  titel: 'Ondergrond en weer',
  waarom: 'Een railpoort vraagt een propere, stabiele en goed afgewaterde loopzone. Een vrijdragende schuifpoort heeft geen rail in de doorgang maar wel andere funderingsvereisten.',
  velden: [{
    sleutel: 'ondergrond',
    label: 'Wat is er van toepassing op de ondergrond?',
    type: 'multi',
    opties: [{
      w: 'klinker',
      l: 'Klinker'
    }, {
      w: 'kasseien',
      l: 'Kasseien'
    }, {
      w: 'asfalt',
      l: 'Asfalt'
    }, {
      w: 'beton',
      l: 'Beton'
    }, {
      w: 'kiezel_dolomiet',
      l: 'Kiezel of dolomiet'
    }, {
      w: 'volle_grond',
      l: 'Volle grond'
    }]
  }]
}, {
  id: 'automatisatie',
  titel: 'Comfort en automatisatie',
  waarom: 'Dit verfijnt het advies, maar sluit geen enkel type uit.',
  velden: [{
    sleutel: 'automatisatie',
    label: 'Wenst u manuele of automatische bediening?',
    type: 'enkel',
    opties: [{
      w: 'handmatig',
      l: 'Manueel'
    }, {
      w: 'automatisch',
      l: 'Automatisch'
    }, ADVIES_WEETNIET]
  }]
}, {
  id: 'prioriteiten',
  titel: 'Uw prioriteiten',
  waarom: 'Kies er maximaal drie. Dit bepaalt de volgorde van de argumenten in uw advies.',
  velden: [{
    sleutel: 'prioriteiten',
    label: 'Wat vindt u het belangrijkst? (maximaal drie)',
    type: 'multi',
    max: 3,
    opties: [{
      w: 'ruimte',
      l: 'Ruimte besparen'
    }, {
      w: 'veiligheid',
      l: 'Veiligheid'
    }, {
      w: 'gemak',
      l: 'Gebruiksgemak'
    }, {
      w: 'onderhoud',
      l: 'Lage onderhoudsbehoefte'
    }, {
      w: 'snel',
      l: 'Snelle opening'
    }, {
      w: 'stil',
      l: 'Stille werking'
    }, {
      w: 'investering',
      l: 'Lagere investering'
    }, {
      w: 'privacy',
      l: 'Privacy'
    }]
  }]
}];
function adviesWeet(v) {
  return !v || v === 'weet_niet';
}

// Pure functie: beoordeelt beide poorttypes op basis van de antwoorden.
// Sinds de ombouw (feedback Jef 19/08) kiest de bezoeker zelf het systeem;
// de vragen toetsen die keuze en leveren redenen en aandachtspunten op.
function beoordeelPoort(a) {
  var swing = {
    score: 0,
    redenen: [],
    let: []
  };
  var slide = {
    score: 0,
    redenen: [],
    let: []
  };
  var onbekend = [];
  a = a || {};
  var systeem = a.systeem;
  if (adviesWeet(systeem)) onbekend.push('het gewenste poorttype');
  switch (a.hellingLR) {
    case 'vlak':
      swing.score += 1;
      slide.score += 1;
      break;
    case 'licht':
      swing.let.push('De oprit helt licht van links naar rechts; wij meten dit op tijdens het plaatsbezoek na uw prijsraming.');
      slide.let.push('Een lichte zijdelingse helling vraagt aandacht voor een waterpas loopzone.');
      break;
    case 'sterk':
      swing.score -= 2;
      slide.score -= 1;
      swing.let.push('Een sterke zijdelingse helling maakt de opstelling van draaivleugels lastiger.');
      slide.let.push('Bij een sterke zijdelingse helling vraagt de rail of fundering extra nivelleringswerk.');
      break;
    default:
      onbekend.push('de zijdelingse helling van de oprit');
  }
  if (systeem !== 'schuif') switch (a.hellingOpening) {
    case 'vlak':
      swing.score += 2;
      swing.redenen.push('De oprit is vlak aan de openingskant; de draaivleugels kunnen vrij bewegen.');
      break;
    case 'stijgt':
      swing.score -= 3;
      slide.score += 2;
      swing.let.push('De oprit stijgt naar de openingskant toe; draaivleugels kunnen dan de grond raken. Dit vraagt oplopende scharnieren of een aangepaste opstelling.');
      break;
    case 'daalt':
      swing.score += 1;
      swing.redenen.push('De oprit daalt naar de openingskant; de vleugels draaien vrij van de grond weg.');
      break;
    case 'sterk':
      swing.score -= 4;
      slide.score += 2;
      swing.let.push('Een sterke of onregelmatige helling naar de openingskant maakt een draaipoort technisch lastig.');
      break;
    default:
      onbekend.push('de helling naar de openingskant');
  }
  if (systeem === 'schuif' || adviesWeet(systeem)) switch (a.hellingNaast) {
    case 'vlak':
      slide.score += 2;
      slide.redenen.push('Het terrein naast de oprit is vlak; de schuifzone kan zonder extra werk aangelegd worden.');
      break;
    case 'licht':
      slide.let.push('Het terrein naast de oprit helt licht; de schuifzone vraagt aandacht bij de fundering.');
      break;
    case 'sterk':
      slide.score -= 3;
      slide.let.push('Het terrein naast de oprit helt sterk; de schuifzone vraagt dan extra funderings en nivelleringswerk.');
      break;
    default:
      onbekend.push('de helling naast de oprit');
  }
  var obs = a.obstakels || [];
  if (obs.indexOf('boom') >= 0 || obs.indexOf('muur') >= 0 || obs.indexOf('kast') >= 0) swing.let.push('Vaste obstakels kunnen de draaicirkel blokkeren.');
  if (obs.indexOf('leidingen') >= 0) slide.let.push('Nutsleidingen naast de doorgang kunnen de fundering van een schuifpoort bemoeilijken.');
  var ond = a.ondergrond || [];
  if (['kiezel_dolomiet', 'volle_grond'].some(function (k) {
    return ond.indexOf(k) >= 0;
  })) slide.let.push('Een railpoort vraagt een schone, goed afgewaterde loopzone; grind, bladeren, modder of ijs kunnen ze hinderen. Een vrijdragende schuifpoort heeft geen rail in de doorgang.');
  var pr = a.prioriteiten || [];
  if (pr.indexOf('ruimte') >= 0) slide.score += 1;
  if (pr.indexOf('investering') >= 0) swing.score += 1;
  if (pr.indexOf('onderhoud') >= 0) swing.score += 1;
  var conf = 'hoog';
  if (onbekend.length >= 4) conf = 'beperkt';else if (onbekend.length >= 2) conf = 'gemiddeld';
  return {
    swing: swing,
    slide: slide,
    systeem: systeem,
    confidence: conf,
    onbekend: onbekend
  };
}

// Zet de beoordeling om in een leesbaar advies.
function adviesResultaat(a) {
  var b = beoordeelPoort(a);
  var s = b.swing,
    l = b.slide;
  var kop,
    type,
    zekerheid = b.confidence,
    alternatief = null;
  var namen = {
    enkel: 'enkele draaipoort',
    dubbel: 'dubbele draaipoort',
    schuif: 'schuifpoort'
  };
  if (b.systeem === 'enkel' || b.systeem === 'dubbel') {
    type = 'draai';
    if (s.score <= -3) {
      kop = 'Uw ' + namen[b.systeem] + ' kan, met belangrijke aandachtspunten';
      alternatief = 'Op basis van uw antwoorden kan een schuifpoort in uw situatie interessanter zijn. Wij bekijken dit graag met u ter plaatse.';
    } else if (s.let.length > 0) kop = 'Uw ' + namen[b.systeem] + ' past, met enkele aandachtspunten';else kop = 'Uw ' + namen[b.systeem] + ' past goed bij uw situatie';
  } else if (b.systeem === 'schuif') {
    type = 'schuif';
    if (l.score <= -3) {
      kop = 'Uw schuifpoort kan, met belangrijke aandachtspunten';
      alternatief = 'Op basis van uw antwoorden kan een draaipoort in uw situatie interessanter zijn. Wij bekijken dit graag met u ter plaatse.';
    } else if (l.let.length > 0) kop = 'Uw schuifpoort past, met enkele aandachtspunten';else kop = 'Uw schuifpoort past goed bij uw situatie';
  } else {
    var diff = l.score - s.score;
    if (b.onbekend.length >= 4) {
      kop = 'Voorlopig advies: meerdere oplossingen mogelijk';
      type = 'beide';
      zekerheid = 'beperkt';
    } else if (Math.abs(diff) <= 1) {
      kop = 'Beide oplossingen zijn technisch geschikt';
      type = 'beide';
    } else if (diff > 0) {
      type = 'schuif';
      kop = diff >= 4 ? 'Schuifpoort sterk aanbevolen' : diff >= 2 ? 'Schuifpoort aanbevolen' : 'Schuifpoort mogelijk, met aandachtspunten';
      alternatief = 'Een draaipoort blijft mogelijk, maar vraagt in uw situatie extra aandacht.';
    } else {
      type = 'draai';
      kop = -diff >= 4 ? 'Draaipoort sterk aanbevolen' : -diff >= 2 ? 'Draaipoort aanbevolen' : 'Draaipoort mogelijk, met aandachtspunten';
      alternatief = 'Een schuifpoort blijft mogelijk, maar vraagt in uw situatie extra aandacht voor de zijruimte.';
    }
  }
  var lrStatus = a.hellingLR === 'vlak' ? 'Gunstig' : a.hellingLR === 'sterk' ? 'Aandachtspunt' : a.hellingLR === 'licht' ? 'Mogelijk' : 'Onbekend';
  var vergelijking = [{
    label: 'Helling aan de openingskant',
    draai: a.hellingOpening === 'vlak' || a.hellingOpening === 'daalt' ? 'Gunstig' : a.hellingOpening === 'stijgt' || a.hellingOpening === 'sterk' ? 'Aandachtspunt' : 'Onbekend',
    schuif: 'Gunstig'
  }, {
    label: 'Helling naast de oprit',
    draai: 'Gunstig',
    schuif: a.hellingNaast === 'vlak' ? 'Gunstig' : a.hellingNaast === 'sterk' ? 'Aandachtspunt' : a.hellingNaast === 'licht' ? 'Mogelijk' : 'Onbekend'
  }, {
    label: 'Zijdelingse helling van de oprit',
    draai: lrStatus,
    schuif: lrStatus
  }, {
    label: 'Onderhoud van de loopzone',
    draai: 'Gunstig',
    schuif: (a.ondergrond || []).some(function (k) {
      return k === 'kiezel_dolomiet' || k === 'volle_grond';
    }) ? 'Aandachtspunt' : 'Mogelijk'
  }];
  return {
    kop: kop,
    type: type,
    zekerheid: zekerheid,
    alternatief: alternatief,
    redenen: (type === 'schuif' ? l.redenen : type === 'draai' ? s.redenen : l.redenen.concat(s.redenen)).slice(0, 6),
    aandachtspunten: (type === 'schuif' ? l.let : type === 'draai' ? s.let : l.let.concat(s.let)).slice(0, 6),
    vergelijking: vergelijking,
    onbekend: b.onbekend
  };
}
function hellingTweeluikTxt(s, x, y, t2, kleur, gr, vet) {
  s.push('<text x="' + x + '" y="' + y + '" fill="' + (kleur || '#8A8070') + '" font-size="' + (gr || 13) + '" text-anchor="middle"' + (vet ? ' font-weight="700"' : '') + ' font-family="var(--font-sans)">' + t2 + '</text>');
}
function hellingTweeluikOf(s) {
  // Scheiding tussen de twee voorbeelden: 'of' in plaats van een streep, zodat
  // duidelijk is dat dit voorbeelden zijn en geen keuze (feedback 2026-08-28).
  s.push('<line x1="480" y1="34" x2="480" y2="88" stroke="#EAE3D3" stroke-width="1.5"/>');
  s.push('<line x1="480" y1="132" x2="480" y2="160" stroke="#EAE3D3" stroke-width="1.5"/>');
  s.push('<text x="480" y="115" fill="#9C8E72" font-size="15" text-anchor="middle" font-style="italic" font-family="var(--font-display, serif)">' + t('of') + '</text>');
}
function hellingTweeluikLR() {
  var s = [];
  var helft = function (cx, hoek) {
    s.push('<g transform="rotate(' + hoek + ' ' + cx + ' 112)">');
    s.push('<line x1="' + (cx - 165) + '" y1="112" x2="' + (cx + 165) + '" y2="112" stroke="#B0A692" stroke-width="5" stroke-linecap="round"/>');
    for (var px = cx - 38; px <= cx + 42; px += 11) s.push('<line x1="' + px + '" y1="66" x2="' + px + '" y2="108" stroke="#8A6A3C" stroke-width="6" stroke-linecap="round"/>');
    s.push('<rect x="' + (cx - 60) + '" y="52" width="13" height="60" rx="3" fill="#9C9184" stroke="#55504A" stroke-width="2"/>');
    s.push('<rect x="' + (cx + 47) + '" y="52" width="13" height="60" rx="3" fill="#9C9184" stroke="#55504A" stroke-width="2"/>');
    s.push('</g>');
  };
  helft(480, -5);
  return '<svg viewBox="0 0 960 192" style="display:block;width:100%" aria-label="Voorbeelden van een oprit die naar links of naar rechts afhelt">' + s.join('') + '</svg>';
}
function hellingTweeluikPoort() {
  var s = [];
  var helft = function (cx, eindY) {
    s.push('<line x1="' + (cx - 150) + '" y1="118" x2="' + (cx - 60) + '" y2="118" stroke="#C9BFA9" stroke-width="5" stroke-linecap="round"/>');
    s.push('<line x1="' + (cx - 60) + '" y1="118" x2="' + (cx + 130) + '" y2="' + eindY + '" stroke="#B0A692" stroke-width="5" stroke-linecap="round"/>');
    s.push('<rect x="' + (cx + 126) + '" y="' + (eindY - 58) + '" width="11" height="58" rx="3" fill="#8A6A3C"/>');
    s.push('<circle cx="' + (cx - 110) + '" cy="88" r="8" fill="none" stroke="#9C8E72" stroke-width="2.5"/>');
    s.push('<path d="M' + (cx - 110) + ' 96 L' + (cx - 110) + ' 113 M' + (cx - 110) + ' 101 L' + (cx - 119) + ' 108 M' + (cx - 110) + ' 101 L' + (cx - 101) + ' 108" stroke="#9C8E72" stroke-width="2.5" stroke-linecap="round" fill="none"/>');
    hellingTweeluikTxt(s, cx - 110, 136, t('u'), '#9C8E72', 12, true);
  };
  helft(250, 88);
  helft(730, 148);
  hellingTweeluikOf(s);
  hellingTweeluikTxt(s, 250, 178, t('stijgt naar de poort toe'));
  hellingTweeluikTxt(s, 730, 178, t('daalt naar de poort toe'));
  return '<svg viewBox="0 0 960 192" style="display:block;width:100%" aria-label="Voorbeelden van een oprit die stijgt of daalt naar de poort toe">' + s.join('') + '</svg>';
}
function AdviesIllustratie({
  soort
}) {
  var stroke = 'var(--accent)',
    licht = 'var(--line-on-light)';
  var basis = {
    width: '100%',
    height: 120,
    display: 'block'
  };
  if (soort === 'draaicirkel') return /*#__PURE__*/React.createElement("svg", {
    viewBox: "0 0 200 90",
    style: basis,
    role: "img",
    "aria-label": "Schets van de draaicirkel van een draaipoort achter de doorgang"
  }, /*#__PURE__*/React.createElement("line", {
    x1: "20",
    y1: "15",
    x2: "20",
    y2: "75",
    stroke: licht,
    strokeWidth: "3"
  }), /*#__PURE__*/React.createElement("line", {
    x1: "180",
    y1: "15",
    x2: "180",
    y2: "75",
    stroke: licht,
    strokeWidth: "3"
  }), /*#__PURE__*/React.createElement("path", {
    d: "M20 45 A60 60 0 0 1 80 20",
    fill: "none",
    stroke: stroke,
    strokeWidth: "2",
    strokeDasharray: "4 4"
  }), /*#__PURE__*/React.createElement("path", {
    d: "M180 45 A60 60 0 0 0 120 20",
    fill: "none",
    stroke: stroke,
    strokeWidth: "2",
    strokeDasharray: "4 4"
  }), /*#__PURE__*/React.createElement("line", {
    x1: "20",
    y1: "45",
    x2: "80",
    y2: "20",
    stroke: stroke,
    strokeWidth: "3"
  }), /*#__PURE__*/React.createElement("line", {
    x1: "180",
    y1: "45",
    x2: "120",
    y2: "20",
    stroke: stroke,
    strokeWidth: "3"
  }));
  if (soort === 'schuif') return /*#__PURE__*/React.createElement("svg", {
    viewBox: "0 0 200 90",
    style: basis,
    role: "img",
    "aria-label": "Schets van een schuifpoort die naast de doorgang wegschuift"
  }, /*#__PURE__*/React.createElement("line", {
    x1: "70",
    y1: "15",
    x2: "70",
    y2: "75",
    stroke: licht,
    strokeWidth: "3"
  }), /*#__PURE__*/React.createElement("line", {
    x1: "130",
    y1: "15",
    x2: "130",
    y2: "75",
    stroke: licht,
    strokeWidth: "3"
  }), /*#__PURE__*/React.createElement("rect", {
    x: "72",
    y: "40",
    width: "55",
    height: "22",
    fill: "none",
    stroke: stroke,
    strokeWidth: "3"
  }), /*#__PURE__*/React.createElement("path", {
    d: "M127 51 h45",
    stroke: stroke,
    strokeWidth: "2",
    strokeDasharray: "4 4"
  }), /*#__PURE__*/React.createElement("path", {
    d: "M168 46 l6 5 -6 5",
    fill: "none",
    stroke: stroke,
    strokeWidth: "2"
  }));
  if (soort === 'helling') return /*#__PURE__*/React.createElement("svg", {
    viewBox: "0 0 200 90",
    style: basis,
    role: "img",
    "aria-label": "Zijaanzicht van een hellende oprit"
  }, /*#__PURE__*/React.createElement("line", {
    x1: "15",
    y1: "70",
    x2: "120",
    y2: "35",
    stroke: licht,
    strokeWidth: "3"
  }), /*#__PURE__*/React.createElement("line", {
    x1: "120",
    y1: "35",
    x2: "185",
    y2: "35",
    stroke: licht,
    strokeWidth: "3"
  }), /*#__PURE__*/React.createElement("line", {
    x1: "120",
    y1: "15",
    x2: "120",
    y2: "35",
    stroke: stroke,
    strokeWidth: "3"
  }));
  if (soort === 'wind') return /*#__PURE__*/React.createElement("svg", {
    viewBox: "0 0 200 90",
    style: basis,
    role: "img",
    "aria-label": "Wind tegen een gesloten poortvlak"
  }, /*#__PURE__*/React.createElement("rect", {
    x: "120",
    y: "20",
    width: "45",
    height: "50",
    fill: "none",
    stroke: stroke,
    strokeWidth: "3"
  }), /*#__PURE__*/React.createElement("path", {
    d: "M30 35 h60 M30 50 h70 M30 65 h55",
    stroke: licht,
    strokeWidth: "2"
  }), /*#__PURE__*/React.createElement("path", {
    d: "M84 30 l8 5 -8 5",
    fill: "none",
    stroke: stroke,
    strokeWidth: "2"
  }));
  return null;
}
function PoortAdviesModal() {
  var [open, setOpen] = React.useState(false);
  var [stap, setStap] = React.useState(0);
  var [antwoorden, setAntwoorden] = React.useState({});
  var [toonWaarom, setToonWaarom] = React.useState(false);
  var [klaar, setKlaar] = React.useState(false);
  React.useEffect(function () {
    var on = function () {
      setOpen(true);
      setStap(0);
      setKlaar(false);
    };
    window.addEventListener('pl-advies-open', on);
    return function () {
      window.removeEventListener('pl-advies-open', on);
    };
  }, []);
  React.useEffect(function () {
    if (!open) return;
    var esc = function (e) {
      if (e.key === 'Escape') setOpen(false);
    };
    document.addEventListener('keydown', esc);
    window.plVergrendelScroll(true);
    return function () {
      document.removeEventListener('keydown', esc);
      window.plVergrendelScroll(false);
    };
  }, [open]);
  if (!open) return null;
  var totaal = ADVIES_STAPPEN.length;
  var huidige = ADVIES_STAPPEN[stap];
  var zichtbareVelden = huidige.velden.filter(function (v) {
    return !v.indien || v.indien(antwoorden);
  });
  function kies(veld, waarde) {
    setAntwoorden(function (vorig) {
      var n = Object.assign({}, vorig);
      if (veld.type === 'multi') {
        var lijst = (n[veld.sleutel] || []).slice();
        var i = lijst.indexOf(waarde);
        if (i >= 0) lijst.splice(i, 1);else {
          if (veld.max && lijst.length >= veld.max) return vorig;
          if (waarde === 'geen') lijst = ['geen'];else lijst = lijst.filter(function (x) {
            return x !== 'geen';
          }).concat(waarde);
        }
        n[veld.sleutel] = lijst;
      } else n[veld.sleutel] = waarde;
      return n;
    });
  }
  function actief(veld, waarde) {
    return veld.type === 'multi' ? (antwoorden[veld.sleutel] || []).indexOf(waarde) >= 0 : antwoorden[veld.sleutel] === waarde;
  }
  var stapKlaar = zichtbareVelden.every(function (v) {
    return v.type === 'multi' ? (antwoorden[v.sleutel] || []).length > 0 : !!antwoorden[v.sleutel];
  });
  var res = klaar ? adviesResultaat(antwoorden) : null;
  var groen = 'var(--accent)';
  var overlay = {
    position: 'fixed',
    inset: 0,
    zIndex: 4000,
    background: 'rgba(20,28,21,0.55)',
    display: 'flex',
    alignItems: 'flex-start',
    justifyContent: 'center',
    overflowY: 'auto',
    padding: '3vh 16px'
  };
  var paneel = {
    background: 'var(--surface-paper)',
    borderRadius: 'var(--radius-lg, 16px)',
    maxWidth: 720,
    width: '100%',
    margin: 'auto',
    boxShadow: 'var(--shadow-lg)',
    overflow: 'hidden'
  };
  var knopStijl = function (act) {
    return {
      fontFamily: 'var(--font-sans)',
      fontSize: 15,
      textAlign: 'left',
      padding: '14px 16px',
      borderRadius: 'var(--radius-md)',
      cursor: 'pointer',
      border: '1.5px solid ' + (act ? groen : 'var(--line-on-light)'),
      background: act ? 'rgba(138,106,60,0.08)' : 'var(--surface-card)',
      color: 'var(--text-heading)',
      transition: 'background-color var(--dur) var(--ease-out), border-color var(--dur) var(--ease-out), color var(--dur) var(--ease-out), box-shadow var(--dur) var(--ease-out), transform var(--dur) var(--ease-out)'
    };
  };
  var status = {
    'Gunstig': groen,
    'Mogelijk': 'var(--text-body)',
    'Aandachtspunt': 'var(--corten-500, #b5651d)',
    'Waarschijnlijk ongeschikt': 'var(--text-muted)',
    'Onbekend': 'var(--text-muted)'
  };
  return /*#__PURE__*/React.createElement("div", {
    className: "pl-advies-overlay",
    style: overlay,
    onClick: function (e) {
      if (e.target === e.currentTarget) setOpen(false);
    },
    role: "dialog",
    "aria-modal": "true",
    "aria-label": "Advieswizard draaipoort of schuifpoort"
  }, /*#__PURE__*/React.createElement("div", {
    className: "pl-advies-panel",
    style: paneel
  }, /*#__PURE__*/React.createElement("div", {
    style: {
      display: 'flex',
      alignItems: 'center',
      justifyContent: 'space-between',
      padding: '18px 24px',
      borderBottom: '1px solid var(--line-on-light-soft)'
    }
  }, /*#__PURE__*/React.createElement("div", {
    style: {
      fontFamily: 'var(--font-label)',
      fontSize: 11,
      fontWeight: 600,
      letterSpacing: '0.14em',
      textTransform: 'uppercase',
      color: 'var(--text-muted)'
    }
  }, t('Poortkeuzetest')), /*#__PURE__*/React.createElement("button", {
    onClick: function () {
      setOpen(false);
    },
    "aria-label": "Sluiten",
    style: {
      background: 'none',
      border: 0,
      fontSize: 24,
      lineHeight: 1,
      cursor: 'pointer',
      color: 'var(--text-muted)'
    }
  }, "×")), !klaar ? /*#__PURE__*/React.createElement("div", {
    style: {
      padding: '22px 24px 26px'
    }
  }, /*#__PURE__*/React.createElement("div", {
    style: {
      height: 4,
      background: 'var(--line-on-light-soft)',
      borderRadius: 999,
      overflow: 'hidden',
      marginBottom: 6
    }
  }, /*#__PURE__*/React.createElement("div", {
    style: {
      height: '100%',
      width: '100%',
      transform: 'scaleX(' + stap / totaal + ')',
      transformOrigin: 'left center',
      background: groen,
      transition: 'transform var(--dur) var(--ease-out)'
    }
  })), /*#__PURE__*/React.createElement("div", {
    style: {
      fontFamily: 'var(--font-sans)',
      fontSize: 12.5,
      color: 'var(--text-muted)',
      marginBottom: 16
    }
  }, t('Stap'), " ", stap + 1, " ", t('van'), " ", totaal), /*#__PURE__*/React.createElement("h2", {
    style: {
      fontFamily: 'var(--font-display)',
      fontWeight: 500,
      fontSize: 26,
      lineHeight: 1.15,
      color: 'var(--text-heading)',
      margin: '0 0 6px'
    }
  }, t(huidige.titel)), stap === 0 ? /*#__PURE__*/React.createElement("p", {
    style: {
      fontFamily: 'var(--font-sans)',
      fontSize: 15,
      lineHeight: 1.65,
      color: 'var(--text-muted)',
      margin: '4px 0 20px'
    }
  }, t('In deze korte test kiest u zelf het gewenste poorttype. Daarna toetsen we of uw oprit en omgeving daar goed bij passen en waar wij bij plaatsing op moeten letten. Volledig vrijblijvend en zonder gegevens achter te laten.')) : huidige.waarom && /*#__PURE__*/React.createElement("div", {
    style: {
      marginBottom: 16
    }
  }, /*#__PURE__*/React.createElement("button", {
    onClick: function () {
      setToonWaarom(function (v) {
        return !v;
      });
    },
    style: {
      background: 'none',
      border: 0,
      padding: 0,
      cursor: 'pointer',
      fontFamily: 'var(--font-sans)',
      fontSize: 13,
      color: groen,
      textDecoration: 'underline'
    }
  }, t('Waarom vragen we dit?')), toonWaarom && /*#__PURE__*/React.createElement("p", {
    style: {
      fontFamily: 'var(--font-sans)',
      fontSize: 14,
      lineHeight: 1.6,
      color: 'var(--text-muted)',
      margin: '8px 0 0'
    }
  }, t(huidige.waarom))), huidige.illustratie && /*#__PURE__*/React.createElement("div", {
    style: {
      margin: '4px 0 18px',
      padding: '10px',
      background: 'var(--surface-card)',
      borderRadius: 'var(--radius-md)',
      border: '1px solid var(--line-on-light-soft)'
    }
  }, /*#__PURE__*/React.createElement(AdviesIllustratie, {
    soort: huidige.illustratie
  })), zichtbareVelden.map(function (veld) {
    return /*#__PURE__*/React.createElement("div", {
      key: veld.sleutel,
      style: {
        marginBottom: 18
      }
    }, /*#__PURE__*/React.createElement("div", {
      style: {
        fontFamily: 'var(--font-sans)',
        fontSize: 15,
        fontWeight: 600,
        color: 'var(--text-heading)',
        marginBottom: 10
      }
    }, t(veld.label), veld.type === 'multi' && /*#__PURE__*/React.createElement("span", {
      style: {
        fontWeight: 400,
        color: 'var(--text-muted)'
      }
    }, " ", t('(meerdere mogelijk)'))), veld.beeld ? /*#__PURE__*/React.createElement("figure", {
      "aria-hidden": "true",
      style: {
        margin: '0 0 12px',
        padding: '10px 10px 6px',
        background: 'rgba(20,28,21,0.025)',
        borderRadius: 'var(--radius-md)',
        border: '1px dashed var(--line-on-light)',
        pointerEvents: 'none'
      }
    }, /*#__PURE__*/React.createElement("div", {
      dangerouslySetInnerHTML: {
        __html: veld.beeld === 'lr' ? hellingTweeluikLR() : hellingTweeluikPoort()
      }
    }), /*#__PURE__*/React.createElement("figcaption", {
      style: {
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        gap: 6,
        marginTop: 2,
        fontFamily: 'var(--font-sans)',
        fontSize: 12,
        color: 'var(--text-muted)'
      }
    }, /*#__PURE__*/React.createElement("span", {
      style: {
        display: 'inline-flex',
        width: 15,
        height: 15,
        borderRadius: '50%',
        border: '1px solid var(--text-muted)',
        fontSize: 9.5,
        fontWeight: 700,
        alignItems: 'center',
        justifyContent: 'center',
        flex: '0 0 auto'
      }
    }, "i"), t('Ter verduidelijking. Kies hieronder wat bij uw situatie past.'))) : null, /*#__PURE__*/React.createElement("div", {
      style: {
        display: 'grid',
        gridTemplateColumns: 'repeat(auto-fit, minmax(150px, 1fr))',
        gap: 8
      }
    }, veld.opties.map(function (o) {
      return /*#__PURE__*/React.createElement("button", {
        key: o.w,
        type: "button",
        "aria-pressed": actief(veld, o.w),
        onClick: function () {
          kies(veld, o.w);
        },
        style: knopStijl(actief(veld, o.w))
      }, t(o.l));
    })));
  }), /*#__PURE__*/React.createElement("div", {
    style: {
      display: 'flex',
      justifyContent: 'space-between',
      gap: 12,
      marginTop: 22
    }
  }, /*#__PURE__*/React.createElement("button", {
    onClick: function () {
      if (stap === 0) setOpen(false);else setStap(stap - 1);
    },
    style: {
      fontFamily: 'var(--font-sans)',
      fontSize: 15,
      padding: '12px 20px',
      borderRadius: 'var(--radius-md)',
      cursor: 'pointer',
      border: '1px solid var(--line-on-light)',
      background: 'transparent',
      color: 'var(--text-body)'
    }
  }, stap === 0 ? t('Annuleren') : t('Vorige')), stap < totaal - 1 ? /*#__PURE__*/React.createElement("button", {
    disabled: !stapKlaar,
    onClick: function () {
      setStap(stap + 1);
      setToonWaarom(false);
    },
    style: {
      fontFamily: 'var(--font-sans)',
      fontSize: 15,
      fontWeight: 600,
      padding: '12px 24px',
      borderRadius: 'var(--radius-md)',
      cursor: stapKlaar ? 'pointer' : 'not-allowed',
      border: 0,
      background: stapKlaar ? groen : 'var(--line-on-light)',
      color: '#fff'
    }
  }, t('Volgende')) : /*#__PURE__*/React.createElement("button", {
    disabled: !stapKlaar,
    onClick: function () {
      setKlaar(true);
    },
    style: {
      fontFamily: 'var(--font-sans)',
      fontSize: 15,
      fontWeight: 600,
      padding: '12px 24px',
      borderRadius: 'var(--radius-md)',
      cursor: stapKlaar ? 'pointer' : 'not-allowed',
      border: 0,
      background: stapKlaar ? groen : 'var(--line-on-light)',
      color: '#fff'
    }
  }, t('Toon mijn advies')))) : /*#__PURE__*/React.createElement("div", {
    style: {
      padding: '24px'
    }
  }, /*#__PURE__*/React.createElement("div", {
    style: {
      fontFamily: 'var(--font-label)',
      fontSize: 11,
      fontWeight: 600,
      letterSpacing: '0.14em',
      textTransform: 'uppercase',
      color: 'var(--text-muted)'
    }
  }, t('Uw advies')), /*#__PURE__*/React.createElement("h2", {
    style: {
      fontFamily: 'var(--font-display)',
      fontWeight: 500,
      fontSize: 30,
      lineHeight: 1.12,
      color: 'var(--text-heading)',
      margin: '6px 0 8px'
    }
  }, t(res.kop)), /*#__PURE__*/React.createElement("div", {
    style: {
      display: 'inline-block',
      fontFamily: 'var(--font-sans)',
      fontSize: 13,
      padding: '6px 12px',
      borderRadius: 999,
      background: 'var(--surface-card)',
      border: '1px solid var(--line-on-light)',
      color: 'var(--text-body)'
    }
  }, t('Zekerheid van dit advies:'), " ", t(res.zekerheid)), res.onbekend.length > 0 && /*#__PURE__*/React.createElement("p", {
    style: {
      fontFamily: 'var(--font-sans)',
      fontSize: 13.5,
      lineHeight: 1.6,
      color: 'var(--text-muted)',
      marginTop: 10
    }
  }, t('De zekerheid is niet hoger omdat nog niet alles gekend is:'), " ", res.onbekend.join(', '), "."), res.redenen.length > 0 && /*#__PURE__*/React.createElement("div", {
    style: {
      marginTop: 22
    }
  }, /*#__PURE__*/React.createElement("h3", {
    style: {
      fontFamily: 'var(--font-sans)',
      fontSize: 16,
      fontWeight: 600,
      color: 'var(--text-heading)',
      margin: '0 0 10px'
    }
  }, t('Waarom dit advies?')), /*#__PURE__*/React.createElement("ul", {
    style: {
      margin: 0,
      paddingLeft: 20
    }
  }, res.redenen.map(function (r, i) {
    return /*#__PURE__*/React.createElement("li", {
      key: i,
      style: {
        fontFamily: 'var(--font-sans)',
        fontSize: 14.5,
        lineHeight: 1.6,
        color: 'var(--text-body)',
        marginBottom: 4
      }
    }, t(r));
  }))), res.aandachtspunten.length > 0 && /*#__PURE__*/React.createElement("div", {
    style: {
      marginTop: 20
    }
  }, /*#__PURE__*/React.createElement("h3", {
    style: {
      fontFamily: 'var(--font-sans)',
      fontSize: 16,
      fontWeight: 600,
      color: 'var(--text-heading)',
      margin: '0 0 10px'
    }
  }, t('Aandachtspunten')), /*#__PURE__*/React.createElement("ul", {
    style: {
      margin: 0,
      paddingLeft: 20
    }
  }, res.aandachtspunten.map(function (r, i) {
    return /*#__PURE__*/React.createElement("li", {
      key: i,
      style: {
        fontFamily: 'var(--font-sans)',
        fontSize: 14.5,
        lineHeight: 1.6,
        color: 'var(--text-muted)',
        marginBottom: 4
      }
    }, t(r));
  }))), res.alternatief && /*#__PURE__*/React.createElement("p", {
    style: {
      fontFamily: 'var(--font-sans)',
      fontSize: 14.5,
      lineHeight: 1.6,
      color: 'var(--text-body)',
      marginTop: 18,
      padding: '14px 16px',
      background: 'var(--surface-card)',
      borderRadius: 'var(--radius-md)',
      border: '1px solid var(--line-on-light-soft)'
    }
  }, t(res.alternatief)), /*#__PURE__*/React.createElement("div", {
    style: {
      marginTop: 22
    }
  }, /*#__PURE__*/React.createElement("h3", {
    style: {
      fontFamily: 'var(--font-sans)',
      fontSize: 16,
      fontWeight: 600,
      color: 'var(--text-heading)',
      margin: '0 0 10px'
    }
  }, t('Vergelijking voor uw situatie')), /*#__PURE__*/React.createElement("div", {
    style: {
      overflowX: 'auto'
    }
  }, /*#__PURE__*/React.createElement("table", {
    style: {
      width: '100%',
      borderCollapse: 'collapse',
      fontFamily: 'var(--font-sans)',
      fontSize: 13.5
    }
  }, /*#__PURE__*/React.createElement("thead", null, /*#__PURE__*/React.createElement("tr", null, /*#__PURE__*/React.createElement("th", {
    style: {
      textAlign: 'left',
      padding: '8px 6px',
      borderBottom: '1px solid var(--line-on-light)',
      color: 'var(--text-muted)',
      fontWeight: 600
    }
  }, t('Criterium')), /*#__PURE__*/React.createElement("th", {
    style: {
      textAlign: 'left',
      padding: '8px 6px',
      borderBottom: '1px solid var(--line-on-light)',
      color: 'var(--text-muted)',
      fontWeight: 600
    }
  }, t('Draaipoort')), /*#__PURE__*/React.createElement("th", {
    style: {
      textAlign: 'left',
      padding: '8px 6px',
      borderBottom: '1px solid var(--line-on-light)',
      color: 'var(--text-muted)',
      fontWeight: 600
    }
  }, t('Schuifpoort')))), /*#__PURE__*/React.createElement("tbody", null, res.vergelijking.map(function (rij, i) {
    return /*#__PURE__*/React.createElement("tr", {
      key: i
    }, /*#__PURE__*/React.createElement("td", {
      style: {
        padding: '8px 6px',
        borderBottom: '1px solid var(--line-on-light-soft)',
        color: 'var(--text-body)'
      }
    }, t(rij.label)), /*#__PURE__*/React.createElement("td", {
      style: {
        padding: '8px 6px',
        borderBottom: '1px solid var(--line-on-light-soft)',
        color: status[rij.draai],
        fontWeight: 600
      }
    }, t(rij.draai)), /*#__PURE__*/React.createElement("td", {
      style: {
        padding: '8px 6px',
        borderBottom: '1px solid var(--line-on-light-soft)',
        color: status[rij.schuif],
        fontWeight: 600
      }
    }, t(rij.schuif)));
  }))))), /*#__PURE__*/React.createElement("p", {
    style: {
      fontFamily: 'var(--font-sans)',
      fontSize: 12.5,
      lineHeight: 1.6,
      color: 'var(--text-muted)',
      marginTop: 22,
      paddingTop: 16,
      borderTop: '1px solid var(--line-on-light-soft)'
    }
  }, t('Dit digitale advies is gebaseerd op de door u ingevoerde informatie en is uitsluitend indicatief. Exacte afmetingen, fundering, windbelasting, terreinhelling, lokale voorschriften, veiligheid en technische uitvoerbaarheid moeten ter plaatse worden gecontroleerd door een specialist.')), /*#__PURE__*/React.createElement("div", {
    className: "pl-advies-acties",
    style: {
      display: 'flex',
      flexWrap: 'wrap',
      gap: 10,
      marginTop: 18
    }
  }, /*#__PURE__*/React.createElement("button", {
    onClick: function () {
      window.print();
    },
    style: {
      fontFamily: 'var(--font-sans)',
      fontSize: 14,
      padding: '11px 18px',
      borderRadius: 'var(--radius-md)',
      cursor: 'pointer',
      border: '1px solid var(--line-on-light)',
      background: 'transparent',
      color: 'var(--text-body)'
    }
  }, t('Print mijn advies')), /*#__PURE__*/React.createElement("button", {
    onClick: function () {
      setKlaar(false);
      setStap(0);
    },
    style: {
      fontFamily: 'var(--font-sans)',
      fontSize: 14,
      padding: '11px 18px',
      borderRadius: 'var(--radius-md)',
      cursor: 'pointer',
      border: '1px solid var(--line-on-light)',
      background: 'transparent',
      color: 'var(--text-body)'
    }
  }, t('Antwoorden aanpassen')), /*#__PURE__*/React.createElement("button", {
    onClick: function () {
      setAntwoorden({});
      setKlaar(false);
      setStap(0);
    },
    style: {
      fontFamily: 'var(--font-sans)',
      fontSize: 14,
      padding: '11px 18px',
      borderRadius: 'var(--radius-md)',
      cursor: 'pointer',
      border: '1px solid var(--line-on-light)',
      background: 'transparent',
      color: 'var(--text-body)'
    }
  }, t('Opnieuw starten')), /*#__PURE__*/React.createElement("button", {
    onClick: function () {
      // Een opmeting ter plaatse is een contactvraag, geen prijsraming.
      // Deze knop opende de prijsramingwizard (gemeld 2026-11-09).
      setOpen(false);
      window.dispatchEvent(new CustomEvent('pl-ga-naar', {
        detail: { route: 'contact', payload: { type: 'poorten' } }
      }));
    },
    style: {
      fontFamily: 'var(--font-sans)',
      fontSize: 14,
      fontWeight: 600,
      padding: '11px 18px',
      borderRadius: 'var(--radius-md)',
      cursor: 'pointer',
      border: 0,
      background: groen,
      color: '#fff'
    }
  }, t('Vraag een technische opmeting aan'))))));
}

/* ---- Kruimelpad ------------------------------------------------------
   Een pad op elke onderliggende pagina, altijd in dezelfde vorm:
   Home / groep / pagina. Het stond eerder alleen op de poortenpaginas en
   op Over ons, en dus niet bij Service, Garantie, FAQ, Jobs en Koopjes
   (gemeld 2026-11-09). Daarom nu een keer centraal in plaats van per
   pagina, zodat het niet opnieuw uiteen kan lopen.

   De groep is geen link: er bestaat geen overzichtspagina per groep.
   Komt die er, dan volstaat hier een route toevoegen. */
const KRUIMELS = {
  metalen:        ['Poorten', 'Metalen poorten'],
  houten:         ['Poorten', 'Massief houten poorten'],
  combinatie:     ['Poorten', 'Combinatie hout en metaal'],
  overkappingen:  [null, 'Overkappingen'],
  koopjes:        [null, 'Koopjes'],
  plaatsing:      ['Service', 'Plaatsing'],
  automatisering: ['Service', 'Automatisering'],
  onderhoud:      ['Service', 'Onderhoud'],
  atelier:        ['Over', 'Over ons'],
  garantie:       ['Over', 'Garantie'],
  faq:            ['Over', 'FAQ'],
  jobs:           ['Over', 'Jobs'],
  werkwijze:      ['Over', 'Werkwijze'],
  contact:        [null, 'Contact'],
  voorwaarden:    [null, 'Algemene voorwaarden'],
  privacy:        [null, 'Privacybeleid'],
  cookie:         [null, 'Cookiebeleid']
};

function Kruimelpad({ route, onNav }) {
  const pad = KRUIMELS[route];
  if (!pad) return null;
  const groep = pad[0];
  const pagina = pad[1];
  const streep = sleutel => React.createElement("span", {
    key: sleutel,
    "aria-hidden": "true",
    style: { margin: '0 9px', color: 'var(--line-on-light)' }
  }, "/");
  const knopSt = {
    background: 'none',
    border: 0,
    padding: 0,
    cursor: 'pointer',
    fontFamily: 'var(--font-sans)',
    fontSize: 13,
    color: 'var(--text-muted)'
  };
  const delen = [
    React.createElement("button", { key: 'home', onClick: () => onNav('home'), style: knopSt }, t('Home'))
  ];
  if (groep) {
    delen.push(streep('s1'));
    delen.push(React.createElement("span", {
      key: 'groep',
      style: { fontFamily: 'var(--font-sans)', fontSize: 13, color: 'var(--text-muted)' }
    }, t(groep)));
  }
  delen.push(streep('s2'));
  delen.push(React.createElement("span", {
    key: 'pagina',
    "aria-current": "page",
    style: { fontFamily: 'var(--font-sans)', fontSize: 13, color: 'var(--text-heading)' }
  }, t(pagina)));

  return React.createElement("nav", {
    "aria-label": t('Kruimelpad'),
    style: {
      background: 'var(--surface-paper)',
      borderBottom: '1px solid var(--line-on-light-soft)'
    }
  }, React.createElement("div", {
    className: "pl-kruimel",
    style: { maxWidth: 1320, margin: '0 auto', padding: '15px 44px' }
  }, delen));
}

Object.assign(window, {
  OfferteModal,
  Kruimelpad,
  PoortAdviesModal,
  PaginaNL,
  PAGINAS,
  CategoriePagina,
  CATEGORIEEN,
  OverkappingenNL,
  VoorwaardenNL,
  GarantieNL,
  AutomatiseringNL,
  OnderhoudNL,
  PrivacyNL,
  CookieNL,
  OverOnsNL,
  Teller,
  MobileNav,
  MENU,
  DesktopNav,
  useIsMobile,
  Reveal,
  GateImage,
  Monogram,
  TaalWisselaar,
  Nav,
  TaalBanner,
  ClaimBalk,
  FAQ,
  CTASectie,
  Footer,
  FooterKol,
  SectieKop,
  FotoBanner
});
})();
