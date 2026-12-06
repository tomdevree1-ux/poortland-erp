using System.Globalization;
using Poortland.Api.Data;
using QuestPDF.Fluent;
using QuestPDF.Helpers;
using QuestPDF.Infrastructure;

namespace Poortland.Api.Domein;

public record Bedrijfsgegevens(string Naam, string Straat, string Postcode, string Gemeente,
    string Telefoon, string Btw);

// De goedgekeurde offertelayout (Poortland offerte layout.pdf) als generator.
// Huisstijl: papier van rand tot rand, Cormorant koppen, bronzen accenten.
public class OffertePdfService
{
    const string Papier = "#FAF6EE";
    const string Vlak = "#FFFDF8";
    const string Inkt = "#141C15";
    const string Body = "#222E24";
    const string Gedempt = "#6E6450";
    const string Vaag = "#9C8E72";
    const string Brons = "#A6824C";
    const string BronsDiep = "#8A6A3C";
    const string LijnZacht = "#12141C15";
    const string Hairline = "#73A6824C";
    const string Serif = "Cormorant";
    const string Sans = "Hanken Grotesk";

    /* Bedragen in Belgische notatie (€ 2.000,00). Zelf opgebouwd in plaats van nl-BE,
       zodat het ook werkt als de server zonder taalgegevens draait (invariant modus). */
    static readonly CultureInfo Belgisch = MaakBelgisch();
    static CultureInfo MaakBelgisch()
    {
        var c = (CultureInfo)CultureInfo.InvariantCulture.Clone();
        c.NumberFormat.NumberDecimalSeparator = ",";
        c.NumberFormat.NumberGroupSeparator = ".";
        return c;
    }

    public byte[] Genereer(Offerte offerte, Bedrijfsgegevens bedrijf, string voorwaarden, int voorschotPct,
        IReadOnlyList<byte[]>? fotos = null, Klant? ontvanger = null)
    {
        // De opmaak (lambda's) loopt synchroon binnen GeneratePdf op deze thread.
        var vorige = CultureInfo.CurrentCulture;
        CultureInfo.CurrentCulture = Belgisch;
        try { return GenereerIntern(offerte, bedrijf, voorwaarden, voorschotPct, fotos, ontvanger); }
        finally { CultureInfo.CurrentCulture = vorige; }
    }

    byte[] GenereerIntern(Offerte offerte, Bedrijfsgegevens bedrijf, string voorwaarden, int voorschotPct,
        IReadOnlyList<byte[]>? fotos, Klant? ontvanger)
    {
        // Ontvanger: de eindklant of de opdrachtgever volgens het project (migratie 0064).
        var klant = ontvanger ?? offerte.Project?.Klant;
        // Zolang er geen dossier is (raming of offerte op de lead, TS-04 sectie 11)
        // komen de gegevens van de lead op het document.
        var lead = klant is null ? offerte.Lead : null;
        var pVoornaam = klant?.Voornaam ?? lead?.Voornaam;
        var pNaam = klant?.Naam ?? lead?.Naam;
        var pBedrijf = klant?.Bedrijfsnaam ?? lead?.Bedrijfsnaam;
        var pStraat = klant?.Straat ?? lead?.Straat;
        var pPostcode = klant?.Postcode ?? lead?.Postcode;
        var pGemeente = klant?.Gemeente ?? lead?.Gemeente;
        var pTelefoon = klant?.Telefoon ?? lead?.Telefoon;
        var pBtw = klant?.BtwNummer ?? lead?.BtwNummer;
        var heeftPartij = klant is not null || lead is not null;
        // Bedrijfsklant: de bedrijfsnaam voorop met de contactpersoon als t.a.v.-regel.
        var klantPersoon = heeftPartij ? ($"{pVoornaam} {pNaam}").Trim() : "";
        var klantNaam = !heeftPartij ? "—"
            : (!string.IsNullOrWhiteSpace(pBedrijf) ? pBedrijf : klantPersoon);
        var klantTav = !string.IsNullOrWhiteSpace(pBedrijf) && klantPersoon.Length > 0
            ? $"T.a.v. {klantPersoon}" : "";
        var leadWerf = lead is null ? null : string.Join(", ", new[] { lead.Straat,
            string.Join(" ", new[] { lead.Postcode, lead.Gemeente }.Where(x => !string.IsNullOrWhiteSpace(x))) }
            .Where(x => !string.IsNullOrWhiteSpace(x)));
        var regels = offerte.Regels.Where(r => r.VerwijderdOp == null).OrderBy(r => r.Volgnummer).ToList();
        var producten = regels.Where(r => r.Soort == "product" || r.Soort == "vrij").ToList();
        var opties = regels.Where(r => r.Soort == "optie" || r.Soort == "accessoire").ToList();
        var subtotaal = Prijsmotor.Rond(regels.Sum(r => r.Totaal));
        var korting = Prijsmotor.Rond(subtotaal - offerte.TotaalExclBtw);
        var perTarief = Prijsmotor.Totalen(
            regels.Select(r => (r.Totaal, r.Btw)).ToList(),
            offerte.KortingPercentage, offerte.KortingBedrag).perTarief;
        var voorschot = Prijsmotor.Rond(offerte.TotaalInclBtw * voorschotPct / 100m);
        // Prijsraming: opgemaakt zonder plaatsbezoek, dus met een duidelijk
        // voorbehoud. Btw verlegd: de medecontractant draagt de btw af.
        var isRaming = offerte.Soort == OfferteSoort.Prijsraming;
        var btwVerlegd = offerte.BtwVerlegd;

        return Document.Create(document =>
        {
        document.Page(pagina =>
        {
            pagina.Size(PageSizes.A4);
            pagina.MarginHorizontal(46);
            pagina.MarginVertical(34);
            pagina.PageColor(Papier);
            pagina.DefaultTextStyle(t => t.FontFamily(Sans).FontSize(9).FontColor(Body));

            pagina.Header().Column(kop =>
            {
                kop.Item().Row(rij =>
                {
                    rij.RelativeItem().Row(merk =>
                    {
                        merk.ConstantItem(42).Height(42).Border(1.4f).BorderColor(Inkt)
                            .Padding(3).Border(1).BorderColor("#4D141C15")
                            .AlignCenter().AlignMiddle()
                            .Text("P").FontFamily(Serif).SemiBold().FontSize(19).FontColor(Inkt);
                        merk.ConstantItem(12);
                        merk.RelativeItem().AlignMiddle().Column(tekst =>
                        {
                            tekst.Item().Text("POORTLAND").FontSize(12).SemiBold().LetterSpacing(0.28f).FontColor(Inkt);
                            tekst.Item().PaddingTop(2).Text("POORTEN EN OVERKAPPINGEN").FontSize(5.5f).LetterSpacing(0.22f).FontColor(Gedempt);
                            tekst.Item().PaddingTop(1).Text("OP MAAT").FontSize(5.5f).LetterSpacing(0.22f).FontColor(Gedempt);
                        });
                    });
                    rij.ConstantItem(170).AlignRight().Column(gegevens =>
                    {
                        gegevens.Item().AlignRight().Text(bedrijf.Naam).FontSize(8).SemiBold().FontColor(Inkt);
                        gegevens.Item().AlignRight().Text(bedrijf.Straat).FontSize(7.5f).FontColor(Gedempt);
                        gegevens.Item().AlignRight().Text($"{bedrijf.Postcode} {bedrijf.Gemeente}").FontSize(7.5f).FontColor(Gedempt);
                        gegevens.Item().AlignRight().Text($"Tel. {bedrijf.Telefoon}").FontSize(7.5f).FontColor(Gedempt);
                        gegevens.Item().AlignRight().Text($"Btw {bedrijf.Btw}").FontSize(7.5f).FontColor(Gedempt);
                    });
                });
                kop.Item().PaddingTop(14).LineHorizontal(1).LineColor(Hairline);
            });

            pagina.Content().PaddingTop(12).Column(inhoud =>
            {
                inhoud.Spacing(12);

                inhoud.Item().Column(titel =>
                {
                    titel.Item().Text(isRaming ? "VRIJBLIJVENDE RAMING · NOG GEEN OPMETING" : "VRIJBLIJVENDE PRIJSOPGAVE")
                        .FontSize(7.5f).Bold().LetterSpacing(0.22f).FontColor(BronsDiep);
                    titel.Item().Text(isRaming ? "Prijsraming" : "Offerte").FontFamily(Serif).FontSize(26).Medium().FontColor(Inkt);
                });

                inhoud.Item().Background(Vlak).Border(1).BorderColor(LijnZacht).Padding(10).Row(meta =>
                {
                    void MetaCel(QuestPDF.Infrastructure.IContainer cel, string label, string waarde)
                    {
                        cel.Column(k =>
                        {
                            k.Item().Text(label).FontSize(6.5f).Bold().LetterSpacing(0.16f).FontColor(Gedempt);
                            k.Item().PaddingTop(2).Text(waarde).FontSize(8.5f).SemiBold().FontColor(Inkt);
                        });
                    }
                    MetaCel(meta.RelativeItem(), "NUMMER", offerte.Nummer);
                    MetaCel(meta.RelativeItem(), "DATUM", $"{offerte.OfferteDatum:dd/MM/yyyy}");
                    MetaCel(meta.RelativeItem(), "VERSIE", $"v{offerte.VersieOfferte}");
                    MetaCel(meta.RelativeItem(), "GELDIG TOT", $"{offerte.GeldigTot:dd/MM/yyyy}");
                });

                inhoud.Item().Row(partijen =>
                {
                    void Partij(QuestPDF.Infrastructure.IContainer vak, string label, IEnumerable<string> regels)
                    {
                        vak.Background(Vlak).Border(1).BorderColor(LijnZacht).Padding(11).Column(k =>
                        {
                            k.Item().Text(label).FontSize(7.5f).Bold().LetterSpacing(0.22f).FontColor(BronsDiep);
                            k.Item().PaddingTop(5).Column(binnen =>
                            {
                                foreach (var regel in regels.Where(r => !string.IsNullOrWhiteSpace(r)))
                                    binnen.Item().Text(regel).FontSize(8.5f).LineHeight(1.4f);
                            });
                        });
                    }
                    Partij(partijen.RelativeItem(), "KLANT", new[]
                    {
                        klantNaam,
                        klantTav,
                        pStraat ?? "",
                        $"{pPostcode} {pGemeente}".Trim(),
                        pTelefoon ?? "",
                        string.IsNullOrWhiteSpace(pBtw) ? "" : $"Btw {pBtw}"
                    });
                    partijen.ConstantItem(14);
                    Partij(partijen.RelativeItem(), "WERF", new[]
                    {
                        offerte.Project?.Werfadres ?? (string.IsNullOrWhiteSpace(leadWerf) ? "—" : leadWerf),
                        offerte.Project?.Omschrijving ?? lead?.EersteVraag ?? "",
                        // De klant miste een aanduiding van het model (feedback 2026-09-13).
                        string.IsNullOrWhiteSpace(offerte.Model) ? "" : $"Model: {offerte.Model}"
                    });
                });

                inhoud.Item().Table(tabel =>
                {
                    tabel.ColumnsDefinition(kolommen =>
                    {
                        kolommen.ConstantColumn(22);
                        kolommen.RelativeColumn();
                        kolommen.ConstantColumn(48);
                        kolommen.ConstantColumn(52);
                        kolommen.ConstantColumn(64);
                        kolommen.ConstantColumn(30);
                        kolommen.ConstantColumn(64);
                    });
                    tabel.Header(hoofd =>
                    {
                        void Kop(string tekst, bool rechts = false, float links = 0)
                        {
                            var cel = hoofd.Cell().BorderBottom(1.2f).BorderColor(Inkt).PaddingBottom(4).PaddingLeft(links);
                            (rechts ? cel.AlignRight() : cel)
                                .Text(tekst).FontSize(6.8f).Bold().LetterSpacing(0.14f).FontColor(Gedempt);
                        }
                        Kop("NR"); Kop("OMSCHRIJVING"); Kop("AANTAL", true); Kop("EENHEID", links: 8);
                        Kop("EENHEIDSPRIJS", true); Kop("BTW", true); Kop("TOTAAL", true);
                    });

                    var nummer = 1;
                    void Regel(Offerteregel r, string label)
                    {
                        tabel.Cell().BorderBottom(1).BorderColor(LijnZacht).PaddingVertical(6)
                            .Text(label).FontSize(8.5f);
                        tabel.Cell().BorderBottom(1).BorderColor(LijnZacht).PaddingVertical(6).PaddingRight(8)
                            .Column(cel =>
                            {
                                cel.Item().Text(r.Omschrijving).FontSize(8.5f);
                                // Extra technische info, bijvoorbeeld de gebruikte profielen.
                                if (!string.IsNullOrWhiteSpace(r.Detail))
                                    cel.Item().PaddingTop(2).Text(r.Detail).FontSize(7.5f)
                                        .FontColor(Gedempt).LineHeight(1.35f);
                                // Korting per lijn, zoals ingegeven (procent of bedrag).
                                if (r.KortingBedrag > 0)
                                    cel.Item().PaddingTop(2).Text(r.KortingSoort == "procent"
                                            ? $"Korting {r.KortingWaarde:0.##}% (− € {r.KortingBedrag:N2})"
                                            : $"Korting − € {r.KortingBedrag:N2}")
                                        .FontSize(7.5f).FontColor(BronsDiep);
                            });
                        tabel.Cell().BorderBottom(1).BorderColor(LijnZacht).PaddingVertical(6).AlignRight()
                            .Text($"{r.Aantal:0.##}").FontSize(8.5f);
                        tabel.Cell().BorderBottom(1).BorderColor(LijnZacht).PaddingVertical(6).PaddingLeft(8)
                            .Text(EenheidTekst(r.Eenheid)).FontSize(8.5f).FontColor(Gedempt);
                        tabel.Cell().BorderBottom(1).BorderColor(LijnZacht).PaddingVertical(6).AlignRight()
                            .Text($"€ {r.Eenheidsprijs:N2}").FontSize(8.5f);
                        tabel.Cell().BorderBottom(1).BorderColor(LijnZacht).PaddingVertical(6).AlignRight()
                            .Text(btwVerlegd ? "vl." : $"{Prijsmotor.Percentage(r.Btw):0}%")
                            .FontSize(8).FontColor(Gedempt);
                        tabel.Cell().BorderBottom(1).BorderColor(LijnZacht).PaddingVertical(6).AlignRight()
                            .Text($"€ {r.Totaal:N2}").FontSize(8.5f);
                    }
                    foreach (var r in producten) Regel(r, $"{nummer++}");
                    if (opties.Count > 0)
                    {
                        tabel.Cell().ColumnSpan(7).PaddingTop(10).PaddingBottom(2)
                            .Text("OPTIES EN ALTERNATIEVEN").FontSize(7.5f).Bold().LetterSpacing(0.22f).FontColor(BronsDiep);
                        var letter = 'a';
                        foreach (var r in opties) Regel(r, $"{letter++}");
                    }
                });

                inhoud.Item().Row(onder =>
                {
                    onder.RelativeItem().Column(vw =>
                    {
                        // Opmerking op offerteniveau (Tom 2026-12-06).
                        if (!string.IsNullOrWhiteSpace(offerte.Opmerking))
                        {
                            vw.Item().Text("OPMERKING").FontSize(7.5f).Bold().LetterSpacing(0.22f).FontColor(BronsDiep);
                            vw.Item().PaddingTop(5).PaddingBottom(10).Text(offerte.Opmerking).FontSize(8).FontColor(Body).LineHeight(1.5f);
                        }
                        vw.Item().Text("VOORWAARDEN").FontSize(7.5f).Bold().LetterSpacing(0.22f).FontColor(BronsDiep);
                        if (isRaming)
                            vw.Item().PaddingTop(5)
                                .Text("Dit is een vrijblijvende raming zonder plaatsbezoek. De definitieve prijs volgt in een offerte na opmeting ter plaatse of op basis van het plan van de architect.")
                                .FontSize(7.5f).FontColor(BronsDiep).LineHeight(1.5f);
                        vw.Item().PaddingTop(5).Text(voorwaarden).FontSize(7.5f).FontColor(Gedempt).LineHeight(1.5f);
                        if (btwVerlegd)
                            vw.Item().PaddingTop(4)
                                .Text("Btw verlegd. Bij gebrek aan schriftelijke betwisting binnen een termijn van één maand na de ontvangst van de factuur, wordt de klant geacht te erkennen dat hij een belastingplichtige is gehouden tot de indiening van periodieke aangiften. Als die voorwaarde niet vervuld is, is de klant ten aanzien van die voorwaarde aansprakelijk voor de betaling van de verschuldigde belasting, interesten en geldboeten.")
                                .FontSize(7).FontColor(Gedempt).LineHeight(1.4f);
                    });
                    onder.ConstantItem(14);
                    onder.ConstantItem(180).Background(Vlak).Border(1).BorderColor(LijnZacht).Padding(11).Column(totalen =>
                    {
                        void TotaalRij(string label, decimal bedrag)
                        {
                            totalen.Item().PaddingVertical(2).Row(r =>
                            {
                                r.RelativeItem().Text(label).FontSize(8).FontColor(Gedempt);
                                r.ConstantItem(70).AlignRight().Text($"€ {bedrag:N2}").FontSize(8).FontColor(Body);
                            });
                        }
                        TotaalRij("Subtotaal", subtotaal);
                        if (korting > 0) TotaalRij("Korting", -korting);
                        TotaalRij("Totaal excl. btw", offerte.TotaalExclBtw);
                        if (btwVerlegd)
                            totalen.Item().PaddingVertical(2)
                                .Text("Btw verlegd naar de medecontractant").FontSize(7.5f).FontColor(Gedempt);
                        else
                            foreach (var (tarief, bedragen) in perTarief.OrderBy(p => p.Key))
                                TotaalRij($"Btw {Prijsmotor.Percentage(tarief):0}%", bedragen.btw);
                        totalen.Item().PaddingTop(4).BorderTop(1.2f).BorderColor(Inkt).PaddingTop(5).Row(eind =>
                        {
                            eind.RelativeItem().AlignMiddle().Text("TOTAAL INCL. BTW").FontSize(7.5f).Bold().LetterSpacing(0.1f).FontColor(Inkt);
                            eind.ConstantItem(78).AlignRight().Text($"€ {offerte.TotaalInclBtw:N2}")
                                .FontFamily(Serif).SemiBold().FontSize(14).FontColor(BronsDiep);
                        });
                        totalen.Item().PaddingTop(5).Row(vs =>
                        {
                            vs.RelativeItem().Text($"Voorschot bij bestelling ({voorschotPct}%)").FontSize(7).FontColor(Gedempt);
                            vs.ConstantItem(60).AlignRight().Text($"€ {voorschot:N2}").FontSize(7).FontColor(Gedempt);
                        });
                    });
                });

                inhoud.Item().PaddingTop(4).Row(goedkeuring =>
                {
                    void Tekenvak(QuestPDF.Infrastructure.IContainer vak, string label)
                    {
                        vak.Background(Vlak).Border(1).BorderColor("#24141C15").Padding(11).MinHeight(54).Column(k =>
                        {
                            k.Item().Text(label).FontSize(6.8f).Bold().LetterSpacing(0.14f).FontColor(Gedempt);
                            // Vaste ruimte voor de handtekening. Extend() rekte het vak tot het einde
                            // van de pagina, waardoor het naar een tweede blad afbrak (audit 2026-12-06).
                            k.Item().Height(40);
                            k.Item().BorderTop(1).BorderColor("#24141C15").PaddingTop(3).Row(r =>
                            {
                                r.RelativeItem().Text("Handtekening").FontSize(6.5f).FontColor(Vaag);
                                r.RelativeItem().AlignRight().Text("Datum").FontSize(6.5f).FontColor(Vaag);
                            });
                        });
                    }
                    Tekenvak(goedkeuring.RelativeItem(), "VOOR AKKOORD · DE KLANT");
                    goedkeuring.ConstantItem(14);
                    Tekenvak(goedkeuring.RelativeItem(), $"{bedrijf.Naam.ToUpperInvariant()} · DE ZAAKVOERDER");
                });

                inhoud.Item().PaddingTop(6)
                    .Text("Door dit document te ondertekenen bevestigt de klant kennis genomen te hebben van de verkoopsvoorwaarden en ze te aanvaarden.")
                    .FontSize(7).FontColor(Gedempt).LineHeight(1.4f);
            });

            pagina.Footer().PaddingTop(8).Row(voet =>
            {
                voet.RelativeItem().Text($"{bedrijf.Naam} · {bedrijf.Gemeente}").FontSize(6.5f).FontColor(Vaag);
                voet.RelativeItem().AlignRight().Text(t =>
                {
                    t.DefaultTextStyle(s => s.FontSize(6.5f).FontColor(Vaag));
                    t.Span($"{offerte.Nummer} · blad ");
                    t.CurrentPageNumber();
                    t.Span(" van ");
                    t.TotalPages();
                });
            });
        });

        // Foto's op een eigen pagina, twee per rij (Tom 2026-12-06).
        if (fotos is { Count: > 0 })
            document.Page(fp =>
            {
                fp.Size(PageSizes.A4);
                fp.MarginHorizontal(46);
                fp.MarginVertical(34);
                fp.PageColor(Papier);
                fp.DefaultTextStyle(t => t.FontFamily(Sans).FontSize(9).FontColor(Body));
                fp.Content().Column(k =>
                {
                    k.Spacing(12);
                    k.Item().Text("FOTO'S").FontSize(7.5f).Bold().LetterSpacing(0.22f).FontColor(BronsDiep);
                    for (var i = 0; i < fotos.Count; i += 2)
                    {
                        var links = fotos[i];
                        var rechts = i + 1 < fotos.Count ? fotos[i + 1] : null;
                        k.Item().Row(rij =>
                        {
                            rij.Spacing(12);
                            rij.RelativeItem().Height(230).AlignCenter().AlignMiddle().Image(links).FitArea();
                            if (rechts is not null) rij.RelativeItem().Height(230).AlignCenter().AlignMiddle().Image(rechts).FitArea();
                            else rij.RelativeItem();
                        });
                    }
                });
                fp.Footer().PaddingTop(8).AlignRight().Text(t =>
                {
                    t.DefaultTextStyle(st => st.FontSize(6.5f).FontColor(Vaag));
                    t.Span($"{offerte.Nummer} · blad ");
                    t.CurrentPageNumber();
                    t.Span(" van ");
                    t.TotalPages();
                });
            });
        }).GeneratePdf();
    }

    static string EenheidTekst(ArtikelEenheid eenheid) => eenheid switch
    {
        ArtikelEenheid.LopendeMeter => "lm",
        ArtikelEenheid.VierkanteMeter => "m2",
        _ => "stuk"
    };
}
