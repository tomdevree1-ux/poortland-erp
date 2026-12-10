using Microsoft.EntityFrameworkCore;
using Poortland.Api.Auth;
using Poortland.Api.Data;

namespace Poortland.Api.Domein;

public record OmzettenVerzoek(Guid? KlantId, NieuweKlant? NieuweKlant, string Werfadres, string? Omschrijving,
    Guid? OpdrachtgeverKlantId = null);
public record NieuweKlant(KlantType Type, string Naam, string? Voornaam, string? Bedrijfsnaam, string? BtwNummer, string? Straat, string? Postcode,
    string? Gemeente, string? Email, string? Telefoon, Taal? Communicatietaal = null);

public class LeadService(PoortlandDbContext db, ClaimsContext claims)
{
    /* TS-04 sectie 3: de kolom volgt uit wat er op de lead hangt. Valt een lead in
       meer dan een fase, dan telt de verste: gewonnen > prijsofferte > prijsraming > nieuw.
       Een prijsraming telt pas zodra ze verzonden is; een concept laat de lead op Nieuw
       (Tom 9 dec, TS-04 L18). Het losse bedrag op de lead bestaat niet meer. */
    public static LeadStatus Afleiden(Lead lead, IReadOnlyCollection<Offerte> offertes)
    {
        var actief = offertes.Where(o => o.VerwijderdOp == null).ToList();
        if (actief.Any(o => o.Status == OfferteStatus.Goedgekeurd)) return LeadStatus.Gewonnen;
        if (actief.Any(o => o.Soort == OfferteSoort.Offerte)) return LeadStatus.Prijsofferte;
        if (actief.Any(o => o.Soort == OfferteSoort.Prijsraming && o.Status != OfferteStatus.Nieuw)) return LeadStatus.Prijsraming;
        return LeadStatus.Nieuw;
    }

    // Alle ramingen en offertes van een lead: op de lead zelf of op het project van haar dossier.
    public Task<List<Offerte>> OffertesVan(Lead lead)
    {
        var leadId = lead.Id;
        var projectId = lead.OmgezetProjectId;
        return db.Offertes
            .Where(o => o.VerwijderdOp == null && (o.LeadId == leadId || (projectId != null && o.ProjectId == projectId)))
            .ToListAsync();
    }

    // Herrekent de afgeleide kolom, tenzij ze manueel gekozen is of de lead verloren is.
    // Bewaart niet: de aanroeper doet de SaveChanges.
    public async Task HerberekenKolom(Lead lead)
    {
        if (lead.StatusManueel || lead.Status == LeadStatus.Verloren) return;
        var doel = Afleiden(lead, await OffertesVan(lead));
        if (lead.Status != doel) lead.Status = doel;
    }

    // De leads bij een offerte: via lead_id of via het project van hun dossier.
    Task<List<Lead>> LeadsVan(Offerte offerte)
    {
        var leadId = offerte.LeadId;
        var projectId = offerte.ProjectId;
        return db.Leads
            .Where(l => l.VerwijderdOp == null &&
                ((leadId != null && l.Id == leadId) || (projectId != null && l.OmgezetProjectId == projectId)))
            .ToListAsync();
    }

    public async Task HerberekenVoorOfferte(Offerte offerte)
    {
        foreach (var lead in await LeadsVan(offerte)) await HerberekenKolom(lead);
        await db.SaveChangesAsync();
    }

    // Getekende offerte: de lead komt op gewonnen, ook als ze eerder manueel elders stond.
    public async Task MarkeerGewonnen(Offerte offerte)
    {
        foreach (var lead in await LeadsVan(offerte))
        {
            lead.StatusManueel = false;
            lead.VerliesReden = null;
            lead.Status = LeadStatus.Gewonnen;
        }
        await db.SaveChangesAsync();
    }

    /* Slepen op het bord (TS-04 sectie 3). Elke kolom mag; verloren vraagt een reden
       en loopt via Verliezen. Valt de gekozen kolom samen met de afgeleide, dan wordt
       de lead opnieuw automatisch gevolgd. */
    public async Task<Lead> ZetKolom(Guid id, LeadStatus doel)
    {
        var lead = await db.Leads.FirstOrDefaultAsync(l => l.Id == id && l.VerwijderdOp == null)
            ?? throw new DomeinFout("Lead niet gevonden.");
        if (lead.GearchiveerdOp != null) throw new DomeinFout("Herstel de lead eerst uit het archief.");
        if (doel == LeadStatus.Verloren)
            throw new DomeinFout("Verliezen vraagt een reden. Gebruik Verliezen op de fiche.");
        var afgeleid = Afleiden(lead, await OffertesVan(lead));
        lead.Status = doel;
        lead.StatusManueel = doel != afgeleid;
        lead.VerliesReden = null;
        await db.SaveChangesAsync();
        return lead;
    }

    public async Task<Lead> Verliezen(Guid id, string reden)
    {
        var lead = await db.Leads.FirstOrDefaultAsync(l => l.Id == id)
            ?? throw new DomeinFout("Lead niet gevonden.");
        lead.Status = LeadStatus.Verloren;
        lead.StatusManueel = true;
        lead.VerliesReden = reden;
        await db.SaveChangesAsync();
        return lead;
    }

    // Een verloren lead terug op het bord: de kolom wordt opnieuw afgeleid.
    public async Task<Lead> Heractiveer(Guid id)
    {
        var lead = await db.Leads.FirstOrDefaultAsync(l => l.Id == id)
            ?? throw new DomeinFout("Lead niet gevonden.");
        if (lead.Status != LeadStatus.Verloren)
            throw new DomeinFout("Enkel een verloren lead kan opnieuw geactiveerd worden.");
        lead.VerliesReden = null;
        lead.StatusManueel = false;
        lead.Status = Afleiden(lead, await OffertesVan(lead));
        await db.SaveChangesAsync();
        return lead;
    }

    /* TS-04 sectie 4: een getekende offerte op een lead zonder dossier maakt het dossier
       automatisch. Heeft de lead al een klant of bestaat er een klant met exact hetzelfde
       emailadres, dan koppelen we die; anders maken we de klant uit de leadgegevens. */
    public async Task<Project> DossierVoorGetekendeOfferte(Guid leadId, Guid? offerteId = null)
    {
        var lead = await db.Leads.FirstOrDefaultAsync(l => l.Id == leadId)
            ?? throw new DomeinFout("Lead niet gevonden.");
        if (lead.OmgezetProjectId is { } bestaand)
        {
            // Het project bestond al: het voorstel van de getekende offerte vult het enkel aan.
            var p = await db.Projecten.FirstAsync(p => p.Id == bestaand);
            if (offerteId is { } oid && await db.Offertes.AsNoTracking().Where(o => o.Id == oid).Select(o => o.Projectvoorstel).FirstOrDefaultAsync() is { } json)
            {
                await Projectvoorstel.PasToe(db, p, json, claims.MedewerkerId, [oid]);
                await db.SaveChangesAsync();
            }
            return p;
        }

        var klantId = lead.KlantId;
        if (klantId is null && !string.IsNullOrWhiteSpace(lead.Email))
        {
            var mail = lead.Email.Trim().ToLower();
            klantId = await db.Klanten
                .Where(k => k.VerwijderdOp == null && k.Email != null && k.Email.ToLower() == mail)
                .Select(k => (Guid?)k.Id).FirstOrDefaultAsync();
        }
        var nieuw = klantId is not null ? null : new NieuweKlant(
            lead.KlantType == "bedrijf" ? KlantType.Bedrijf : KlantType.Particulier,
            lead.Naam ?? lead.Bedrijfsnaam ?? lead.Email ?? "Onbekend",
            lead.Voornaam, lead.Bedrijfsnaam, lead.BtwNummer, lead.Straat, lead.Postcode, lead.Gemeente,
            lead.Email, lead.Telefoon);
        var postGemeente = string.Join(" ", new[] { lead.Postcode, lead.Gemeente }.Where(x => !string.IsNullOrWhiteSpace(x)));
        var werf = string.Join(", ", new[] { lead.Straat, postGemeente }.Where(x => !string.IsNullOrWhiteSpace(x)));
        var (_, project) = await Omzetten(leadId, new OmzettenVerzoek(klantId, nieuw, werf, null), automatisch: true, voorstelVan: offerteId);
        return project;
    }

    /* TS-04 sectie 4: een dossier aanmaken maakt of koppelt een klant en maakt het
       project. Dat verandert de kolom van de lead niet; ramingen en offertes die nog
       los op de lead hingen verhuizen naar het project (TS-04 sectie 11). */
    public async Task<(Lead lead, Project project)> Omzetten(Guid id, OmzettenVerzoek verzoek, bool automatisch = false, Guid? voorstelVan = null)
    {
        var lead = await db.Leads.FirstOrDefaultAsync(l => l.Id == id)
            ?? throw new DomeinFout("Lead niet gevonden.");
        if (lead.OmgezetProjectId != null)
            throw new DomeinFout("Deze lead heeft al een dossier.");
        if (!automatisch && lead.Status == LeadStatus.Verloren)
            throw new DomeinFout("Heractiveer de lead eerst voor je een dossier aanmaakt.");

        Klant klant;
        if (verzoek.KlantId is { } bestaandId)
        {
            klant = await db.Klanten.FirstOrDefaultAsync(k => k.Id == bestaandId)
                ?? throw new DomeinFout("Klant niet gevonden.");
        }
        else
        {
            var n = verzoek.NieuweKlant ?? throw new DomeinFout("Kies een bestaande klant of geef een nieuwe op.");
            klant = new Klant
            {
                Type = n.Type, Naam = n.Naam, Voornaam = n.Voornaam ?? lead.Voornaam,
                Bedrijfsnaam = n.Bedrijfsnaam ?? lead.Bedrijfsnaam, BtwNummer = n.BtwNummer ?? lead.BtwNummer,
                Straat = n.Straat ?? lead.Straat, Postcode = n.Postcode ?? lead.Postcode, Gemeente = n.Gemeente ?? lead.Gemeente,
                Email = n.Email ?? lead.Email, Telefoon = n.Telefoon ?? lead.Telefoon,
                // Taal van de lead tenzij het omzetvenster een andere koos (TS-04 L23).
                Communicatietaal = n.Communicatietaal ?? lead.Communicatietaal,
                AangemaaktDoor = claims.MedewerkerId
            };
            db.Klanten.Add(klant);
        }

        // Type aanvraag en gewenste timing reizen mee in de dossieromschrijving
        // zodat die context niet enkel op de lead achterblijft (veldenaudit).
        var kop = new List<string>();
        if (!string.IsNullOrWhiteSpace(lead.TypeAanvraag)) kop.Add($"Type aanvraag: {lead.TypeAanvraag}");
        if (!string.IsNullOrWhiteSpace(lead.GewensteTiming)) kop.Add($"Gewenste timing: {lead.GewensteTiming}");
        var basis = verzoek.Omschrijving ?? lead.EersteVraag;
        var omschrijving = kop.Count == 0 ? basis
            : string.Join(" · ", kop) + (string.IsNullOrWhiteSpace(basis) ? "" : $"\n\n{basis}");

        // Het dossier van de klant: een per klant. Bestaat er nog geen, dan maken we er een
        // en hangt het project als Project 1 eronder; anders komt het als volgend project erbij.
        Dossier? dossier = verzoek.KlantId is { } dk
            ? await db.Dossiers.FirstOrDefaultAsync(d => d.KlantId == dk && d.VerwijderdOp == null)
            : null;
        var nieuwDossier = dossier is null;
        if (nieuwDossier)
        {
            dossier = new Dossier { AangemaaktDoor = claims.MedewerkerId };
            if (verzoek.KlantId is { } dk2) dossier.KlantId = dk2; else dossier.Klant = klant;
            db.Dossiers.Add(dossier);
        }
        // Optioneel een opdrachtgever die bestelt voor de eindklant (migratie 0064).
        // Zonder keuze bij het omzetten gaat de opdrachtgever van de lead mee (0067).
        var ogKeuze = verzoek.OpdrachtgeverKlantId ?? lead.OpdrachtgeverKlantId;
        // De opdrachtgever hoort bij het project (0069), nooit de eindklant zelf.
        var ogId = ogKeuze is { } og && og != verzoek.KlantId ? ogKeuze : null;
        var volgnummer = nieuwDossier ? 1
            : await db.Projecten.CountAsync(p => p.DossierId == dossier!.Id && p.VerwijderdOp == null) + 1;

        var project = new Project
        {
            Klant = klant,
            Dossier = dossier,
            Naam = $"Project {volgnummer}",
            Volgnummer = volgnummer,
            Werfadres = verzoek.Werfadres,
            Omschrijving = omschrijving,
            // Wie de offerte krijgt, volgt de keuze op de lead (0067).
            OpdrachtgeverKlantId = ogId,
            FactuurAan = ogId is not null && lead.OfferteAan == "opdrachtgever" ? "opdrachtgever" : "eindklant",
            AangemaaktDoor = claims.MedewerkerId
        };
        db.Projecten.Add(project);

        // OmgezetProjectId is een los veld zonder navigatie, dus EF kent de volgorde niet:
        // eerst de klant en het project wegschrijven, daarna pas de lead ernaar laten wijzen.
        // Anders kan de lead-update vóór de project-insert lopen (foreign key fout).
        // Binnen een lopende transactie (bv. akkoord met bewijsstuk, SigningController) geen tweede
        // openen: dat geeft een fout. Dan beslist de buitenste transactie (Tom 10 dec, TS-05 L37).
        await using var transactie = db.Database.CurrentTransaction is null ? await db.Database.BeginTransactionAsync() : null;
        await db.SaveChangesAsync();

        lead.OmgezetProjectId = project.Id;
        lead.KlantId = klant.Id;
        // Contactpersonen van de lead reizen mee naar de klant: een koppeling, geen
        // kopie, zodat beide fiches dezelfde bron tonen (feedback 2026-08-06).
        var personen = await db.Contactpersonen
            .Where(c => c.LeadId == lead.Id && c.KlantId == null && c.VerwijderdOp == null)
            .ToListAsync();
        // Precies één ontvanger van de offerte per klant (TS-04 L20): duidt de lead iemand aan,
        // dan vervalt een vroegere keuze bij een bestaande klant. Eerst bewaren wegens de unieke index.
        if (personen.Any(p => p.OntvangtOfferte))
        {
            var oud = await db.Contactpersonen
                .Where(c => c.KlantId == klant.Id && c.OntvangtOfferte && c.VerwijderdOp == null).ToListAsync();
            if (oud.Count > 0) { foreach (var c in oud) c.OntvangtOfferte = false; await db.SaveChangesAsync(); }
        }
        foreach (var p in personen) p.KlantId = klant.Id;
        // Ramingen en offertes die nog los op de lead hingen, horen nu onder het project.
        var losseOffertes = await db.Offertes
            .Where(o => o.LeadId == lead.Id && o.ProjectId == null && o.VerwijderdOp == null)
            .ToListAsync();
        foreach (var o in losseOffertes) o.ProjectId = project.Id;
        // Het projectvoorstel van de offerte vult het nieuwe project in (Tom 8 dec, 0094): bij akkoord
        // dat van de getekende offerte, anders het jongste voorstel op de lead.
        var bron = losseOffertes.FirstOrDefault(o => o.Id == voorstelVan && o.Projectvoorstel != null)
            ?? losseOffertes.Where(o => o.Projectvoorstel != null)
                .OrderByDescending(o => o.VersieOfferte).ThenByDescending(o => o.GewijzigdOp).FirstOrDefault();
        if (bron is not null) await Projectvoorstel.PasToe(db, project, bron.Projectvoorstel, claims.MedewerkerId,
            losseOffertes.Select(o => o.Id).ToList());
        await db.SaveChangesAsync();

        // Communicatie die enkel aan de lead hing (een verzonden offerte) komt bij de klant.
        // Het communicatielog is voor gebruikers alleen lezen en aanmaken; het herkoppelen
        // gebeurt als systeem (0093). Zonder dit faalde omzetten zodra er een offerte
        // verzonden was: RLS liet de update stil op 0 rijen uitkomen (fout 8 dec).
        var berichten = await db.Communicaties
            .Where(c => c.LeadId == lead.Id && c.KlantId == null && c.VerwijderdOp == null)
            .ToListAsync();
        if (berichten.Count > 0)
        {
            var medewerker = claims.MedewerkerId;
            var eigenRollen = claims.Rollen.ToList();
            claims.VulAlsSysteem();
            DbClaims.Wissel(db, claims);
            try
            {
                foreach (var c in berichten) { c.KlantId = klant.Id; c.ProjectId ??= project.Id; }
                await db.SaveChangesAsync();
            }
            finally
            {
                if (medewerker is { } m) claims.VulMedewerkerAan(m, eigenRollen);
                DbClaims.Wissel(db, claims);
            }
        }
        if (transactie is not null) await transactie.CommitAsync();
        return (lead, project);
    }
}
