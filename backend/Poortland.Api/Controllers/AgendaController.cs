using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;
using Poortland.Api.Auth;
using Poortland.Api.Data;
using Poortland.Api.Domein;

namespace Poortland.Api.Controllers;

// Agenda van de ploegen (Tom 7 dec, TS-06 L59, migratie 0090). De planner sleept bonnen uit
// Te plannen naar een dag en een uur; elke bon krijgt een begin, een einde en een ploeg.
//   Herstelling en onderhoud staan in Te plannen zodra ze aangemaakt zijn.
//   Plaatsing (1, 2, 3 ...) en automatisatie zodra het project op Plaatsing plannen staat.
[ApiController]
[Route("api/v1/agenda")]
[Authorize]
public class AgendaController(PoortlandDbContext db, ClaimsContext claims) : ControllerBase
{
    record Schat(decimal Uren, int? Plaatsers, string Transport);
    public record AgendaInvoer(DateTimeOffset? Start, DateTimeOffset? Eind, Guid? PloegId);
    public record MensenInvoer(List<Guid> MedewerkerIds);
    public record MensRij(Guid Id, string? Voornaam, string Naam, bool IsActief, string? Functie);

    // Alle medewerkers via medewerker_lijst(): de tabel medewerker zelf is voor de planning afgeschermd.
    async Task<List<MensRij>> Lijst() => await db.Database
        .SqlQuery<MensRij>($"select id, voornaam, naam, is_actief, functie from medewerker_lijst()")
        .ToListAsync();
    static string Volledig(MensRij m) => $"{m.Voornaam} {m.Naam}".Trim();

    // Techniekers en plaatsers om manueel aan een bon toe te voegen (Tom 9 dec, TS-06 L79).
    [HttpGet("mensen")]
    public async Task<IActionResult> Mensen() =>
        Ok((await Lijst()).Where(m => m.IsActief && m.Functie != null).OrderBy(m => m.Functie).ThenBy(Volledig)
            .Select(m => new { m.Id, naam = Volledig(m), m.Functie }));

    [HttpPut("werkbonnen/{id:guid}/mensen")]
    [VereistRol("planning")]
    public async Task<IActionResult> ZetMensen(Guid id, MensenInvoer invoer)
    {
        var bon = await db.Werkbonnen.FirstOrDefaultAsync(w => w.Id == id && w.VerwijderdOp == null);
        if (bon is null) return NotFound();
        if (bon.Status is WerkbonStatus.KlantGetekend or WerkbonStatus.VerwerktInFacturatie)
            return Conflict(new { fout = "Deze bon is door de klant getekend en wijzigt niet meer." });
        var gekend = (await Lijst()).Where(m => m.IsActief).Select(m => m.Id).ToHashSet();
        var nieuw = invoer.MedewerkerIds.Distinct().ToList();
        if (nieuw.Any(x => !gekend.Contains(x))) return BadRequest(new { fout = "Onbekende of niet actieve medewerker." });
        var bestaand = await db.WerkbonMedewerkers.Where(x => x.WerkbonId == id).ToListAsync();
        db.WerkbonMedewerkers.RemoveRange(bestaand.Where(x => !nieuw.Contains(x.MedewerkerId)));
        foreach (var m in nieuw.Where(m => bestaand.All(x => x.MedewerkerId != m)))
            db.WerkbonMedewerkers.Add(new WerkbonMedewerker { WerkbonId = id, MedewerkerId = m });
        await db.SaveChangesAsync();
        return Ok(new { id, medewerkerIds = nieuw });
    }

    static readonly TimeZoneInfo Brussel = TimeZoneInfo.FindSystemTimeZoneById("Europe/Brussels");
    const int UrenPerDag = 8; // een werkdag in de schatting (Tom 7 dec)

    // De bonnen die in de agenda staan tussen van en tot.
    [HttpGet]
    public async Task<IActionResult> Lijst([FromQuery] DateTimeOffset van, [FromQuery] DateTimeOffset tot)
    {
        if (tot <= van || tot - van > TimeSpan.FromDays(62)) return BadRequest(new { fout = "Kies een periode van hoogstens twee maanden." });
        // Placement and automation only once the project is at Plaatsing plannen or later (TS-08 L20).
        var bonnen = await Basis().Where(w => w.GeplandStart != null && w.GeplandStart < tot && w.GeplandEind > van
            && ((w.Type != WerkbonType.Plaatsing && w.Type != WerkbonType.Automatisatie)
                || w.Project!.Status == OrderStatus.PlaatsingPlannen || w.Project.Status == OrderStatus.PlaatsingGepland
                || w.Project.Status == OrderStatus.Geplaatst || w.Project.Status == OrderStatus.Afgesloten)).ToListAsync();
        return Ok(await Kaarten(bonnen));
    }

    // De bonnen die nog een plaats in de agenda moeten krijgen.
    [HttpGet("te-plannen")]
    public async Task<IActionResult> TePlannen()
    {
        var bonnen = await Basis().Where(w => w.GeplandStart == null && w.Status == WerkbonStatus.Open
            && ((w.Type == WerkbonType.Herstelling || w.Type == WerkbonType.Onderhoud)
                || ((w.Type == WerkbonType.Plaatsing || w.Type == WerkbonType.Automatisatie)
                    && (w.Project!.Status == OrderStatus.PlaatsingPlannen || w.Project.Status == OrderStatus.PlaatsingGepland))))
            .OrderBy(w => w.AangemaaktOp).Take(300).ToListAsync();
        return Ok(await Kaarten(bonnen));
    }

    // Een bon in de agenda zetten, verschuiven, een andere ploeg geven of terug naar Te plannen (start leeg).
    [HttpPut("werkbonnen/{id:guid}")]
    [VereistRol("planning")]
    public async Task<IActionResult> Plan(Guid id, AgendaInvoer invoer)
    {
        var bon = await db.Werkbonnen.FirstOrDefaultAsync(w => w.Id == id && w.VerwijderdOp == null);
        if (bon is null) return NotFound();
        // Een bon blijft wijzigbaar tot de klant tekent (Tom 7 dec); daarna ligt hij vast.
        if (bon.Status is WerkbonStatus.KlantGetekend or WerkbonStatus.VerwerktInFacturatie)
            return Conflict(new { fout = "Deze bon is door de klant getekend en verschuift niet meer." });
        var duurVoor = bon.GeplandStart is { } vs && bon.GeplandEind is { } ve ? ve - vs : (TimeSpan?)null;
        if (invoer.Start is { } start)
        {
            var eind = invoer.Eind ?? start.AddHours(2);
            if (eind <= start) return BadRequest(new { fout = "Het einde moet na het begin liggen." });
            if (eind - start > TimeSpan.FromDays(14)) return BadRequest(new { fout = "Een bon duurt hoogstens twee weken." });
            if (start.Minute % 15 != 0 || eind.Minute % 15 != 0) return BadRequest(new { fout = "Plan per kwartier." });
            if (invoer.PloegId is { } pl && !await db.Ploegen.AnyAsync(p => p.Id == pl && p.VerwijderdOp == null))
                return BadRequest(new { fout = "Onbekende ploeg." });
            bon.GeplandStart = start;
            bon.GeplandEind = eind;
            bon.PloegId = invoer.PloegId;
            bon.Uitvoeringsdatum = DateOnly.FromDateTime(TimeZoneInfo.ConvertTime(start, Brussel).DateTime);
        }
        else
        {
            bon.GeplandStart = null; bon.GeplandEind = null; bon.Uitvoeringsdatum = null;
            bon.PloegId = invoer.PloegId;
        }
        // Blok langer of korter gemaakt: de werktijd in het dossier volgt (Tom 8 dec, TS-06 L66).
        // Bij de eerste plaatsing enkel als de duur afwijkt van een schatting die in een werkdag past.
        if (bon.GeplandStart is { } ns && bon.GeplandEind is { } ne && !await db.Projecten.AnyAsync(p => p.Id == bon.ProjectId && p.Vergrendeld))
        {
            var duurNa = ne - ns;
            var rubriek = Inschatting.RubriekVan(bon.Type);
            var huidige = await db.RubriekKenmerken.AsNoTracking().Where(x => x.ProjectId == bon.ProjectId
                && x.SubprojectId == bon.SubprojectId && x.Rubriek == rubriek && x.VerwijderdOp == null).FirstOrDefaultAsync();
            var geschat = huidige is null ? 0m : Inschatting.Uren(huidige);
            var anders = duurVoor is { } dv
                ? dv != duurNa
                : geschat <= Inschatting.UrenPerDag && (decimal)duurNa.TotalHours != (geschat > 0 ? geschat : 2m);
            if (anders) await Inschatting.PasDossierAan(db, bon, duurNa);
        }
        await db.SaveChangesAsync();
        // Projectstatus volgt: Plaatsing gepland zodra alles een plaats heeft (onder systeem).
        if (bon.Type is WerkbonType.Plaatsing or WerkbonType.Automatisatie)
        {
            var medewerker = claims.MedewerkerId;
            var rollen = claims.Rollen.ToList();
            claims.VulAlsSysteem();
            DbClaims.Wissel(db, claims);
            await Domein.ProjectStatusService.Volg(db, bon.ProjectId);
            await db.SaveChangesAsync();
            if (medewerker is { } m) { claims.VulMedewerkerAan(m, rollen); DbClaims.Wissel(db, claims); }
        }
        return Ok(new { bon.Id, bon.GeplandStart, bon.GeplandEind, bon.PloegId });
    }

    IQueryable<Werkbon> Basis() => db.Werkbonnen.AsNoTracking()
        .Include(w => w.Project!).ThenInclude(p => p.Klant)
        .Include(w => w.Project!).ThenInclude(p => p.Dossier)
        .Where(w => w.VerwijderdOp == null && w.Project!.VerwijderdOp == null);

    async Task<List<object>> Kaarten(List<Werkbon> bonnen)
    {
        var projectIds = bonnen.Select(b => b.ProjectId).Distinct().ToList();
        // Geschatte duur: werktijd van de opdracht (dagen x 8 + uren), opgeteld over het project.
        var schatting = (await db.RubriekKenmerken.AsNoTracking()
            .Where(k => projectIds.Contains(k.ProjectId) && k.VerwijderdOp == null)
            .Select(k => new { k.ProjectId, k.SubprojectId, k.Rubriek, k.DagenWerk, k.UrenWerk, k.AantalPlaatsers, k.Transport }).ToListAsync());
        // Per bon de inschatting van zijn rubriek (opdracht, automatisering, herstelling, onderhoud) en
        // zijn subproject; een bon van het hele project telt de inschattingen van die rubriek op (Tom 8 dec).
        Schat? SchattingVan(Werkbon w)
        {
            var rubriek = Inschatting.RubriekVan(w.Type);
            var g = schatting.Where(k => k.ProjectId == w.ProjectId && k.Rubriek == rubriek
                && (w.SubprojectId == null || k.SubprojectId == w.SubprojectId)).ToList();
            if (g.Count == 0) return null;
            return new Schat(g.Sum(k => (k.DagenWerk ?? 0) * UrenPerDag + (k.UrenWerk ?? 0)), g.Max(k => k.AantalPlaatsers),
                string.Join(", ", g.Select(k => k.Transport).Where(t => !string.IsNullOrWhiteSpace(t)).Distinct()));
        }
        var ploegen = await db.Ploegen.AsNoTracking().Where(p => p.VerwijderdOp == null).ToDictionaryAsync(p => p.Id, p => p.Naam);
        var bonIds = bonnen.Select(b => b.Id).ToList();
        var toegevoegd = (await db.WerkbonMedewerkers.AsNoTracking().Where(x => bonIds.Contains(x.WerkbonId)).ToListAsync())
            .GroupBy(x => x.WerkbonId).ToDictionary(g => g.Key, g => g.Select(x => x.MedewerkerId).ToList());
        var namen = toegevoegd.Count == 0 ? new() : (await Lijst()).ToDictionary(m => m.Id, m => (naam: Volledig(m), m.Functie));
        // Aanvulling van het subproject van de bon, anders van het hoofdproject (0100, Tom 8 dec).
        var subIds = bonnen.Where(b => b.SubprojectId != null).Select(b => b.SubprojectId!.Value).Distinct().ToList();
        var subAanvulling = await db.Subprojecten.AsNoTracking().Where(x => subIds.Contains(x.Id) && x.Aanvulling != null)
            .ToDictionaryAsync(x => x.Id, x => x.Aanvulling!);
        var aantallen = await db.Werkbonregels.AsNoTracking()
            .Where(r => bonnen.Select(b => b.Id).Contains(r.WerkbonId) && r.VerwijderdOp == null)
            .GroupBy(r => r.WerkbonId).Select(g => new { g.Key, n = g.Count() }).ToDictionaryAsync(x => x.Key, x => x.n);
        return bonnen.Select(w =>
        {
            var s = SchattingVan(w);
            var titel = w.Type switch
            {
                WerkbonType.Plaatsing => $"Plaatsing {w.PlaatsingNummer ?? 1}",
                WerkbonType.Automatisatie => "Automatisatie",
                WerkbonType.Herstelling => "Herstelling",
                _ => "Onderhoud"
            };
            var k = w.Project!.Klant;
            return (object)new
            {
                w.Id, w.Type, titel, w.Status, w.GeplandStart, w.GeplandEind, w.PloegId,
                ploeg = w.PloegId is { } p ? ploegen.GetValueOrDefault(p) : null,
                lijnen = aantallen.GetValueOrDefault(w.Id),
                mensen = (toegevoegd.GetValueOrDefault(w.Id) ?? []).Where(namen.ContainsKey)
                    .Select(m => new { id = m, naam = namen[m].naam, functie = namen[m].Functie }).OrderBy(x => x.naam).ToList(),
                aanvulling = w.SubprojectId is { } sid && subAanvulling.TryGetValue(sid, out var sa) ? sa : w.Project.Aanvulling,
                geschatteUren = s is { Uren: > 0 } ? s.Uren : (decimal?)null,
                plaatsers = s?.Plaatsers, transport = string.IsNullOrEmpty(s?.Transport) ? null : s!.Transport,
                project = new
                {
                    w.Project.Id, w.Project.Volgnummer, w.Project.Werfadres, w.Project.Status,
                    dossierNummer = w.Project.Dossier?.Nummer,
                    klant = k is null ? null : new { k.Naam, k.Voornaam, k.Bedrijfsnaam }
                }
            };
        }).ToList();
    }
}
