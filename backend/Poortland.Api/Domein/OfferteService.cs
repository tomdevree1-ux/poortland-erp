using Microsoft.EntityFrameworkCore;
using Poortland.Api.Adapters;
using Poortland.Api.Auth;
using Poortland.Api.Data;

namespace Poortland.Api.Domein;

public record RegelInvoer(string Soort, Guid? ArtikelId, string Omschrijving, decimal Aantal,
    ArtikelEenheid Eenheid, decimal Eenheidsprijs, decimal KortingBedrag, BtwTarief Btw, string? Detail = null,
    string? KortingSoort = null, decimal? KortingWaarde = null, Guid? Groep = null);
public record OfferteInvoer(List<RegelInvoer> Regels, decimal KortingPercentage, decimal KortingBedrag,
    DateOnly? GeldigTot, OfferteSoort? Soort = null, bool? BtwVerlegd = null, string? Model = null,
    DateOnly? OfferteDatum = null, int? GeldigheidDagen = null, string? Opmerking = null,
    List<VoorstelItem>? Projectvoorstel = null);
public record OfferteFoto(Guid Id, string Bestandsnaam, string Url);

public class OfferteService(
    PoortlandDbContext db, ClaimsContext claims, InstellingenService instellingen,
    OffertePdfService pdf, IEmailVerzender email, SupabaseOpslag opslag, LeadService leads)
{
    // Op een project (dossier). Hoort het project bij een lead, dan schuift die mee op het bord.
    public async Task<Offerte> Maak(Guid projectId, Taal? taal, OfferteSoort soort = OfferteSoort.Offerte)
    {
        var offerte = await MaakIntern(projectId, null, taal, soort);
        await leads.HerberekenVoorOfferte(offerte);
        return offerte;
    }

    /* TS-04 sectie 11: raming of offerte rechtstreeks op de lead. Heeft de lead al een
       dossier, dan komt ze meteen op dat project, met de lead als herkomst. */
    public async Task<Offerte> MaakVoorLead(Guid leadId, Taal? taal, OfferteSoort soort)
    {
        var lead = await db.Leads.FirstOrDefaultAsync(l => l.Id == leadId && l.VerwijderdOp == null)
            ?? throw new DomeinFout("Lead niet gevonden.");
        if (lead.Status == LeadStatus.Verloren)
            throw new DomeinFout("Heractiveer de lead eerst voor je een raming of offerte maakt.");
        var offerte = await MaakIntern(lead.OmgezetProjectId, lead.Id, taal, soort);
        await leads.HerberekenVoorOfferte(offerte);
        return offerte;
    }

    // Nummer en versie (TS-05 L13): een nieuwe offerte krijgt een nieuw nummer en versie 1,
    // een nieuwe versie geeft het nummer van de bron en de volgende versie mee.
    async Task<Offerte> MaakIntern(Guid? projectId, Guid? leadId, Taal? taal, OfferteSoort soort,
        string? nummerVanBron = null, int versie = 1)
    {
        Project? project = null;
        if (projectId is { } pid)
            project = await db.Projecten.Include(p => p.Klant).FirstOrDefaultAsync(p => p.Id == pid)
                ?? throw new DomeinFout("Project niet gevonden.");
        Lead? lead = leadId is { } lid ? await db.Leads.FirstOrDefaultAsync(l => l.Id == lid) : null;
        if (project is null && lead is null)
            throw new DomeinFout("Een raming of offerte hoort bij een dossier of een lead.");
        var dagen = await instellingen.Getal("offerte_geldigheid_dagen", 30);
        // Eigen reeks per soort: PR-JJJJ-NNNN voor een prijsraming, OFF-JJJJ-NNNN voor een offerte (0109).
        var nummer = nummerVanBron ?? await VolgendNummer(soort);
        // Btw verlegd voorstellen bij een onderneming met btw nummer; de
        // verkoper kan dit altijd zelf uitzetten (feedback 2026-09-13).
        var btwVerlegd = project is not null
            ? project.Klant?.Type == KlantType.Bedrijf && !string.IsNullOrWhiteSpace(project.Klant?.BtwNummer)
            : lead!.KlantType == "bedrijf" && !string.IsNullOrWhiteSpace(lead.BtwNummer);
        var offerte = new Offerte
        {
            ProjectId = projectId, EigenProjecten = projectId is not null,
            LeadId = leadId,
            Nummer = nummer,
            VersieOfferte = versie,
            Taal = taal ?? project?.Klant?.Communicatietaal ?? lead?.Communicatietaal ?? Taal.Nl,
            OfferteDatum = DateOnly.FromDateTime(DateTime.Today),
            GeldigTot = DateOnly.FromDateTime(DateTime.Today.AddDays(dagen)),
            Soort = soort,
            BtwVerlegd = btwVerlegd,
            AangemaaktDoor = claims.MedewerkerId
        };
        db.Offertes.Add(offerte);
        await db.SaveChangesAsync();
        return offerte;
    }

    // TS-05 sectie 9: wijziging na verzending betekent een nieuwe versie.
    public async Task<Offerte> NieuweVersie(Guid offerteId)
    {
        var bron = await db.Offertes.Include(o => o.Regels).Include(o => o.Bijlagen).FirstOrDefaultAsync(o => o.Id == offerteId)
            ?? throw new DomeinFout("Offerte niet gevonden.");
        // Een nieuwe versie vertrekt van de laatste verzonden versie van dit nummer (TS-05 L13).
        if (bron.Status is not (OfferteStatus.Verzonden or OfferteStatus.Geweigerd or OfferteStatus.Verlopen))
            throw new DomeinFout("Enkel van een verzonden, geweigerde of verlopen offerte maak je een nieuwe versie.");
        var hoogste = await db.Offertes.Where(o => o.Nummer == bron.Nummer && o.VerwijderdOp == null)
            .MaxAsync(o => o.VersieOfferte);
        if (hoogste != bron.VersieOfferte)
            throw new DomeinFout($"Er bestaat al een nieuwere versie (v{hoogste}) van {bron.Nummer}.");
        var nieuw = await MaakIntern(bron.ProjectId, bron.LeadId, bron.Taal, bron.Soort, bron.Nummer, hoogste + 1);
        nieuw.KortingPercentage = bron.KortingPercentage;
        nieuw.KortingBedrag = bron.KortingBedrag;
        nieuw.BtwVerlegd = bron.BtwVerlegd;
        nieuw.Model = bron.Model;
        nieuw.Projectvoorstel = bron.Projectvoorstel;
        nieuw.EigenProjecten = bron.EigenProjecten;
        nieuw.UitRamingId = bron.UitRamingId;
        nieuw.Opmerking = bron.Opmerking;
        KopieerFotos(bron, nieuw);
        foreach (var r in bron.Regels.Where(r => r.VerwijderdOp is null).OrderBy(r => r.Volgnummer))
        {
            db.Offerteregels.Add(new Offerteregel
            {
                OfferteId = nieuw.Id, Volgnummer = r.Volgnummer, Soort = r.Soort, ArtikelId = r.ArtikelId,
                Omschrijving = r.Omschrijving, Detail = r.Detail, Aantal = r.Aantal, Eenheid = r.Eenheid,
                Eenheidsprijs = r.Eenheidsprijs, KortingBedrag = r.KortingBedrag, Btw = r.Btw, Totaal = r.Totaal,
                KortingSoort = r.KortingSoort, KortingWaarde = r.KortingWaarde, Groep = r.Groep,
                AangemaaktDoor = claims.MedewerkerId
            });
        }
        HerberekenTotalen(nieuw, bron.Regels.Select(r => (r.Totaal, r.Btw)).ToList());
        await db.SaveChangesAsync();
        return nieuw;
    }

    /* Feedback 2026-09-13: een prijsraming ontstaat zonder plaatsbezoek. Na de
       opmeting of op basis van het plan van de architect wordt ze met één klik
       een offerte, met behoud van de inhoud en een verwijzing naar de raming. */
    public async Task<Offerte> ZetOmNaarOfferte(Guid ramingId)
    {
        var raming = await db.Offertes.Include(o => o.Regels).Include(o => o.Bijlagen).FirstOrDefaultAsync(o => o.Id == ramingId)
            ?? throw new DomeinFout("Prijsraming niet gevonden.");
        if (raming.Soort != OfferteSoort.Prijsraming)
            throw new DomeinFout("Dit document is al een offerte.");
        // Eén keer per raming (alle versies van haar nummer samen); de raming zelf blijft daarna
        // los bewerkbaar met haar eigen versies (Tom 9 dec, TS-05 L28).
        if (await OmgezetNaar(raming.Nummer) is { } bestaand)
            throw new DomeinFout($"Deze prijsraming is al omgezet naar offerte {bestaand.Nummer}.");

        var nieuw = await MaakIntern(raming.ProjectId, raming.LeadId, raming.Taal, OfferteSoort.Offerte);
        nieuw.KortingPercentage = raming.KortingPercentage;
        nieuw.KortingBedrag = raming.KortingBedrag;
        nieuw.BtwVerlegd = raming.BtwVerlegd;
        nieuw.Model = raming.Model;
        nieuw.Projectvoorstel = raming.Projectvoorstel;
        nieuw.EigenProjecten = raming.EigenProjecten;
        nieuw.UitRamingId = raming.Id;
        nieuw.Opmerking = raming.Opmerking;
        KopieerFotos(raming, nieuw);
        foreach (var r in raming.Regels.Where(r => r.VerwijderdOp is null).OrderBy(r => r.Volgnummer))
        {
            db.Offerteregels.Add(new Offerteregel
            {
                OfferteId = nieuw.Id, Volgnummer = r.Volgnummer, Soort = r.Soort, ArtikelId = r.ArtikelId,
                Omschrijving = r.Omschrijving, Detail = r.Detail, Aantal = r.Aantal, Eenheid = r.Eenheid,
                Eenheidsprijs = r.Eenheidsprijs, KortingBedrag = r.KortingBedrag, Btw = r.Btw, Totaal = r.Totaal,
                KortingSoort = r.KortingSoort, KortingWaarde = r.KortingWaarde, Groep = r.Groep,
                AangemaaktDoor = claims.MedewerkerId
            });
        }
        HerberekenTotalen(nieuw, raming.Regels.Select(r => (r.Totaal, r.Btw)).ToList());
        await db.SaveChangesAsync();
        await leads.HerberekenVoorOfferte(nieuw);
        return nieuw;
    }

    // De offerte die uit een raming (eender welke versie van dat nummer) ontstond, laatste versie.
    public async Task<Offerte?> OmgezetNaar(string ramingNummer)
    {
        var ids = await db.Offertes.Where(o => o.Nummer == ramingNummer && o.Soort == OfferteSoort.Prijsraming).Select(o => o.Id).ToListAsync();
        return await db.Offertes.AsNoTracking()
            .Where(o => o.VerwijderdOp == null && o.Soort == OfferteSoort.Offerte && o.UitRamingId != null && ids.Contains(o.UitRamingId.Value))
            .OrderByDescending(o => o.VersieOfferte).FirstOrDefaultAsync();
    }

    // Verband tussen raming en offerte, voor de knop Bekijk offerte en de verwijzing op de offerte.
    public async Task<object> Omzetting(Guid id)
    {
        var o = await db.Offertes.AsNoTracking().FirstOrDefaultAsync(x => x.Id == id && x.VerwijderdOp == null)
            ?? throw new DomeinFout("Document niet gevonden.");
        if (o.Soort == OfferteSoort.Prijsraming)
        {
            var off = await OmgezetNaar(o.Nummer);
            return new { offerte = off is null ? null : new { off.Id, off.Nummer, off.VersieOfferte }, raming = (object?)null };
        }
        var r = o.UitRamingId is { } rid ? await db.Offertes.AsNoTracking().FirstOrDefaultAsync(x => x.Id == rid) : null;
        if (r is not null)
        {
            // Wijs naar de laatste versie van de raming.
            r = await db.Offertes.AsNoTracking().Where(x => x.Nummer == r.Nummer && x.VerwijderdOp == null)
                .OrderByDescending(x => x.VersieOfferte).FirstOrDefaultAsync() ?? r;
        }
        return new { offerte = (object?)null, raming = r is null ? null : new { r.Id, r.Nummer, r.VersieOfferte } };
    }

    public async Task<Offerte> BewaarInhoud(Guid id, OfferteInvoer invoer)
    {
        var offerte = await db.Offertes.Include(o => o.Regels).FirstOrDefaultAsync(o => o.Id == id)
            ?? throw new DomeinFout("Offerte niet gevonden.");
        if (offerte.Status != OfferteStatus.Nieuw)
            throw new DomeinFout("Enkel een offerte met status nieuw is bewerkbaar. Maak een nieuwe versie.");

        db.Offerteregels.RemoveRange(offerte.Regels);
        var volgnummer = 1;
        var regelTotalen = new List<(decimal totaal, BtwTarief btw)>();
        foreach (var r in invoer.Regels)
        {
            // Korting per lijn als procent of bedrag (Tom 2026-12-06); de motor rekent met het bedrag.
            var kortingSoort = r.KortingSoort == "procent" ? "procent" : "bedrag";
            var kortingWaarde = r.KortingWaarde ?? r.KortingBedrag;
            if (kortingWaarde < 0) throw new DomeinFout("Een korting mag niet negatief zijn.");
            if (kortingSoort == "procent" && kortingWaarde > 100) throw new DomeinFout("Een kortingspercentage ligt tussen 0 en 100.");
            var kortingBedrag = kortingSoort == "procent"
                ? Prijsmotor.Rond(Prijsmotor.Rond(r.Aantal * r.Eenheidsprijs) * kortingWaarde / 100m)
                : kortingWaarde;
            var totaal = Prijsmotor.RegelTotaal(r.Aantal, r.Eenheidsprijs, kortingBedrag);
            regelTotalen.Add((totaal, r.Btw));
            db.Offerteregels.Add(new Offerteregel
            {
                OfferteId = offerte.Id, Volgnummer = volgnummer++, Soort = r.Soort, ArtikelId = r.ArtikelId,
                Omschrijving = r.Omschrijving, Detail = r.Detail, Aantal = r.Aantal, Eenheid = r.Eenheid,
                Eenheidsprijs = r.Eenheidsprijs, KortingBedrag = kortingBedrag, Btw = r.Btw, Totaal = totaal,
                KortingSoort = kortingSoort, KortingWaarde = kortingWaarde, Groep = r.Groep,
                AangemaaktDoor = claims.MedewerkerId
            });
        }
        offerte.KortingPercentage = invoer.KortingPercentage;
        offerte.KortingBedrag = invoer.KortingBedrag;
        if (invoer.OfferteDatum is { } dag) offerte.OfferteDatum = dag;
        if (invoer.GeldigheidDagen is { } dagen)
        {
            if (dagen is < 1 or > 365) throw new DomeinFout("De geldigheid ligt tussen 1 en 365 dagen.");
            offerte.GeldigTot = offerte.OfferteDatum.AddDays(dagen);
        }
        else if (invoer.GeldigTot is { } tot) offerte.GeldigTot = tot;
        if (invoer.Opmerking is not null) offerte.Opmerking = invoer.Opmerking.Trim() is { Length: > 0 } o ? o : null;
        if (invoer.Soort is { } soort) offerte.Soort = soort;
        if (invoer.BtwVerlegd is { } verlegd) offerte.BtwVerlegd = verlegd;
        if (invoer.Model is not null) offerte.Model = invoer.Model.Trim() is { Length: > 0 } m ? m : null;
        // Projectvoorstel op een offerte zonder project of met eigen projecten (0097); anders bewerkt men het project zelf.
        if (invoer.Projectvoorstel is not null && (offerte.ProjectId is null || offerte.EigenProjecten))
            offerte.Projectvoorstel = Projectvoorstel.Naar(invoer.Projectvoorstel);
        // Een lijn wijst naar een bestaand (sub)project van deze offerte; anders hoort ze bij het hoofdproject.
        var (_, groepen) = await Projectvoorstel.GroepNamen(db, offerte);
        foreach (var r in db.ChangeTracker.Entries<Offerteregel>().Where(e => e.State == EntityState.Added).Select(e => e.Entity))
            if (r.OfferteId == offerte.Id && r.Groep is { } g && !groepen.ContainsKey(g)) r.Groep = null;
        HerberekenTotalen(offerte, regelTotalen);
        await db.SaveChangesAsync();
        return offerte;
    }

    void HerberekenTotalen(Offerte offerte, IReadOnlyCollection<(decimal totaal, BtwTarief btw)> regels)
    {
        // Bij btw verlegd draagt de medecontractant de btw af: op het document
        // staat nul procent met de wettelijke vermelding.
        var telling = offerte.BtwVerlegd
            ? regels.Select(r => (r.totaal, BtwTarief.P0)).ToList()
            : regels;
        var (excl, btw, incl, _) = Prijsmotor.Totalen(telling, offerte.KortingPercentage, offerte.KortingBedrag);
        offerte.TotaalExclBtw = excl;
        offerte.TotaalBtw = btw;
        offerte.TotaalInclBtw = incl;
    }

    // Instellingen voor het documentsjabloon (configuratie boven code).
    public async Task<(Bedrijfsgegevens bedrijf, string voorwaarden, int voorschotPct)> LaadSjabloonGegevens()
    {
        var json = await instellingen.Tekst("bedrijfsgegevens");
        Bedrijfsgegevens bedrijf;
        try
        {
            var d = System.Text.Json.JsonDocument.Parse(json ?? "{}").RootElement;
            string Veld(string naam, string standaard) =>
                d.TryGetProperty(naam, out var w) ? w.GetString() ?? standaard : standaard;
            bedrijf = new Bedrijfsgegevens(
                Veld("naam", "Poortland nv"), Veld("straat", ""), Veld("postcode", ""),
                Veld("gemeente", "Mechelen"), Veld("telefoon", ""), Veld("btw", ""));
        }
        catch
        {
            bedrijf = new Bedrijfsgegevens("Poortland nv", "", "", "Mechelen", "", "");
        }
        var voorwaarden = await instellingen.Tekst("offerte_voorwaarden")
            ?? "Voorschot bij bestelling, saldo na plaatsing. Garantie 24 maanden.";
        var voorschotPct = await instellingen.Getal("voorschot_percentage", 30);
        return (bedrijf, voorwaarden, voorschotPct);
    }

    public async Task<(byte[] bytes, Offerte offerte)> GenereerPdf(Guid id)
    {
        var offerte = await Laad(id);
        var (bedrijf, voorwaarden, voorschotPct) = await LaadSjabloonGegevens();
        return (pdf.Genereer(offerte, bedrijf, voorwaarden, voorschotPct, await FotoBytes(offerte.Id), await Ontvanger(offerte),
            await Projectvoorstel.GroepNamen(db, offerte)), offerte);
    }

    /* Foto's op offerteniveau (Tom 2026-12-06). Ze komen mee op de pdf. Bij een nieuwe
       versie of een omzetting wijst de kopie naar dezelfde bestanden in de opslag. */
    const string FotoBucket = "documenten";
    static readonly string[] FotoTypes = ["image/jpeg", "image/png", "image/webp"];

    void KopieerFotos(Offerte bron, Offerte doel)
    {
        foreach (var b in bron.Bijlagen.Where(b => b.VerwijderdOp == null).OrderBy(b => b.Volgnummer))
            db.OfferteBijlagen.Add(new OfferteBijlage
            {
                OfferteId = doel.Id, Volgnummer = b.Volgnummer, Bestandsnaam = b.Bestandsnaam,
                ContentType = b.ContentType, BestandPad = b.BestandPad, AangemaaktDoor = claims.MedewerkerId
            });
    }

    public async Task<List<OfferteFoto>> Fotos(Guid offerteId)
    {
        var bijlagen = await db.OfferteBijlagen.AsNoTracking()
            .Where(b => b.OfferteId == offerteId && b.VerwijderdOp == null)
            .OrderBy(b => b.Volgnummer).ThenBy(b => b.AangemaaktOp).ToListAsync();
        var lijst = new List<OfferteFoto>();
        foreach (var b in bijlagen)
            lijst.Add(new OfferteFoto(b.Id, b.Bestandsnaam, await opslag.SignedUrl(FotoBucket, b.BestandPad, 600)));
        return lijst;
    }

    public async Task VoegFotoToe(Guid offerteId, string bestandsnaam, string contentType, byte[] bytes)
    {
        var offerte = await db.Offertes.FirstOrDefaultAsync(o => o.Id == offerteId && o.VerwijderdOp == null)
            ?? throw new DomeinFout("Offerte niet gevonden.");
        if (offerte.Status != OfferteStatus.Nieuw)
            throw new DomeinFout("Foto's toevoegen kan enkel bij een offerte met status nieuw. Maak een nieuwe versie.");
        // HEIC kan de pdf niet tonen, dus enkel jpeg, png en webp.
        if (!FotoTypes.Contains(contentType)) throw new DomeinFout("Toegelaten formaten: jpeg, png of webp.");
        if (!Bestandsvalidatie.IsGeldigeAfbeelding(bytes)) throw new DomeinFout("Dit bestand is geen geldige afbeelding.");
        var extensie = Path.GetExtension(bestandsnaam);
        if (string.IsNullOrWhiteSpace(extensie)) extensie = ".jpg";
        var pad = $"offertes/{offerteId}/fotos/{Guid.NewGuid()}{extensie}";
        await opslag.Upload(FotoBucket, pad, bytes, contentType);
        var volgnummer = (await db.OfferteBijlagen.Where(b => b.OfferteId == offerteId)
            .MaxAsync(b => (int?)b.Volgnummer) ?? 0) + 1;
        db.OfferteBijlagen.Add(new OfferteBijlage
        {
            OfferteId = offerteId, Volgnummer = volgnummer, Bestandsnaam = bestandsnaam,
            ContentType = contentType, BestandPad = pad, AangemaaktDoor = claims.MedewerkerId
        });
        await db.SaveChangesAsync();
    }

    public async Task VerwijderFoto(Guid offerteId, Guid fotoId)
    {
        var offerte = await db.Offertes.FirstOrDefaultAsync(o => o.Id == offerteId && o.VerwijderdOp == null)
            ?? throw new DomeinFout("Offerte niet gevonden.");
        if (offerte.Status != OfferteStatus.Nieuw)
            throw new DomeinFout("Foto's verwijderen kan enkel bij een offerte met status nieuw.");
        var foto = await db.OfferteBijlagen.FirstOrDefaultAsync(b => b.Id == fotoId && b.OfferteId == offerteId && b.VerwijderdOp == null)
            ?? throw new DomeinFout("Foto niet gevonden.");
        // Zacht verwijderen: oudere versies kunnen hetzelfde bestand gebruiken.
        foto.VerwijderdOp = DateTimeOffset.UtcNow;
        await db.SaveChangesAsync();
    }

    async Task<List<byte[]>> FotoBytes(Guid offerteId)
    {
        var paden = await db.OfferteBijlagen.AsNoTracking()
            .Where(b => b.OfferteId == offerteId && b.VerwijderdOp == null)
            .OrderBy(b => b.Volgnummer).Select(b => b.BestandPad).ToListAsync();
        var lijst = new List<byte[]>();
        foreach (var pad in paden)
        {
            try { lijst.Add(await opslag.Download(FotoBucket, pad)); }
            catch { /* een ontbrekend bestand mag de pdf niet blokkeren */ }
        }
        return lijst;
    }

    // Verzendwizard (TS-05 L10): voorstel voor aan, onderwerp, tekst en de handtekening.
    public async Task<VerzendVoorstel> Voorstel(Guid id)
    {
        var offerte = await Laad(id);
        var klant = await Ontvanger(offerte);
        var lead = offerte.Lead;
        // Is er een contactpersoon aangeduid als ontvanger, dan krijgt die de offerte (TS-04 L20);
        // anders de hoofdcontact (facturatie e-mailadres als dat er is, anders het gewone).
        var persoon = await OfferteOntvanger.Gekozen(db, klant?.Id, klant is null ? lead?.Id : null);
        var aan = persoon?.Email ?? StandaardEmail(klant, lead);
        // Aanspreking: voornaam van een particulier, anders de naam.
        var voornaam = persoon is not null ? (string.IsNullOrWhiteSpace(persoon.Voornaam) ? persoon.Naam : persoon.Voornaam)
            : klant is not null
            ? (klant.Type == KlantType.Particulier && !string.IsNullOrWhiteSpace(klant.Voornaam) ? klant.Voornaam : klant.Naam)
            : (lead?.Voornaam ?? lead?.Naam ?? lead?.Bedrijfsnaam);
        var aanspreking = string.IsNullOrWhiteSpace(voornaam) ? "Beste," : $"Beste {voornaam!.Trim()},";
        var geldig = offerte.GeldigTot is { } g ? $", geldig tot {g:dd/MM/yyyy}" : "";
        // Tekst zoals Tom ze in de wizard bijschreef (7 dec): aparte alinea's, komma na aanspreking en groet.
        // Een raming is vrijblijvend en onder voorbehoud van plaatsbezoek (Tom 9 dec, TS-05 L28).
        var raming = offerte.Soort == OfferteSoort.Prijsraming;
        var tekst = raming
            ? $"{aanspreking}\n\nBedankt voor uw aanvraag bij Poortland.\n\nIn bijlage vindt u onze prijsraming {offerte.Nummer}{geldig}. Dit is een vrijblijvende raming onder voorbehoud van plaatsbezoek. Na de opmeting ter plaatse maken we graag een definitieve offerte op.\n\n"
              + "Heeft u nog vragen of wilt u iets aanpassen? Laat het ons gerust weten, we bekijken het graag samen met u.\n\nMet vriendelijke groeten,"
            : $"{aanspreking}\n\nBedankt voor uw aanvraag bij Poortland.\n\nIn bijlage vindt u onze offerte {offerte.Nummer}{geldig}.\n\n"
              + "Heeft u nog vragen of wilt u iets aanpassen? Laat het ons gerust weten, we bekijken het graag samen met u.\n\nMet vriendelijke groeten,";
        return new VerzendVoorstel(aan, await Kandidaten(offerte), $"Poortland {(raming ? "prijsraming" : "offerte")} {offerte.Nummer}", tekst,
            EmailHandtekening.Html, $"{offerte.Nummer}.pdf");
    }

    static string? StandaardEmail(Klant? klant, Lead? lead) =>
        (string.IsNullOrWhiteSpace(klant?.FacturatieEmail) ? klant?.Email : klant!.FacturatieEmail)
        ?? (klant is null ? lead?.Email : null);

    // Wie je in de wizard kan kiezen: eindklant, opdrachtgever en hun contactpersonen.
    async Task<List<VerzendKandidaat>> Kandidaten(Offerte offerte)
    {
        var lijst = new List<VerzendKandidaat>();
        var lead = offerte.Lead;
        var eindklantId = offerte.Project?.KlantId ?? lead?.KlantId;
        var opdrachtgeverId = offerte.ProjectId is not null ? offerte.Project?.OpdrachtgeverKlantId : lead?.OpdrachtgeverKlantId;
        var ids = new[] { eindklantId, opdrachtgeverId }.Where(i => i is not null).Select(i => i!.Value).Distinct().ToList();
        var klanten = await db.Klanten.AsNoTracking().Where(k => ids.Contains(k.Id) && k.VerwijderdOp == null).ToListAsync();
        foreach (var k in klanten)
        {
            var rol = k.Id == opdrachtgeverId && k.Id != eindklantId ? "Opdrachtgever" : "Klant";
            var naam = string.Join(" ", new[] { k.Voornaam, k.Naam }.Where(x => !string.IsNullOrWhiteSpace(x)));
            if (!string.IsNullOrWhiteSpace(k.Email)) lijst.Add(new(naam, k.Email!, rol));
            if (!string.IsNullOrWhiteSpace(k.FacturatieEmail)) lijst.Add(new(naam, k.FacturatieEmail!, $"{rol} · facturatie"));
        }
        if (eindklantId is null && lead is not null && !string.IsNullOrWhiteSpace(lead.Email))
            lijst.Add(new(string.Join(" ", new[] { lead.Voornaam, lead.Naam }.Where(x => !string.IsNullOrWhiteSpace(x))), lead.Email!, "Klant"));
        var leadId = offerte.LeadId;
        var personen = await db.Contactpersonen.AsNoTracking()
            .Where(c => c.VerwijderdOp == null && c.Email != null && c.Email != ""
                && ((c.KlantId != null && ids.Contains(c.KlantId.Value)) || (leadId != null && c.LeadId == leadId)))
            .ToListAsync();
        foreach (var c in personen)
        {
            var bij = c.KlantId == opdrachtgeverId && opdrachtgeverId != eindklantId ? "opdrachtgever" : "klant";
            var naam = string.Join(" ", new[] { c.Voornaam, c.Naam }.Where(x => !string.IsNullOrWhiteSpace(x)));
            lijst.Add(new(naam, c.Email!, string.IsNullOrWhiteSpace(c.Functie) ? $"Contactpersoon {bij}" : $"{c.Functie} · {bij}"));
        }
        return lijst.GroupBy(k => k.Email.Trim().ToLowerInvariant()).Select(g => g.First()).ToList();
    }

    static readonly System.Text.RegularExpressions.Regex EmailVorm = new(@"^[^@\s]+@[^@\s]+\.[^@\s]+$");

    // TS-05 sectie 5: verzenden per email en de communicatie bij het dossier bewaren.
    // Met de wizard (L10) kiest de gebruiker aan, cc, onderwerp en tekst; zonder invoer het voorstel.
    public async Task<Offerte> Verzenden(Guid id, VerzendInvoer? invoer = null)
    {
        var offerte = await Laad(id);
        if (offerte.Status is OfferteStatus.Vervangen or OfferteStatus.Goedgekeurd)
            throw new DomeinFout("Deze versie kan niet meer verzonden worden.");
        if (!offerte.Regels.Any(r => r.VerwijderdOp is null))
            throw new DomeinFout("Een offerte zonder regels kan niet verzonden worden.");
        // Ontvanger: de klant van het dossier, of de lead zolang er nog geen dossier is.
        // Met een opdrachtgever op het dossier kiest het project wie de offerte krijgt (0064).
        var klant = await Ontvanger(offerte);
        var voorstel = await Voorstel(id);
        var aan = (invoer?.Aan ?? (voorstel.Aan is null ? [] : [voorstel.Aan]))
            .Select(e => e.Trim()).Where(e => e != "").Distinct(StringComparer.OrdinalIgnoreCase).ToList();
        var cc = (invoer?.Cc ?? []).Select(e => e.Trim()).Where(e => e != "")
            .Where(e => !aan.Contains(e, StringComparer.OrdinalIgnoreCase)).Distinct(StringComparer.OrdinalIgnoreCase).ToList();
        if (invoer is not null && aan.Count == 0) throw new DomeinFout("Vul minstens één ontvanger in.");
        var fout = aan.Concat(cc).FirstOrDefault(e => !EmailVorm.IsMatch(e));
        if (fout is not null) throw new DomeinFout($"{fout} is geen geldig e-mailadres.");
        var onderwerpInvoer = string.IsNullOrWhiteSpace(invoer?.Onderwerp) ? voorstel.Onderwerp : invoer!.Onderwerp!.Trim();
        var tekstInvoer = string.IsNullOrWhiteSpace(invoer?.Tekst) ? voorstel.Tekst : invoer!.Tekst!.Trim();
        offerte.Status = OfferteStatus.Verzonden;
        offerte.VerzondenOp = DateTimeOffset.UtcNow;
        // Oudere versies van hetzelfde nummer gelden niet meer (TS-05 L13).
        var ouder = await db.Offertes.Where(o => o.Nummer == offerte.Nummer && o.VersieOfferte < offerte.VersieOfferte
                && o.VerwijderdOp == null
                && (o.Status == OfferteStatus.Verzonden || o.Status == OfferteStatus.Verlopen || o.Status == OfferteStatus.Geweigerd))
            .ToListAsync();
        foreach (var o in ouder) o.Status = OfferteStatus.Vervangen;

        var (bedrijf, voorwaarden, voorschotPct) = await LaadSjabloonGegevens();
        var pdfBytes = pdf.Genereer(offerte, bedrijf, voorwaarden, voorschotPct, await FotoBytes(offerte.Id), klant,
            await Projectvoorstel.GroepNamen(db, offerte));
        // SSOT nuance: het verzonden document wordt bevroren bewaard zodat het
        // niet mee verandert wanneer klantgegevens later wijzigen.
        string? documentPad = $"offertes/{offerte.Nummer}-v{offerte.VersieOfferte}.pdf";
        try { await opslag.Upload("documenten", documentPad, pdfBytes, "application/pdf"); }
        catch { documentPad = null; } // dev zonder opslagsleutel: verzenden blijft werken
        var onderwerp = onderwerpInvoer;
        var tekst = $"{tekstInvoer}\n\n{EmailHandtekening.Tekst}";
        var status = CommunicatieStatus.Gelogd;
        if (aan.Count > 0)
        {
            await email.Verzend(aan[0], onderwerp, tekst, (pdfBytes, $"{offerte.Nummer}.pdf"),
                aan.Skip(1).ToList(), cc, EmailHandtekening.Bericht(tekstInvoer));
            status = CommunicatieStatus.Verzonden;
        }
        // Wie de mail kreeg, bewaard bij de communicatie (niet in de klantgegevens).
        tekst = $"Aan: {string.Join(", ", aan)}{(cc.Count > 0 ? $"\nCc: {string.Join(", ", cc)}" : "")}\n\n{tekst}";
        db.Communicaties.Add(new Communicatie
        {
            KlantId = offerte.Project?.KlantId ?? klant?.Id, LeadId = offerte.LeadId, ProjectId = offerte.ProjectId, OfferteId = offerte.Id,
            Onderwerp = onderwerp, Inhoud = tekst, InhoudPad = documentPad, VerzondenOp = DateTimeOffset.UtcNow,
            Status = status, AangemaaktDoor = claims.MedewerkerId
        });
        await db.SaveChangesAsync();
        // Een verzonden raming zet de lead op Prijsraming (TS-04 L18).
        await leads.HerberekenVoorOfferte(offerte);
        return offerte;
    }

    // Verwijderen (Tom 7 dec): enkel een offerte die nog niet verzonden is. Een verzonden
    // versie blijft bewaard als bewijs van wat de klant kreeg (TS-05 L15). Zacht verwijderd.
    public async Task Verwijder(Guid id)
    {
        var offerte = await db.Offertes.FirstOrDefaultAsync(o => o.Id == id && o.VerwijderdOp == null)
            ?? throw new DomeinFout("Offerte niet gevonden.");
        if (offerte.Status != OfferteStatus.Nieuw)
            throw new DomeinFout("Enkel een offerte die nog niet verzonden is, kan verwijderd worden.");
        offerte.VerwijderdOp = DateTimeOffset.UtcNow;
        await db.SaveChangesAsync();
        await leads.HerberekenVoorOfferte(offerte);
    }

    // FR-004: goedkeuring maakt automatisch het orderdossier met notificatie.
    public async Task<(Offerte offerte, Order order)> Akkoord(Guid id)
    {
        var offerte = await Laad(id);
        if (offerte.Soort == OfferteSoort.Prijsraming)
            throw new DomeinFout("Een prijsraming kan niet goedgekeurd worden. Zet ze eerst om naar een offerte.");
        if (offerte.Status != OfferteStatus.Verzonden)
            throw new DomeinFout("Enkel een verzonden offerte kan goedgekeurd worden.");
        // TS-04 sectie 4: een getekende offerte op een lead zonder dossier maakt het
        // dossier automatisch; daarna hangt de offerte onder het nieuwe project.
        if (offerte.ProjectId is null && offerte.LeadId is { } leadId)
        {
            await leads.DossierVoorGetekendeOfferte(leadId, offerte.Id);
            offerte = await Laad(id);
        }
        // 0097: een offerte met eigen projecten in een bestaand dossier voegt bij akkoord haar
        // projecten toe; het hoofdproject van het dossier blijft zoals het is (Tom 8 dec).
        else if (offerte.ProjectId is { } pid && offerte.EigenProjecten && offerte.Projectvoorstel is { } json)
        {
            var project = await db.Projecten.FirstAsync(p => p.Id == pid);
            // Heeft dit project al een goedgekeurde offerte, dan wordt deze offerte een nieuw project
            // in hetzelfde dossier (Project 2, 3 ...) met haar hoofdproject en subprojecten (Tom 8 dec).
            if (await db.Orders.AnyAsync(o => o.VerwijderdOp == null && o.Offerte!.ProjectId == pid && o.OfferteId != offerte.Id))
            {
                var volgnummer = await db.Projecten.CountAsync(p => p.DossierId == project.DossierId && p.VerwijderdOp == null) + 1;
                var nieuw = new Project
                {
                    DossierId = project.DossierId, KlantId = project.KlantId, Naam = $"Project {volgnummer}",
                    Volgnummer = volgnummer, Werfadres = project.Werfadres, AangemaaktDoor = claims.MedewerkerId
                };
                db.Projecten.Add(nieuw);
                await db.SaveChangesAsync();
                offerte.ProjectId = nieuw.Id;
                await Projectvoorstel.PasToe(db, nieuw, json, claims.MedewerkerId, [offerte.Id]);
            }
            else await Projectvoorstel.PasToe(db, project, json, claims.MedewerkerId, [offerte.Id], alsAanvulling: true);
        }
        offerte.Status = OfferteStatus.Goedgekeurd;
        offerte.BeslistOp = DateTimeOffset.UtcNow;
        var order = new Order
        {
            OfferteId = offerte.Id,
            DatumGoedkeuring = DateOnly.FromDateTime(DateTime.Today),
            AangemaaktDoor = claims.MedewerkerId
        };
        db.Orders.Add(order);
        var doelwit = offerte.AangemaaktDoor ?? claims.MedewerkerId;
        if (doelwit is { } medewerker)
        {
            db.Notificaties.Add(new Notificatie
            {
                MedewerkerId = medewerker, Type = "order_aangemaakt",
                Titel = $"Offerte {offerte.Nummer} goedgekeurd",
                Boodschap = "Het orderdossier staat klaar voor productie en planning.",
                // Wijst naar het dossier: daar leeft de opvolging (een orderscherm bestaat niet).
                EntiteitType = "project", EntiteitId = offerte.ProjectId,
                AangemaaktDoor = claims.MedewerkerId
            });
        }
        await db.SaveChangesAsync();
        await leads.MarkeerGewonnen(offerte);
        return (offerte, order);
    }

    public async Task<Offerte> Weigeren(Guid id, string reden)
    {
        var offerte = await Laad(id);
        offerte.Status = OfferteStatus.Geweigerd;
        offerte.BeslistOp = DateTimeOffset.UtcNow;
        offerte.WeigerReden = reden;
        await db.SaveChangesAsync();
        return offerte;
    }

    public async Task<Offerte> Heractiveren(Guid id, DateOnly nieuweGeldigheid)
    {
        var offerte = await Laad(id);
        offerte.GeldigTot = nieuweGeldigheid;
        offerte.Status = OfferteStatus.Verzonden;
        await db.SaveChangesAsync();
        return offerte;
    }

    // Wie de offerte krijgt: de opdrachtgever van het dossier als het project dat zo kiest,
    // anders de eindklant (de klant van het project). Zonder project: niemand (de lead).
    public async Task<Klant?> Ontvanger(Offerte offerte)
    {
        var project = offerte.Project;
        // Offerte op de lead (0067): naar de opdrachtgever als de lead dat zo kiest.
        if (project is null)
        {
            if (offerte.Lead is { OfferteAan: "opdrachtgever", OpdrachtgeverKlantId: { } log })
                return await db.Klanten.AsNoTracking().FirstOrDefaultAsync(k => k.Id == log && k.VerwijderdOp == null);
            return null;
        }
        if (project.FactuurAan == "opdrachtgever")
        {
            // Opdrachtgever van het project (0069).
            if (project.OpdrachtgeverKlantId is { } og)
            {
                var opdrachtgever = await db.Klanten.AsNoTracking().FirstOrDefaultAsync(k => k.Id == og && k.VerwijderdOp == null);
                if (opdrachtgever is not null) return opdrachtgever;
            }
        }
        return project.Klant;
    }

    public async Task<Offerte> Laad(Guid id) =>
        await db.Offertes
            .Include(o => o.Regels.Where(r => r.VerwijderdOp == null).OrderBy(r => r.Volgnummer))
            .Include(o => o.Project)!.ThenInclude(p => p!.Klant)
            .Include(o => o.Lead)
            .FirstOrDefaultAsync(o => o.Id == id)
        ?? throw new DomeinFout("Offerte niet gevonden.");

    async Task<string> VolgendNummer(OfferteSoort soort)
    {
        var conn = db.Database.GetDbConnection();
        if (conn.State != System.Data.ConnectionState.Open) await db.Database.OpenConnectionAsync();
        await using var cmd = conn.CreateCommand();
        cmd.CommandText = soort == OfferteSoort.Prijsraming ? "select volgend_ramingnummer()" : "select volgend_offertenummer()";
        return (string)(await cmd.ExecuteScalarAsync())!;
    }
}

public record VerzendKandidaat(string Naam, string Email, string Rol);
public record VerzendVoorstel(string? Aan, List<VerzendKandidaat> Kandidaten, string Onderwerp, string Tekst,
    string HandtekeningHtml, string Bijlage);
public record VerzendInvoer(List<string>? Aan, List<string>? Cc, string? Onderwerp, string? Tekst);
