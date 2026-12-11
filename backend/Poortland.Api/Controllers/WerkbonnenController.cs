using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;
using Poortland.Api.Adapters;
using Poortland.Api.Auth;
using Poortland.Api.Data;
using Poortland.Api.Domein;

namespace Poortland.Api.Controllers;

// TS-09 Veld en werkbon, eerste online versie. De werkbon vervangt de
// doorslagbon: werken, materialen met afwijking, meerwerk, foto's voor en na
// (FR-009) en de klanthandtekening op het scherm (FR-013). Offline met
// PowerSync volgt in een latere fase.
[ApiController]
[Route("api/v1")]
[Authorize]
public class WerkbonnenController(PoortlandDbContext db, ClaimsContext claims, SupabaseOpslag opslag) : ControllerBase
{
    const string Bucket = "werkbon";
    static readonly string[] FotoTypes = ["image/jpeg", "image/png", "image/webp", "image/heic"];

    public record WerkbonInvoer(Guid ProjectId, WerkbonType Type, Guid? PlaatserId, Guid? PlanningsitemId, DateOnly? Uitvoeringsdatum,
        Guid? SubprojectId = null);
    public record WerkbonWijziging(DateOnly? Uitvoeringsdatum, TimeOnly? UrenBegin, TimeOnly? UrenEinde, string? Opmerkingen,
        string? OpmerkingKlant = null);
    public record RegelInvoer(string Soort, string Omschrijving, decimal? Aantal, string? Eenheid,
        bool? AfwijkingVanStuklijst, Guid? ArtikelId);
    // Customer and fitter sign on the iPad (TS-09 L09).
    public record TekenInvoer(string HandtekeningPng, decimal? GpsLat, decimal? GpsLon,
        string? KlantNaam = null, bool Akkoord = false, bool Voorbehoud = false, string? VoorbehoudTekst = null,
        string? KlantOpmerking = null, string? PlaatserHandtekeningPng = null, string? PlaatserNaam = null);

    // Plaatsersnamen in een keer laden zodat de lijstprojectie geen query per bon doet
    // (audit performantie 1, patroon uit PlanningController).
    async Task<Dictionary<Guid, string>> LaadPlaatsers(IEnumerable<Werkbon> bonnen)
    {
        // Ook wie de bon aanmaakte, voor de auteur in het journaal (Tom 7 dec).
        var ids = bonnen.Select(w => w.PlaatserId)
            .Concat(bonnen.Where(w => w.AangemaaktDoor != null).Select(w => w.AangemaaktDoor!.Value)).Distinct().ToList();
        return await db.Medewerkers.AsNoTracking()
            .Where(m => ids.Contains(m.Id))
            .ToDictionaryAsync(m => m.Id, m => ($"{m.Voornaam} {m.Naam}").Trim());
    }

    // Projectie doet zelf databankqueries (inschatting, groep, auteur): een DbContext mag maar
    // een query tegelijk draaien, dus bon na bon en nooit via Task.WhenAll (fout 8 dec).
    async Task<List<object>> ProjectiesNaElkaar(IEnumerable<Werkbon> bonnen, IReadOnlyDictionary<Guid, string> namen)
    {
        var lijst = new List<object>();
        foreach (var w in bonnen) lijst.Add(await Projectie(w, namen));
        return lijst;
    }

    async Task<object> Projectie(Werkbon w, IReadOnlyDictionary<Guid, string> plaatsers)
    {
        // Signed urls parallel ophalen in plaats van een voor een (audit snelheid 1).
        var fotos = await Task.WhenAll(w.Fotos.Where(f => f.VerwijderdOp == null).Select(async f =>
        {
            string? url = null;
            try { url = await opslag.SignedUrl(Bucket, f.BestandPad, 600); } catch { }
            return (object)new { f.Id, f.Moment, f.Bestandsnaam, f.GpsLat, f.GpsLon, f.AangemaaktOp, url };
        }));
        // Inschatting bij een plaatsingsbon (Tom 7 dec): van het subproject, anders van het project.
        object? inschatting = null;
        if (w.Type == WerkbonType.Plaatsing)
        {
            var kandidaten = await db.RubriekKenmerken.AsNoTracking()
                .Where(k => k.ProjectId == w.ProjectId && k.Rubriek == "opdracht" && k.VerwijderdOp == null
                    && (k.SubprojectId == w.SubprojectId || k.SubprojectId == null))
                .Select(k => new { k.SubprojectId, k.AantalPlaatsers, k.DagenWerk, k.UrenWerk, k.Transport }).ToListAsync();
            inschatting = kandidaten.FirstOrDefault(k => k.SubprojectId == w.SubprojectId) ?? kandidaten.FirstOrDefault();
        }
        // Groep per regel (Tom 7 dec, TS-06 L59): een bon van het hele project toont eerst het
        // hoofdproject en dan elk subproject met zijn lijnen.
        var bronIds = w.Regels.Where(r => r.ProjectregelId != null).Select(r => r.ProjectregelId!.Value).ToList();
        var subVan = await db.Projectregels.AsNoTracking().Where(r => bronIds.Contains(r.Id))
            .ToDictionaryAsync(r => r.Id, r => r.SubprojectId);
        var subIds = subVan.Values.Where(v => v != null).Select(v => v!.Value).Distinct().ToList();
        var subNamen = await db.Subprojecten.AsNoTracking().Where(x => subIds.Contains(x.Id))
            .ToDictionaryAsync(x => x.Id, x => new { x.Naam, x.Volgnummer });
        var hoofdNaam = w.Project?.Naam is { Length: > 0 } pn ? pn : "Hoofdproject";
        string GroepVan(Werkbonregel r) => r.ProjectregelId is { } pid && subVan.GetValueOrDefault(pid) is { } sid && subNamen.TryGetValue(sid, out var sn) ? sn.Naam : hoofdNaam;
        int VolgordeVan(Werkbonregel r) => r.ProjectregelId is { } pid && subVan.GetValueOrDefault(pid) is { } sid && subNamen.TryGetValue(sid, out var sn) ? sn.Volgnummer + 1 : 0;
        // Lines that came from the dossier are the job itself (opdracht); lines added in the field are
        // reports (TS-09 L01): the same approach for placement, repair, maintenance and automation.
        // People on the job and the planned moment, for the head of the job (TS-09 L01).
        var mensIds = await db.WerkbonMedewerkers.AsNoTracking().Where(x => x.WerkbonId == w.Id).Select(x => x.MedewerkerId).ToListAsync();
        var mensen = await db.Medewerkers.AsNoTracking().Where(m => mensIds.Contains(m.Id))
            .OrderBy(m => m.Voornaam).Select(m => new { m.Id, naam = (m.Voornaam + " " + m.Naam).Trim() }).ToListAsync();
        // What goes along: the article lines of this kind of work with their product sheet, per (sub)project.
        var werksoort = w.Type switch { WerkbonType.Herstelling => "herstelling", WerkbonType.Onderhoud => "onderhoud", _ => "plaatsing" };
        var materiaalRegels = await db.Projectregels.AsNoTracking()
            .Where(r => r.ProjectId == w.ProjectId && r.VerwijderdOp == null && r.Rubriek != "opdracht" && r.Werksoort == werksoort
                && !bronIds.Contains(r.Id)
                && (w.Type != WerkbonType.Automatisatie || r.Rubriek == "automatisering")
                && (w.SubprojectId == null || r.SubprojectId == w.SubprojectId))
            .OrderBy(r => r.Rubriek).ThenBy(r => r.Volgnummer).ToListAsync();
        var matSubIds = materiaalRegels.Where(r => r.SubprojectId != null).Select(r => r.SubprojectId!.Value).Except(subNamen.Keys).Distinct().ToList();
        if (matSubIds.Count > 0)
            foreach (var x in await db.Subprojecten.AsNoTracking().Where(x => matSubIds.Contains(x.Id)).ToListAsync())
                subNamen[x.Id] = new { x.Naam, x.Volgnummer };
        var materiaal = materiaalRegels
            .OrderBy(r => r.SubprojectId is { } sid && subNamen.TryGetValue(sid, out var sn) ? sn.Volgnummer + 1 : 0)
            .Select(r => new
            {
                r.Id, r.Rubriek, r.ArtikelCode, r.Omschrijving, r.Aantal,
                groep = r.SubprojectId is { } sid && subNamen.TryGetValue(sid, out var sn) ? sn.Naam : hoofdNaam,
                r.Model, r.Materiaal, r.BreedteMm, r.HoogteMm, r.DiepteMm, r.TweedeBreedteMm, r.TweedeHoogteMm, r.TweedeDiepteMm, r.RalCode, r.Lakklasse, r.Voorbehandeling, r.Commentaar
            }).ToList();
        string? handtekeningUrl = null;
        if (w.KlanthandtekeningPad is not null)
            try { handtekeningUrl = await opslag.SignedUrl(Bucket, w.KlanthandtekeningPad, 600); } catch { }
        return new
        {
            w.Id, w.ProjectId, w.PlaatserId, w.Type, w.PlaatsingNummer, w.Status, w.Uitvoeringsdatum, w.UrenBegin, w.UrenEinde,
            w.Opmerkingen, w.GetekendOp, handtekeningUrl, inschatting, w.GeplandStart, w.GeplandEind, mensen, materiaal,
            w.OpmerkingKlant, w.KlantNaam, w.KlantOpmerking, w.AkkoordVoorbehoud, w.VoorbehoudTekst, w.PlaatserNaam,
            w.GevalideerdOp, gevalideerd = w.GevalideerdOp != null,
            plaatser = plaatsers.GetValueOrDefault(w.PlaatserId, "—"),
            w.AangemaaktOp,
            auteur = w.AangemaaktDoor is { } door ? plaatsers.GetValueOrDefault(door, "—") : "—",
            project = w.Project is null ? null : new
            {
                w.Project.Id, w.Project.Nummer, w.Project.Werfadres, w.Project.Naam, w.Project.Volgnummer,
                klant = new { w.Project.Klant!.Naam, w.Project.Klant.Voornaam, w.Project.Klant.Bedrijfsnaam }
            },
            regels = w.Regels.Where(r => r.VerwijderdOp == null).OrderBy(VolgordeVan).ThenBy(r => r.AangemaaktOp)
                .Select(r => new { r.Id, r.Soort, r.Omschrijving, r.Aantal, r.Eenheid,
                    r.AfwijkingVanStuklijst, r.ArtikelId, r.ArtikelCode, r.ProjectregelId, groep = GroepVan(r),
                    opdracht = r.ProjectregelId != null, r.Uitgevoerd, r.UitgevoerdOp, r.NietUitgevoerdReden }),
            fotos
        };
    }

    [HttpGet("projecten/{projectId:guid}/werkbonnen")]
    public async Task<IActionResult> VanProject(Guid projectId)
    {
        var bonnen = await db.Werkbonnen.AsNoTracking()
            .Include(w => w.Project!).ThenInclude(p => p.Klant)
            .Include(w => w.Regels).Include(w => w.Fotos)
            .Where(w => w.ProjectId == projectId && w.VerwijderdOp == null)
            .OrderByDescending(w => w.AangemaaktOp)
            .ToListAsync();
        var namen = await LaadPlaatsers(bonnen);
        var lijst = await ProjectiesNaElkaar(bonnen, namen);
        return Ok(lijst);
    }

    // Journaal (Tom 6 dec): alle bonnen van een type (herstelling of onderhoud) voor een
    // project en subproject, de jongste eerst, met uitvoerder, lijnen, opmerking en foto's.
    [HttpGet("projecten/{projectId:guid}/journaal")]
    public async Task<IActionResult> Journaal(Guid projectId, [FromQuery] WerkbonType type, [FromQuery] Guid? subprojectId)
    {
        var bonnen = await db.Werkbonnen.AsNoTracking()
            .Include(w => w.Project!).ThenInclude(p => p.Klant)
            .Include(w => w.Regels).Include(w => w.Fotos)
            .Where(w => w.ProjectId == projectId && w.VerwijderdOp == null && w.Type == type && w.SubprojectId == subprojectId)
            .ToListAsync();
        bonnen = bonnen.OrderByDescending(w => w.Uitvoeringsdatum ?? DateOnly.FromDateTime(w.AangemaaktOp.UtcDateTime))
            .ThenByDescending(w => w.AangemaaktOp).ToList();
        var namen = await LaadPlaatsers(bonnen);
        return Ok(await ProjectiesNaElkaar(bonnen, namen));
    }

    // FR-012: de eigen bonnen van de plaatser, open eerst.
    [HttpGet("werkbonnen/mijn")]
    public async Task<IActionResult> Mijn()
    {
        var mijnId = claims.MedewerkerId!.Value;
        // Field staff see the jobs they are on; planning and the administrator see every open job
        // (Tom 10 dec, TS-09 L01). Placement and automation only from Plaatsing plannen on (TS-08 L20).
        var alles = claims.Heeft("planning", "beheerder");
        var mijnBonnen = db.WerkbonMedewerkers.Where(x => x.MedewerkerId == mijnId).Select(x => x.WerkbonId);
        var bonnen = await db.Werkbonnen.AsNoTracking()
            .Include(w => w.Project!).ThenInclude(p => p.Klant)
            .Include(w => w.Regels).Include(w => w.Fotos)
            .Where(w => w.VerwijderdOp == null && w.Status != WerkbonStatus.VerwerktInFacturatie
                && (alles || mijnBonnen.Contains(w.Id) || w.PlaatserId == mijnId)
                // No automation jobs in the field list, and a job without lines is no job (Tom 10 dec, TS-09 L02).
                && w.Type != WerkbonType.Automatisatie
                && w.Regels.Any(r => r.VerwijderdOp == null)
                && ((w.Type != WerkbonType.Plaatsing && w.Type != WerkbonType.Automatisatie)
                    || w.Project!.Status == OrderStatus.PlaatsingPlannen || w.Project.Status == OrderStatus.PlaatsingGepland
                    || w.Project.Status == OrderStatus.Geplaatst || w.Project.Status == OrderStatus.Afgesloten))
            .OrderBy(w => w.Status).ThenBy(w => w.GeplandStart == null).ThenBy(w => w.GeplandStart).ThenBy(w => w.Uitvoeringsdatum)
            .Take(80)
            .ToListAsync();
        var namen = await LaadPlaatsers(bonnen);
        var lijst = await ProjectiesNaElkaar(bonnen, namen);
        return Ok(lijst);
    }

    [HttpGet("werkbonnen/{id:guid}")]
    public async Task<IActionResult> Detail(Guid id)
    {
        var bon = await db.Werkbonnen.AsNoTracking()
            .Include(w => w.Project!).ThenInclude(p => p.Klant)
            .Include(w => w.Regels).Include(w => w.Fotos)
            .FirstOrDefaultAsync(w => w.Id == id && w.VerwijderdOp == null);
        if (bon is null) return NotFound();
        return Ok(await Projectie(bon, await LaadPlaatsers([bon])));
    }

    // De planner (of montage zelf) maakt de werkbon aan (TS-09 sectie 4 en 7).
    [HttpPost("werkbonnen")]
    [VereistRol("planning", "montage")]
    public async Task<IActionResult> Maak(WerkbonInvoer invoer)
    {
        if (invoer.SubprojectId is { } sid && !await db.Subprojecten.AnyAsync(s =>
                s.Id == sid && s.ProjectId == invoer.ProjectId && s.VerwijderdOp == null))
            return BadRequest(new { fout = "Dit subproject hoort niet bij het project." });
        var bon = new Werkbon
        {
            ProjectId = invoer.ProjectId, Type = invoer.Type, SubprojectId = invoer.SubprojectId,
            PlaatserId = invoer.PlaatserId ?? claims.MedewerkerId!.Value,
            PlanningsitemId = invoer.PlanningsitemId,
            Uitvoeringsdatum = invoer.Uitvoeringsdatum ?? DateOnly.FromDateTime(DateTime.Today),
            AangemaaktDoor = claims.MedewerkerId
        };
        // Elke plaatsing krijgt automatisch het volgende nummer binnen het dossier.
        // Verwijderde bonnen tellen mee zodat een nummer nooit hergebruikt wordt.
        if (invoer.Type == WerkbonType.Plaatsing)
        {
            var hoogste = await db.Werkbonnen
                .Where(w => w.ProjectId == invoer.ProjectId && w.Type == WerkbonType.Plaatsing)
                .MaxAsync(w => (int?)w.PlaatsingNummer);
            bon.PlaatsingNummer = (hoogste ?? 0) + 1;
        }
        db.Werkbonnen.Add(bon);
        // De regels uit het globaal overzicht die voor deze LSB gekozen zijn,
        // komen meteen op de nieuwe bon (migratie 0051).
        await Domein.SamenstellingService.ZetOverNaarBon(db, bon, claims.MedewerkerId);
        await db.SaveChangesAsync();
        return Ok(new { bon.Id });
    }

    [HttpPatch("werkbonnen/{id:guid}")]
    [VereistRol("montage", "planning")]
    public async Task<IActionResult> Wijzig(Guid id, WerkbonWijziging invoer)
    {
        var bon = await db.Werkbonnen.FirstOrDefaultAsync(w => w.Id == id && w.VerwijderdOp == null);
        if (bon is null) return NotFound();
        if (bon.Status is WerkbonStatus.KlantGetekend or WerkbonStatus.VerwerktInFacturatie)
            return BadRequest(new { fout = "Een getekende werkbon wijzigt niet meer." });
        // Uren einde mag niet vóór uren begin liggen (audit randgevallen 5).
        if (invoer.UrenBegin is { } b && invoer.UrenEinde is { } e && e < b)
            return BadRequest(new { fout = "De einduren liggen vóór de beginuren." });
        if (invoer.Uitvoeringsdatum is { } d) bon.Uitvoeringsdatum = d;
        bon.UrenBegin = invoer.UrenBegin;
        bon.UrenEinde = invoer.UrenEinde;
        if (invoer.Opmerkingen is not null) bon.Opmerkingen = invoer.Opmerkingen;
        if (invoer.OpmerkingKlant is not null) bon.OpmerkingKlant = invoer.OpmerkingKlant;
        await db.SaveChangesAsync();
        return Ok(new { bon.Id });
    }

    [HttpPost("werkbonnen/{id:guid}/regels")]
    [VereistRol("montage", "planning")]
    public async Task<IActionResult> MaakRegel(Guid id, RegelInvoer invoer)
    {
        var bon = await db.Werkbonnen.FirstOrDefaultAsync(w => w.Id == id && w.VerwijderdOp == null);
        if (bon is null) return NotFound();
        if (bon.Status is WerkbonStatus.KlantGetekend or WerkbonStatus.VerwerktInFacturatie)
            return BadRequest(new { fout = "Een getekende werkbon wijzigt niet meer." });
        // Bij een gekozen artikel nemen wij naam, code en eenheid over, zodat de
        // bon leesbaar blijft wanneer het artikel later hernoemd of geschrapt wordt.
        var omschrijving = invoer.Omschrijving;
        string? artikelCode = null;
        var eenheid = invoer.Eenheid;
        if (invoer.ArtikelId is { } artikelId)
        {
            var artikel = await db.Artikelen.AsNoTracking()
                .FirstOrDefaultAsync(a => a.Id == artikelId && a.VerwijderdOp == null);
            if (artikel is null) return BadRequest(new { fout = "Dat artikel bestaat niet." });
            artikelCode = artikel.Code;
            if (string.IsNullOrWhiteSpace(omschrijving)) omschrijving = artikel.Naam;
            eenheid ??= artikel.Eenheid switch
            {
                ArtikelEenheid.LopendeMeter => "m",
                ArtikelEenheid.VierkanteMeter => "m2",
                _ => "stuk"
            };
        }
        if (string.IsNullOrWhiteSpace(omschrijving))
            return BadRequest(new { fout = "Een regel heeft een omschrijving of een artikel nodig." });

        var regel = new Werkbonregel
        {
            WerkbonId = id, Soort = invoer.Soort, Omschrijving = omschrijving.Trim(),
            Aantal = invoer.Aantal, Eenheid = eenheid,
            AfwijkingVanStuklijst = invoer.AfwijkingVanStuklijst ?? false,
            ArtikelId = invoer.ArtikelId, ArtikelCode = artikelCode,
            AangemaaktDoor = claims.MedewerkerId
        };
        db.Werkbonregels.Add(regel);
        await db.SaveChangesAsync();
        return Ok(regel);
    }

    // Tick a job line off in the field (TS-09 L01). Not any more once the customer has signed.
    public record UitgevoerdInvoer(bool Uitgevoerd, string? Reden = null);
    [HttpPut("werkbonregels/{id:guid}/uitgevoerd")]
    [VereistRol("montage", "planning")]
    public async Task<IActionResult> ZetUitgevoerd(Guid id, UitgevoerdInvoer invoer)
    {
        var regel = await db.Werkbonregels.FirstOrDefaultAsync(r => r.Id == id && r.VerwijderdOp == null);
        if (regel is null) return NotFound();
        var bon = await db.Werkbonnen.AsNoTracking().FirstOrDefaultAsync(w => w.Id == regel.WerkbonId && w.VerwijderdOp == null);
        if (bon is null) return NotFound();
        if (bon.Status is WerkbonStatus.KlantGetekend or WerkbonStatus.VerwerktInFacturatie)
            return Conflict(new { fout = "Deze bon is getekend en wijzigt niet meer." });
        regel.Uitgevoerd = invoer.Uitgevoerd;
        regel.UitgevoerdOp = invoer.Uitgevoerd ? DateTimeOffset.UtcNow : null;
        regel.UitgevoerdDoor = invoer.Uitgevoerd ? claims.MedewerkerId : null;
        // A reason means: consciously not done this time (TS-09 L09). Ticking it clears the reason.
        regel.NietUitgevoerdReden = invoer.Uitgevoerd ? null : (string.IsNullOrWhiteSpace(invoer.Reden) ? null : invoer.Reden.Trim());
        await db.SaveChangesAsync();
        return Ok(new { regel.Id, regel.Uitgevoerd });
    }

    // Edit a reported line inline: kind, text and quantity (Tom 10 dec, TS-09 L10). Job lines from the dossier stay as they are.
    public record RegelWijziging(string Soort, string Omschrijving, decimal? Aantal);
    [HttpPut("werkbonregels/{id:guid}")]
    [VereistRol("montage", "planning")]
    public async Task<IActionResult> WijzigRegel(Guid id, RegelWijziging invoer)
    {
        var regel = await db.Werkbonregels.FirstOrDefaultAsync(r => r.Id == id && r.VerwijderdOp == null);
        if (regel is null) return NotFound();
        if (regel.ProjectregelId != null) return BadRequest(new { fout = "Een opdrachtlijn uit het dossier wijzig je niet op de werkbon." });
        var bon = await db.Werkbonnen.AsNoTracking().FirstOrDefaultAsync(w => w.Id == regel.WerkbonId && w.VerwijderdOp == null);
        if (bon is null) return NotFound();
        if (bon.Status is WerkbonStatus.KlantGetekend or WerkbonStatus.VerwerktInFacturatie)
            return Conflict(new { fout = "Deze bon is getekend en wijzigt niet meer." });
        if (invoer.Soort is not ("materiaal" or "meerwerk")) return BadRequest(new { fout = "Kies materiaal of meerwerk." });
        if (string.IsNullOrWhiteSpace(invoer.Omschrijving)) return BadRequest(new { fout = "Vul in wat er gemeld wordt." });
        regel.Soort = invoer.Soort;
        regel.Omschrijving = invoer.Omschrijving.Trim();
        regel.Aantal = invoer.Soort == "materiaal" ? invoer.Aantal : null;
        if (invoer.Soort != "materiaal") regel.Eenheid = null;
        await db.SaveChangesAsync();
        return Ok(new { regel.Id });
    }

    [HttpDelete("werkbonregels/{id:guid}")]
    [VereistRol("montage", "planning")]
    public async Task<IActionResult> VerwijderRegel(Guid id)
    {
        var regel = await db.Werkbonregels.FirstOrDefaultAsync(r => r.Id == id && r.VerwijderdOp == null);
        if (regel is null) return NotFound();
        regel.VerwijderdOp = DateTimeOffset.UtcNow;
        await db.SaveChangesAsync();
        return Ok(new { regel.Id, verwijderd = true });
    }

    // FR-009: foto's voor en na met tijdstempel en eventueel gps.
    [HttpPost("werkbonnen/{id:guid}/fotos")]
    [VereistRol("montage", "planning")]
    [RequestSizeLimit(20 * 1024 * 1024)]
    public async Task<IActionResult> UploadFoto(Guid id, [FromForm] IFormFile bestand, [FromForm] string moment,
        [FromForm] decimal? gpsLat, [FromForm] decimal? gpsLon)
    {
        if (moment is not ("voor" or "na")) return BadRequest(new { fout = "Moment is voor of na." });
        if (!FotoTypes.Contains(bestand.ContentType)) return BadRequest(new { fout = "Toegelaten: jpeg, png, webp of heic." });
        if (bestand.Length == 0 || bestand.Length > 10 * 1024 * 1024) return BadRequest(new { fout = "Maximaal 10 MB per foto." });

        var foto = new Werkbonfoto
        {
            Id = Guid.NewGuid(), WerkbonId = id, Moment = moment,
            Bestandsnaam = bestand.FileName, GpsLat = gpsLat, GpsLon = gpsLon,
            AangemaaktDoor = claims.MedewerkerId
        };
        var extensie = Path.GetExtension(bestand.FileName);
        if (string.IsNullOrWhiteSpace(extensie)) extensie = ".jpg";
        foto.BestandPad = $"{id}/{foto.Id}{extensie}";

        using var geheugen = new MemoryStream();
        await bestand.CopyToAsync(geheugen);
        await opslag.Upload(Bucket, foto.BestandPad, geheugen.ToArray(), bestand.ContentType);

        db.Werkbonfotos.Add(foto);
        await db.SaveChangesAsync();
        return Ok(new { foto.Id, foto.Moment });
    }

    [HttpPost("werkbonnen/{id:guid}/afronden")]
    [VereistRol("montage")]
    public async Task<IActionResult> Afronden(Guid id)
    {
        var bon = await db.Werkbonnen.FirstOrDefaultAsync(w => w.Id == id && w.VerwijderdOp == null);
        if (bon is null) return NotFound();
        // Every job line is ticked or has a reason why it was not done (Tom 10 dec, TS-09 L09).
        var open = await db.Werkbonregels.CountAsync(r => r.WerkbonId == id && r.VerwijderdOp == null && r.ProjectregelId != null
            && !r.Uitgevoerd && (r.NietUitgevoerdReden == null || r.NietUitgevoerdReden == ""));
        if (open > 0)
            return BadRequest(new { fout = open == 1 ? "Eén lijn in Opdracht is nog niet afgevinkt (rood omrand). Vink ze af, of tik rechts op Niet uitgevoerd en geef een reden."
                : $"{open} lijnen in Opdracht zijn nog niet afgevinkt (rood omrand). Vink ze af, of tik rechts op Niet uitgevoerd en geef een reden." });
        bon.Status = WerkbonStatus.Uitgevoerd;
        await db.SaveChangesAsync();
        return Ok(new { bon.Id, bon.Status });
    }

    // FR-013: de klant tekent op het scherm; de bon bevriest en is meteen
    // beschikbaar voor kantoor, planning en facturatie.
    [HttpPost("werkbonnen/{id:guid}/tekenen")]
    [VereistRol("montage")]
    public async Task<IActionResult> Tekenen(Guid id, TekenInvoer invoer)
    {
        var bon = await db.Werkbonnen.FirstOrDefaultAsync(w => w.Id == id && w.VerwijderdOp == null);
        if (bon is null) return NotFound();
        if (bon.Status != WerkbonStatus.Uitgevoerd) return BadRequest(new { fout = "Rond eerst de werken af; daarna tekent de klant." });
        if (string.IsNullOrWhiteSpace(invoer.KlantNaam)) return BadRequest(new { fout = "Vul de naam van de klant in." });
        if (!invoer.Akkoord) return BadRequest(new { fout = "Vink aan dat de werken uitgevoerd zijn." });
        if (invoer.Voorbehoud && string.IsNullOrWhiteSpace(invoer.VoorbehoudTekst))
            return BadRequest(new { fout = "Licht het voorbehoud kort toe." });
        if (string.IsNullOrWhiteSpace(invoer.PlaatserHandtekeningPng)) return BadRequest(new { fout = "Ook de plaatser tekent." });
        if (Png(invoer.PlaatserHandtekeningPng) is not { } plaatserBytes) return BadRequest(new { fout = "De handtekening van de plaatser is geen geldig beeld." });
        var basis64 = invoer.HandtekeningPng;
        var komma = basis64.IndexOf(',');
        if (komma >= 0) basis64 = basis64[(komma + 1)..];
        byte[] bytes;
        try { bytes = Convert.FromBase64String(basis64); }
        catch { return BadRequest(new { fout = "De handtekening is geen geldig beeld." }); }
        if (bytes.Length is 0 or > 2 * 1024 * 1024)
            return BadRequest(new { fout = "De handtekening is leeg of te groot." });

        bon.KlanthandtekeningPad = $"{id}/handtekening.png";
        await opslag.Upload(Bucket, bon.KlanthandtekeningPad, bytes, "image/png");
        bon.HandtekeningMethode = "online";
        bon.PlaatserHandtekeningPad = $"{id}/handtekening-plaatser.png";
        await opslag.Upload(Bucket, bon.PlaatserHandtekeningPad, plaatserBytes, "image/png");
        bon.KlantNaam = invoer.KlantNaam!.Trim();
        bon.KlantOpmerking = string.IsNullOrWhiteSpace(invoer.KlantOpmerking) ? null : invoer.KlantOpmerking.Trim();
        bon.AkkoordVoorbehoud = invoer.Voorbehoud;
        bon.VoorbehoudTekst = invoer.Voorbehoud ? invoer.VoorbehoudTekst!.Trim() : null;
        bon.PlaatserNaam = string.IsNullOrWhiteSpace(invoer.PlaatserNaam)
            ? await db.Medewerkers.Where(m => m.Id == claims.MedewerkerId).Select(m => (m.Voornaam + " " + m.Naam).Trim()).FirstOrDefaultAsync()
            : invoer.PlaatserNaam.Trim();
        bon.GpsLat = invoer.GpsLat;
        bon.GpsLon = invoer.GpsLon;
        bon.Status = WerkbonStatus.KlantGetekend;
        // Zonder dit bleef het moment van tekenen leeg en drukte de pdf
        // "digitaal getekend op" af zonder datum.
        bon.GetekendOp = DateTimeOffset.UtcNow;

        await db.SaveChangesAsync();
        // Zijn alle plaatsings en automatisatiebonnen getekend, dan wordt het project Geplaatst
        // (Tom 7 dec, TS-06 L59). Onder systeem, want montage mag de projectstatus niet zetten.
        if (bon.Type is WerkbonType.Plaatsing or WerkbonType.Automatisatie)
        {
            claims.VulAlsSysteem();
            DbClaims.Wissel(db, claims);
            await ProjectStatusService.Volg(db, bon.ProjectId);
            await db.SaveChangesAsync();
        }
        return Ok(new { bon.Id, bon.Status, bon.GetekendOp });
    }

    // De werkbon als pdf: vervangt de papieren doorslagbon richting klant en
    // facturatie, met regels, foto's en de digitale handtekening erop.
    // The job as pdf, also the frozen document that goes to the customer after validation (TS-09 L09).
    async Task<(byte[] bytes, string naam)?> MaakPdf(Guid id, WerkbonPdfService pdfService, OfferteService offerteService)
    {
        var bon = await db.Werkbonnen.AsNoTracking()
            .Include(w => w.Project!).ThenInclude(p => p.Klant)
            .Include(w => w.Regels).Include(w => w.Fotos)
            .FirstOrDefaultAsync(w => w.Id == id && w.VerwijderdOp == null);
        if (bon is null) return null;
        var namen = await LaadPlaatsers([bon]);
        var (bedrijf, _, _) = await offerteService.LaadSjabloonGegevens();
        byte[]? handtekening = null, handtekeningPlaatser = null;
        if (bon.KlanthandtekeningPad is not null)
            try { handtekening = await opslag.Download(Bucket, bon.KlanthandtekeningPad); } catch { }
        if (bon.PlaatserHandtekeningPad is not null)
            try { handtekeningPlaatser = await opslag.Download(Bucket, bon.PlaatserHandtekeningPad); } catch { }
        var fotos = new List<WerkbonPdfService.FotoBijlage>();
        foreach (var f in bon.Fotos.Where(f => f.VerwijderdOp == null).OrderBy(f => f.AangemaaktOp))
            try { fotos.Add(new(f.Moment, f.Bestandsnaam, await opslag.Download(Bucket, f.BestandPad))); } catch { }
        // De contactpersoon van de klant hoort bij Tel op de bon. Eerste contactpersoon met een nummer.
        string? contact = null;
        if (bon.Project?.KlantId is { } klantId)
        {
            var cp = await db.Contactpersonen.AsNoTracking()
                .Where(c => c.KlantId == klantId && c.VerwijderdOp == null && c.Telefoon != null)
                .OrderBy(c => c.AangemaaktOp)
                .Select(c => new { c.Naam, c.Telefoon }).FirstOrDefaultAsync();
            if (cp is not null) contact = $"{cp.Naam} · {cp.Telefoon}";
        }
        var mensIds = await db.WerkbonMedewerkers.AsNoTracking().Where(x => x.WerkbonId == id).Select(x => x.MedewerkerId).ToListAsync();
        var ploeg = await db.Medewerkers.AsNoTracking().Where(m => mensIds.Contains(m.Id)).Select(m => (m.Voornaam + " " + m.Naam).Trim()).ToListAsync();
        var plaatser = ploeg.Count > 0 ? string.Join(", ", ploeg) : namen.GetValueOrDefault(bon.PlaatserId, "—");
        var bytes = pdfService.Genereer(bon, plaatser, bedrijf, handtekening, fotos, contact: contact,
            bonOpmerking: string.IsNullOrWhiteSpace(bon.Opmerkingen) ? bon.OpmerkingKlant : bon.Opmerkingen, handtekeningPlaatser: handtekeningPlaatser);
        var naam = $"LSB_{WerkbonPdfService.TypeTekst(bon).Replace(' ', '_')}_dossier_{bon.Project?.Nummer.ToString() ?? "onbekend"}.pdf";
        return (bytes, naam);
    }

    // De werkbon als pdf: vervangt de papieren doorslagbon richting klant en facturatie.
    // Een gevalideerde bon geeft altijd het bevroren document dat de klant kreeg.
    [HttpGet("werkbonnen/{id:guid}/pdf")]
    public async Task<IActionResult> Pdf(Guid id,
        [FromServices] WerkbonPdfService pdfService, [FromServices] OfferteService offerteService)
    {
        var bevroren = await db.Werkbonnen.AsNoTracking().Where(w => w.Id == id && w.VerwijderdOp == null)
            .Select(w => new { w.PdfPad, w.Type, w.PlaatsingNummer, nummer = w.Project!.Nummer }).FirstOrDefaultAsync();
        if (bevroren is null) return NotFound();
        if (bevroren.PdfPad is { } pad)
            try { return File(await opslag.Download("documenten", pad), "application/pdf", Path.GetFileName(pad)); } catch { }
        var pdf = await MaakPdf(id, pdfService, offerteService);
        if (pdf is null) return NotFound();
        return File(pdf.Value.bytes, "application/pdf", pdf.Value.naam);
    }

    // Valideren (Tom 10 dec, TS-09 L09): the fitter validates right after both signatures. The pdf is
    // frozen with its sha256, mailed to the customer through the platform mailer and logged as
    // communication. Agreement with reservation sends a notification to planning and the administrator.
    [HttpPost("werkbonnen/{id:guid}/valideren")]
    [VereistRol("montage", "planning")]
    public async Task<IActionResult> Valideren(Guid id,
        [FromServices] WerkbonPdfService pdfService, [FromServices] OfferteService offerteService, [FromServices] IEmailVerzender email)
    {
        var bon = await db.Werkbonnen.Include(w => w.Project!).ThenInclude(p => p.Klant)
            .FirstOrDefaultAsync(w => w.Id == id && w.VerwijderdOp == null);
        if (bon is null) return NotFound();
        if (bon.Status != WerkbonStatus.KlantGetekend) return BadRequest(new { fout = "De klant heeft nog niet getekend." });
        if (bon.GevalideerdOp is not null) return Ok(new { bon.Id, gevalideerd = true });
        var pdf = await MaakPdf(id, pdfService, offerteService);
        if (pdf is null) return NotFound();
        var (bytes, naam) = pdf.Value;
        var hash = Convert.ToHexString(System.Security.Cryptography.SHA256.HashData(bytes)).ToLowerInvariant();
        var pad = $"werkbonnen/{id}/{naam}";
        try { await opslag.Upload("documenten", pad, bytes, "application/pdf"); } catch { pad = null!; }

        // Recipient: the contact person marked to receive documents, otherwise the customer.
        var klant = bon.Project?.Klant;
        var persoon = await OfferteOntvanger.Gekozen(db, klant?.Id, null);
        var aan = persoon?.Email ?? klant?.Email;
        var aanspreking = persoon is not null ? (persoon.Voornaam ?? persoon.Naam)
            : klant?.Type == KlantType.Particulier && !string.IsNullOrWhiteSpace(klant?.Voornaam) ? klant!.Voornaam : klant?.Naam;
        var wat = WerkbonPdfService.TypeTekst(bon).ToLowerInvariant();
        var wanneer = (bon.GeplandStart ?? bon.GetekendOp ?? DateTimeOffset.UtcNow).ToString("dd/MM/yyyy");
        var onderwerp = $"Poortland werkbon {WerkbonPdfService.TypeTekst(bon)} dossier {bon.Project?.Nummer}";
        var tekst = $"{(string.IsNullOrWhiteSpace(aanspreking) ? "Beste," : $"Beste {aanspreking!.Trim()},")}\n\n"
            + $"Bedankt voor het vertrouwen. In bijlage vindt u de door u ondertekende werkbon van de {wat} op {wanneer}.\n\n"
            + (bon.AkkoordVoorbehoud ? "U tekende onder voorbehoud. We nemen hierover zo snel mogelijk contact met u op.\n\n" : "")
            + "Heeft u nog vragen? Laat het ons gerust weten.\n\nMet vriendelijke groeten,";
        var status = CommunicatieStatus.Gelogd;
        if (!string.IsNullOrWhiteSpace(aan))
        {
            await email.Verzend(aan!, onderwerp, $"{tekst}\n\n{EmailHandtekening.Tekst}", (bytes, naam), null, null, EmailHandtekening.Bericht(tekst));
            status = CommunicatieStatus.Verzonden;
        }
        bon.PdfPad = pad; bon.PdfHash = hash;
        bon.GevalideerdOp = DateTimeOffset.UtcNow; bon.GevalideerdDoor = claims.MedewerkerId;
        db.Communicaties.Add(new Communicatie
        {
            KlantId = klant?.Id, ProjectId = bon.ProjectId, Onderwerp = onderwerp,
            Inhoud = $"Aan: {aan ?? "geen e-mailadres bekend"}\n\n{tekst}\n\nsha256 {hash}", InhoudPad = pad,
            VerzondenOp = DateTimeOffset.UtcNow, Status = status, AangemaaktDoor = claims.MedewerkerId
        });
        await db.SaveChangesAsync();

        if (bon.AkkoordVoorbehoud)
        {
            var ontvangers = await db.MedewerkerRollen.AsNoTracking()
                .Where(x => x.Rol == Rol.Planning || x.Rol == Rol.Beheerder).Select(x => x.MedewerkerId).Distinct().ToListAsync();
            claims.VulAlsSysteem();
            DbClaims.Wissel(db, claims);
            foreach (var m in ontvangers)
                db.Notificaties.Add(new Notificatie
                {
                    MedewerkerId = m, Type = "werkbon", Titel = $"Getekend onder voorbehoud · dossier {bon.Project?.Nummer}",
                    Boodschap = bon.VoorbehoudTekst, EntiteitType = "project", EntiteitId = bon.ProjectId
                });
            await db.SaveChangesAsync();
        }
        return Ok(new { bon.Id, gevalideerd = true, verzonden = status == CommunicatieStatus.Verzonden, aan });
    }

    static byte[]? Png(string data)
    {
        var komma = data.IndexOf(',');
        if (komma >= 0) data = data[(komma + 1)..];
        try { var b = Convert.FromBase64String(data); return b.Length is 0 or > 2 * 1024 * 1024 ? null : b; } catch { return null; }
    }

    [HttpPost("werkbonnen/{id:guid}/naar-facturatie")]
    [VereistRol("boekhouding")]
    public async Task<IActionResult> NaarFacturatie(Guid id)
    {
        var bon = await db.Werkbonnen.FirstOrDefaultAsync(w => w.Id == id && w.VerwijderdOp == null);
        if (bon is null) return NotFound();
        bon.Status = WerkbonStatus.VerwerktInFacturatie;
        await db.SaveChangesAsync();
        return Ok(new { bon.Id, bon.Status });
    }
}
