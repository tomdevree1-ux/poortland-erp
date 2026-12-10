
(function(){
  'use strict';
  if (window.__semanuLabel) { window.__semanuLabel.scan(); return; }
  var OPS = 'https://bjpcgqejprkdqqohhere.supabase.co/functions/v1/';
  var LOGO = 'data:image/png;base64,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';
  var T = {
    en: { cap:'Like this configurator?', site:'Visit our website', wa:'Chat on WhatsApp', mail:'Send us an email', pill:'Developed by SEMANU, open contact options',
      subj:'Enquiry via {host}', waTxt:'Hi SEMANU, I saw your configurator on {host} and would like to know more.',
      titel:'Send us a message', intro:'Tell us what you have in mind. We will reply by email.', naam:'Name', email:'Email', bericht:'Message',
      stuur:'Send message', bezig:'Sending', priv:'We only use your details to answer your message.', okT:'Thank you, your message is on its way',
      okP:'We will get back to you at {mail}.', sluit:'Close', fNaam:'Please enter your name.', fMail:'Please enter a valid email address.',
      fBer:'Please write a few more words (at least 10 characters).', fout:'Your message could not be sent. Please try again or email us at {link}.' },
    nl: { cap:'Ook zo’n configurator?', site:'Bezoek onze website', wa:'Chat via WhatsApp', mail:'Stuur ons een e-mail', pill:'Developed by SEMANU, open de contactopties',
      subj:'Vraag via {host}', waTxt:'Hallo SEMANU, ik zag jullie configurator op {host} en wil graag meer weten.',
      titel:'Stuur ons een bericht', intro:'Vertel ons wat je in gedachten hebt. We antwoorden per e-mail.', naam:'Naam', email:'E-mail', bericht:'Bericht',
      stuur:'Bericht versturen', bezig:'Bezig met versturen', priv:'We gebruiken je gegevens enkel om je bericht te beantwoorden.', okT:'Bedankt, je bericht is verstuurd',
      okP:'We antwoorden je op {mail}.', sluit:'Sluiten', fNaam:'Vul je naam in.', fMail:'Vul een geldig e-mailadres in.',
      fBer:'Schrijf nog iets meer (minstens 10 tekens).', fout:'Je bericht kon niet verstuurd worden. Probeer opnieuw of mail ons op {link}.' },
    fr: { cap:'Envie d’un configurateur comme celui-ci ?', site:'Visiter notre site', wa:'Discuter sur WhatsApp', mail:'Nous envoyer un e-mail', pill:'Developed by SEMANU, ouvrir les options de contact',
      subj:'Demande via {host}', waTxt:'Bonjour SEMANU, j’ai vu votre configurateur sur {host} et j’aimerais en savoir plus.',
      titel:'Envoyez-nous un message', intro:'Dites-nous ce que vous avez en tête. Nous vous répondrons par e-mail.', naam:'Nom', email:'E-mail', bericht:'Message',
      stuur:'Envoyer le message', bezig:'Envoi en cours', priv:'Nous utilisons vos données uniquement pour répondre à votre message.', okT:'Merci, votre message a bien été envoyé',
      okP:'Nous vous répondrons à {mail}.', sluit:'Fermer', fNaam:'Veuillez indiquer votre nom.', fMail:'Veuillez indiquer une adresse e-mail valide.',
      fBer:'Écrivez encore quelques mots (au moins 10 caractères).', fout:'Votre message n’a pas pu être envoyé. Réessayez ou écrivez-nous à {link}.' },
    de: { cap:'Gefällt Ihnen dieser Konfigurator?', site:'Unsere Website besuchen', wa:'Per WhatsApp chatten', mail:'E-Mail senden', pill:'Developed by SEMANU, Kontaktoptionen öffnen',
      subj:'Anfrage über {host}', waTxt:'Hallo SEMANU, ich habe Ihren Konfigurator auf {host} gesehen und möchte mehr erfahren.',
      titel:'Schreiben Sie uns', intro:'Erzählen Sie uns, was Sie vorhaben. Wir antworten per E-Mail.', naam:'Name', email:'E-Mail', bericht:'Nachricht',
      stuur:'Nachricht senden', bezig:'Wird gesendet', priv:'Wir verwenden Ihre Angaben nur, um Ihre Nachricht zu beantworten.', okT:'Danke, Ihre Nachricht ist unterwegs',
      okP:'Wir melden uns unter {mail}.', sluit:'Schliessen', fNaam:'Bitte geben Sie Ihren Namen ein.', fMail:'Bitte geben Sie eine gültige E-Mail-Adresse ein.',
      fBer:'Bitte schreiben Sie etwas mehr (mindestens 10 Zeichen).', fout:'Ihre Nachricht konnte nicht gesendet werden. Bitte versuchen Sie es erneut oder schreiben Sie an {link}.' }
  };
  var TYPE = {
    website: {
      en: { cap:'Like this website?', waTxt:'Hi SEMANU, I saw the website you built for {host} and would like to know more.' },
      nl: { cap:'Ook zo’n website?', waTxt:'Hallo SEMANU, ik zag de website die jullie bouwden voor {host} en wil graag meer weten.' },
      fr: { cap:'Envie d’un site comme celui-ci ?', waTxt:'Bonjour SEMANU, j’ai vu le site que vous avez réalisé pour {host} et j’aimerais en savoir plus.' },
      de: { cap:'Gefällt Ihnen diese Website?', waTxt:'Hallo SEMANU, ich habe die Website gesehen, die Sie für {host} gebaut haben, und möchte mehr erfahren.' }
    },
    platform: {
      en: { cap:'Like this platform?', waTxt:'Hi SEMANU, I saw the platform you built for {host} and would like to know more.' },
      nl: { cap:'Ook zo’n platform?', waTxt:'Hallo SEMANU, ik zag het platform dat jullie bouwden voor {host} en wil graag meer weten.' },
      fr: { cap:'Envie d’une plateforme comme celle-ci ?', waTxt:'Bonjour SEMANU, j’ai vu la plateforme que vous avez réalisée pour {host} et j’aimerais en savoir plus.' },
      de: { cap:'Gefällt Ihnen diese Plattform?', waTxt:'Hallo SEMANU, ich habe die Plattform gesehen, die Sie für {host} gebaut haben, und möchte mehr erfahren.' }
    }
  };
  function teksten4(h, l){
    var base = T[l], ty = TYPE[(h.getAttribute('data-type') || '').trim().toLowerCase()];
    if (!ty) return base;
    var o = {}, k; for (k in base) o[k] = base[k];
    var x = ty[l] || ty.en; for (k in x) o[k] = x[k];
    return o;
  }
  var IC = {
    site:'<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="9"/><path d="M3 12h18M12 3c2.6 2.6 3.9 5.6 3.9 9s-1.3 6.4-3.9 9c-2.6-2.6-3.9-5.6-3.9-9S9.4 5.6 12 3z"/></svg>',
    wa:'<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><path d="M20.5 11.6a8.5 8.5 0 0 1-12.6 7.4L3.5 20.5l1.5-4.3a8.5 8.5 0 1 1 15.5-4.6z"/><path d="M9 8.6c.3 2.6 2.1 4.6 4.6 5.4l1.2-1.2 1.9.8-.4 1.6c-3.6.3-7.4-3.4-7.3-7l1.6-.4.8 1.9z"/></svg>',
    mail:'<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="5" width="18" height="14" rx="2.5"/><path d="m4 7 8 6 8-6"/></svg>',
    uit:'<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M7 17 17 7M9 7h8v8"/></svg>',
    pijl:'<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M5 12h14M13 6l6 6-6 6"/></svg>',
    chev:'<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="m6 15 6-6 6 6"/></svg>',
    x:'<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><path d="M6 6l12 12M18 6 6 18"/></svg>',
    ok:'<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><path d="m5 12.5 4.5 4.5L19 7.5"/></svg>'
  };
  var VARS = '--ink:#1B2440;--muted:#6B7280;--line:#E3E6EE;--soft:#F3F5F9;--go:#0F7A4F;--err:#B42318;font-family:Poppins,"Helvetica Neue",Arial,sans-serif;color:var(--ink);-webkit-font-smoothing:antialiased;';
  var CSS_LABEL = [
    ':host{all:initial;position:absolute;right:var(--smn-right,14px);bottom:var(--smn-bottom,14px);z-index:9;display:block}',
    ':host([data-position="bottom-left"]){right:auto;left:var(--smn-left,14px)}',
    ':host([data-position="fixed"]){position:fixed;z-index:2147482000}',
    ':host([data-position="inline"]){position:relative;right:auto;bottom:auto;display:inline-block}',
    '*{box-sizing:border-box}',
    '.w{' + VARS + 'display:flex;flex-direction:column;align-items:flex-end}',
    ':host([data-position="bottom-left"]) .w{align-items:flex-start}',
    '.w.down{flex-direction:column-reverse}',
    '.pill{display:inline-flex;align-items:center;gap:6px;min-height:30px;padding:5px 10px 5px 12px;border-radius:999px;background:#fff;border:1px solid var(--line);color:var(--ink);font:inherit;font-size:12px;cursor:pointer;box-shadow:0 3px 10px rgba(27,36,64,.08);transition:box-shadow .18s,transform .18s,border-color .18s}',
    '.pill:hover{box-shadow:0 8px 22px rgba(27,36,64,.14);transform:translateY(-1px)}',
    '.pill:focus-visible,.it:focus-visible{outline:2px solid var(--ink);outline-offset:2px}',
    '.logo{height:14px;width:auto;display:block}',
    '.chev{width:13px;height:13px;color:var(--muted);transition:transform .22s cubic-bezier(.2,.8,.2,1)}',
    '.chev svg{width:13px;height:13px;display:block}',
    '.w.down .chev,.w.open .chev{transform:rotate(180deg)}.w.down.open .chev{transform:rotate(0deg)}',
    '.w.open .pill{border-color:#CBD2DE;box-shadow:0 8px 22px rgba(27,36,64,.14)}',
    '.menu{width:264px;max-width:calc(100vw - 24px);margin:0 0 8px;padding:8px;background:#fff;border:1px solid var(--line);border-radius:14px;box-shadow:0 18px 44px rgba(27,36,64,.18),0 2px 6px rgba(27,36,64,.06);transform-origin:bottom right;opacity:0;transform:translateY(6px) scale(.97);transition:opacity .2s ease,transform .24s cubic-bezier(.2,.8,.2,1)}',
    ':host([data-position="bottom-left"]) .menu{transform-origin:bottom left}',
    '.w.down .menu{margin:8px 0 0;transform-origin:top right;transform:translateY(-6px) scale(.97)}',
    '.w.open .menu{opacity:1;transform:none}',
    '.menu[hidden]{display:none}.w:not(.open) .menu{pointer-events:none}',
    '.cap{margin:-8px -8px 8px;padding:11px 16px;background:var(--ink);color:#fff;border-radius:13px 13px 0 0;font-size:12.5px;font-weight:600}',
    '.it{display:flex;align-items:center;gap:12px;min-height:48px;padding:8px 10px;border-radius:10px;color:var(--ink);text-decoration:none;transition:background .15s}',
    '.it+.it{margin-top:2px}.it[hidden]{display:none}.it:hover{background:var(--soft)}',
    '.ic{flex:none;display:grid;place-items:center;width:34px;height:34px;border-radius:9px;background:var(--soft);color:var(--ink);transition:background .15s,color .15s}',
    '.ic svg{width:18px;height:18px}.it:hover .ic{background:var(--ink);color:#fff}',
    '.tx{flex:1;min-width:0;font-size:13.5px;font-weight:600;line-height:1.25}',
    '.go{flex:none;width:16px;height:16px;color:var(--go);opacity:.55;transform:translateX(-3px);transition:opacity .15s,transform .2s}',
    '.go svg{width:16px;height:16px;display:block}.it:hover .go,.it:focus-visible .go{opacity:1;transform:none}',
    '@media (max-width:960px){:host{right:var(--smn-right,10px);bottom:var(--smn-bottom,10px)}}',
    '@media (pointer:coarse){.pill{min-height:34px;padding:6px 11px 6px 12px}.it{min-height:52px}}',
    '@media (prefers-reduced-motion:reduce){.pill,.chev,.menu,.it,.ic,.go{transition:none}}'
  ].join('\n');
  var CSS_DLG = [
    ':host{all:initial}',
    '*{box-sizing:border-box}',
    '.d{' + VARS + 'position:fixed;inset:0;z-index:2147483000;display:grid;place-items:center;padding:16px}',
    '.d[hidden]{display:none}',
    '.bg{position:absolute;inset:0;background:rgba(232,236,243,.78);-webkit-backdrop-filter:blur(4px);backdrop-filter:blur(4px);opacity:0;transition:opacity .2s ease}',
    '.box{position:relative;width:min(460px,100%);max-height:calc(100vh - 32px);max-height:calc(100dvh - 32px);overflow:auto;background:#fff;border:1px solid var(--line);border-radius:16px;box-shadow:0 24px 60px rgba(27,36,64,.22),0 2px 8px rgba(27,36,64,.08);opacity:0;transform:translateY(10px) scale(.98);transition:opacity .2s ease,transform .26s cubic-bezier(.2,.8,.2,1)}',
    '.d.zicht .bg,.d.zicht .box{opacity:1;transform:none}',
    '.kop{display:flex;align-items:center;gap:12px;padding:14px 12px 14px 20px;background:var(--ink);color:#fff}',
    '.kop h2{flex:1;margin:0;font-size:16px;font-weight:600;color:#fff}',
    '.x{flex:none;display:grid;place-items:center;width:36px;height:36px;border:0;border-radius:10px;background:rgba(255,255,255,.12);color:#fff;cursor:pointer;transition:background .15s}',
    '.x:hover{background:rgba(255,255,255,.22)}.x svg{width:18px;height:18px}',
    'form,.ok{padding:18px 20px 20px}',
    '.intro{margin:0 0 14px;font-size:13.5px;line-height:1.5;color:var(--muted)}',
    'label{display:block;margin:0 0 12px}label>span{display:block;margin:0 0 5px;font-size:12.5px;font-weight:600}',
    'input,textarea{display:block;width:100%;padding:11px 12px;border:1px solid #CBD2DE;border-radius:10px;background:#fff;color:var(--ink);font:inherit;font-size:15px;line-height:1.4;transition:border-color .15s,box-shadow .15s}',
    'textarea{min-height:120px;resize:vertical}',
    'input:focus,textarea:focus{outline:0;border-color:var(--ink);box-shadow:0 0 0 3px rgba(27,36,64,.12)}',
    '[aria-invalid="true"]{border-color:var(--err)}',
    '.mf{display:block;margin:4px 0 0;font-size:12px;color:var(--err)}.mf:empty{display:none}',
    '.hp{position:absolute;left:-9999px;width:1px;height:1px;overflow:hidden}',
    '.fout{margin:2px 0 12px;padding:10px 12px;border-radius:10px;background:#FEF3F2;border:1px solid #FECDCA;color:var(--err);font-size:13px;line-height:1.45}',
    '.fout a{color:inherit;font-weight:600}.fout[hidden],.ok[hidden],form[hidden]{display:none}',
    '.btn{display:inline-flex;align-items:center;justify-content:center;gap:8px;width:100%;min-height:46px;padding:10px 16px;border:0;border-radius:11px;background:var(--ink);color:#fff;font:inherit;font-size:14.5px;font-weight:600;cursor:pointer;transition:background .15s,opacity .15s}',
    '.btn:hover{background:#2A3560}.btn[disabled]{opacity:.65;cursor:progress}',
    '.btn:focus-visible{outline:2px solid var(--ink);outline-offset:2px}.x:focus-visible{outline:2px solid #fff;outline-offset:2px}',
    '.draai{width:16px;height:16px;border:2px solid rgba(255,255,255,.45);border-top-color:#fff;border-radius:50%;animation:dr .8s linear infinite}',
    '@keyframes dr{to{transform:rotate(360deg)}}',
    '.priv{margin:10px 0 0;font-size:11.5px;line-height:1.45;color:var(--muted);text-align:center}',
    '.ok{text-align:center}',
    '.vink{display:grid;place-items:center;width:52px;height:52px;margin:6px auto 12px;border-radius:50%;background:#E7F5EE;color:var(--go)}.vink svg{width:26px;height:26px}',
    '.ok h3{margin:0 0 6px;font-size:17px;font-weight:600}',
    '.ok p{margin:0 0 18px;font-size:13.5px;line-height:1.5;color:var(--muted);overflow-wrap:anywhere}',
    '@media (max-width:480px){.d{padding:12px}form,.ok{padding:16px}input,textarea{font-size:16px}}',
    '@media (prefers-reduced-motion:reduce){.bg,.box{transition:none}.draai{animation-duration:2s}}'
  ].join('\n');

  function fmt(s, o){ return String(s).replace(/\{(\w+)\}/g, function(_, k){ return o[k] != null ? o[k] : ''; }); }
  function esc(x){ return String(x).replace(/[&<>"]/g, function(c){ return { '&':'&amp;', '<':'&lt;', '>':'&gt;', '"':'&quot;' }[c]; }); }
  function klant(){ try { return (typeof CLIENT !== 'undefined' && CLIENT && CLIENT.stats) || null; } catch (e) { return null; } }
  function taal(h){
    var l = (h.getAttribute('data-lang') || document.documentElement.getAttribute('lang') || navigator.language || 'en').toLowerCase().slice(0, 2);
    return T[l] ? l : 'en';
  }
  function sleutel(h){
    var k = (h.getAttribute('data-key') || '').trim().toLowerCase();
    if (!k){ var c = klant(); k = (c && c.key) || ''; }
    return /^[0-9a-f]{24}$/.test(k) ? k : '';
  }
  function statsUrl(){ var c = klant(); return (c && c.url) || (OPS + 'record-config-event'); }
  function contactUrl(h){
    var e = (h.getAttribute('data-endpoint') || '').trim();
    if (e) return e;
    var c = klant();
    if (c && c.url && /\/functions\/v1\//.test(c.url)) return c.url.replace(/\/functions\/v1\/.*$/, '/functions/v1/config-contact');
    return OPS + 'config-contact';
  }
  function popupKan(h){ var e = contactUrl(h); return e === 'demo' || (e !== 'mailto' && !!sleutel(h)); }
  var UIT = (function(){
    try {
      var q = new URLSearchParams(location.search);
      if (q.get('beheer') === '1' || q.get('notrack') === '1') return true;
      if (localStorage.getItem('bb-notrack') === '1' || localStorage.getItem('smn-notrack') === '1') return true;
    } catch (e) {}
    return navigator.globalPrivacyControl === true;
  })();
  function toestel(){ try { return (innerWidth < 700 || (matchMedia('(pointer:coarse)').matches && Math.min(innerWidth, innerHeight) < 700)) ? 'mobile' : 'desktop'; } catch (e) { return 'desktop'; } }
  // statistiek per configurator: elke actie hoogstens 1 keer per paginabezoek, fouten negeren
  function meld(h, e){
    try { window.dispatchEvent(new CustomEvent('semanu-label', { detail: { actie: e } })); } catch (x) {}
    var k = sleutel(h); h.__gemeld = h.__gemeld || {};
    if (!k || UIT || h.__gemeld[e] || !navigator.sendBeacon) return;
    h.__gemeld[e] = 1;
    try {
      var src = (typeof ST_SRC === 'string' && ST_SRC) ? ST_SRC : 'direct';
      navigator.sendBeacon(statsUrl(), new Blob([JSON.stringify({ k: k, e: e, dev: toestel(), src: src })], { type: 'text/plain' }));
    } catch (x) {}
  }

  // ---------- label ----------
  function init(h){
    if (h.__smn || !h.attachShadow) return; h.__smn = 1;
    var sr = h.attachShadow({ mode: 'open' });
    sr.innerHTML = '<style>' + CSS_LABEL + '</style><div class="w">' +
      '<div class="menu" role="menu" hidden><p class="cap" data-t="cap"></p>' +
      '<a class="it" role="menuitem" data-a="site" target="_blank" rel="noopener"><span class="ic" aria-hidden="true">' + IC.site + '</span><span class="tx" data-t="site"></span><span class="go" aria-hidden="true">' + IC.uit + '</span></a>' +
      '<a class="it" role="menuitem" data-a="whatsapp" target="_blank" rel="noopener" hidden><span class="ic" aria-hidden="true">' + IC.wa + '</span><span class="tx" data-t="wa"></span><span class="go" aria-hidden="true">' + IC.uit + '</span></a>' +
      '<a class="it" role="menuitem" data-a="mail"><span class="ic" aria-hidden="true">' + IC.mail + '</span><span class="tx" data-t="mail"></span><span class="go" aria-hidden="true">' + IC.pijl + '</span></a>' +
      '</div><button type="button" class="pill" aria-haspopup="menu" aria-expanded="false"><img class="logo" alt="Developed by SEMANU" src="' + LOGO + '"><span class="chev" aria-hidden="true">' + IC.chev + '</span></button></div>';
    var w = sr.querySelector('.w'), pill = sr.querySelector('.pill'), menu = sr.querySelector('.menu');
    var aSite = sr.querySelector('[data-a=site]'), aWa = sr.querySelector('[data-a=whatsapp]'), aMail = sr.querySelector('[data-a=mail]');
    var open = false, tm = null;

    function teksten(){
      var t = teksten4(h, taal(h)), host = location.hostname || 'semanu';
      sr.querySelectorAll('[data-t]').forEach(function(x){ x.textContent = t[x.getAttribute('data-t')]; });
      pill.setAttribute('aria-label', t.pill); menu.setAttribute('aria-label', 'SEMANU');
      aSite.href = h.getAttribute('data-site') || 'https://www.semanu.eu';
      var mail = h.getAttribute('data-email') || 'hello@semanu.eu';
      aMail.href = 'mailto:' + mail + '?subject=' + encodeURIComponent(fmt(t.subj, { host: host }));
      var wa = (h.getAttribute('data-whatsapp') || '').replace(/[^0-9]/g, '');
      aWa.hidden = !wa;
      if (wa) aWa.href = 'https://wa.me/' + wa + '?text=' + encodeURIComponent(fmt(t.waTxt, { host: host }));
    }
    teksten();
    // taal van de pagina volgen (bv. NL en FR wissel in de configurator)
    try { new MutationObserver(teksten).observe(document.documentElement, { attributes: true, attributeFilter: ['lang'] }); } catch (e) {}
    try { new MutationObserver(teksten).observe(h, { attributes: true, attributeFilter: ['data-lang', 'data-email', 'data-whatsapp', 'data-site'] }); } catch (e) {}

    function items(){ return [].slice.call(sr.querySelectorAll('.it')).filter(function(x){ return !x.hidden; }); }
    function place(){
      var r = pill.getBoundingClientRect(), hm = menu.offsetHeight || 190;
      var op = h.offsetParent ? h.offsetParent.getBoundingClientRect() : { top: 0, bottom: innerHeight };
      if (h.getAttribute('data-position') === 'fixed') op = { top: 0, bottom: innerHeight };
      var boven = r.top - Math.max(0, op.top), onder = Math.min(innerHeight, op.bottom) - r.bottom;
      w.classList.toggle('down', boven < hm + 12 && onder > boven);
    }
    function show(){
      if (open) return; open = true; clearTimeout(tm); menu.hidden = false; place();
      requestAnimationFrame(function(){ requestAnimationFrame(function(){ if (open) w.classList.add('open'); }); });
      pill.setAttribute('aria-expanded', 'true'); meld(h, 'label_open');
    }
    function hide(focus){
      if (!open) return; open = false; w.classList.remove('open'); pill.setAttribute('aria-expanded', 'false');
      tm = setTimeout(function(){ if (!open) menu.hidden = true; }, 240);
      if (focus) pill.focus();
    }
    h.__smnHide = hide; h.__smnPill = pill;
    pill.addEventListener('click', function(e){ e.stopPropagation(); open ? hide(false) : show(); });
    pill.addEventListener('keydown', function(e){
      if (e.key === 'ArrowDown' || e.key === 'ArrowUp'){ e.preventDefault(); show(); var v = items(); setTimeout(function(){ v[e.key === 'ArrowUp' ? v.length - 1 : 0].focus(); }, 30); }
    });
    w.addEventListener('keydown', function(e){
      if (e.key === 'Escape' && open){ e.stopPropagation(); hide(true); return; }
      var v = items(), i = v.indexOf(sr.activeElement); if (i < 0) return;
      if (e.key === 'ArrowDown'){ e.preventDefault(); v[(i + 1) % v.length].focus(); }
      if (e.key === 'ArrowUp'){ e.preventDefault(); v[(i - 1 + v.length) % v.length].focus(); }
      if (e.key === 'Tab' && !e.shiftKey && i === v.length - 1) hide(false);
    });
    aSite.addEventListener('click', function(){ meld(h, 'label_site'); setTimeout(function(){ hide(false); }, 60); });
    aWa.addEventListener('click', function(){ meld(h, 'label_whatsapp'); setTimeout(function(){ hide(false); }, 60); });
    aMail.addEventListener('click', function(e){
      meld(h, 'label_mail');
      // met key (of demo) opent de pop-up, anders opent de browser gewoon de mailapp (mailto)
      if (popupKan(h)){ e.preventDefault(); hide(false); setTimeout(function(){ Dlg.open(h); }, 30); }
      else setTimeout(function(){ hide(false); }, 60);
    });
    document.addEventListener('pointerdown', function(e){ if (open && e.composedPath().indexOf(h) < 0) hide(false); }, true);
    window.addEventListener('resize', function(){ if (open) place(); });
  }

  // ---------- pop-up (één per pagina, gedeeld door alle labels) ----------
  var Dlg = (function(){
    var host, sr, d, form, btn, fout, okv, bron = null, tOpen = 0, bezig = false, ovVoor = '';
    function t(){ return T[taal(bron)]; }
    function bouw(){
      host = document.createElement('div'); host.setAttribute('data-semanu-label-dlg', '');
      document.body.appendChild(host); sr = host.attachShadow({ mode: 'open' });
      sr.innerHTML = '<style>' + CSS_DLG + '</style><div class="d" hidden><div class="bg" data-x></div>' +
        '<div class="box" role="dialog" aria-modal="true" aria-labelledby="smn-t">' +
        '<div class="kop"><h2 id="smn-t" data-t="titel"></h2><button type="button" class="x" data-x>' + IC.x + '</button></div>' +
        '<form novalidate><p class="intro" data-t="intro"></p>' +
        '<label><span data-t="naam"></span><input name="naam" autocomplete="name" maxlength="100" required><small class="mf"></small></label>' +
        '<label><span data-t="email"></span><input name="email" type="email" inputmode="email" autocomplete="email" maxlength="200" required><small class="mf"></small></label>' +
        '<label><span data-t="bericht"></span><textarea name="bericht" rows="5" maxlength="4000" required></textarea><small class="mf"></small></label>' +
        '<div class="hp" aria-hidden="true"><label>Website<input name="website" tabindex="-1" autocomplete="off"></label></div>' +
        '<p class="fout" role="alert" hidden></p><button type="submit" class="btn" data-t="stuur"></button><p class="priv" data-t="priv"></p></form>' +
        '<div class="ok" role="status" hidden><div class="vink">' + IC.ok + '</div><h3 data-t="okT"></h3><p data-okp></p><button type="button" class="btn" data-x data-t="sluit"></button></div>' +
        '</div></div>';
      d = sr.querySelector('.d'); form = sr.querySelector('form'); btn = form.querySelector('.btn'); fout = sr.querySelector('.fout'); okv = sr.querySelector('.ok');
      d.addEventListener('click', function(e){ if (e.target.closest('[data-x]')) sluit(); });
      // toetsen in de pop-up niet laten doorlopen naar de pagina (sneltoetsen van de configurator)
      d.addEventListener('keydown', function(e){
        e.stopPropagation();
        if (e.key === 'Escape'){ e.preventDefault(); sluit(); return; }
        if (e.key === 'Tab'){
          var f = [].slice.call(sr.querySelectorAll('button,input:not([tabindex="-1"]),textarea')).filter(function(x){ return x.offsetParent !== null && !x.disabled; });
          if (!f.length) return; var i = f.indexOf(sr.activeElement);
          if (e.shiftKey && i <= 0){ e.preventDefault(); f[f.length - 1].focus(); }
          else if (!e.shiftKey && i === f.length - 1){ e.preventDefault(); f[0].focus(); }
        }
      });
      ['keyup', 'keypress'].forEach(function(n){ d.addEventListener(n, function(e){ e.stopPropagation(); }); });
      form.addEventListener('input', function(e){ if (e.target.getAttribute('aria-invalid') === 'true') veld(e.target, ''); });
      form.addEventListener('submit', verstuur);
    }
    function teksten(){
      var x = t(); sr.querySelectorAll('[data-t]').forEach(function(el){ el.textContent = x[el.getAttribute('data-t')]; });
      sr.querySelector('.x').setAttribute('aria-label', x.sluit);
    }
    function veld(el, tekst){ el.setAttribute('aria-invalid', tekst ? 'true' : 'false'); var s = el.parentNode.querySelector('.mf'); if (s) s.textContent = tekst; }
    function escVang(e){ if (e.key === 'Escape' && !d.hidden && e.composedPath().indexOf(host) < 0){ e.stopPropagation(); e.preventDefault(); sluit(); } }
    function open(h){
      if (!host) bouw(); if (!d.hidden) return;
      if (bron !== h){ form.reset(); okv.hidden = true; form.hidden = false; }
      bron = h; tOpen = Date.now(); teksten();
      if (!okv.hidden){ okv.hidden = true; form.hidden = false; form.reset(); }
      fout.hidden = true; d.hidden = false;
      ovVoor = document.documentElement.style.overflow; document.documentElement.style.overflow = 'hidden';
      document.addEventListener('keydown', escVang, true);
      requestAnimationFrame(function(){ requestAnimationFrame(function(){ d.classList.add('zicht'); }); });
      setTimeout(function(){ var f = form.elements.naam; (f.value ? form.elements.bericht : f).focus({ preventScroll: true }); }, 60);
    }
    function sluit(){
      if (!d || d.hidden) return; d.classList.remove('zicht'); document.removeEventListener('keydown', escVang, true);
      setTimeout(function(){ d.hidden = true; document.documentElement.style.overflow = ovVoor; }, 200);
      if (bron && bron.__smnPill) try { bron.__smnPill.focus({ preventScroll: true }); } catch (x) {}
    }
    function verstuur(e){
      e.preventDefault(); if (bezig) return;
      var x = t(), v = function(n){ return (form.elements[n].value || '').trim(); }, naam = v('naam'), email = v('email'), bericht = v('bericht'), eerste = null;
      [['naam', naam.length < 2 ? x.fNaam : ''], ['email', !/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email) ? x.fMail : ''], ['bericht', bericht.length < 10 ? x.fBer : '']]
        .forEach(function(r){ var el = form.elements[r[0]]; veld(el, r[1]); if (r[1] && !eerste) eerste = el; });
      if (eerste){ eerste.focus(); return; }
      var h = bron, ep = contactUrl(h), mail = h.getAttribute('data-email') || 'hello@semanu.eu';
      bezig = true; btn.disabled = true; btn.innerHTML = '<span class="draai" aria-hidden="true"></span>' + esc(x.bezig); fout.hidden = true;
      var klaar = function(ok){
        bezig = false; btn.disabled = false; btn.textContent = x.stuur;
        if (ok){
          meld(h, 'contact_sent');
          sr.querySelector('[data-okp]').textContent = fmt(x.okP, { mail: email });
          form.hidden = true; okv.hidden = false; okv.querySelector('.btn').focus({ preventScroll: true });
        } else {
          var sub = fmt(x.subj, { host: location.hostname || 'semanu' });
          fout.innerHTML = esc(x.fout).replace('{link}', '<a href="mailto:' + esc(mail) + '?subject=' + encodeURIComponent(sub) + '">' + esc(mail) + '</a>');
          fout.hidden = false;
        }
      };
      if (ep === 'demo'){ setTimeout(function(){ klaar(true); }, 900); return; }
      var ctl = window.AbortController ? new AbortController() : null, to = setTimeout(function(){ if (ctl) ctl.abort(); }, 15000);
      // text/plain: een eenvoudige CORS aanvraag, zonder preflight
      fetch(ep, { method: 'POST', mode: 'cors', credentials: 'omit', headers: { 'Content-Type': 'text/plain;charset=UTF-8' }, signal: ctl ? ctl.signal : undefined,
        body: JSON.stringify({ k: sleutel(h), name: naam, email: email, message: bericht, lang: taal(h),
          host: location.hostname, page: location.origin + location.pathname, _company_url: form.elements.website.value || '', _ts: tOpen }) })
        .then(function(r){ return r.json().catch(function(){ return {}; }).then(function(j){ klaar(r.ok && j && j.ok === true); }); })
        .catch(function(){ klaar(false); })
        .then(function(){ clearTimeout(to); });
    }
    return { open: open };
  })();

  function scan(){ document.querySelectorAll('[data-semanu-label]').forEach(init); }
  window.__semanuLabel = { scan: scan, versie: '1.0' };
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', scan); else scan();
})();
