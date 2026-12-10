using System.Text.Json;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;
using Poortland.Api.Auth;
using Poortland.Api.Data;
using Poortland.Api.Domein;

namespace Poortland.Api.Controllers;

// Tijdsregistratie (TS-18, Tom 9 dec). Iedereen klokt en ziet zijn eigen tijd; planning en beheerder
// zien het team; enkel de beheerder keurt verlof goed, corrigeert namens iemand en beheert de instellingen.
[ApiController]
[Route("api/v1/tijd")]
[Authorize]
public class TijdController(PoortlandDbContext db, ClaimsContext claims) : ControllerBase
{
    public record CorrectieInvoer(Guid? MedewerkerId, DateOnly Datum, string Wat, Guid? MomentId, string? Tijd, string Reden, string? TotTijd = null);
    public record KlokInvoer(bool Pauze = false, string? Actie = null);
    public record AfwezigheidInvoer(Guid? MedewerkerId, string Type, DateOnly Van, DateOnly Tot, string? Deel, string? Notitie);
    public record BeslisInvoer(bool Goedkeuren, string? Reden);
    public record RoosterDagInvoer(string? Begin, string? Einde, int? Pauze);
    public record RoosterInvoer(string Naam, string Type, List<RoosterDagInvoer?> Dagen);
    public record MedewerkerTijdInvoer(Guid? RoosterId, DateOnly? GeldigVanaf, DateOnly? TijdStart, int? Jaar, decimal? VerlofDagen);
    public record FeestdagInvoer(DateOnly Datum, string Naam, string Soort);

    bool Beheerder => claims.Heeft("beheerder");
    bool Team => claims.Heeft("planning", "beheerder");
    Guid Ik => claims.MedewerkerId ?? throw new UnauthorizedAccessException();
    static BadRequestObjectResult Fout(string tekst, string? veld = null) => new(new { fout = tekst, veld });

    // Wie mag de tijd van deze medewerker zien? Zichzelf, planning en beheerder.
    Guid? Wie(Guid? gevraagd) => gevraagd is null || gevraagd == Ik ? Ik : Team ? gevraagd : null;

    static object Moment(TijdMoment m) => new { m.Id, m.Soort, tijd = Tijdrekening.Uur(m.Tijdstip), m.Tijdstip, m.Bron, m.Actief, m.AangemaaktDoor };

    // ---------- Mijn tijd ----------

    [HttpGet("mijn")]
    public async Task<IActionResult> Mijn() => Ok(await MijnStand());

    async Task<object> MijnStand()
    {
        var nu = DateTimeOffset.UtcNow; var vandaag = Tijdrekening.DagVan(nu);
        var maandag = vandaag.AddDays(-(((int)vandaag.DayOfWeek + 6) % 7));
        var g = await Tijdrekening.Laad(db, [Ik], vandaag.AddDays(-14) < maandag ? vandaag.AddDays(-14) : maandag, vandaag);
        var dag = Tijdrekening.Dag(g, Ik, vandaag, nu);
        var week = Tijdrekening.Periode(g, Ik, maandag, vandaag, nu)
            .Where(r => !(r.Datum == vandaag && r.Status is "bezig" or "nog_niet")).Sum(r => r.VerschilMin - r.RecuperatieMin);
        var onvolledig = Tijdrekening.Periode(g, Ik, vandaag.AddDays(-14), vandaag.AddDays(-1), nu).Where(r => r.Status == "onvolledig").Select(r => r.Datum).ToList();
        var saldo = (await Tijdrekening.Saldo(db, [Ik], nu)).GetValueOrDefault(Ik);
        var momenten = (g.Momenten.GetValueOrDefault(Ik) ?? []).Where(m => Tijdrekening.DagVan(m.Tijdstip) == vandaag).Select(Moment).ToList();
        // Status volgt het laatste actieve moment, ook als dat op een vorige dag ligt (vergeten uit te klokken).
        var laatste = await db.TijdMomenten.AsNoTracking().Where(m => m.MedewerkerId == Ik && m.Actief && m.VerwijderdOp == null)
            .OrderByDescending(m => m.Tijdstip).ThenByDescending(m => m.AangemaaktOp).FirstOrDefaultAsync();
        var ingeklokt = laatste is { Soort: "in" } && Tijdrekening.DagVan(laatste.Tijdstip) == vandaag;
        var inPauze = laatste is { Soort: "uit", Bron: "pauze" } && Tijdrekening.DagVan(laatste.Tijdstip) == vandaag;
        return new { vandaag, dag, momenten, ingeklokt, inPauze, pauzeSinds = inPauze ? Tijdrekening.Uur(laatste!.Tijdstip) : null,
            sinds = ingeklokt ? Tijdrekening.Uur(laatste!.Tijdstip) : null,
            laatsteUit = laatste is { Soort: "uit" } && !inPauze && Tijdrekening.DagVan(laatste.Tijdstip) == vandaag ? Tijdrekening.Uur(laatste.Tijdstip) : null,
            saldoWeek = week, saldoTotaal = saldo, onvolledig };
    }

    // Eén knop: in of uit volgens de toestand. Het tijdstip komt van de server, op de minuut (R1).
    [HttpPost("klok")]
    public async Task<IActionResult> Klok(KlokInvoer? v)
    {
        var nu = DateTimeOffset.UtcNow; var vandaag = Tijdrekening.DagVan(nu);
        var laatste = await db.TijdMomenten.Where(m => m.MedewerkerId == Ik && m.Actief && m.VerwijderdOp == null)
            .OrderByDescending(m => m.Tijdstip).ThenByDescending(m => m.AangemaaktOp).FirstOrDefaultAsync();
        var ingeklokt = laatste is { Soort: "in" } && Tijdrekening.DagVan(laatste.Tijdstip) == vandaag;
        // R3 (L06): de knop zegt wat hij wil (in, uit of pauze). Past dat niet bij de stand, bv. een dubbele klik
        // of een tweede scherm dat achterloopt, dan verandert er niets en krijg je de echte stand terug.
        // Geen wachttijd van 10 seconden meer: die gooide ook bewuste klikken weg.
        var actie = v?.Actie ?? (ingeklokt ? (v?.Pauze == true ? "pauze" : "uit") : "in");
        if (actie is not ("in" or "uit" or "pauze")) return Fout("Onbekende actie.");
        if ((actie == "in") == ingeklokt) return Ok(new { soort = laatste?.Soort, tijd = laatste is null ? null : Tijdrekening.Uur(laatste.Tijdstip), dubbel = true, stand = await MijnStand() });
        var soort = actie == "in" ? "in" : "uit";
        var minuut = new DateTimeOffset(nu.Year, nu.Month, nu.Day, nu.Hour, nu.Minute, 0, TimeSpan.Zero);
        // Pauze: een uitklokmoment met bron pauze; de volgende klik (Pauze stoppen) klokt gewoon terug in.
        var pauze = actie == "pauze";
        var m = new TijdMoment { MedewerkerId = Ik, Soort = soort, Tijdstip = minuut, Bron = pauze ? "pauze" : "klok", AangemaaktDoor = Ik };
        db.TijdMomenten.Add(m);
        await db.SaveChangesAsync();
        int? gewerkt = null;
        if (soort == "uit")
        {
            var g = await Tijdrekening.Laad(db, [Ik], vandaag, vandaag);
            gewerkt = Tijdrekening.Dag(g, Ik, vandaag, nu).GewerktMin;
        }
        return Ok(new { soort, tijd = Tijdrekening.Uur(minuut), gewerkt, pauze, stand = await MijnStand() });
    }

    [HttpGet("overzicht")]
    public async Task<IActionResult> Overzicht(DateOnly van, DateOnly tot, Guid? medewerkerId)
    {
        if (Wie(medewerkerId) is not { } mw) return Forbid();
        if (tot < van || tot.DayNumber - van.DayNumber > 62) return Fout("Kies een periode van hoogstens twee maanden.");
        var nu = DateTimeOffset.UtcNow;
        var g = await Tijdrekening.Laad(db, [mw], van, tot);
        var dagen = Tijdrekening.Periode(g, mw, van, tot, nu);
        var saldo = (await Tijdrekening.Saldo(db, [mw], nu)).GetValueOrDefault(mw);
        return Ok(new { dagen, gewerkt = dagen.Sum(d => d.GewerktMin), verschil = dagen.Sum(d => d.VerschilMin - d.RecuperatieMin), saldoTotaal = saldo });
    }

    [HttpGet("dag")]
    public async Task<IActionResult> Dag(DateOnly datum, Guid? medewerkerId)
    {
        if (Wie(medewerkerId) is not { } mw) return Forbid();
        var begin = Tijdrekening.BeginVan(datum); var einde = Tijdrekening.BeginVan(datum.AddDays(1));
        var momenten = await db.TijdMomenten.AsNoTracking().Where(m => m.MedewerkerId == mw && m.VerwijderdOp == null && m.Tijdstip >= begin && m.Tijdstip < einde)
            .OrderBy(m => m.Tijdstip).ThenBy(m => m.AangemaaktOp).ToListAsync();
        var correcties = await db.TijdCorrecties.AsNoTracking().Where(c => c.MedewerkerId == mw && c.Datum == datum && c.VerwijderdOp == null)
            .OrderBy(c => c.AangemaaktOp).ToListAsync();
        var namen = await Namen(correcties.Select(c => c.AangemaaktDoor).Concat(momenten.Select(m => m.AangemaaktDoor)));
        var tijden = momenten.ToDictionary(m => m.Id, m => $"{(m.Soort == "in" ? "In" : "Uit")} {Tijdrekening.Uur(m.Tijdstip)}");
        var g = await Tijdrekening.Laad(db, [mw], datum, datum);
        return Ok(new
        {
            dag = Tijdrekening.Dag(g, mw, datum, DateTimeOffset.UtcNow),
            momenten = momenten.Where(m => m.Actief).Select(m => new { m.Id, m.Soort, tijd = Tijdrekening.Uur(m.Tijdstip), m.Bron,
                door = m.AangemaaktDoor != mw && m.AangemaaktDoor is { } d ? namen.GetValueOrDefault(d) : null }),
            geschiedenis = correcties.Select(c => new
            {
                c.Wat, c.Reden, op = c.AangemaaktOp, door = c.AangemaaktDoor is { } d ? namen.GetValueOrDefault(d) : null,
                oud = c.OudMomentId is { } o ? tijden.GetValueOrDefault(o) : null, nieuw = c.NieuwMomentId is { } n ? tijden.GetValueOrDefault(n) : null
            })
        });
    }

    async Task<Dictionary<Guid, string>> Namen(IEnumerable<Guid?> ids)
    {
        var lijst = ids.Where(i => i != null).Select(i => i!.Value).Distinct().ToList();
        return (await Alle()).Where(m => lijst.Contains(m.Id)).ToDictionary(m => m.Id, m => $"{m.Voornaam} {m.Naam}".Trim());
    }

    // Correctie zonder goedkeuring, met verplichte reden (R13, B6). Het origineel blijft bestaan (niet actief).
    [HttpPost("correctie")]
    public async Task<IActionResult> Correctie(CorrectieInvoer v)
    {
        var mw = v.MedewerkerId ?? Ik;
        if (mw != Ik && !Beheerder) return Forbid();
        var nu = DateTimeOffset.UtcNow; var vandaag = Tijdrekening.DagVan(nu);
        if (v.Datum > vandaag) return Fout("Je kan geen dag in de toekomst kiezen.", "corr-datum");
        if ((v.Reden ?? "").Trim().Length < 5) return Fout("Geef een reden van minstens 5 tekens.", "corr-reden");
        if (v.Reden!.Length > 500) return Fout("De reden is hoogstens 500 tekens.", "corr-reden");
        if (v.Wat is not ("in_toevoegen" or "uit_toevoegen" or "wijzigen" or "vervallen" or "pauze_toevoegen")) return Fout("Kies wat je wil corrigeren.", "corr-wat");
        DateTimeOffset? tijdstip = null;
        if (v.Wat != "vervallen")
        {
            if (!TimeOnly.TryParse(v.Tijd, out var t)) return Fout("Vul een tijdstip in (uu:mm).", "corr-tijd");
            tijdstip = Tijdrekening.Op(v.Datum, new TimeOnly(t.Hour, t.Minute)).ToUniversalTime();
            if (tijdstip > nu) return Fout("Je kan geen tijdstip in de toekomst kiezen.", "corr-tijd");
        }
        DateTimeOffset? pauzeTot = null;
        if (v.Wat == "pauze_toevoegen")
        {
            if (!TimeOnly.TryParse(v.TotTijd, out var t2p)) return Fout("Vul het einde van de pauze in (uu:mm).", "corr-tot");
            pauzeTot = Tijdrekening.Op(v.Datum, new TimeOnly(t2p.Hour, t2p.Minute)).ToUniversalTime();
            if (pauzeTot <= tijdstip) return Fout("Het einde van de pauze moet na het begin liggen.", "corr-tot");
            if (pauzeTot > nu) return Fout("Je kan geen tijdstip in de toekomst kiezen.", "corr-tot");
        }
        var begin = Tijdrekening.BeginVan(v.Datum); var einde = Tijdrekening.BeginVan(v.Datum.AddDays(1));
        var actief = await db.TijdMomenten.Where(m => m.MedewerkerId == mw && m.Actief && m.VerwijderdOp == null && m.Tijdstip >= begin && m.Tijdstip < einde).ToListAsync();
        TijdMoment? oud = null;
        if (v.Wat is "wijzigen" or "vervallen")
        {
            oud = actief.FirstOrDefault(m => m.Id == v.MomentId);
            if (oud is null) return Fout("Kies het moment dat je wil corrigeren.", "corr-moment");
        }
        var soort = v.Wat switch { "in_toevoegen" => "in", "uit_toevoegen" or "pauze_toevoegen" => "uit", _ => oud!.Soort };
        // Controle: na de correctie wisselen in en uit elkaar af, beginnend met in; enkel vandaag mag een in open blijven.
        // Binnen dezelfde minuut telt de volgorde waarin de momenten gemaakt zijn (klokken in en uit in één minuut kan).
        var na = actief.Where(m => m != oud).Select(m => (m.Soort, m.Tijdstip, Volgorde: m.AangemaaktOp)).ToList();
        var later = DateTimeOffset.UtcNow;
        if (tijdstip is { } ts) na.Add((soort, ts, later));
        if (pauzeTot is { } pt) na.Add(("in", pt, later.AddTicks(1)));
        na = na.OrderBy(x => x.Tijdstip).ThenBy(x => x.Volgorde).ToList();
        for (var i = 0; i < na.Count; i++)
        {
            var verwacht = i % 2 == 0 ? "in" : "uit";
            if (na[i].Soort != verwacht)
                return Fout(verwacht == "in" ? "Uitklokken kan niet vóór inklokken liggen." : "Dit werkblok overlapt met een ander werkblok.", "corr-tijd");
        }
        if (na.Count % 2 == 1 && v.Datum < vandaag) { /* blijft onvolledig, mag: de medewerker kan nog een uit toevoegen */ }

        TijdMoment? nieuw = null;
        if (oud is not null) oud.Actief = false;
        if (tijdstip is { } t2)
        {
            nieuw = new TijdMoment { MedewerkerId = mw, Soort = soort, Tijdstip = t2, Bron = "correctie", AangemaaktDoor = Ik };
            db.TijdMomenten.Add(nieuw);
        }
        db.TijdCorrecties.Add(new TijdCorrectie { MedewerkerId = mw, Datum = v.Datum, Wat = v.Wat, OudMomentId = oud?.Id, NieuwMomentId = nieuw?.Id,
            Reden = v.Reden.Trim(), AangemaaktDoor = Ik });
        if (pauzeTot is { } pt2)
        {
            // Pauze achteraf: twee momenten (uit en terug in), elk met een eigen regel in de geschiedenis.
            var terug = new TijdMoment { MedewerkerId = mw, Soort = "in", Tijdstip = pt2, Bron = "correctie", AangemaaktDoor = Ik };
            db.TijdMomenten.Add(terug);
            db.TijdCorrecties.Add(new TijdCorrectie { MedewerkerId = mw, Datum = v.Datum, Wat = v.Wat, NieuwMomentId = terug.Id, Reden = v.Reden.Trim(), AangemaaktDoor = Ik });
        }
        await db.SaveChangesAsync();
        return Ok(new { ok = true });
    }

    // ---------- Afwezigheid ----------

    public record VerlofStand(int Jaar, decimal Totaal, decimal Opgenomen, decimal Aangevraagd, decimal Rest);
    async Task<VerlofStand> Teller(Guid mw, int jaar)
    {
        var totaal = await db.TijdVerloftellers.AsNoTracking().Where(t => t.MedewerkerId == mw && t.Jaar == jaar && t.VerwijderdOp == null)
            .Select(t => (decimal?)t.Dagen).FirstOrDefaultAsync() ?? 0;
        var van = new DateOnly(jaar, 1, 1); var tot = new DateOnly(jaar, 12, 31);
        var g = await Tijdrekening.Laad(db, [mw], van, tot);
        var vak = (g.Afwezigheden.GetValueOrDefault(mw) ?? []).Where(a => a.Type == "vakantie").ToList();
        var opgenomen = vak.Where(a => a.Status == "goedgekeurd").Sum(a => Tijdrekening.VakantieDagen(g, mw, a, jaar));
        // Collectieve vakantie telt bij iedereen als vakantie.
        opgenomen += g.Feestdagen.Where(f => f.Value.Soort == "collectieve_vakantie" && f.Key.Year == jaar
            && Tijdrekening.RoosterMinuten(Tijdrekening.RoosterOp(g, mw, f.Key)) > 0).Count();
        var aangevraagd = vak.Where(a => a.Status == "aangevraagd").Sum(a => Tijdrekening.VakantieDagen(g, mw, a, jaar));
        return new VerlofStand(jaar, totaal, opgenomen, aangevraagd, totaal - opgenomen);
    }

    [HttpGet("afwezigheid")]
    public async Task<IActionResult> MijnAfwezigheid(Guid? medewerkerId)
    {
        if (Wie(medewerkerId) is not { } mw) return Forbid();
        var nu = DateTimeOffset.UtcNow;
        var lijst = await db.TijdAfwezigheden.AsNoTracking().Where(a => a.MedewerkerId == mw && a.VerwijderdOp == null)
            .OrderByDescending(a => a.Van).Take(200).ToListAsync();
        var g = await Tijdrekening.Laad(db, [mw], lijst.Count > 0 ? lijst.Min(a => a.Van) : Tijdrekening.DagVan(nu), lijst.Count > 0 ? lijst.Max(a => a.Tot) : Tijdrekening.DagVan(nu));
        return Ok(new
        {
            vakantie = await Teller(mw, Tijdrekening.DagVan(nu).Year),
            saldoTotaal = (await Tijdrekening.Saldo(db, [mw], nu)).GetValueOrDefault(mw),
            lijst = lijst.Select(a => new { a.Id, a.Type, a.Van, a.Tot, a.Deel, a.Notitie, a.Status, a.RedenAfwijzing,
                dagen = a.Type == "vakantie" ? Enumerable.Range(a.Van.Year, a.Tot.Year - a.Van.Year + 1).Sum(j => Tijdrekening.VakantieDagen(g, mw, a, j)) : (decimal?)null })
        });
    }

    [HttpPost("afwezigheid")]
    public async Task<IActionResult> Afwezigheid(AfwezigheidInvoer v)
    {
        var mw = v.MedewerkerId ?? Ik;
        if (mw != Ik && !Beheerder) return Forbid();
        if (v.Type is not ("vakantie" or "recuperatie" or "ziekte" or "onbetaald")) return Fout("Kies een type.", "afw-type");
        if (v.Tot < v.Van) return Fout("De einddatum mag niet vóór de begindatum liggen.", "afw-tot");
        if (v.Tot.DayNumber - v.Van.DayNumber > 366) return Fout("Kies een periode van hoogstens een jaar.", "afw-tot");
        var deel = v.Deel is "vm" or "nm" ? v.Deel : "dag";
        if (deel != "dag" && v.Van != v.Tot) return Fout("Een halve dag kan enkel voor één dag.", "afw-deel");
        if (v.Notitie is { Length: > 500 }) return Fout("De notitie is hoogstens 500 tekens.", "afw-notitie");
        var overlap = await db.TijdAfwezigheden.AnyAsync(a => a.MedewerkerId == mw && a.VerwijderdOp == null && a.Van <= v.Tot && a.Tot >= v.Van
            && (a.Status == "aangevraagd" || a.Status == "goedgekeurd" || a.Status == "gemeld")
            && (a.Deel == "dag" || deel == "dag" || a.Deel == deel));
        if (overlap) return Fout("Er staat al een afwezigheid in deze periode.", "afw-van");
        var a = new TijdAfwezigheid { MedewerkerId = mw, Type = v.Type, Van = v.Van, Tot = v.Tot, Deel = deel,
            Notitie = string.IsNullOrWhiteSpace(v.Notitie) ? null : v.Notitie.Trim(),
            Status = v.Type == "ziekte" ? "gemeld" : "aangevraagd", AangemaaktDoor = Ik };
        db.TijdAfwezigheden.Add(a);
        await db.SaveChangesAsync();
        return Ok(new { a.Id, a.Status });
    }

    [HttpPost("afwezigheid/{id:guid}/annuleren")]
    public async Task<IActionResult> Annuleren(Guid id)
    {
        var a = await db.TijdAfwezigheden.FirstOrDefaultAsync(x => x.Id == id && x.VerwijderdOp == null);
        if (a is null) return NotFound();
        if (a.MedewerkerId != Ik && !Beheerder) return Forbid();
        // Een melding (ziekte) kan de medewerker ook intrekken; beoordeelde aanvragen niet meer.
        if (a.Status is not ("aangevraagd" or "gemeld")) return Fout("Deze aanvraag is al beoordeeld.");
        a.Status = "geannuleerd";
        await db.SaveChangesAsync();
        return Ok(new { a.Id });
    }

    [HttpGet("goedkeuren")]
    [VereistRol("beheerder")]
    public async Task<IActionResult> TeKeuren()
    {
        var lijst = await db.TijdAfwezigheden.AsNoTracking().Where(a => a.Status == "aangevraagd" && a.VerwijderdOp == null).OrderBy(a => a.Van).ToListAsync();
        var namen = await Namen(lijst.Select(a => (Guid?)a.MedewerkerId));
        var uit = new List<object>();
        foreach (var a in lijst)
        {
            var g = await Tijdrekening.Laad(db, [a.MedewerkerId], a.Van, a.Tot);
            var teller = await Teller(a.MedewerkerId, a.Van.Year);
            var dagen = a.Type == "vakantie" ? Tijdrekening.VakantieDagen(g, a.MedewerkerId, a, a.Van.Year) : 0m;
            uit.Add(new { a.Id, a.MedewerkerId, naam = namen.GetValueOrDefault(a.MedewerkerId), a.Type, a.Van, a.Tot, a.Deel, a.Notitie, dagen,
                restNa = a.Type == "vakantie" ? teller.Rest - dagen : (decimal?)null, eigen = a.MedewerkerId == Ik });
        }
        return Ok(uit);
    }

    [HttpPost("afwezigheid/{id:guid}/beslis")]
    [VereistRol("beheerder")]
    public async Task<IActionResult> Beslis(Guid id, BeslisInvoer v)
    {
        var a = await db.TijdAfwezigheden.FirstOrDefaultAsync(x => x.Id == id && x.VerwijderdOp == null);
        if (a is null) return NotFound();
        if (a.Status != "aangevraagd") return Fout("Deze aanvraag is al beoordeeld.");
        // Eigen aanvraag: enkel als er geen andere beheerder is (S6); het auditspoor bewaart wie besliste.
        if (a.MedewerkerId == Ik)
        {
            var andere = await db.MedewerkerRollen.AnyAsync(r => r.Rol == Rol.Beheerder && r.MedewerkerId != Ik
                && db.Medewerkers.Any(m => m.Id == r.MedewerkerId && m.IsActief && m.VerwijderdOp == null));
            if (andere) return Fout("Een andere beheerder keurt je eigen aanvraag goed.");
        }
        if (v.Reden is { Length: > 500 }) return Fout("De reden is hoogstens 500 tekens.");
        a.Status = v.Goedkeuren ? "goedgekeurd" : "afgewezen";
        a.RedenAfwijzing = v.Goedkeuren ? null : (string.IsNullOrWhiteSpace(v.Reden) ? null : v.Reden.Trim());
        a.BeslistDoor = Ik; a.BeslistOp = DateTimeOffset.UtcNow;
        await db.SaveChangesAsync();
        return Ok(new { a.Id, a.Status });
    }

    // ---------- Team (planning en beheerder) ----------

    // Via medewerker_lijst(): de tabel medewerker zelf toont de planning enkel zichzelf (RLS, TS-18 L05).
    public record MwRij(Guid Id, string? Voornaam, string Naam, bool IsActief, string? Functie);
    async Task<List<MwRij>> Alle() => await db.Database
        .SqlQuery<MwRij>($"select id, voornaam, naam, is_actief, functie from medewerker_lijst()")
        .ToListAsync();
    async Task<List<MwRij>> Medewerkers() => (await Alle()).Where(m => m.IsActief).OrderBy(m => m.Voornaam).ThenBy(m => m.Naam).ToList();

    [HttpGet("team/nu")]
    [VereistRol("planning", "beheerder")]
    public async Task<IActionResult> Nu()
    {
        var nu = DateTimeOffset.UtcNow; var vandaag = Tijdrekening.DagVan(nu);
        var mws = await Medewerkers(); var ids = mws.Select(m => m.Id).ToList();
        var g = await Tijdrekening.Laad(db, ids, vandaag, vandaag);
        var minuut = Tijdrekening.Lokaal(nu).Hour * 60 + Tijdrekening.Lokaal(nu).Minute;
        return Ok(mws.Select(m =>
        {
            var d = Tijdrekening.Dag(g, m.Id, vandaag, nu);
            var lijst = g.Momenten.GetValueOrDefault(m.Id) ?? [];
            var laatste = lijst.LastOrDefault();
            var kolom = laatste is { Soort: "in" } ? "werk"
                : laatste is { Soort: "uit", Bron: "pauze" } ? "pauze"
                : d.Afwezig is not null && !d.AfwezigAangevraagd ? "afwezig"
                : d.RoosterMin == 0 ? "vrij"
                : laatste is { Soort: "uit" } ? "uitgeklokt"
                : d.RoosterBegin is { } b && Tijdrekening.Minuten(b) <= minuut ? "niet_ingeklokt" : "later";
            return new { m.Id, naam = $"{m.Voornaam} {m.Naam}".Trim(), kolom, sinds = laatste is { Soort: "in" } ? Tijdrekening.Uur(laatste.Tijdstip) : null,
                uit = laatste is { Soort: "uit" } ? Tijdrekening.Uur(laatste.Tijdstip) : null, d.Afwezig, d.AfwezigDeel, d.RoosterBegin };
        }));
    }

    [HttpGet("team/overzicht")]
    [VereistRol("planning", "beheerder")]
    public async Task<IActionResult> TeamOverzicht(DateOnly van, DateOnly tot)
    {
        if (tot < van || tot.DayNumber - van.DayNumber > 62) return Fout("Kies een periode van hoogstens twee maanden.");
        var nu = DateTimeOffset.UtcNow;
        var mws = await Medewerkers(); var ids = mws.Select(m => m.Id).ToList();
        var g = await Tijdrekening.Laad(db, ids, van, tot);
        var saldo = await Tijdrekening.Saldo(db, ids, nu);
        return Ok(mws.Select(m =>
        {
            var dagen = Tijdrekening.Periode(g, m.Id, van, tot, nu);
            return new { m.Id, naam = $"{m.Voornaam} {m.Naam}".Trim(),
                dagen = dagen.Select(d => new { d.Datum, d.GewerktMin, d.Status, d.Afwezig, d.AfwezigAangevraagd, d.Feestdag, d.RoosterMin }),
                gewerkt = dagen.Sum(d => d.GewerktMin), saldoTotaal = saldo.GetValueOrDefault(m.Id) };
        }));
    }

    // Afwezigheden en feestdagen voor de agenda van de planning (TS-18 5.5): met type, ook aangevraagd.
    [HttpGet("planning")]
    [VereistRol("planning", "beheerder")]
    public async Task<IActionResult> VoorPlanning(DateOnly van, DateOnly tot)
    {
        if (tot < van || tot.DayNumber - van.DayNumber > 62) return Fout("Kies een periode van hoogstens twee maanden.");
        var mws = await Medewerkers();
        var namen = mws.ToDictionary(m => m.Id, m => $"{m.Voornaam} {m.Naam}".Trim());
        var g = await Tijdrekening.Laad(db, namen.Keys.ToList(), van, tot);
        var afwezig = new List<object>();
        foreach (var (mw, lijst) in g.Afwezigheden)
            foreach (var a in lijst)
                for (var d = a.Van < van ? van : a.Van; d <= (a.Tot > tot ? tot : a.Tot); d = d.AddDays(1))
                {
                    var rooster = Tijdrekening.RoosterOp(g, mw, d);
                    if (Tijdrekening.RoosterMinuten(rooster) == 0 && a.Type != "ziekte") continue;
                    var (vanUur, totUur) = HalveDag(rooster, a.Deel);
                    afwezig.Add(new { medewerkerId = mw, naam = namen.GetValueOrDefault(mw), datum = d, a.Type, a.Deel, aangevraagd = a.Status == "aangevraagd", vanUur, totUur });
                }
        var feest = g.Feestdagen.Where(f => f.Key >= van && f.Key <= tot).Select(f => new { datum = f.Key, naam = f.Value.Naam, soort = f.Value.Soort });
        return Ok(new { afwezig, feestdagen = feest });
    }

    // Hours of a half day off, so the planning can block exactly that part (Tom 10 dec, TS-08 L17):
    // the morning runs from the start of the roster to its middle, the afternoon from the middle
    // to the end (rounded to a quarter). Without a roster: until or from 12:30. A full day: null.
    static (string? van, string? tot) HalveDag(Tijdrekening.RoosterDag? r, string? deel)
    {
        if (deel is not ("vm" or "nm")) return (null, null);
        static string Uur(int m) => $"{m / 60:00}:{m % 60:00}";
        int begin = 0, einde = 24 * 60, midden = 12 * 60 + 30;
        if (r is not null)
        {
            begin = Tijdrekening.Minuten(r.Begin); einde = Tijdrekening.Minuten(r.Einde);
            midden = (int)Math.Round((begin + einde) / 2.0 / 15) * 15;
        }
        return deel == "vm" ? (Uur(begin), Uur(midden)) : (Uur(midden), Uur(einde));
    }

    // ---------- Instellingen (beheerder) ----------

    [HttpGet("instellingen")]
    [VereistRol("beheerder")]
    public async Task<IActionResult> Instellingen(int? jaar)
    {
        var j = jaar ?? Tijdrekening.Vandaag.Year;
        var roosters = await db.TijdRoosters.AsNoTracking().Where(r => r.VerwijderdOp == null).OrderBy(r => r.Naam).ToListAsync();
        var koppelingen = await db.TijdMedewerkerRoosters.AsNoTracking().Where(k => k.VerwijderdOp == null).ToListAsync();
        var tellers = await db.TijdVerloftellers.AsNoTracking().Where(t => t.Jaar == j && t.VerwijderdOp == null).ToDictionaryAsync(t => t.MedewerkerId, t => t.Dagen);
        var vandaag = Tijdrekening.Vandaag;
        var mws = await db.Medewerkers.AsNoTracking().Where(m => m.IsActief && m.VerwijderdOp == null).OrderBy(m => m.Voornaam).ThenBy(m => m.Naam).ToListAsync();
        var eigen = await db.TijdFeestdagen.AsNoTracking().Where(f => f.VerwijderdOp == null && f.Datum.Year == j).OrderBy(f => f.Datum).ToListAsync();
        return Ok(new
        {
            jaar = j,
            roosters = roosters.Select(r => new { r.Id, r.Naam, r.Type, dagen = Tijdrekening.LeesDagen(r.Dagen) }),
            medewerkers = mws.Select(m =>
            {
                var k = koppelingen.Where(x => x.MedewerkerId == m.Id).OrderBy(x => x.GeldigVanaf).ToList();
                var huidig = k.LastOrDefault(x => x.GeldigVanaf <= vandaag) ?? k.FirstOrDefault();
                var volgend = k.FirstOrDefault(x => x.GeldigVanaf > vandaag);
                return new { m.Id, naam = $"{m.Voornaam} {m.Naam}".Trim(), m.TijdStart, roosterId = huidig?.RoosterId, geldigVanaf = huidig?.GeldigVanaf,
                    volgendRoosterId = volgend?.RoosterId, volgendVanaf = volgend?.GeldigVanaf, verlofDagen = tellers.TryGetValue(m.Id, out var t) ? t : (decimal?)null };
            }),
            wettelijk = Tijdrekening.WettelijkeFeestdagen(j).OrderBy(x => x.Key).Select(x => new { datum = x.Key, naam = x.Value }),
            eigen = eigen.Select(f => new { f.Id, f.Datum, f.Naam, f.Soort })
        });
    }

    static string? RoosterFout(RoosterInvoer v)
    {
        if (string.IsNullOrWhiteSpace(v.Naam) || v.Naam.Trim().Length > 80) return "Geef het rooster een naam van hoogstens 80 tekens.";
        if (v.Type is not ("vast" or "glijdend")) return "Kies vast of glijdend.";
        if (v.Dagen is not { Count: 7 }) return "Een rooster heeft zeven dagen.";
        foreach (var d in v.Dagen)
        {
            if (d is null || (string.IsNullOrWhiteSpace(d.Begin) && string.IsNullOrWhiteSpace(d.Einde))) continue;
            if (!TimeOnly.TryParse(d.Begin, out var b) || !TimeOnly.TryParse(d.Einde, out var e)) return "Vul begin en einde in als uu:mm.";
            if (e <= b) return "Het einde moet na het begin liggen.";
            if (d.Pauze is < 0 or > 240) return "Vul een pauze tussen 0 en 240 minuten in.";
            if ((d.Pauze ?? 0) >= (e - b).TotalMinutes) return "De pauze is langer dan de werkdag.";
        }
        return null;
    }
    static string Json(RoosterInvoer v) => JsonSerializer.Serialize(v.Dagen.Select(d =>
        d is null || string.IsNullOrWhiteSpace(d.Begin) || string.IsNullOrWhiteSpace(d.Einde) ? null
        : new { begin = TimeOnly.Parse(d.Begin).ToString("HH:mm"), einde = TimeOnly.Parse(d.Einde).ToString("HH:mm"), pauze = d.Pauze ?? 0 }));

    [HttpPost("roosters")]
    [VereistRol("beheerder")]
    public async Task<IActionResult> MaakRooster(RoosterInvoer v)
    {
        if (RoosterFout(v) is { } f) return Fout(f);
        var r = new TijdRooster { Naam = v.Naam.Trim(), Type = v.Type, Dagen = Json(v), AangemaaktDoor = Ik };
        db.TijdRoosters.Add(r); await db.SaveChangesAsync();
        return Ok(new { r.Id });
    }

    // Een rooster wijzigen verandert ook het verleden; daarom enkel als het nog nergens gebruikt wordt.
    // Anders: een nieuw rooster maken en het met Geldig vanaf koppelen (geen terugwerkende kracht).
    [HttpPut("roosters/{id:guid}")]
    [VereistRol("beheerder")]
    public async Task<IActionResult> WijzigRooster(Guid id, RoosterInvoer v)
    {
        if (RoosterFout(v) is { } f) return Fout(f);
        var r = await db.TijdRoosters.FirstOrDefaultAsync(x => x.Id == id && x.VerwijderdOp == null);
        if (r is null) return NotFound();
        var vandaag = Tijdrekening.Vandaag;
        var dagenGewijzigd = Json(v) != JsonSerializer.Serialize(Tijdrekening.LeesDagen(r.Dagen).Select(d => d is null ? null : new { begin = d.Begin, einde = d.Einde, pauze = d.Pauze }));
        if (dagenGewijzigd && await db.TijdMedewerkerRoosters.AnyAsync(k => k.RoosterId == id && k.VerwijderdOp == null && k.GeldigVanaf <= vandaag))
            return Fout("Dit rooster is al in gebruik. Maak een nieuw rooster en koppel het met een datum Geldig vanaf.");
        r.Naam = v.Naam.Trim(); r.Type = v.Type; r.Dagen = Json(v);
        await db.SaveChangesAsync();
        return Ok(new { r.Id });
    }

    [HttpPut("medewerkers/{id:guid}")]
    [VereistRol("beheerder")]
    public async Task<IActionResult> WijzigMedewerker(Guid id, MedewerkerTijdInvoer v)
    {
        var m = await db.Medewerkers.FirstOrDefaultAsync(x => x.Id == id && x.VerwijderdOp == null);
        if (m is null) return NotFound();
        if (v.TijdStart is { } s) m.TijdStart = s;
        if (v.RoosterId is { } rid)
        {
            if (!await db.TijdRoosters.AnyAsync(r => r.Id == rid && r.VerwijderdOp == null)) return Fout("Onbekend rooster.");
            var vanaf = v.GeldigVanaf ?? Tijdrekening.Vandaag;
            var bestaand = await db.TijdMedewerkerRoosters.FirstOrDefaultAsync(k => k.MedewerkerId == id && k.GeldigVanaf == vanaf && k.VerwijderdOp == null);
            if (bestaand is not null) bestaand.RoosterId = rid;
            else db.TijdMedewerkerRoosters.Add(new TijdMedewerkerRooster { MedewerkerId = id, RoosterId = rid, GeldigVanaf = vanaf, AangemaaktDoor = Ik });
            m.TijdStart ??= vanaf;
        }
        if (v.Jaar is { } j && v.VerlofDagen is { } dagen)
        {
            if (dagen < 0 || dagen > 100) return Fout("Vul een aantal vakantiedagen tussen 0 en 100 in.");
            var t = await db.TijdVerloftellers.FirstOrDefaultAsync(x => x.MedewerkerId == id && x.Jaar == j && x.VerwijderdOp == null);
            if (t is null) db.TijdVerloftellers.Add(new TijdVerlofteller { MedewerkerId = id, Jaar = j, Dagen = Math.Round(dagen * 2) / 2, AangemaaktDoor = Ik });
            else t.Dagen = Math.Round(dagen * 2) / 2;
        }
        await db.SaveChangesAsync();
        return Ok(new { m.Id });
    }

    [HttpPost("feestdagen")]
    [VereistRol("beheerder")]
    public async Task<IActionResult> MaakFeestdag(FeestdagInvoer v)
    {
        if (string.IsNullOrWhiteSpace(v.Naam) || v.Naam.Trim().Length > 80) return Fout("Geef de dag een naam van hoogstens 80 tekens.");
        if (v.Soort is not ("feestdag" or "collectieve_vakantie")) return Fout("Kies feestdag of collectieve vakantie.");
        if (Tijdrekening.WettelijkeFeestdagen(v.Datum.Year).ContainsKey(v.Datum)) return Fout("Dit is al een wettelijke feestdag.");
        if (await db.TijdFeestdagen.AnyAsync(f => f.Datum == v.Datum && f.VerwijderdOp == null)) return Fout("Op deze dag staat al een eigen dag.");
        var f = new TijdFeestdag { Datum = v.Datum, Naam = v.Naam.Trim(), Soort = v.Soort, AangemaaktDoor = Ik };
        db.TijdFeestdagen.Add(f); await db.SaveChangesAsync();
        return Ok(new { f.Id });
    }

    [HttpDelete("feestdagen/{id:guid}")]
    [VereistRol("beheerder")]
    public async Task<IActionResult> VerwijderFeestdag(Guid id)
    {
        var f = await db.TijdFeestdagen.FirstOrDefaultAsync(x => x.Id == id && x.VerwijderdOp == null);
        if (f is null) return NotFound();
        f.VerwijderdOp = DateTimeOffset.UtcNow; await db.SaveChangesAsync();
        return Ok(new { f.Id });
    }
}
