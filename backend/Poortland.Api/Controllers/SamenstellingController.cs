using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;
using Poortland.Api.Auth;
using Poortland.Api.Data;
using Poortland.Api.Domein;

namespace Poortland.Api.Controllers;

// Samenstelling van een dossier (migratie 0051, Tom 2026-11-18): subprojecten,
// onderdelen met vleugelmaten en het globaal overzicht met de LSB per regel.
// Wie wat mag, beslist de databank via RLS op het domein project.
[ApiController]
[Route("api/v1/samenstelling")]
[Authorize]
public class SamenstellingController(PoortlandDbContext db, ClaimsContext claims) : ControllerBase
{
    public record SubprojectInvoer(string Naam, string? Locatie, string? Soort, string? Type, int? Vleugels, string? Werfadres,
        string? Model = null, string? Kleur = null, string? AlgemeneInfo = null, string? AlgemeneInfoVrij = null,
        string? Materiaal = null, int? BreedteMm = null, int? HoogteMm = null, int? DiepteMm = null, string? Doorzichtigheid = null,
        // Optioneel een vooraf gekozen id: de offerte laat haar lijnen al naar het nieuwe subproject wijzen (0095).
        Guid? Id = null,
        string? Product = null, string? ProductType = null, string? RalCode = null, string? Lakklasse = null, string? Aanvulling = null, string? Glansgraad = null);
    public record TyperingInvoer(string? Model, string? Kleur, string? AlgemeneInfo, string? AlgemeneInfoVrij,
        string? Naam = null, string? Locatie = null, string? Werfadres = null, string? Soort = null, string? Type = null,
        string? Materiaal = null, int? BreedteMm = null, int? HoogteMm = null, int? DiepteMm = null, string? Doorzichtigheid = null,
        string? Product = null, string? ProductType = null, string? RalCode = null, string? Lakklasse = null, string? Aanvulling = null, string? Glansgraad = null);
    // Productvelden van de typering (0086): controleert en geeft een fouttekst of null.
    static string? ProductFout(string? materiaal, int? b, int? h, int? d, string? doorzicht, string? product = null) =>
        Domein.TyperingRegels.ProductFout(materiaal, b, h, d, doorzicht, product);
    // Product, type, RAL en lakklasse (0096, Tom 8 dec): één plek voor dossier en offerte.
    static string? KeuzeFout(string? product, string? type, string? vrij, string? ral, string? lak) =>
        Domein.TyperingRegels.ProductKeuzeFout(product, type, vrij, ral, lak);
    static readonly string[] AlgemeneInfoCodes = ["EV", "DV", "VH", "SR", "DSR", "SV", "DSV", "AFSP", "balustrade", "trapleuning", "raambeveiliging", "vrij"];
    // Controleert de typering; geeft een fouttekst of null (0082).
    static string? TyperingFout(string? model, string? kleur, string? info, string? vrij)
    {
        if (model is { Length: > 120 }) return "Het model is hoogstens 120 tekens.";
        if (kleur is { Length: > 200 }) return "De kleur is hoogstens 200 tekens.";
        if (info is not null && !AlgemeneInfoCodes.Contains(info)) return "Kies de algemene info uit de lijst.";
        if (vrij is { Length: > 200 }) return "De vrije ingave is hoogstens 200 tekens.";
        return null;
    }
    public record OnderdeelInvoer(string Naam, Guid? OuderId, int? BreedteMm, int? HoogteMm);
    public record RegelInvoer(string Rubriek, Guid? SubprojectId, Guid? OnderdeelId, Guid? ArtikelId,
        string? Omschrijving, decimal? Aantal, string? OpdrachtSoort, DateOnly? GeplandeDatum,
        WerkbonType? LsbType, int? LsbPlaatsingNummer, string? Werksoort = null, bool GeenLsb = false);
    public record StatusInvoer(string? Status);
    public record KenmerkInvoer(Guid? SubprojectId, string Rubriek, string? Model, string? Materiaal,
        string? Doorzichtigheid, string? Gewicht, string? Poorttype = null,
        int? AantalPlaatsers = null, decimal? UrenWerk = null, string? Transport = null, int? DagenWerk = null);
    public record BehandelingInvoer(string? Voorbehandeling, string? RalCode, string? Lakklasse,
        string? Model = null, string? Materiaal = null, int? BreedteMm = null, int? HoogteMm = null, int? DiepteMm = null,
        bool MaatStandaard = false, string? Doorzichtigheid = null, string? Gewicht = null,
        string? ToeleverancierVoorbehandeling = null, string? ToeleverancierLakwerk = null, string? Leverancier = null,
        string? Commentaar = null, int? TweedeBreedteMm = null, int? TweedeHoogteMm = null, int? TweedeDiepteMm = null);
    // Inschatting (mensen, werktijd, transport) bij de opdracht, automatisering, herstelling en onderhoud (0099, Tom 8 dec).
    static readonly string[] KenmerkRubrieken = ["afsluitingen", "hekwerk", "opdracht", "automatisering", "herstelling", "onderhoud"];
    static readonly string[] InschattingRubrieken = ["opdracht", "automatisering", "herstelling", "onderhoud"];
    static readonly string[] Materialen = ["staal", "aluminium", "inox", "metaal_hout", "metaal_andere", "hout_massief"];
    static readonly string[] Doorzichtigheden = ["d0", "d0_25", "d25_80", "d80_100"];
    static readonly string[] Gewichten = ["lt20", "g20_40", "gt40"];
    static readonly string[] Voorbehandelingen = ["galvaniseren", "metaliseren", "beitsen", "nvt"];
    static readonly string[] Lakklassen = ["A", "B", "C"];
    static readonly string[] Poorttypes = ["EV", "DV", "ESR", "ESV", "VH"];

    static string? Leeg(string? s) => string.IsNullOrWhiteSpace(s) ? null : s.Trim();
    static BadRequestObjectResult Fout(string tekst) => new(new { fout = tekst });

    // Alles wat het scherm Globaal overzicht nodig heeft in een keer.
    [HttpGet("projecten/{projectId:guid}")]
    public async Task<IActionResult> Lees(Guid projectId)
    {
        var project = await db.Projecten.AsNoTracking()
            .FirstOrDefaultAsync(p => p.Id == projectId && p.VerwijderdOp == null);
        if (project is null) return NotFound();
        var subprojecten = await db.Subprojecten.AsNoTracking()
            .Where(s => s.ProjectId == projectId && s.VerwijderdOp == null)
            .OrderBy(s => s.Volgnummer).ThenBy(s => s.AangemaaktOp).ToListAsync();
        var subIds = subprojecten.Select(s => s.Id).ToList();
        var onderdelen = await db.SubprojectOnderdelen.AsNoTracking()
            .Where(o => subIds.Contains(o.SubprojectId) && o.VerwijderdOp == null)
            .OrderBy(o => o.Volgnummer).ThenBy(o => o.AangemaaktOp).ToListAsync();
        var regels = await db.Projectregels.AsNoTracking()
            .Where(r => r.ProjectId == projectId && r.VerwijderdOp == null)
            .OrderBy(r => r.Volgnummer).ThenBy(r => r.AangemaaktOp).ToListAsync();
        // Aantal notities per lijn, voor het ballonnetje (0076).
        var regelIds = regels.Select(r => r.Id).ToList();
        var notities = await db.ProjectregelNotities.AsNoTracking()
            .Where(n => regelIds.Contains(n.ProjectregelId) && n.VerwijderdOp == null)
            .GroupBy(n => n.ProjectregelId).Select(g => new { g.Key, Aantal = g.Count() })
            .ToDictionaryAsync(x => x.Key, x => x.Aantal);
        // De tekst van het commentaar voor de afdruk (Tom 7 dec, 0085): het journaal is het enige commentaar.
        var notitieTeksten = (await db.ProjectregelNotities.AsNoTracking()
            .Where(n => regelIds.Contains(n.ProjectregelId) && n.VerwijderdOp == null)
            .OrderBy(n => n.AangemaaktOp).Select(n => new { n.ProjectregelId, n.Tekst }).ToListAsync())
            .GroupBy(n => n.ProjectregelId).ToDictionary(g => g.Key, g => g.Select(n => n.Tekst).ToList());
        var bonnen = await db.Werkbonnen.AsNoTracking()
            .Where(w => w.ProjectId == projectId && w.VerwijderdOp == null)
            .Select(w => new { w.Id, w.Type, w.PlaatsingNummer, w.Status, w.SubprojectId, w.Uitvoeringsdatum }).ToListAsync();
        // Hoogste plaatsing die al ergens gebruikt wordt, zodat er nooit een kolom verdwijnt.
        var hoogste = new[] { 3, project.LsbPlaatsingen }
            .Concat(regels.Where(r => r.LsbPlaatsingNummer != null).Select(r => r.LsbPlaatsingNummer!.Value))
            .Concat(bonnen.Where(b => b.PlaatsingNummer != null).Select(b => b.PlaatsingNummer!.Value))
            .Max();
        return Ok(new
        {
            lsbPlaatsingen = hoogste,
            typering = new { project.Model, project.Kleur, project.AlgemeneInfo, project.AlgemeneInfoVrij,
                project.Product, project.ProductType, project.RalCode, project.Lakklasse,
                project.Naam, project.Locatie, project.Werfadres, project.Soort, project.Type,
                project.Materiaal, project.BreedteMm, project.HoogteMm, project.DiepteMm, project.Doorzichtigheid, project.Aanvulling, project.Glansgraad },
            subprojecten = subprojecten.Select(s => new
            {
                s.Id, s.Naam, s.Locatie, s.Werfadres, s.Soort, s.Type, s.Volgnummer, s.Model, s.Kleur, s.AlgemeneInfo, s.AlgemeneInfoVrij,
                s.Product, s.ProductType, s.RalCode, s.Lakklasse,
                s.Materiaal, s.BreedteMm, s.HoogteMm, s.DiepteMm, s.Doorzichtigheid, s.Aanvulling, s.Glansgraad,
                onderdelen = onderdelen.Where(o => o.SubprojectId == s.Id)
                    .Select(o => new { o.Id, o.OuderId, o.Naam, o.BreedteMm, o.HoogteMm, o.Volgnummer })
            }),
            regels = regels.Select(r => new
            {
                r.Id, r.Rubriek, r.SubprojectId, r.OnderdeelId, r.ArtikelId, r.ArtikelCode, r.Omschrijving,
                r.Aantal, r.OpdrachtSoort, r.GeplandeDatum, r.LsbType, r.LsbPlaatsingNummer, r.Status, r.WerkbonId,
                aantalNotities = notities.GetValueOrDefault(r.Id),
                notities = notitieTeksten.GetValueOrDefault(r.Id) ?? [],
                r.Voorbehandeling, r.RalCode, r.Lakklasse, r.Werksoort,
                r.Model, r.Materiaal, r.BreedteMm, r.HoogteMm, r.DiepteMm, r.TweedeBreedteMm, r.TweedeHoogteMm, r.TweedeDiepteMm, r.MaatStandaard, r.Doorzichtigheid, r.Gewicht,
                r.ToeleverancierVoorbehandeling, r.ToeleverancierLakwerk, r.Leverancier, r.Commentaar
            }),
            werkbonnen = bonnen,
            kenmerken = await db.RubriekKenmerken.AsNoTracking()
                .Where(k => k.ProjectId == projectId && k.VerwijderdOp == null)
                .Select(k => new { k.Id, k.SubprojectId, k.Rubriek, k.Model, k.Materiaal, k.Doorzichtigheid, k.Gewicht, k.Poorttype, k.AantalPlaatsers, k.DagenWerk, k.UrenWerk, k.Transport })
                .ToListAsync()
        });
    }

    // Kenmerken van een rubriek bewaren (migratie 0059): één rij per project,
    // subproject (leeg = Algemeen) en rubriek, aangemaakt bij de eerste keuze.
    [HttpPut("projecten/{projectId:guid}/kenmerken")]
    public async Task<IActionResult> BewaarKenmerk(Guid projectId, KenmerkInvoer invoer)
    {
        if (await Vast(projectId)) return VastFout();
        if (!KenmerkRubrieken.Contains(invoer.Rubriek)) return Fout("Onbekende rubriek voor kenmerken.");
        string? Keuze(string? w, string[] lijst) => Leeg(w) is { } v && lijst.Contains(v) ? v : null;
        if (Leeg(invoer.Materiaal) is { } m && !Materialen.Contains(m)) return Fout("Onbekend materiaal.");
        if (Leeg(invoer.Doorzichtigheid) is { } d && !Doorzichtigheden.Contains(d)) return Fout("Onbekende doorzichtigheid.");
        if (Leeg(invoer.Gewicht) is { } g && !Gewichten.Contains(g)) return Fout("Onbekende gewichtsklasse.");
        if (invoer.AantalPlaatsers is { } ap && (ap < 1 || ap > 50)) return Fout("Het aantal plaatsers of techniekers ligt tussen 1 en 50.");
        if (invoer.UrenWerk is { } uw && (uw < 0 || uw > 9999)) return Fout("Vul een geldig aantal uren in.");
        if (invoer.DagenWerk is { } dw && (dw < 0 || dw > 365)) return Fout("Vul een geldig aantal dagen in.");
        if (Leeg(invoer.Transport) is { Length: > 200 }) return Fout("Transport is hoogstens 200 tekens.");
        if (!await db.Projecten.AnyAsync(p => p.Id == projectId && p.VerwijderdOp == null)) return NotFound();
        if (invoer.SubprojectId is { } sid &&
            !await db.Subprojecten.AnyAsync(s => s.Id == sid && s.ProjectId == projectId && s.VerwijderdOp == null))
            return Fout("Dit subproject hoort niet bij het project.");

        var k = await db.RubriekKenmerken.FirstOrDefaultAsync(x => x.ProjectId == projectId &&
            x.SubprojectId == invoer.SubprojectId && x.Rubriek == invoer.Rubriek && x.VerwijderdOp == null);
        if (k is null)
        {
            k = new RubriekKenmerk { ProjectId = projectId, SubprojectId = invoer.SubprojectId, Rubriek = invoer.Rubriek };
            db.RubriekKenmerken.Add(k);
        }
        k.Model = Leeg(invoer.Model);
        k.Materiaal = Keuze(invoer.Materiaal, Materialen);
        k.Doorzichtigheid = Keuze(invoer.Doorzichtigheid, Doorzichtigheden);
        k.Gewicht = Keuze(invoer.Gewicht, Gewichten);
        k.Poorttype = Keuze(invoer.Poorttype, Poorttypes);
        var opdrachtRubriek = InschattingRubrieken.Contains(invoer.Rubriek);
        var urenVoor = Inschatting.Uren(k);
        k.AantalPlaatsers = opdrachtRubriek ? invoer.AantalPlaatsers : null;
        k.DagenWerk = opdrachtRubriek ? invoer.DagenWerk : null;
        k.UrenWerk = opdrachtRubriek && invoer.UrenWerk is { } u ? Math.Round(u, 1) : null;
        k.Transport = opdrachtRubriek ? Leeg(invoer.Transport) : null;
        await db.SaveChangesAsync();
        // Werktijd gewijzigd: de geplande blokken in de agenda volgen (Tom 8 dec, TS-06 L66).
        // Onder systeem, want niet elke rol die het dossier bewerkt, mag bonnen wijzigen.
        if (opdrachtRubriek && Inschatting.Uren(k) is var urenNa && urenNa != urenVoor && urenNa > 0)
        {
            var medewerker = claims.MedewerkerId;
            var rollen = claims.Rollen.ToList();
            claims.VulAlsSysteem();
            DbClaims.Wissel(db, claims);
            await Inschatting.PasAgendaAan(db, projectId, invoer.SubprojectId, invoer.Rubriek, urenNa);
            await db.SaveChangesAsync();
            if (medewerker is { } mw) { claims.VulMedewerkerAan(mw, rollen); DbClaims.Wissel(db, claims); }
        }
        return Ok(new { k.Id });
    }

    // De RAL-codes die het vaakst gekozen worden, bovenaan in de RAL-kiezer (Tom 6 dec).
    [HttpGet("ral-populair")]
    public async Task<IActionResult> RalPopulair()
    {
        var lijst = await db.Projectregels.AsNoTracking()
            .Where(r => r.VerwijderdOp == null && r.RalCode != null)
            .GroupBy(r => r.RalCode!)
            .Select(g => new { code = g.Key, aantal = g.Count() })
            .OrderByDescending(x => x.aantal).ThenBy(x => x.code)
            .Take(8).ToListAsync();
        return Ok(lijst);
    }

    // Behandeling van één lijn (migratie 0060): voorbehandeling, RAL-code en lakklasse.
    [HttpPut("regels/{id:guid}/behandeling")]
    public async Task<IActionResult> ZetBehandeling(Guid id, BehandelingInvoer invoer)
    {
        if (await RegelVast(id)) return VastFout();
        if (Leeg(invoer.Voorbehandeling) is { } vb && !Voorbehandelingen.Contains(vb)) return Fout("Onbekende voorbehandeling.");
        if (Leeg(invoer.Lakklasse) is { } lk && !Lakklassen.Contains(lk)) return Fout("Onbekende lakklasse.");
        if (Leeg(invoer.RalCode) is { Length: > 40 }) return Fout("De RAL-code is te lang.");
        var regel = await db.Projectregels.FirstOrDefaultAsync(r => r.Id == id && r.VerwijderdOp == null);
        if (regel is null) return NotFound();
        if (regel.Rubriek == "opdracht") return Fout("Een opdracht heeft geen behandeling.");
        regel.Voorbehandeling = Leeg(invoer.Voorbehandeling);
        regel.RalCode = Leeg(invoer.RalCode);
        regel.Lakklasse = Leeg(invoer.Lakklasse);
        // Productfiche (migratie 0065).
        if (Leeg(invoer.Materiaal) is { } m && !Materialen.Contains(m)) return Fout("Onbekend materiaal.");
        if (Leeg(invoer.Doorzichtigheid) is { } dz && !Doorzichtigheden.Contains(dz)) return Fout("Onbekende doorzichtigheid.");
        if (Leeg(invoer.Gewicht) is { } g && !Gewichten.Contains(g)) return Fout("Onbekende gewichtsklasse.");
        foreach (var maat in new[] { invoer.BreedteMm, invoer.HoogteMm, invoer.DiepteMm, invoer.TweedeBreedteMm, invoer.TweedeHoogteMm, invoer.TweedeDiepteMm })
            if (maat is < 1 or > 100000) return Fout("Een maat ligt tussen 1 en 100000 mm.");
        regel.Model = Leeg(invoer.Model);
        regel.Materiaal = Leeg(invoer.Materiaal);
        regel.MaatStandaard = invoer.MaatStandaard;
        regel.BreedteMm = invoer.MaatStandaard ? null : invoer.BreedteMm;
        regel.HoogteMm = invoer.MaatStandaard ? null : invoer.HoogteMm;
        regel.DiepteMm = invoer.MaatStandaard ? null : invoer.DiepteMm;
        regel.TweedeBreedteMm = invoer.TweedeBreedteMm;
        regel.TweedeHoogteMm = invoer.TweedeHoogteMm;
        regel.TweedeDiepteMm = invoer.TweedeDiepteMm;
        regel.Doorzichtigheid = Leeg(invoer.Doorzichtigheid);
        regel.Gewicht = Leeg(invoer.Gewicht);
        regel.ToeleverancierVoorbehandeling = Leeg(invoer.ToeleverancierVoorbehandeling);
        regel.ToeleverancierLakwerk = Leeg(invoer.ToeleverancierLakwerk);
        regel.Leverancier = Leeg(invoer.Leverancier);
        regel.Commentaar = Leeg(invoer.Commentaar);
        await db.SaveChangesAsync();
        return Ok(new { regel.Id });
    }

    // Typering van het project zelf (Volledig project in de boom, Tom 7 dec, 0082).
    [HttpPatch("projecten/{projectId:guid}/typering")]
    public async Task<IActionResult> BewaarTypering(Guid projectId, TyperingInvoer invoer)
    {
        if (await Vast(projectId)) return VastFout();
        var project = await db.Projecten.FirstOrDefaultAsync(p => p.Id == projectId && p.VerwijderdOp == null);
        if (project is null) return NotFound();
        if (TyperingFout(Leeg(invoer.Model), Leeg(invoer.Kleur), null, null) is { } tf) return Fout(tf);
        var pProduct = Leeg(invoer.Product);
        var pType = TyperingRegels.TypeVoor(pProduct, invoer.ProductType);
        var pVrij = pProduct == "vrij" ? Leeg(invoer.AlgemeneInfoVrij) : null;
        if (KeuzeFout(pProduct, pType, pVrij, Leeg(invoer.RalCode), Leeg(invoer.Lakklasse)) is { } kf) return Fout(kf);
        project.Model = Leeg(invoer.Model); project.Kleur = Leeg(invoer.Kleur); project.AlgemeneInfo = null;
        project.Product = pProduct; project.ProductType = pType; project.AlgemeneInfoVrij = pVrij;
        project.RalCode = Leeg(invoer.RalCode); project.Lakklasse = Leeg(invoer.Lakklasse);
        if (ProductFout(Leeg(invoer.Materiaal), invoer.BreedteMm, invoer.HoogteMm, invoer.DiepteMm, Leeg(invoer.Doorzichtigheid), pProduct) is { } pf) return Fout(pf);
        project.Materiaal = Leeg(invoer.Materiaal); project.BreedteMm = invoer.BreedteMm; project.HoogteMm = invoer.HoogteMm;
        project.DiepteMm = invoer.DiepteMm; project.Doorzichtigheid = Leeg(invoer.Doorzichtigheid);
        if (Leeg(invoer.Aanvulling) is { Length: > 200 }) return Fout("Aanvulling is hoogstens 200 tekens.");
        project.Aanvulling = Leeg(invoer.Aanvulling);
        if (Domein.TyperingRegels.GlansFout(invoer.Glansgraad) is { } gf) return Fout(gf);
        project.Glansgraad = Leeg(invoer.Glansgraad);
        // Hoofdproject: dezelfde gegevens als een subproject (0083, Tom 7 dec).
        if (Leeg(invoer.Soort) is { } soort && !SamenstellingService.Soorten.Contains(soort)) return Fout("Onbekend soort.");
        if (Leeg(invoer.Locatie) is { Length: > 200 }) return Fout("De locatie is hoogstens 200 tekens.");
        if (Leeg(invoer.Type) is { Length: > 120 }) return Fout("Het type is hoogstens 120 tekens.");
        if (Leeg(invoer.Naam) is { } naam) project.Naam = naam;
        project.Locatie = Leeg(invoer.Locatie); project.Soort = Leeg(invoer.Soort); project.Type = Leeg(invoer.Type);
        project.Werfadres = Leeg(invoer.Werfadres) ?? "";
        await db.SaveChangesAsync();
        return Ok(new { project.Id });
    }

    // ---- Subprojecten ----

    [HttpPost("projecten/{projectId:guid}/subprojecten")]
    public async Task<IActionResult> MaakSubproject(Guid projectId, SubprojectInvoer invoer)
    {
        if (await Vast(projectId)) return VastFout();
        if (!await db.Projecten.AnyAsync(p => p.Id == projectId && p.VerwijderdOp == null)) return NotFound();
        var naam = Leeg(invoer.Naam);
        if (naam is null) return Fout("Geef het subproject een naam, bijvoorbeeld poort oprit.");
        var soort = invoer.Soort ?? "poort";
        if (!SamenstellingService.Soorten.Contains(soort)) return Fout("Onbekend soort subproject.");
        if (invoer.Vleugels is { } v && v is < 0 or > 2) return Fout("Een poort heeft een of twee vleugels.");
        var nProduct = Leeg(invoer.Product);
        var nType = TyperingRegels.TypeVoor(nProduct, invoer.ProductType);
        var nVrij = nProduct == "vrij" ? Leeg(invoer.AlgemeneInfoVrij) : null;
        if (ProductFout(Leeg(invoer.Materiaal), invoer.BreedteMm, invoer.HoogteMm, invoer.DiepteMm, Leeg(invoer.Doorzichtigheid), nProduct) is { } pf) return Fout(pf);
        if (TyperingFout(Leeg(invoer.Model), Leeg(invoer.Kleur), null, null) is { } tf) return Fout(tf);
        if (KeuzeFout(nProduct, nType, nVrij, Leeg(invoer.RalCode), Leeg(invoer.Lakklasse)) is { } kf) return Fout(kf);
        var volgnummer = await db.Subprojecten.CountAsync(s => s.ProjectId == projectId && s.VerwijderdOp == null);
        if (invoer.Id is { } gekozen && await db.Subprojecten.AnyAsync(s => s.Id == gekozen)) return Fout("Dit subproject bestaat al.");
        var sub = new Subproject
        {
            Id = invoer.Id ?? Guid.NewGuid(),
            ProjectId = projectId, Naam = naam, Locatie = Leeg(invoer.Locatie), Werfadres = Leeg(invoer.Werfadres), Soort = soort,
            Type = Leeg(invoer.Type), Volgnummer = volgnummer, AangemaaktDoor = claims.MedewerkerId,
            Model = Leeg(invoer.Model), Kleur = Leeg(invoer.Kleur), AlgemeneInfo = null, AlgemeneInfoVrij = nVrij,
            Product = nProduct, ProductType = nType, RalCode = Leeg(invoer.RalCode), Lakklasse = Leeg(invoer.Lakklasse),
            Materiaal = Leeg(invoer.Materiaal), BreedteMm = invoer.BreedteMm, HoogteMm = invoer.HoogteMm, DiepteMm = invoer.DiepteMm,
            Doorzichtigheid = Leeg(invoer.Doorzichtigheid), Aanvulling = Leeg(invoer.Aanvulling) is { Length: <= 200 } a ? a : null,
            Glansgraad = Domein.TyperingRegels.GlansFout(invoer.Glansgraad) is null ? Leeg(invoer.Glansgraad) : null
        };
        db.Subprojecten.Add(sub);
        // Een enkele poort vraagt de maten van een vleugel, een dubbele van twee (Tom 2026-11-18).
        var vleugels = invoer.Vleugels switch
        {
            1 => new[] { "Vleugel" },
            2 => new[] { "Vleugel links", "Vleugel rechts" },
            _ => Array.Empty<string>()
        };
        for (var i = 0; i < vleugels.Length; i++)
            db.SubprojectOnderdelen.Add(new SubprojectOnderdeel
            {
                SubprojectId = sub.Id, Naam = vleugels[i], Volgnummer = i, AangemaaktDoor = claims.MedewerkerId
            });
        await db.SaveChangesAsync();
        return Ok(new { sub.Id });
    }

    [HttpPatch("subprojecten/{id:guid}")]
    public async Task<IActionResult> WijzigSubproject(Guid id, SubprojectInvoer invoer)
    {
        if (await SubVast(id)) return VastFout();
        var sub = await db.Subprojecten.FirstOrDefaultAsync(s => s.Id == id && s.VerwijderdOp == null);
        if (sub is null) return NotFound();
        var naam = Leeg(invoer.Naam);
        if (naam is null) return Fout("Geef het subproject een naam.");
        var soort = invoer.Soort ?? sub.Soort;
        if (!SamenstellingService.Soorten.Contains(soort)) return Fout("Onbekend soort subproject.");
        if (TyperingFout(Leeg(invoer.Model), Leeg(invoer.Kleur), null, null) is { } tf) return Fout(tf);
        var wProduct = Leeg(invoer.Product);
        var wType = TyperingRegels.TypeVoor(wProduct, invoer.ProductType);
        var wVrij = wProduct == "vrij" ? Leeg(invoer.AlgemeneInfoVrij) : null;
        if (KeuzeFout(wProduct, wType, wVrij, Leeg(invoer.RalCode), Leeg(invoer.Lakklasse)) is { } kf) return Fout(kf);
        sub.Naam = naam; sub.Locatie = Leeg(invoer.Locatie); sub.Werfadres = Leeg(invoer.Werfadres); sub.Soort = soort; sub.Type = Leeg(invoer.Type);
        sub.Model = Leeg(invoer.Model); sub.Kleur = Leeg(invoer.Kleur); sub.AlgemeneInfo = null;
        sub.Product = wProduct; sub.ProductType = wType; sub.AlgemeneInfoVrij = wVrij;
        sub.RalCode = Leeg(invoer.RalCode); sub.Lakklasse = Leeg(invoer.Lakklasse);
        if (ProductFout(Leeg(invoer.Materiaal), invoer.BreedteMm, invoer.HoogteMm, invoer.DiepteMm, Leeg(invoer.Doorzichtigheid), wProduct) is { } pf) return Fout(pf);
        sub.Materiaal = Leeg(invoer.Materiaal); sub.BreedteMm = invoer.BreedteMm; sub.HoogteMm = invoer.HoogteMm;
        sub.DiepteMm = invoer.DiepteMm; sub.Doorzichtigheid = Leeg(invoer.Doorzichtigheid);
        if (Leeg(invoer.Aanvulling) is { Length: > 200 }) return Fout("Aanvulling is hoogstens 200 tekens.");
        sub.Aanvulling = Leeg(invoer.Aanvulling);
        if (Domein.TyperingRegels.GlansFout(invoer.Glansgraad) is { } gf) return Fout(gf);
        sub.Glansgraad = Leeg(invoer.Glansgraad);
        await db.SaveChangesAsync();
        return Ok(new { sub.Id });
    }

    // Zacht verwijderen. De regels blijven op projectniveau staan, enkel de koppeling valt weg.
    [HttpDelete("subprojecten/{id:guid}")]
    public async Task<IActionResult> VerwijderSubproject(Guid id)
    {
        if (await SubVast(id)) return VastFout();
        var sub = await db.Subprojecten.FirstOrDefaultAsync(s => s.Id == id && s.VerwijderdOp == null);
        if (sub is null) return NotFound();
        var nu = DateTimeOffset.UtcNow;
        sub.VerwijderdOp = nu;
        var onderdelen = await db.SubprojectOnderdelen.Where(o => o.SubprojectId == id && o.VerwijderdOp == null).ToListAsync();
        foreach (var o in onderdelen) o.VerwijderdOp = nu;
        var regels = await db.Projectregels.Where(r => r.SubprojectId == id && r.VerwijderdOp == null).ToListAsync();
        foreach (var r in regels) { r.SubprojectId = null; r.OnderdeelId = null; }
        await db.SaveChangesAsync();
        return Ok(new { sub.Id, verwijderd = true });
    }

    // ---- Onderdelen ----

    [HttpPost("subprojecten/{subprojectId:guid}/onderdelen")]
    public async Task<IActionResult> MaakOnderdeel(Guid subprojectId, OnderdeelInvoer invoer)
    {
        if (await SubVast(subprojectId)) return VastFout();
        if (!await db.Subprojecten.AnyAsync(s => s.Id == subprojectId && s.VerwijderdOp == null)) return NotFound();
        var naam = Leeg(invoer.Naam);
        if (naam is null) return Fout("Geef het onderdeel een naam, bijvoorbeeld vleugel links.");
        if (invoer.OuderId is { } ouder
            && !await db.SubprojectOnderdelen.AnyAsync(o => o.Id == ouder && o.SubprojectId == subprojectId && o.VerwijderdOp == null))
            return Fout("Dat bovenliggende onderdeel hoort niet bij dit subproject.");
        var maatFout = ControleerMaten(invoer.BreedteMm, invoer.HoogteMm);
        if (maatFout is not null) return Fout(maatFout);
        var volgnummer = await db.SubprojectOnderdelen.CountAsync(o => o.SubprojectId == subprojectId && o.VerwijderdOp == null);
        var onderdeel = new SubprojectOnderdeel
        {
            SubprojectId = subprojectId, OuderId = invoer.OuderId, Naam = naam,
            BreedteMm = invoer.BreedteMm, HoogteMm = invoer.HoogteMm, Volgnummer = volgnummer,
            AangemaaktDoor = claims.MedewerkerId
        };
        db.SubprojectOnderdelen.Add(onderdeel);
        await db.SaveChangesAsync();
        return Ok(new { onderdeel.Id });
    }

    [HttpPatch("onderdelen/{id:guid}")]
    public async Task<IActionResult> WijzigOnderdeel(Guid id, OnderdeelInvoer invoer)
    {
        if (await OnderdeelVast(id)) return VastFout();
        var o = await db.SubprojectOnderdelen.FirstOrDefaultAsync(x => x.Id == id && x.VerwijderdOp == null);
        if (o is null) return NotFound();
        var naam = Leeg(invoer.Naam);
        if (naam is null) return Fout("Geef het onderdeel een naam.");
        var maatFout = ControleerMaten(invoer.BreedteMm, invoer.HoogteMm);
        if (maatFout is not null) return Fout(maatFout);
        o.Naam = naam; o.BreedteMm = invoer.BreedteMm; o.HoogteMm = invoer.HoogteMm;
        await db.SaveChangesAsync();
        return Ok(new { o.Id });
    }

    // Zacht verwijderen, samen met de onderdelen eronder.
    [HttpDelete("onderdelen/{id:guid}")]
    public async Task<IActionResult> VerwijderOnderdeel(Guid id)
    {
        if (await OnderdeelVast(id)) return VastFout();
        var o = await db.SubprojectOnderdelen.FirstOrDefaultAsync(x => x.Id == id && x.VerwijderdOp == null);
        if (o is null) return NotFound();
        var alle = await db.SubprojectOnderdelen
            .Where(x => x.SubprojectId == o.SubprojectId && x.VerwijderdOp == null).ToListAsync();
        var weg = new HashSet<Guid> { o.Id };
        bool erbij;
        do
        {
            erbij = false;
            foreach (var x in alle.Where(x => x.OuderId is { } p && weg.Contains(p) && !weg.Contains(x.Id)))
            { weg.Add(x.Id); erbij = true; }
        } while (erbij);
        var nu = DateTimeOffset.UtcNow;
        foreach (var x in alle.Where(x => weg.Contains(x.Id))) x.VerwijderdOp = nu;
        var regels = await db.Projectregels
            .Where(r => r.OnderdeelId != null && weg.Contains(r.OnderdeelId.Value) && r.VerwijderdOp == null).ToListAsync();
        foreach (var r in regels) r.OnderdeelId = null;
        await db.SaveChangesAsync();
        return Ok(new { o.Id, verwijderd = true });
    }

    static string? ControleerMaten(int? breedte, int? hoogte)
    {
        if (breedte is { } b && (b < 1 || b > 50000)) return "De breedte ligt tussen 1 en 50000 mm.";
        if (hoogte is { } h && (h < 1 || h > 20000)) return "De hoogte ligt tussen 1 en 20000 mm.";
        return null;
    }

    // ---- Vergrendeling (migratie 0071) ----
    // Een gevalideerd project ligt vast: inhoud wijzigen kan pas na ontgrendelen.
    // De status per lijn blijft wel wijzigbaar (productie en plaatsing werken ermee).
    async Task<bool> Vast(Guid projectId) => await db.Projecten.AnyAsync(p => p.Id == projectId && p.Vergrendeld);
    async Task<bool> RegelVast(Guid id) =>
        await Vast(await db.Projectregels.Where(r => r.Id == id).Select(r => r.ProjectId).FirstOrDefaultAsync());
    async Task<bool> SubVast(Guid id) =>
        await Vast(await db.Subprojecten.Where(x => x.Id == id).Select(x => x.ProjectId).FirstOrDefaultAsync());
    async Task<bool> OnderdeelVast(Guid id) =>
        await SubVast(await db.SubprojectOnderdelen.Where(o => o.Id == id).Select(o => o.SubprojectId).FirstOrDefaultAsync());
    IActionResult VastFout() => Conflict(new { fout = "Dit project is gevalideerd en vergrendeld. Ontgrendel het eerst om iets te wijzigen." });

    // ---- Regels van het globaal overzicht ----

    [HttpPost("projecten/{projectId:guid}/regels")]
    public async Task<IActionResult> MaakRegel(Guid projectId, RegelInvoer invoer)
    {
        if (await Vast(projectId)) return VastFout();
        var project = await db.Projecten.AsNoTracking().FirstOrDefaultAsync(p => p.Id == projectId && p.VerwijderdOp == null);
        if (project is null) return NotFound();
        // De werksoort ligt vast bij het aanmaken (de gekozen werktegel); bewerken wijzigt ze niet.
        var werksoort = Leeg(invoer.Werksoort) ?? "plaatsing";
        if (werksoort is not ("plaatsing" or "herstelling" or "onderhoud")) return Fout("Onbekende werksoort.");
        var regel = new Projectregel { ProjectId = projectId, AangemaaktDoor = claims.MedewerkerId, Werksoort = werksoort };
        var fout = await Vul(regel, invoer, project, nieuw: true);
        if (fout is not null) return Fout(fout);
        regel.Volgnummer = await db.Projectregels.CountAsync(r => r.ProjectId == projectId && r.Rubriek == regel.Rubriek && r.VerwijderdOp == null);
        db.Projectregels.Add(regel);
        await db.SaveChangesAsync();
        return Ok(new { regel.Id });
    }

    [HttpPatch("regels/{id:guid}")]
    public async Task<IActionResult> WijzigRegel(Guid id, RegelInvoer invoer)
    {
        if (await RegelVast(id)) return VastFout();
        var regel = await db.Projectregels.FirstOrDefaultAsync(r => r.Id == id && r.VerwijderdOp == null);
        if (regel is null) return NotFound();
        var project = await db.Projecten.AsNoTracking().FirstAsync(p => p.Id == regel.ProjectId);
        var fout = await Vul(regel, invoer, project, nieuw: false);
        if (fout is not null) return Fout(fout);
        await db.SaveChangesAsync();
        return Ok(new { regel.Id });
    }

    // Snelle statuswissel vanuit de statuskiezer in het overzicht.
    [HttpPost("regels/{id:guid}/status")]
    public async Task<IActionResult> ZetStatus(Guid id, StatusInvoer invoer)
    {
        var regel = await db.Projectregels.FirstOrDefaultAsync(r => r.Id == id && r.VerwijderdOp == null);
        if (regel is null) return NotFound();
        var status = Leeg(invoer.Status);
        if (status is not null && !SamenstellingService.StatusGeldig(regel.Rubriek, status))
            return Fout("Die status hoort niet bij deze rubriek.");
        regel.Status = status;
        await db.SaveChangesAsync();
        return Ok(new { regel.Id, regel.Status });
    }

    // ---- Notities per lijn (0076, TS-06 L37) ----

    public record NotitieInvoer(string Tekst);

    [HttpGet("regels/{id:guid}/notities")]
    public async Task<IActionResult> Notities(Guid id)
    {
        var lijst = await db.ProjectregelNotities.AsNoTracking()
            .Where(n => n.ProjectregelId == id && n.VerwijderdOp == null)
            .OrderBy(n => n.AangemaaktOp).ToListAsync();
        var ids = lijst.Where(n => n.AangemaaktDoor != null).Select(n => n.AangemaaktDoor!.Value).Distinct().ToList();
        var namen = await db.Medewerkers.AsNoTracking().Where(m => ids.Contains(m.Id))
            .ToDictionaryAsync(m => m.Id, m => string.Join(" ", new[] { m.Voornaam, m.Naam }.Where(x => !string.IsNullOrWhiteSpace(x))));
        return Ok(lijst.Select(n => new
        {
            n.Id, n.Tekst, n.AangemaaktOp,
            auteur = n.AangemaaktDoor is { } a && namen.TryGetValue(a, out var naam) ? naam : "Onbekend",
            vanMij = n.AangemaaktDoor == claims.MedewerkerId
        }));
    }

    // Bijschrijven mag ook op een vergrendeld project: een notitie wijzigt de inhoud niet.
    [HttpPost("regels/{id:guid}/notities")]
    public async Task<IActionResult> MaakNotitie(Guid id, NotitieInvoer invoer)
    {
        var tekst = (invoer.Tekst ?? "").Trim();
        if (tekst.Length == 0) return Fout("Typ eerst een notitie.");
        if (tekst.Length > 4000) return Fout("Een notitie is hoogstens 4000 tekens.");
        if (!await db.Projectregels.AnyAsync(r => r.Id == id && r.VerwijderdOp == null)) return NotFound();
        var n = new ProjectregelNotitie { ProjectregelId = id, Tekst = tekst, AangemaaktDoor = claims.MedewerkerId };
        db.ProjectregelNotities.Add(n);
        await db.SaveChangesAsync();
        return Ok(new { n.Id });
    }

    [HttpDelete("regels/{id:guid}")]
    public async Task<IActionResult> VerwijderRegel(Guid id)
    {
        var regel = await db.Projectregels.FirstOrDefaultAsync(r => r.Id == id && r.VerwijderdOp == null);
        if (regel is null) return NotFound();
        // Een lijn van een herstelling of onderhoud die nog open staat, mag ook op een
        // vergrendeld project weg: dat is nazorg, geen wijziging aan de plaatsing (TS-06 L35).
        var bon = regel.WerkbonId is { } wb ? await db.Werkbonnen.FirstOrDefaultAsync(w => w.Id == wb && w.VerwijderdOp == null) : null;
        var openBezoek = bon is { Status: WerkbonStatus.Open };
        if (!openBezoek && await RegelVast(id)) return VastFout();
        regel.VerwijderdOp = DateTimeOffset.UtcNow;
        await db.SaveChangesAsync();
        if (openBezoek)
        {
            claims.VulAlsSysteem();
            DbClaims.Wissel(db, claims);
            var bonregels = await db.Werkbonregels.Where(w => w.WerkbonId == bon!.Id && w.ProjectregelId == regel.Id && w.VerwijderdOp == null).ToListAsync();
            foreach (var w in bonregels) w.VerwijderdOp = regel.VerwijderdOp;
            await db.SaveChangesAsync();
        }
        return Ok(new { regel.Id, verwijderd = true });
    }

    // Controleert de invoer en vult de regel. Geeft een fouttekst of null.
    async Task<string?> Vul(Projectregel regel, RegelInvoer invoer, Project project, bool nieuw)
    {
        if (!SamenstellingService.Rubrieken.Contains(invoer.Rubriek)) return "Onbekende rubriek.";
        var opdracht = invoer.Rubriek == "opdracht";
        var opdrachtSoort = opdracht ? Leeg(invoer.OpdrachtSoort) : null;
        if (opdrachtSoort is not null && !SamenstellingService.OpdrachtSoorten.Contains(opdrachtSoort))
            return "Een opdracht is een plaatsing, automatisatie of herstelling.";

        // Artikel: verplicht buiten opdracht. Code en naam komen uit de catalogus;
        // de omschrijving mag Jef aanvullen, het artikel zelf blijft ongewijzigd.
        string? code = regel.ArtikelCode;
        var omschrijving = Leeg(invoer.Omschrijving);
        if (invoer.ArtikelId is { } artikelId)
        {
            if (artikelId != regel.ArtikelId || nieuw)
            {
                var artikel = await db.Artikelen.AsNoTracking()
                    .FirstOrDefaultAsync(a => a.Id == artikelId && a.VerwijderdOp == null);
                if (artikel is null) return "Dat artikel bestaat niet.";
                code = artikel.Code;
                omschrijving ??= artikel.Naam;
            }
        }
        else
        {
            // Vrije lijn (Tom 9 dec): zonder artikel, enkel een omschrijving; komt niet in de artikellijst.
            code = null;
        }
        if (omschrijving is null) return opdracht ? "Een opdracht heeft een omschrijving nodig." : "Kies een artikel of typ een omschrijving.";
        if (omschrijving.Length > 300) return "De omschrijving is hoogstens 300 tekens.";
        var aantal = invoer.Aantal ?? 1;
        if (aantal <= 0) return "Het aantal moet groter zijn dan nul.";

        // Koppeling met subproject en onderdeel binnen hetzelfde project.
        if (invoer.SubprojectId is { } sid
            && !await db.Subprojecten.AnyAsync(s => s.Id == sid && s.ProjectId == project.Id && s.VerwijderdOp == null))
            return "Dat subproject hoort niet bij dit dossier.";
        if (invoer.OnderdeelId is { } oid)
        {
            if (invoer.SubprojectId is null) return "Kies eerst het subproject van dat onderdeel.";
            if (!await db.SubprojectOnderdelen.AnyAsync(o => o.Id == oid && o.SubprojectId == invoer.SubprojectId && o.VerwijderdOp == null))
                return "Dat onderdeel hoort niet bij dat subproject.";
        }

        // Precies een LSB per regel. Bij een opdracht zonder keuze volgt de LSB de soort.
        // GeenLsb: de lijn bewust zonder plaatsing laten (Tom 8 dec, tweede lijn standaard leeg).
        var lsb = invoer.GeenLsb ? null : invoer.LsbType ?? (nieuw && opdracht ? SamenstellingService.StandaardLsb(opdrachtSoort) : null);
        int? plaatsing = null;
        if (lsb == WerkbonType.Plaatsing)
        {
            plaatsing = invoer.LsbPlaatsingNummer ?? 1;
            var hoogsteRegel = await db.Projectregels.Where(r => r.ProjectId == project.Id && r.VerwijderdOp == null)
                .MaxAsync(r => r.LsbPlaatsingNummer) ?? 0;
            var hoogsteBon = await db.Werkbonnen.Where(w => w.ProjectId == project.Id && w.VerwijderdOp == null)
                .MaxAsync(w => w.PlaatsingNummer) ?? 0;
            var hoogste = Math.Max(3, Math.Max(project.LsbPlaatsingen, Math.Max(hoogsteRegel, hoogsteBon)));
            if (plaatsing < 1 || plaatsing > hoogste) return "Die plaatsing bestaat nog niet in dit dossier.";
        }

        regel.Rubriek = invoer.Rubriek;
        regel.SubprojectId = invoer.SubprojectId;
        regel.OnderdeelId = invoer.OnderdeelId;
        regel.ArtikelId = invoer.ArtikelId;
        regel.ArtikelCode = code;
        regel.Omschrijving = omschrijving;
        regel.Aantal = aantal;
        regel.OpdrachtSoort = opdrachtSoort;
        regel.GeplandeDatum = opdracht ? invoer.GeplandeDatum : null;
        regel.LsbType = lsb;
        regel.LsbPlaatsingNummer = plaatsing;
        // De status hoort bij een set per rubriek. Wisselt de rubriek van of naar
        // opdracht, dan vervalt een status die niet meer in de juiste set past.
        if (regel.Status is not null && !SamenstellingService.StatusGeldig(regel.Rubriek, regel.Status))
            regel.Status = null;
        // Een opdracht start standaard op OTP, te plannen (Tom 7 dec, 0087).
        if (opdracht && regel.Status is null) regel.Status = "OTP";
        return null;
    }

    // Jef maakt er een plaatsingskolom bij.
    [HttpPost("projecten/{projectId:guid}/plaatsingen")]
    public async Task<IActionResult> PlaatsingErbij(Guid projectId)
    {
        if (await Vast(projectId)) return VastFout();
        var project = await db.Projecten.FirstOrDefaultAsync(p => p.Id == projectId && p.VerwijderdOp == null);
        if (project is null) return NotFound();
        if (project.LsbPlaatsingen >= 20) return Fout("Meer dan twintig plaatsingen kan niet.");
        project.LsbPlaatsingen++;
        await db.SaveChangesAsync();
        return Ok(new { project.LsbPlaatsingen });
    }

    // Zet alle regels over naar de bestaande LSB's van het dossier.
    [HttpPost("projecten/{projectId:guid}/naar-lsb")]
    public async Task<IActionResult> NaarLsb(Guid projectId)
    {
        var bonnen = await db.Werkbonnen
            .Where(w => w.ProjectId == projectId && w.VerwijderdOp == null).ToListAsync();
        var nieuw = 0;
        foreach (var bon in bonnen) nieuw += await SamenstellingService.ZetOverNaarBon(db, bon, claims.MedewerkerId);
        await db.SaveChangesAsync();
        // Regels waarvoor nog geen LSB bestaat, zodat het scherm dat kan melden.
        var regels = await db.Projectregels.AsNoTracking()
            .Where(r => r.ProjectId == projectId && r.VerwijderdOp == null && r.LsbType != null).ToListAsync();
        var zonderBon = regels.Count(r => !bonnen.Any(b => SamenstellingService.HoortOpBon(r, b)));
        return Ok(new { nieuw, zonderBon });
    }
}
