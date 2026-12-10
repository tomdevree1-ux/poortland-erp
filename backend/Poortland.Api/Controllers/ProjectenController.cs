using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;
using Poortland.Api.Auth;
using Poortland.Api.Data;

namespace Poortland.Api.Controllers;

[ApiController]
[Route("api/v1/projecten")]
[Authorize]
public class ProjectenController(PoortlandDbContext db, ClaimsContext claims) : ControllerBase
{
    // FR-006: dossieroverzicht met zoeken en filteren (TS-06 sectie 3).
    [HttpGet]
    public async Task<IActionResult> Lijst([FromQuery] OrderStatus? status, [FromQuery] string? zoek)
    {
        var query = db.Projecten.AsNoTracking()
            .Include(p => p.Klant)
            .Where(p => p.VerwijderdOp == null);
        if (status is { } s) query = query.Where(p => p.Status == s);
        List<Guid>? zoekIds = null;
        if (!string.IsNullOrWhiteSpace(zoek))
        {
            // Serverzijdig zoeken met relevantie en fouttolerantie (0027, zoekregels README).
            zoekIds = await db.Database
                .SqlQuery<Guid>($@"select id as ""Value"" from zoek_projecten({zoek})")
                .ToListAsync();
            query = query.Where(p => zoekIds.Contains(p.Id));
        }
        var projecten = await query.OrderByDescending(p => p.AangemaaktOp).Take(200)
            .Select(p => new
            {
                p.Id, p.Nummer, p.Werfadres, p.Omschrijving, p.Status, p.GarantieMaanden, p.VerwachteOpleverdatum,
                p.AangemaaktOp, p.Naam, p.Volgnummer, p.Vergrendeld,
                // Het dossier boven het project: de lijst toont één rij per dossier (Tom 6 dec).
                p.DossierId, DossierNummer = p.Dossier!.Nummer,
                Klant = new { p.Klant!.Id, p.Klant.Naam, p.Klant.Voornaam, p.Klant.Bedrijfsnaam, p.Klant.Gemeente, p.Klant.Telefoon },
                // Inschatting van de plaatsing per (sub)project (0080, 0081), voor de planning (Tom 7 dec).
                Inschatting = db.RubriekKenmerken.Where(k => k.ProjectId == p.Id && k.Rubriek == "opdracht" && k.VerwijderdOp == null)
                    .Select(k => new { k.SubprojectId, k.AantalPlaatsers, k.DagenWerk, k.UrenWerk, k.Transport }).ToList(),
                OfferteWaarde = p.Offertes.Where(o => o.VerwijderdOp == null && o.Soort == OfferteSoort.Offerte)
                    .OrderByDescending(o => o.VersieOfferte)
                    .Select(o => (decimal?)o.TotaalExclBtw).FirstOrDefault()
            })
            .ToListAsync();
        if (zoekIds is not null)
            projecten = zoekIds.Select(i => projecten.FirstOrDefault(p => p.Id == i))
                .Where(p => p is not null).ToList()!;
        return Ok(projecten);
    }

    // FR-006: het volledige dossier op 1 scherm (TS-06 sectie 2).
    [HttpGet("{id:guid}")]
    public async Task<IActionResult> Detail(Guid id)
    {
        var project = await db.Projecten.AsNoTracking()
            .Include(p => p.Klant)
            .FirstOrDefaultAsync(p => p.Id == id && p.VerwijderdOp == null);
        if (project is null) return NotFound();
        var offertes = await db.Offertes.AsNoTracking()
            .Where(o => o.ProjectId == id && o.VerwijderdOp == null)
            .OrderByDescending(o => o.VersieOfferte).ToListAsync();
        var order = await db.Orders.AsNoTracking()
            .Where(o => offertes.Select(x => x.Id).Contains(o.OfferteId) && o.VerwijderdOp == null)
            .FirstOrDefaultAsync();
        // Also what was sent while it was still a lead (photo request, estimate), TS-04 L33.
        var leadIds = await db.Leads.AsNoTracking().Where(l => l.OmgezetProjectId == id).Select(l => l.Id).ToListAsync();
        var communicatie = await db.Communicaties.AsNoTracking()
            .Where(c => (c.ProjectId == id || (c.LeadId != null && leadIds.Contains(c.LeadId.Value))) && c.VerwijderdOp == null)
            .OrderByDescending(c => c.VerzondenOp).Take(50).ToListAsync();
        var contactmomenten = await db.Contactmomenten.AsNoTracking()
            .Where(c => c.ProjectId == id && c.VerwijderdOp == null)
            .OrderByDescending(c => c.Datum).Take(50).ToListAsync();
        // De lead waaruit dit project ontstond: ramingen en offertes worden daar opgemaakt (TS-06 sectie 9.7).
        var leadId = await db.Leads.AsNoTracking()
            .Where(l => l.OmgezetProjectId == id && l.VerwijderdOp == null)
            .Select(l => (Guid?)l.Id).FirstOrDefaultAsync();
        // De opdrachtgever van dit project (0069), met contactpersonen.
        var opdrachtgever = project.OpdrachtgeverKlantId is { } og
            ? await db.Klanten.AsNoTracking()
                .Include(k => k.Contactpersonen.Where(c => c.VerwijderdOp == null))
                .FirstOrDefaultAsync(k => k.Id == og && k.VerwijderdOp == null)
            : null;
        // Contactpersonen van de klant in de projectkop (Tom 8 dec, vervangt de opdrachtgever).
        var contactpersonen = await db.Contactpersonen.AsNoTracking()
            .Where(c => c.KlantId == project.KlantId && c.VerwijderdOp == null)
            .OrderBy(c => c.AangemaaktOp).ToListAsync();
        return Ok(new { project, offertes, order, communicatie, contactmomenten, leadId, opdrachtgever, contactpersonen });
    }

    // Verwijderen is aan de beheerder (rollenmatrix: project D) en blijft soft delete.
    // Handig om testdossiers op te kuisen; de audit trail bewaart de historiek en
    // onderliggende records blijven onbereikbaar via het verborgen dossier.
    [HttpDelete("{id:guid}")]
    [VereistRol("beheerder")]
    public async Task<IActionResult> Verwijder(Guid id)
    {
        var project = await db.Projecten.FirstOrDefaultAsync(p => p.Id == id && p.VerwijderdOp == null);
        if (project is null) return NotFound();
        // Never remove a project with commercial or field evidence (Tom 7 Dec): an approved
        // quote with its order, a signed or invoiced work order, or an invoice proposal.
        if (await db.Orders.AnyAsync(o => o.VerwijderdOp == null && o.Offerte!.ProjectId == id))
            return Conflict(new { fout = "Dit project heeft een goedgekeurde offerte met een order. Verwijderen kan niet." });
        if (await db.Werkbonnen.AnyAsync(w => w.ProjectId == id && w.VerwijderdOp == null
                && (w.Status == WerkbonStatus.KlantGetekend || w.Status == WerkbonStatus.VerwerktInFacturatie)))
            return Conflict(new { fout = "Dit project heeft een getekende bon. Verwijderen kan niet." });
        if (await db.Factuurvoorstellen.AnyAsync(f => f.ProjectId == id && f.VerwijderdOp == null))
            return Conflict(new { fout = "Dit project heeft een factuurvoorstel. Verwijderen kan niet." });
        project.VerwijderdOp = DateTimeOffset.UtcNow;
        await db.SaveChangesAsync();
        return Ok(new { project.Id, verwijderd = true });
    }

    // Een nieuw project onder een dossier (migratie 0054). Standaard Project N.
    [HttpPost]
    [VereistRol("verkoop")]
    public async Task<IActionResult> Maak(ProjectAanmaken invoer)
    {
        var dossier = await db.Dossiers.FirstOrDefaultAsync(d => d.Id == invoer.DossierId && d.VerwijderdOp == null);
        if (dossier is null) return NotFound();
        var volgnummer = await db.Projecten.CountAsync(p => p.DossierId == dossier.Id && p.VerwijderdOp == null) + 1;
        var project = new Project
        {
            DossierId = dossier.Id,
            KlantId = dossier.KlantId,
            Naam = string.IsNullOrWhiteSpace(invoer.Naam) ? $"Project {volgnummer}" : invoer.Naam!.Trim(),
            Volgnummer = volgnummer,
            Werfadres = invoer.Werfadres ?? "",
            AangemaaktDoor = claims.MedewerkerId
        };
        db.Projecten.Add(project);
        await db.SaveChangesAsync();
        return Ok(new { project.Id, project.Nummer, project.Naam, project.Volgnummer, project.Werfadres });
    }

    // Een project hernoemen of het werfadres aanpassen.
    public record FactuurAanInvoer(string FactuurAan);

    public record ProjectOpdrachtgeverInvoer(Guid? KlantId);

    // Opdrachtgever van het project kiezen of loskoppelen (0069). Nooit de eindklant zelf;
    // loskoppelen zet offerte en factuur terug naar de eindklant.
    [HttpPut("{id:guid}/opdrachtgever")]
    public async Task<IActionResult> ZetOpdrachtgever(Guid id, ProjectOpdrachtgeverInvoer invoer)
    {
        var project = await db.Projecten.FirstOrDefaultAsync(p => p.Id == id && p.VerwijderdOp == null);
        if (project is null) return NotFound();
        if (project.Vergrendeld) return Conflict(new { fout = "Dit project is gevalideerd en vergrendeld. Ontgrendel het eerst om iets te wijzigen." });
        if (invoer.KlantId is { } kid)
        {
            if (kid == project.KlantId) return BadRequest(new { fout = "De eindklant kan niet zijn eigen opdrachtgever zijn." });
            if (!await db.Klanten.AnyAsync(k => k.Id == kid && k.VerwijderdOp == null)) return NotFound();
        }
        project.OpdrachtgeverKlantId = invoer.KlantId;
        if (invoer.KlantId is null) project.FactuurAan = "eindklant";
        await db.SaveChangesAsync();
        return Ok(new { project.Id, project.OpdrachtgeverKlantId, project.FactuurAan });
    }

    public record FactuurOntvangerInvoer(Guid? ContactpersoonId);

    // Factuur aan de klant of aan een contactpersoon van de klant (Tom 8 dec, 0101). Een
    // contactpersoon krijgt daarvoor een eigen klantfiche (Maak klant); die staat dan als
    // opdrachtgever op het project, zodat offerte en facturatie de bestaande weg volgen.
    [HttpPut("{id:guid}/factuur-ontvanger")]
    public async Task<IActionResult> ZetFactuurOntvanger(Guid id, FactuurOntvangerInvoer invoer)
    {
        var project = await db.Projecten.FirstOrDefaultAsync(p => p.Id == id && p.VerwijderdOp == null);
        if (project is null) return NotFound();
        if (project.Vergrendeld) return Conflict(new { fout = "Dit project is gevalideerd en vergrendeld. Ontgrendel het eerst om iets te wijzigen." });
        if (invoer.ContactpersoonId is not { } cid)
        {
            project.OpdrachtgeverKlantId = null; project.FactuurAan = "eindklant";
        }
        else
        {
            var persoon = await db.Contactpersonen.FirstOrDefaultAsync(c => c.Id == cid && c.KlantId == project.KlantId && c.VerwijderdOp == null);
            if (persoon is null) return BadRequest(new { fout = "Deze contactpersoon hoort niet bij de klant van dit dossier." });
            var klant = await Domein.Contactklant.Maak(db, persoon, claims.MedewerkerId);
            project.OpdrachtgeverKlantId = klant.Id; project.FactuurAan = "opdrachtgever";
        }
        await db.SaveChangesAsync();
        return Ok(new { project.Id, project.OpdrachtgeverKlantId, project.FactuurAan });
    }

    // Wie de offerte en factuur van dit project krijgt: eindklant of opdrachtgever (0064).
    [HttpPut("{id:guid}/factuur-aan")]
    public async Task<IActionResult> ZetFactuurAan(Guid id, FactuurAanInvoer invoer)
    {
        if (invoer.FactuurAan is not ("eindklant" or "opdrachtgever")) return BadRequest(new { fout = "Kies eindklant of opdrachtgever." });
        var project = await db.Projecten.FirstOrDefaultAsync(p => p.Id == id && p.VerwijderdOp == null);
        if (project is null) return NotFound();
        if (project.Vergrendeld) return Conflict(new { fout = "Dit project is gevalideerd en vergrendeld. Ontgrendel het eerst om iets te wijzigen." });
        if (invoer.FactuurAan == "opdrachtgever" && project.OpdrachtgeverKlantId is null)
            return BadRequest(new { fout = "Dit project heeft nog geen opdrachtgever." });
        project.FactuurAan = invoer.FactuurAan;
        await db.SaveChangesAsync();
        return Ok(new { project.Id, project.FactuurAan });
    }

    // Projectkanban in de planning (Tom 6 dec): slepen naar een kolom wijzigt de
    // status. Welke overgang welke rol mag, bewaakt de trigger uit 0005.
    [HttpPost("{id:guid}/status")]
    [VereistRol("verkoop", "planning", "productie", "montage", "boekhouding")]
    public async Task<IActionResult> ZetStatus(Guid id, ProjectStatusInvoer invoer)
    {
        var project = await db.Projecten.FirstOrDefaultAsync(p => p.Id == id && p.VerwijderdOp == null);
        if (project is null) return NotFound();
        if (project.Status == invoer.Status) return Ok(new { project.Id, project.Status });
        // Van Concept naar Aangemaakt gaat enkel via Valideren (vergrendelen en bonnen klaarzetten).
        if (project.Status == OrderStatus.Concept && invoer.Status == OrderStatus.Aangemaakt)
            return BadRequest(new { fout = "Maak eerst de plaatsingsbonnen aan met Aanmaken bij de opdracht." });
        project.Status = invoer.Status;
        // Placement and automation jobs only exist in the planning from Plaatsing plannen on
        // (Tom 10 dec, TS-08 L20). Moving the project back before that takes their date and
        // hours off again, so they show up in Te plannen once it is back at Plaatsing plannen.
        await db.SaveChangesAsync();
        if (invoer.Status is not (OrderStatus.PlaatsingPlannen or OrderStatus.PlaatsingGepland or OrderStatus.Geplaatst or OrderStatus.Afgesloten))
        {
            // As system: not every role that may move a project may change jobs (0071).
            var medewerker = claims.MedewerkerId;
            var eigenRollen = claims.Rollen.ToList();
            claims.VulAlsSysteem();
            DbClaims.Wissel(db, claims);
            try
            {
                var bonnen = await db.Werkbonnen.Where(w => w.ProjectId == id && w.VerwijderdOp == null && w.Status == WerkbonStatus.Open
                    && (w.Type == WerkbonType.Plaatsing || w.Type == WerkbonType.Automatisatie) && w.GeplandStart != null).ToListAsync();
                foreach (var b in bonnen) { b.GeplandStart = null; b.GeplandEind = null; b.Uitvoeringsdatum = null; }
                await db.SaveChangesAsync();
            }
            finally
            {
                if (medewerker is { } m) claims.VulMedewerkerAan(m, eigenRollen);
                DbClaims.Wissel(db, claims);
            }
        }
        return Ok(new { project.Id, project.Status });
    }

    // Valideren (Tom 6 dec, migratie 0071): Concept wordt Aangemaakt, de inhoud ligt vast
    // en de bonnen (LSB) worden klaargezet: elke lijn krijgt een bon volgens haar
    // werksoort en subproject. Ook na ontgrendelen valideer je zo opnieuw.
    [HttpPost("{id:guid}/valideren")]
    [VereistRol("verkoop", "planning", "productie")]
    public async Task<IActionResult> Valideren(Guid id)
    {
        var project = await db.Projecten.FirstOrDefaultAsync(p => p.Id == id && p.VerwijderdOp == null);
        if (project is null) return NotFound();
        if (project.Vergrendeld) return BadRequest(new { fout = "Dit project is al gevalideerd." });
        if (project.Status == OrderStatus.Geannuleerd) return BadRequest(new { fout = "Een geannuleerd project valideer je niet." });
        if (project.Status == OrderStatus.Concept) project.Status = OrderStatus.Aangemaakt;
        project.Vergrendeld = true;
        project.GevalideerdOp = DateTimeOffset.UtcNow;
        project.GevalideerdDoor = claims.MedewerkerId;

        // Lijnen zonder bon krijgen de bon van hun werksoort (plaatsing 1, herstelling, onderhoud).
        var regels = await db.Projectregels.Where(r => r.ProjectId == id && r.VerwijderdOp == null).ToListAsync();
        foreach (var r in regels.Where(r => r.LsbType == null))
        {
            r.LsbType = r.Werksoort switch { "herstelling" => WerkbonType.Herstelling, "onderhoud" => WerkbonType.Onderhoud, _ => WerkbonType.Plaatsing };
            r.LsbPlaatsingNummer = r.LsbType == WerkbonType.Plaatsing ? 1 : null;
        }
        await db.SaveChangesAsync();

        // Het klaarzetten van de bonnen loopt onder de rol systeem (0071), zodat ook wie
        // geen bonnen mag aanmaken kan valideren. De medewerker blijft als maker bewaard.
        var eigenRollen = claims.Rollen.ToList();
        claims.VulAlsSysteem();
        DbClaims.Wissel(db, claims);
        var bonnen = await db.Werkbonnen.Where(w => w.ProjectId == id && w.VerwijderdOp == null).ToListAsync();
        var nieuweBonnen = 0;
        foreach (var r in regels.Where(r => r.LsbType != null))
        {
            if (bonnen.Any(b => Domein.SamenstellingService.HoortOpBon(r, b))) continue;
            var bon = new Werkbon
            {
                ProjectId = id, Type = r.LsbType!.Value, SubprojectId = r.SubprojectId,
                PlaatsingNummer = r.LsbType == WerkbonType.Plaatsing ? r.LsbPlaatsingNummer ?? 1 : null,
                PlaatserId = project.GevalideerdDoor!.Value, Uitvoeringsdatum = null,
                AangemaaktDoor = project.GevalideerdDoor
            };
            db.Werkbonnen.Add(bon);
            bonnen.Add(bon);
            nieuweBonnen++;
        }
        await db.SaveChangesAsync();

        // Losse lijnen van herstelling en onderhoud vastzetten op hun open bon (0075). Dat is een
        // wijziging aan het project, dus onder de rollen van de medewerker zelf.
        claims.VulMedewerkerAan(claims.MedewerkerId!.Value, eigenRollen);
        DbClaims.Wissel(db, claims);
        foreach (var r in regels.Where(r => r.WerkbonId == null && r.LsbType is WerkbonType.Herstelling or WerkbonType.Onderhoud))
            r.WerkbonId = bonnen.LastOrDefault(b => Domein.SamenstellingService.HoortOpBon(r, b))?.Id;
        await db.SaveChangesAsync();
        claims.VulAlsSysteem();
        DbClaims.Wissel(db, claims);

        // Lijnen die intussen verwijderd of naar een andere bon verhuisd zijn, gaan van de bon
        // (Tom 6 dec). Een getekende of gefactureerde bon blijft zoals hij is.
        var weg = 0;
        var nu = DateTimeOffset.UtcNow;
        foreach (var bon in bonnen.Where(b => b.Status is not (WerkbonStatus.KlantGetekend or WerkbonStatus.VerwerktInFacturatie)))
        {
            var bonregels = await db.Werkbonregels
                .Where(w => w.WerkbonId == bon.Id && w.VerwijderdOp == null && w.ProjectregelId != null).ToListAsync();
            foreach (var w in bonregels)
            {
                var bron = regels.FirstOrDefault(r => r.Id == w.ProjectregelId);
                if (bron is null || !Domein.SamenstellingService.HoortOpBon(bron, bon)) { w.VerwijderdOp = nu; weg++; }
            }
        }
        await db.SaveChangesAsync();
        var nieuweLijnen = 0;
        foreach (var bon in bonnen) nieuweLijnen += await Domein.SamenstellingService.ZetOverNaarBon(db, bon, project.GevalideerdDoor);
        await db.SaveChangesAsync();
        return Ok(new { project.Id, project.Status, project.Vergrendeld, nieuweBonnen, nieuweLijnen, verwijderdeLijnen = weg });
    }

    // Plaatsings en automatisatiebonnen aanmaken of bijwerken (Tom 7 dec, TS-06 L51, L59): de knop
    // Aanmaken bij de opdracht van de plaatsing. Per project een LSB Plaatsing per aangevinkt
    // nummer (1, 2, 3 ...) met de opdrachtlijnen van het hoofdproject en alle subprojecten, en een
    // LSB Automatisatie met de lijnen uit de rubriek Automatisering. Hekwerk, accessoires en
    // afsluitingen komen op geen enkele bon. De bon toont de lijnen gegroepeerd per (sub)project.
    // Opnieuw klikken werkt de bonnen bij. Het project wordt niet vergrendeld; een concept wordt
    // Aangemaakt. Getekende of gefactureerde bonnen blijven zoals ze zijn.
    [HttpPost("{id:guid}/plaatsingsbonnen")]
    [VereistRol("verkoop", "planning", "productie")]
    public async Task<IActionResult> Plaatsingsbonnen(Guid id)
    {
        var project = await db.Projecten.FirstOrDefaultAsync(p => p.Id == id && p.VerwijderdOp == null);
        if (project is null) return NotFound();
        if (project.Status == OrderStatus.Geannuleerd) return BadRequest(new { fout = "Een geannuleerd project krijgt geen bonnen meer." });
        var medewerker = claims.MedewerkerId ?? throw new InvalidOperationException("Geen medewerker.");
        if (project.Status == OrderStatus.Concept) project.Status = OrderStatus.Aangemaakt;

        // 1. Welke lijn op welke bon: opdracht van de plaatsing op haar plaatsingsnummer (standaard 1),
        //    automatisering op de automatisatiebon, de andere artikelen op geen bon.
        var regels = await db.Projectregels.Where(r => r.ProjectId == id && r.VerwijderdOp == null
            && (r.Werksoort == null || r.Werksoort == "plaatsing")).ToListAsync();
        foreach (var r in regels)
        {
            if (r.Rubriek == "opdracht")
            {
                if (r.LsbType != WerkbonType.Plaatsing) { r.LsbType = WerkbonType.Plaatsing; r.LsbPlaatsingNummer ??= 1; }
            }
            else if (r.Rubriek == "automatisering") { r.LsbType = WerkbonType.Automatisatie; r.LsbPlaatsingNummer = null; }
            else { r.LsbType = null; r.LsbPlaatsingNummer = null; }
        }
        await db.SaveChangesAsync();
        var opBon = regels.Where(r => r.LsbType is WerkbonType.Plaatsing or WerkbonType.Automatisatie).ToList();
        if (opBon.Count == 0) return BadRequest(new { fout = "Er staan nog geen lijnen bij de opdracht of de automatisering." });

        // 2. De bonnen zelf onder systeem (0071). Een bon per project en nummer, zonder subproject.
        var eigenRollen = claims.Rollen.ToList();
        claims.VulAlsSysteem();
        DbClaims.Wissel(db, claims);
        var bonnen = await db.Werkbonnen.Where(w => w.ProjectId == id && w.VerwijderdOp == null
            && (w.Type == WerkbonType.Plaatsing || w.Type == WerkbonType.Automatisatie)).ToListAsync();
        var nu = DateTimeOffset.UtcNow;
        // Oude bonnen per subproject (van voor L59) die nog niets vastleggen, vervallen; hun lijnen
        // komen op de bon van het project.
        foreach (var oud in bonnen.Where(b => b.SubprojectId != null && b.Status == WerkbonStatus.Open && b.GeplandStart == null).ToList())
        {
            oud.VerwijderdOp = nu;
            foreach (var w in await db.Werkbonregels.Where(w => w.WerkbonId == oud.Id && w.VerwijderdOp == null).ToListAsync())
                w.VerwijderdOp = nu;
            bonnen.Remove(oud);
        }
        var nodig = opBon.Select(r => (r.LsbType!.Value, r.LsbType == WerkbonType.Plaatsing ? r.LsbPlaatsingNummer ?? 1 : (int?)null)).Distinct();
        var nieuweBonnen = 0;
        foreach (var (type, nummer) in nodig)
        {
            if (bonnen.Any(b => b.Type == type && b.SubprojectId == null && b.PlaatsingNummer == nummer)) continue;
            var bon = new Werkbon
            {
                ProjectId = id, Type = type, SubprojectId = null, PlaatsingNummer = nummer,
                PlaatserId = medewerker, AangemaaktDoor = medewerker
            };
            db.Werkbonnen.Add(bon);
            bonnen.Add(bon);
            nieuweBonnen++;
        }
        await db.SaveChangesAsync();

        // 3. Lijnen bijwerken: wat niet meer hoort gaat eraf, tekst en aantal volgen, nieuwe erbij.
        var weg = 0; var bijgewerkt = 0;
        foreach (var bon in bonnen.Where(b => b.Status is not (WerkbonStatus.KlantGetekend or WerkbonStatus.VerwerktInFacturatie)))
        {
            var bonregels = await db.Werkbonregels
                .Where(w => w.WerkbonId == bon.Id && w.VerwijderdOp == null && w.ProjectregelId != null).ToListAsync();
            foreach (var w in bonregels)
            {
                var bron = opBon.FirstOrDefault(r => r.Id == w.ProjectregelId);
                if (bron is null || !Domein.SamenstellingService.HoortOpBon(bron, bon)) { w.VerwijderdOp = nu; weg++; continue; }
                if (w.Omschrijving != bron.Omschrijving || w.Aantal != bron.Aantal)
                {
                    w.Omschrijving = bron.Omschrijving ?? w.Omschrijving; w.Aantal = bron.Aantal; bijgewerkt++;
                }
            }
        }
        await db.SaveChangesAsync();
        var nieuweLijnen = 0;
        foreach (var bon in bonnen) nieuweLijnen += await Domein.SamenstellingService.ZetOverNaarBon(db, bon, medewerker);
        await db.SaveChangesAsync();
        // A placement number without any ticked line (or automation without lines) gets no job:
        // an open job that is no longer needed disappears, also when it was planned (Tom 10 dec, TS-08 L20).
        var nodigLijst = nodig.ToList();
        foreach (var bon in bonnen.Where(b => b.Status == WerkbonStatus.Open && b.SubprojectId == null
            && !nodigLijst.Contains((b.Type, b.Type == WerkbonType.Plaatsing ? b.PlaatsingNummer : null))).ToList())
        {
            if (await db.Werkbonregels.AnyAsync(w => w.WerkbonId == bon.Id && w.VerwijderdOp == null)) continue;
            bon.VerwijderdOp = nu;
            bonnen.Remove(bon);
        }
        await db.SaveChangesAsync();
        await Domein.ProjectStatusService.Volg(db, id);
        await db.SaveChangesAsync();
        claims.VulMedewerkerAan(medewerker, eigenRollen);
        DbClaims.Wissel(db, claims);
        return Ok(new { project.Id, project.Status, nieuweBonnen, nieuweLijnen, bijgewerkt, verwijderdeLijnen = weg });
    }

    // Nieuwe herstelling of nieuw onderhoudsbezoek (Tom 7 dec, TS-06 L35): een eigen bon met
    // eigen lijnen, ook op een vergrendeld project, want nazorg raakt de plaatsing niet.
    // Met werkbonId komen de lijnen bij een bezoek dat nog open staat.
    [HttpPost("{id:guid}/bezoeken")]
    [VereistRol("verkoop", "planning", "productie")]
    public async Task<IActionResult> NieuwBezoek(Guid id, BezoekInvoer invoer)
    {
        var project = await db.Projecten.AsNoTracking().FirstOrDefaultAsync(p => p.Id == id && p.VerwijderdOp == null);
        if (project is null) return NotFound();
        var type = invoer.Type switch { "herstelling" => WerkbonType.Herstelling, "onderhoud" => WerkbonType.Onderhoud, _ => (WerkbonType?)null };
        if (type is null) return BadRequest(new { fout = "Kies herstelling of onderhoud." });
        var lijnen = (invoer.Lijnen ?? []).Select(l => l.Trim()).Where(l => l != "").ToList();
        if (lijnen.Count == 0) return BadRequest(new { fout = "Vul minstens één lijn in." });
        if (invoer.SubprojectId is { } sid && !await db.Subprojecten.AnyAsync(s => s.Id == sid && s.ProjectId == id && s.VerwijderdOp == null))
            return BadRequest(new { fout = "Onbekend subproject." });
        var medewerker = claims.MedewerkerId ?? throw new InvalidOperationException("Geen medewerker.");
        var eigenRollen = claims.Rollen.ToList();

        // 1. De bon: een bestaand open bezoek, of een nieuwe bon (onder systeem, zoals bij valideren).
        claims.VulAlsSysteem();
        DbClaims.Wissel(db, claims);
        Werkbon bon;
        if (invoer.WerkbonId is { } wb)
        {
            bon = await db.Werkbonnen.FirstOrDefaultAsync(w => w.Id == wb && w.ProjectId == id && w.VerwijderdOp == null)
                ?? throw new Domein.DomeinFout("Bon niet gevonden.");
            if (bon.Type != type || bon.Status != WerkbonStatus.Open)
                throw new Domein.DomeinFout("Bij deze bon kun je geen lijnen meer toevoegen.");
        }
        else
        {
            bon = new Werkbon
            {
                ProjectId = id, Type = type.Value, SubprojectId = invoer.SubprojectId,
                PlaatserId = medewerker, Uitvoeringsdatum = null, AangemaaktDoor = medewerker
            };
            db.Werkbonnen.Add(bon);
            await db.SaveChangesAsync();
        }

        // 2. De lijnen horen bij het project: aangemaakt als de medewerker zelf.
        claims.VulMedewerkerAan(medewerker, eigenRollen);
        DbClaims.Wissel(db, claims);
        var volgnummer = await db.Projectregels.CountAsync(r => r.ProjectId == id && r.Rubriek == "opdracht" && r.VerwijderdOp == null);
        foreach (var lijn in lijnen)
            db.Projectregels.Add(new Projectregel
            {
                ProjectId = id, Rubriek = "opdracht", Status = "OTP", Werksoort = invoer.Type!, SubprojectId = bon.SubprojectId,
                Omschrijving = lijn, Aantal = 1, LsbType = type, WerkbonId = bon.Id,
                Volgnummer = volgnummer++, AangemaaktDoor = medewerker
            });
        await db.SaveChangesAsync();

        // 3. De lijnen op de bon zetten.
        claims.VulAlsSysteem();
        DbClaims.Wissel(db, claims);
        await Domein.SamenstellingService.ZetOverNaarBon(db, bon, medewerker);
        await db.SaveChangesAsync();
        return Ok(new { werkbonId = bon.Id, lijnen = lijnen.Count });
    }

    // Een aangemaakte herstelling of onderhoud achteraf wijzigen (Tom 7 dec, TS-06 L47): de
    // lijnen van het bezoek worden vervangen door de nieuwe lijst. Gewijzigde, nieuwe en
    // verwijderde lijnen volgen meteen op de bon. Kan zolang de bon open staat.
    [HttpPut("{id:guid}/bezoeken/{werkbonId:guid}")]
    [VereistRol("verkoop", "planning", "productie")]
    public async Task<IActionResult> WijzigBezoek(Guid id, Guid werkbonId, BezoekWijziging invoer)
    {
        var lijnen = (invoer.Lijnen ?? []).Select(l => new { l.Id, Tekst = (l.Omschrijving ?? "").Trim() })
            .Where(l => l.Tekst != "").ToList();
        if (lijnen.Count == 0) return BadRequest(new { fout = "Vul minstens één lijn in." });
        if (lijnen.Any(l => l.Tekst.Length > 2000)) return BadRequest(new { fout = "Een lijn is hoogstens 2000 tekens." });
        var medewerker = claims.MedewerkerId ?? throw new InvalidOperationException("Geen medewerker.");
        var eigenRollen = claims.Rollen.ToList();

        // 1. De bon nakijken (onder systeem, zoals bij aanmaken).
        claims.VulAlsSysteem();
        DbClaims.Wissel(db, claims);
        var bon = await db.Werkbonnen.FirstOrDefaultAsync(w => w.Id == werkbonId && w.ProjectId == id && w.VerwijderdOp == null);
        if (bon is null) return NotFound();
        if (bon.Type is not (WerkbonType.Herstelling or WerkbonType.Onderhoud))
            return BadRequest(new { fout = "Enkel een herstelling of onderhoud kan je hier wijzigen." });
        // Wijzigbaar tot de klant tekent (Tom 7 dec).
        if (bon.Status is WerkbonStatus.KlantGetekend or WerkbonStatus.VerwerktInFacturatie)
            return Conflict(new { fout = "Deze bon is door de klant getekend en kan niet meer gewijzigd worden." });

        // 2. De lijnen van het project, als de medewerker zelf.
        claims.VulMedewerkerAan(medewerker, eigenRollen);
        DbClaims.Wissel(db, claims);
        var bestaand = await db.Projectregels
            .Where(r => r.ProjectId == id && r.WerkbonId == bon.Id && r.Rubriek == "opdracht" && r.VerwijderdOp == null)
            .ToListAsync();
        var nu = DateTimeOffset.UtcNow;
        var gewijzigd = new Dictionary<Guid, string>();
        var weg = new List<Guid>();
        foreach (var r in bestaand)
        {
            var nieuweTekst = lijnen.FirstOrDefault(l => l.Id == r.Id)?.Tekst;
            if (nieuweTekst is null) { r.VerwijderdOp = nu; weg.Add(r.Id); }
            else if (nieuweTekst != r.Omschrijving) { r.Omschrijving = nieuweTekst; gewijzigd[r.Id] = nieuweTekst; }
        }
        var volgnummer = await db.Projectregels.CountAsync(r => r.ProjectId == id && r.Rubriek == "opdracht" && r.VerwijderdOp == null);
        var bekend = bestaand.Select(r => r.Id).ToHashSet();
        foreach (var l in lijnen.Where(l => l.Id is null || !bekend.Contains(l.Id.Value)))
            db.Projectregels.Add(new Projectregel
            {
                ProjectId = id, Rubriek = "opdracht", Status = "OTP", Werksoort = bon.Type == WerkbonType.Herstelling ? "herstelling" : "onderhoud",
                SubprojectId = bon.SubprojectId, Omschrijving = l.Tekst, Aantal = 1, LsbType = bon.Type, WerkbonId = bon.Id,
                Volgnummer = volgnummer++, AangemaaktDoor = medewerker
            });
        await db.SaveChangesAsync();

        // 3. De bon volgt: tekst bijwerken, verwijderde lijnen weg, nieuwe erbij.
        claims.VulAlsSysteem();
        DbClaims.Wissel(db, claims);
        var bonregels = await db.Werkbonregels
            .Where(w => w.WerkbonId == bon.Id && w.VerwijderdOp == null && w.ProjectregelId != null)
            .ToListAsync();
        foreach (var w in bonregels)
        {
            if (weg.Contains(w.ProjectregelId!.Value)) w.VerwijderdOp = nu;
            else if (gewijzigd.TryGetValue(w.ProjectregelId!.Value, out var t)) w.Omschrijving = t;
        }
        await db.SaveChangesAsync();
        await Domein.SamenstellingService.ZetOverNaarBon(db, bon, medewerker);
        await db.SaveChangesAsync();
        return Ok(new { werkbonId = bon.Id, lijnen = lijnen.Count });
    }

    // Ontgrendelen: wie het project mag wijzigen, mag het weer openzetten (Tom 6 dec).
    [HttpPost("{id:guid}/ontgrendelen")]
    [VereistRol("verkoop", "planning", "productie")]
    public async Task<IActionResult> Ontgrendelen(Guid id)
    {
        var project = await db.Projecten.FirstOrDefaultAsync(p => p.Id == id && p.VerwijderdOp == null);
        if (project is null) return NotFound();
        project.Vergrendeld = false;
        await db.SaveChangesAsync();
        return Ok(new { project.Id, project.Vergrendeld });
    }

    [HttpPatch("{id:guid}")]
    [VereistRol("verkoop")]
    public async Task<IActionResult> Wijzig(Guid id, ProjectWijziging invoer)
    {
        var project = await db.Projecten.FirstOrDefaultAsync(p => p.Id == id && p.VerwijderdOp == null);
        if (project is null) return NotFound();
        if (project.Vergrendeld) return Conflict(new { fout = "Dit project is gevalideerd en vergrendeld. Ontgrendel het eerst om iets te wijzigen." });
        if (!string.IsNullOrWhiteSpace(invoer.Naam)) project.Naam = invoer.Naam!.Trim();
        if (invoer.Werfadres is not null) project.Werfadres = invoer.Werfadres;
        await db.SaveChangesAsync();
        return Ok(new { project.Id, project.Naam, project.Werfadres });
    }
}

public record ProjectAanmaken(Guid DossierId, string? Naam, string? Werfadres);
public record ProjectWijziging(string? Naam, string? Werfadres);
public record ProjectStatusInvoer(OrderStatus Status);
public record BezoekLijn(Guid? Id, string? Omschrijving);
public record BezoekWijziging(List<BezoekLijn>? Lijnen);
public record BezoekInvoer(string? Type, Guid? SubprojectId, List<string>? Lijnen, Guid? WerkbonId);
