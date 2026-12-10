(function(){
/* Poortland — Nederlandse website. Contact, aanvraagformulier en bedankpagina. */
const {
  Button: CoButton,
  Input: CoInput,
  Eyebrow: CoEyebrow
} = window.PoortlandDesignSystem_6dcc8b;
const t = window.plT;
function VeldLabel({
  children
}) {
  return /*#__PURE__*/React.createElement("label", {
    style: {
      fontFamily: 'var(--font-label)',
      fontSize: 11,
      fontWeight: 600,
      textTransform: 'uppercase',
      letterSpacing: '0.16em',
      color: 'var(--text-on-dark-muted)'
    }
  }, t(children));
}
function Select({
  label,
  value,
  onChange,
  opties
}) {
  const [focus, setFocus] = React.useState(false);
  return /*#__PURE__*/React.createElement("div", {
    style: {
      display: 'flex',
      flexDirection: 'column',
      gap: 8
    }
  }, /*#__PURE__*/React.createElement(VeldLabel, null, label), /*#__PURE__*/React.createElement("div", {
    style: {
      position: 'relative'
    }
  }, /*#__PURE__*/React.createElement("select", {
    value: value,
    onChange: onChange,
    onFocus: () => setFocus(true),
    onBlur: () => setFocus(false),
    style: {
      appearance: 'none',
      WebkitAppearance: 'none',
      width: '100%',
      fontFamily: 'var(--font-sans)',
      fontSize: 15,
      color: value ? 'var(--stone-200)' : 'var(--text-on-dark-faint)',
      background: 'transparent',
      border: 0,
      borderBottom: `1.5px solid ${focus ? 'var(--bronze-500)' : 'var(--line-on-dark)'}`,
      padding: '10px 24px 10px 2px',
      outline: 'none',
      cursor: 'pointer',
      transition: 'border-color var(--dur) var(--ease-out)'
    }
  }, opties.map((o, i) => /*#__PURE__*/React.createElement("option", {
    key: i,
    value: o.value,
    disabled: o.value === '',
    style: {
      color: '#141C15',
      background: '#FAF6EE'
    }
  }, t(o.label)))), /*#__PURE__*/React.createElement("span", {
    "aria-hidden": "true",
    style: {
      position: 'absolute',
      right: 4,
      top: '50%',
      transform: 'translateY(-40%)',
      color: 'var(--accent)',
      fontSize: 11,
      pointerEvents: 'none'
    }
  }, "▾")));
}
function ContactNL({
  onNav,
  voorselectie
}) {
  const {
    Reveal
  } = window;
  // Onder 860px stapelen de twee kolommen; anders steekt het formulier
  // buiten het scherm op een smartphone (audit 2026-08-11, H1).
  const mobiel = useIsMobile(860);
  const [sent, setSent] = React.useState(false);
  const [types, setTypes] = React.useState(voorselectie ? [voorselectie] : []);
  const [akkoord, setAkkoord] = React.useState(false);
  const [bestand, setBestand] = React.useState('');
  const [bezig, setBezig] = React.useState(false);
  const [fout, setFout] = React.useState('');
  const [klantType, setKlantType] = React.useState('particulier');
  const [taal, setTaal] = React.useState(() => window.plStandaardTaal ? window.plStandaardTaal() : 'nl');
  // Gemeente uit de postcode (BE en NL) en btw via VIES (Tom 10 dec 2026, TS-04 L19).
  // De velden zijn ongecontroleerd: we volgen ze via het formulier en vullen ze via het DOM aan.
  const formRef = React.useRef(null);
  const [velden, setVelden] = React.useState({ postcode: '', gemeente: '', btwNummer: '' });
  const zetVeld = (naam, waarde) => {
    const f = formRef.current;
    if (f && f.elements[naam]) f.elements[naam].value = waarde;
    if (naam in velden) setVelden(v => Object.assign({}, v, { [naam]: waarde }));
  };
  const plPc = window.plUsePostcode(velden.postcode, velden.gemeente, g => zetVeld('gemeente', g));
  const plBtw = window.plUseBtw(klantType === 'bedrijf' ? velden.btwNummer : '', r => {
    const f = formRef.current;
    if (!f) return;
    const leeg = n => f.elements[n] && !String(f.elements[n].value || '').trim();
    if (r.naam && leeg('bedrijfsnaam')) zetVeld('bedrijfsnaam', r.naam);
    if (leeg('straat') && leeg('postcode') && leeg('gemeente')) {
      if (r.straat) zetVeld('straat', r.straat);
      if (r.postcode) zetVeld('postcode', r.postcode);
      if (r.gemeente) zetVeld('gemeente', r.gemeente);
    }
  });
  // Waarom verzenden nog niet kan: getoond als je over de knop gaat (Tom 8 dec).
  const [waarom, setWaarom] = React.useState([]);
  const VELDNAMEN = {
    bedrijfsnaam: 'Bedrijfsnaam', btwNummer: 'Btw nummer', voornaam: 'Voornaam', naam: 'Naam',
    email: 'Email', telefoon: 'Telefoon', straat: 'Straat en huisnummer', postcode: 'Postcode',
    gemeente: 'Gemeente of stad', vraag: 'Omschrijving van uw project'
  };
  const bepaalWaarom = el => {
    const form = el && el.closest ? el.closest('form') : null;
    const redenen = [];
    if (form) {
      const leeg = [];
      let emailFout = false;
      Array.prototype.forEach.call(form.querySelectorAll('input[name], textarea[name], select[name]'), veld => {
        if (!VELDNAMEN[veld.name] || veld.checkValidity()) return;
        if (veld.validity.valueMissing) leeg.push(t(VELDNAMEN[veld.name]));
        else if (veld.name === 'email') emailFout = true;
        else if (veld.name === 'telefoon') redenen.push(t('Het telefoonnummer is niet geldig.'));
      });
      if (leeg.length) redenen.push(t('Vul nog in') + ': ' + leeg.join(', ') + '.');
      if (emailFout) redenen.push(t('Het emailadres is nog niet volledig.'));
    }
    // Type aanvraag is verplicht (Tom 10 dec, TS-04 L25).
    if (!types.length) redenen.unshift(t('Kies minstens één type aanvraag.'));
    if (!akkoord) redenen.push(t('Vink het akkoord met het privacybeleid aan.'));
    setWaarom(redenen);
  };
  const typeOpties = [{
    value: 'poorten',
    label: 'Poorten'
  }, {
    value: 'overkappingen',
    label: 'Overkapping'
  }, {
    value: 'automatisatie',
    label: 'Automatisatie'
  }, {
    value: 'onderhoud',
    label: 'Onderhoud'
  }, {
    value: 'andere',
    label: 'Vraag'
  }];
  return /*#__PURE__*/React.createElement("div", {
    style: {
      background: 'var(--surface-ground)',
      color: 'var(--text-on-dark)'
    }
  }, /*#__PURE__*/React.createElement("section", {
    style: {
      padding: mobiel ? '48px 20px 72px' : '70px 44px 96px'
    }
  }, /*#__PURE__*/React.createElement("div", {
    style: {
      maxWidth: 1200,
      margin: '0 auto',
      display: 'grid',
      gridTemplateColumns: mobiel ? 'minmax(0, 1fr)' : '0.92fr 1.08fr',
      gap: mobiel ? 40 : 72,
      alignItems: 'start',
      minWidth: 0
    }
  }, /*#__PURE__*/React.createElement(Reveal, null, /*#__PURE__*/React.createElement(CoEyebrow, {
    dark: true,
    style: {
      marginBottom: 20
    }
  }, t('Contact')), /*#__PURE__*/React.createElement("h1", {
    style: {
      fontFamily: 'var(--font-display)',
      fontWeight: 500,
      fontSize: 54,
      color: 'var(--stone-100)',
      margin: 0,
      lineHeight: 1.03,
      letterSpacing: '-0.01em'
    }
  }, t('Bespreek uw project.')), /*#__PURE__*/React.createElement("p", {
    style: {
      fontFamily: 'var(--font-sans)',
      fontSize: 16.5,
      lineHeight: 1.7,
      color: 'var(--stone-300)',
      maxWidth: '42ch',
      marginTop: 22
    }
  }, t("Vertel kort waarnaar u op zoek bent. Heeft u al een bepaalde stijl of materiaalkeuze in gedachten? Voeg zeker de gewenste afmetingen toe en upload enkele foto's als u die beschikbaar heeft."), /*#__PURE__*/React.createElement("br", null), /*#__PURE__*/React.createElement("br", null), t('U ontvangt eerst een vrijblijvende prijsraming, zodat u meteen een idee heeft van het budget. Daarna plannen we samen een adviesgesprek met opmeting ter plaatse.')), /*#__PURE__*/React.createElement("div", {
    style: {
      marginTop: 42,
      display: 'flex',
      flexDirection: 'column',
      gap: 24
    }
  }, [['Atelier en showroom', 'Hombeeksesteenweg 164-166\n2800 Mechelen'], ['Telefoon', '+32 (0)15 432 111'], ['Email', 'info@poortland.be'], ['Openingsuren', 'Maandag tot vrijdag 9 tot 17 uur\nZaterdag 10 tot 16 uur\nBezoek de showroom bij voorkeur op afspraak']].map(([k, v]) => /*#__PURE__*/React.createElement("div", {
    key: k
  }, /*#__PURE__*/React.createElement("div", {
    style: {
      fontFamily: 'var(--font-label)',
      fontSize: 10,
      fontWeight: 600,
      letterSpacing: '0.2em',
      textTransform: 'uppercase',
      color: 'var(--accent-label, var(--accent))',
      marginBottom: 6
    }
  }, t(k)), /*#__PURE__*/React.createElement("div", {
    style: {
      fontFamily: 'var(--font-sans)',
      fontSize: 15,
      color: 'var(--stone-200)',
      whiteSpace: 'pre-line'
    }
  }, k === 'Telefoon' ? /*#__PURE__*/React.createElement("a", { href: 'tel:+3215432111', style: { color: 'inherit', textDecoration: 'none' } }, t(v)) : k === 'Email' ? /*#__PURE__*/React.createElement("a", { href: 'mailto:info@poortland.be', style: { color: 'inherit', textDecoration: 'none' } }, t(v)) : t(v)))))), /*#__PURE__*/React.createElement(Reveal, {
    delay: 90
  }, /*#__PURE__*/React.createElement("div", {
    style: {
      background: 'var(--forest-850)',
      borderRadius: 'var(--radius-lg)',
      padding: '36px 36px 40px',
      border: '1px solid var(--line-on-dark-soft)'
    }
  }, sent ? /*#__PURE__*/React.createElement("div", {
    style: {
      minHeight: 440,
      display: 'flex',
      flexDirection: 'column',
      alignItems: 'flex-start',
      justifyContent: 'center'
    }
  }, /*#__PURE__*/React.createElement("img", {
    src: "assets/mono-on-light.png",
    width: "44",
    height: "44",
    alt: "",
    style: {
      marginBottom: 22
    }
  }), /*#__PURE__*/React.createElement(CoEyebrow, {
    dark: true,
    style: {
      marginBottom: 14
    }
  }, t('Bedankt voor uw aanvraag')), /*#__PURE__*/React.createElement("h2", {
    style: {
      fontFamily: 'var(--font-display)',
      fontWeight: 500,
      fontSize: 34,
      color: 'var(--stone-100)',
      margin: 0,
      lineHeight: 1.1
    }
  }, t('Uw aanvraag is in behandeling.')), /*#__PURE__*/React.createElement("p", {
    style: {
      fontFamily: 'var(--font-sans)',
      fontSize: 15.5,
      lineHeight: 1.7,
      color: 'var(--stone-300)',
      marginTop: 14,
      maxWidth: '40ch'
    }
  }, t('Wij nemen binnen twee werkdagen persoonlijk contact op. U ontvangt eerst een vrijblijvende prijsraming; daarna plannen wij samen een adviesgesprek met opmeting bij u ter plaatse.')), /*#__PURE__*/React.createElement("div", {
    style: {
      marginTop: 28,
      display: 'flex',
      gap: 14,
      flexWrap: 'wrap'
    }
  }, /*#__PURE__*/React.createElement(CoButton, {
    variant: "primary",
    arrow: true,
    onClick: () => onNav('metalen')
  }, t('Bekijk onze modellen')), /*#__PURE__*/React.createElement(CoButton, {
    variant: "secondary",
    dark: true,
    onClick: () => {
      setSent(false);
      setTypes([]);
      setVelden({ postcode: '', gemeente: '', btwNummer: '' });
      setAkkoord(false);
      setBestand('');
      setTiming('');
      setFout('');
    }
  }, t('Nieuwe aanvraag')))) : /*#__PURE__*/React.createElement("form", {
    noValidate: true,
    ref: formRef,
    onChange: e => {
      const n = e.target && e.target.name;
      if (n === 'postcode' || n === 'gemeente' || n === 'btwNummer') { const w = e.target.value; setVelden(v => Object.assign({}, v, { [n]: w })); }
    },
    onSubmit: e => {
      e.preventDefault();
      if (!akkoord || bezig) return;
      if (window.plToonVeldfouten ? !window.plToonVeldfouten(e.currentTarget) : !e.currentTarget.reportValidity()) return;
      if (!types.length) {
        setFout(t('Kies minstens één type aanvraag.'));
        return;
      }
      if (klantType === 'bedrijf' && plBtw.ongeldig) {
        setFout(t('Dit btw nummer is niet gekend in VIES. Kijk het nummer na.'));
        if (window.plSchudVeld) window.plSchudVeld('btwNummer');
        return;
      }
      var fd = new FormData(e.currentTarget);
      var eind = (window.POORTLAND_ERP || {}).leadEndpoint;
      var vraag = fd.get('vraag') || '';
      if (!eind || !window.poortlandVerstuurLead) {
        setSent(true);
        return;
      }
      setBezig(true);
      setFout('');
      window.poortlandVerstuurLead({
        endpoint: eind,
        soort: 'contact',
        velden: {
          klantType: klantType,
          taal: taal,
          bedrijfsnaam: klantType === 'bedrijf' ? fd.get('bedrijfsnaam') || '' : '',
          btwNummer: klantType === 'bedrijf' ? fd.get('btwNummer') || '' : '',
          naam: fd.get('naam') || '',
          voornaam: fd.get('voornaam') || '',
          email: fd.get('email') || '',
          telefoon: fd.get('telefoon') || '',
          straat: fd.get('straat') || '',
          postcode: fd.get('postcode') || '',
          gemeente: fd.get('gemeente') || '',
          typeAanvraag: types.join(','),
          vraag: vraag
        },
        fotos: fd.getAll('fotos')
      }).then(function () {
        setSent(true);
      }).catch(function (err) {
        setFout(err && err.message || 'Versturen mislukt. Probeer later opnieuw of bel ons.');
      }).then(function () {
        setBezig(false);
      });
    },
    style: {
      display: 'flex',
      flexDirection: 'column',
      gap: 24
    }
  }, /*#__PURE__*/React.createElement("div", null, /*#__PURE__*/React.createElement("label", {
    style: {
      display: 'block',
      fontFamily: 'var(--font-label)',
      fontSize: 10,
      fontWeight: 600,
      letterSpacing: '0.2em',
      textTransform: 'uppercase',
      color: 'var(--accent-label, var(--accent))',
      marginBottom: 12
    }
  }, t('Type aanvraag'), " ", /*#__PURE__*/React.createElement("span", {
    style: {
      textTransform: 'none',
      letterSpacing: 0,
      color: 'var(--text-on-dark-muted)',
      fontWeight: 400
    }
  }, t('(meerdere mogelijk)'))), /*#__PURE__*/React.createElement("div", {
    // Keuzepillen die meegroeien met hun tekst en netjes doorlopen op de volgende regel,
    // zonder lege cel zoals in het raster van drie (Tom 8 dec).
    style: {
      display: 'flex',
      flexWrap: 'wrap',
      gap: 10,
      marginBottom: 12
    }
  }, typeOpties.map(o => {
    const aan = types.indexOf(o.value) !== -1;
    return /*#__PURE__*/React.createElement("button", {
      type: "button",
      key: o.value,
      onClick: () => setTypes(prev => aan ? prev.filter(v => v !== o.value) : prev.concat(o.value)),
      "aria-pressed": aan,
      style: {
        display: 'inline-flex',
        alignItems: 'center',
        gap: 10,
        flex: '1 1 auto',
        minWidth: 140,
        justifyContent: 'flex-start',
        textAlign: 'left',
        fontFamily: 'var(--font-sans)',
        fontSize: 15,
        fontWeight: aan ? 600 : 400,
        cursor: 'pointer',
        padding: '12px 18px',
        borderRadius: 'var(--radius-md)',
        transition: 'background-color var(--dur) var(--ease-out), border-color var(--dur) var(--ease-out), color var(--dur) var(--ease-out), box-shadow var(--dur) var(--ease-out), transform var(--dur) var(--ease-out)',
        background: aan ? 'rgba(138,106,60,0.08)' : '#fff',
        color: 'var(--text-body)',
        border: '1px solid ' + (aan ? 'var(--bronze-500)' : 'var(--line-on-light)')
      }
    }, /*#__PURE__*/React.createElement("span", {
      "aria-hidden": "true",
      style: {
        flex: '0 0 auto',
        width: 18,
        height: 18,
        borderRadius: 4,
        border: '2px solid ' + (aan ? 'var(--bronze-500)' : 'var(--line-on-light)'),
        background: aan ? 'var(--bronze-500)' : 'transparent',
        color: '#fff',
        display: 'inline-flex',
        alignItems: 'center',
        justifyContent: 'center',
        fontSize: 12,
        fontWeight: 700,
        lineHeight: 1
      }
    }, aan ? '\u2713' : ''), t(o.label));
  }))), /*#__PURE__*/React.createElement("div", null, /*#__PURE__*/React.createElement("label", {
    style: {
      display: 'block',
      fontFamily: 'var(--font-label)',
      fontSize: 10,
      fontWeight: 600,
      letterSpacing: '0.2em',
      textTransform: 'uppercase',
      color: 'var(--accent-label, var(--accent))',
      marginBottom: 12
    }
  }, t('Type klant')), /*#__PURE__*/React.createElement("div", {
    style: {
      display: 'flex',
      gap: 4,
      padding: 4,
      borderRadius: 'var(--radius-sm)',
      border: '1px solid var(--line-on-dark)'
    }
  }, ['particulier', 'bedrijf'].map(kt => /*#__PURE__*/React.createElement("button", {
    type: "button",
    key: kt,
    onClick: () => setKlantType(kt),
    style: {
      flex: 1,
      padding: '10px 12px',
      borderRadius: 4,
      border: 0,
      cursor: 'pointer',
      fontFamily: 'var(--font-sans)',
      fontSize: 15,
      fontWeight: 600,
      transition: 'background-color var(--dur) var(--ease-out), border-color var(--dur) var(--ease-out), color var(--dur) var(--ease-out), box-shadow var(--dur) var(--ease-out), transform var(--dur) var(--ease-out)',
      background: klantType === kt ? 'var(--accent)' : 'transparent',
      color: klantType === kt ? '#fff' : 'var(--stone-200)'
    }
  }, kt === 'particulier' ? t('Particulier') : t('Bedrijf'))))), klantType === 'bedrijf' ? /*#__PURE__*/React.createElement("div", {
    style: {
      display: 'grid',
      gridTemplateColumns: mobiel ? 'minmax(0, 1fr)' : '1fr 1fr',
      gap: mobiel ? 16 : 24
    }
  }, /*#__PURE__*/React.createElement(CoInput, {
    label: t('Bedrijfsnaam'),
    name: "bedrijfsnaam",
    dark: true,
    placeholder: t('Uw bedrijfsnaam'),
    required: true
  }), /*#__PURE__*/React.createElement(CoInput, {
    label: t('Btw nummer'),
    name: "btwNummer",
    dark: true,
    placeholder: "BE 0123 456 789",
    required: true
  })) : null, klantType === 'bedrijf' ? window.plBtwStatus(plBtw, false) : null, /*#__PURE__*/React.createElement("div", {
    style: {
      display: 'grid',
      gridTemplateColumns: mobiel ? 'minmax(0, 1fr)' : '1fr 1fr',
      gap: mobiel ? 16 : 24
    }
  }, /*#__PURE__*/React.createElement(CoInput, {
    label: t('Voornaam'),
    name: "voornaam",
    autoComplete: "given-name",
    dark: true,
    placeholder: '',
    required: true
  }), /*#__PURE__*/React.createElement(CoInput, {
    label: t('Naam'),
    name: "naam",
    autoComplete: "family-name",
    dark: true,
    placeholder: '',
    required: true
  })), /*#__PURE__*/React.createElement("div", {
    style: {
      display: 'grid',
      gridTemplateColumns: mobiel ? 'minmax(0, 1fr)' : '1fr 1fr',
      gap: mobiel ? 16 : 24
    }
  }, /*#__PURE__*/React.createElement(CoInput, {
    label: t('Email'),
    name: "email",
    autoComplete: "email",
    dark: true,
    type: "email",
    placeholder: "",
    required: true
  }), /*#__PURE__*/React.createElement(CoInput, {
    label: t('Telefoon'),
    name: "telefoon",
    autoComplete: "tel",
    dark: true,
    type: "tel",
    pattern: window.PL_TELEFOON_PATROON,
    placeholder: "",
    required: true
  })), /*#__PURE__*/React.createElement(CoInput, {
    label: t('Straat en huisnummer'),
    name: "straat",
    autoComplete: "address-line1",
    dark: true,
    placeholder: ''
  }),
  /* Postcode en gemeente ontbraken, waardoor bezoekers ze bij de straat of in
     de omschrijving typten (gemeld 2026-11-09). */
  /*#__PURE__*/React.createElement("div", {
    style: {
      display: 'grid',
      gridTemplateColumns: mobiel ? 'minmax(0, 1fr)' : '160px 1fr',
      gap: mobiel ? 16 : 24
    }
  }, /*#__PURE__*/React.createElement(CoInput, {
    label: t('Postcode'),
    name: "postcode",
    autoComplete: "postal-code",
    dark: true,
    inputMode: "numeric",
    placeholder: ""
  }), /*#__PURE__*/React.createElement(CoInput, {
    label: t('Gemeente of stad'),
    name: "gemeente",
    autoComplete: "address-level2",
    dark: true,
    placeholder: ''
  })), window.plGemeenteKeuze(plPc, velden.gemeente, false), window.plTaalKeuze(taal, setTaal), /*#__PURE__*/React.createElement(CoInput, {
    label: t('Omschrijving van uw project'),
    name: "vraag",
    dark: true,
    as: "textarea",
    placeholder: ''
  }), /*#__PURE__*/React.createElement("div", {
    style: {
      display: 'flex',
      flexDirection: 'column',
      gap: 8
    }
  }, /*#__PURE__*/React.createElement("div", {
    style: {
      display: 'flex',
      alignItems: 'center',
      gap: 8,
      flexWrap: 'wrap'
    }
  }, /*#__PURE__*/React.createElement(VeldLabel, null, "Foto's toevoegen"), /*#__PURE__*/React.createElement("span", {
    style: {
      background: 'var(--accent)',
      color: '#fff',
      fontFamily: 'var(--font-label)',
      fontSize: 10,
      fontWeight: 700,
      letterSpacing: '0.1em',
      textTransform: 'uppercase',
      padding: '3px 8px',
      borderRadius: 999
    }
  }, t('Sterk aangeraden'))), /*#__PURE__*/React.createElement("p", {
    style: {
      fontFamily: 'var(--font-sans)',
      fontSize: 13.5,
      lineHeight: 1.55,
      color: 'var(--stone-300)',
      margin: '-2px 0 2px'
    }
  }, t('')), /*#__PURE__*/React.createElement("label", {
    style: {
      position: 'relative',
      display: 'flex',
      alignItems: 'center',
      justifyContent: 'space-between',
      gap: 12,
      border: '2px dashed var(--accent)',
      borderRadius: 'var(--radius-sm)',
      background: 'rgba(198,163,107,0.08)',
      padding: '16px',
      cursor: 'pointer'
    }
  }, /*#__PURE__*/React.createElement("span", {
    style: {
      fontFamily: 'var(--font-sans)',
      fontSize: 14,
      color: bestand ? 'var(--stone-200)' : 'var(--text-on-dark-faint)'
    }
  }, bestand || t('Sleep een foto van de plek of het schetsontwerp hierheen')), /*#__PURE__*/React.createElement("span", {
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
    name: "fotos",
    accept: "image/*",
    multiple: true,
    onChange: e => setBestand(e.target.files && e.target.files.length ? `${e.target.files.length} ${t('bestand(en) geselecteerd')}` : ''),
    style: {
      /* Hallmark polish: visually hidden but reachable by keyboard (was display: none). */
      position: 'absolute',
      width: 1,
      height: 1,
      opacity: 0,
      overflow: 'hidden'
    }
  }))), /*#__PURE__*/React.createElement("label", {
    style: {
      position: 'relative',
      display: 'flex',
      alignItems: 'flex-start',
      gap: 12,
      cursor: 'pointer'
    }
  }, /*#__PURE__*/React.createElement("span", {
    onClick: e => {
      e.preventDefault();
      setAkkoord(!akkoord);
    },
    style: {
      width: 20,
      height: 20,
      flex: '0 0 auto',
      marginTop: 1,
      borderRadius: 3,
      border: `1.5px solid ${akkoord ? 'var(--bronze-500)' : 'var(--line-on-dark)'}`,
      background: akkoord ? 'var(--bronze-500)' : 'transparent',
      display: 'inline-flex',
      alignItems: 'center',
      justifyContent: 'center',
      color: 'var(--forest-950)',
      fontSize: 12,
      fontWeight: 700,
      transition: 'background-color var(--dur) var(--ease-out), border-color var(--dur) var(--ease-out), color var(--dur) var(--ease-out), box-shadow var(--dur) var(--ease-out), transform var(--dur) var(--ease-out)'
    }
  }, akkoord ? '✓' : ''), /*#__PURE__*/React.createElement("input", {
    type: "checkbox",
    required: true,
    checked: akkoord,
    onChange: e => setAkkoord(e.target.checked),
    style: {
      /* Hallmark polish: visually hidden but reachable by keyboard (was display: none). */
      position: 'absolute',
      width: 1,
      height: 1,
      opacity: 0,
      overflow: 'hidden'
    }
  }), /*#__PURE__*/React.createElement("span", {
    style: {
      fontFamily: 'var(--font-sans)',
      fontSize: 13,
      lineHeight: 1.55,
      color: 'var(--stone-300)'
    }
  }, t('Ik ga akkoord met de verwerking van mijn gegevens om mijn aanvraag te behandelen, volgens het privacybeleid.'))), fout ? /*#__PURE__*/React.createElement("div", {
    role: "alert",
    style: {
      fontFamily: 'var(--font-sans)',
      fontSize: 13.5,
      color: 'var(--accent-rust)'
    }
  }, fout) : null, /*#__PURE__*/React.createElement("div", {
    style: {
      display: 'flex',
      alignItems: 'center',
      justifyContent: 'space-between',
      gap: 16,
      marginTop: 4,
      flexWrap: 'wrap'
    }
  }, /*#__PURE__*/React.createElement("span", {
    style: {
      fontFamily: 'var(--font-sans)',
      fontSize: 12,
      color: 'var(--text-on-dark-faint)'
    }
  }, t('')), /*#__PURE__*/React.createElement("span", {
    style: { position: 'relative', display: 'inline-block' },
    onMouseEnter: e => bepaalWaarom(e.currentTarget),
    onTouchStart: e => bepaalWaarom(e.currentTarget),
    onMouseLeave: () => setWaarom([])
  }, waarom.length && !bezig ? /*#__PURE__*/React.createElement("div", {
    role: "tooltip",
    style: {
      position: 'absolute',
      right: 0,
      bottom: 'calc(100% + 10px)',
      width: 300,
      maxWidth: '80vw',
      padding: '12px 14px',
      background: 'var(--surface-paper, #fbf8f1)',
      border: '1px solid var(--bronze-500)',
      borderRadius: 'var(--radius-md)',
      boxShadow: 'var(--shadow-lg)',
      fontFamily: 'var(--font-sans)',
      fontSize: 13.5,
      lineHeight: 1.45,
      color: 'var(--text-body)',
      textAlign: 'left',
      zIndex: 5
    }
  }, /*#__PURE__*/React.createElement("div", {
    style: { fontWeight: 600, marginBottom: 4 }
  }, t('Nog niet klaar om te verzenden')), waarom.map((r, i) => /*#__PURE__*/React.createElement("div", { key: i }, r))) : null, /*#__PURE__*/React.createElement(CoButton, {
    variant: "primary",
    arrow: true,
    as: "button",
    type: "submit",
    disabled: !akkoord || bezig
  }, bezig ? t('Bezig met verzenden') : t('Verstuur aanvraag'))))))))));
}
window.ContactNL = ContactNL;
})();
