using System.Text.Json;
using Microsoft.EntityFrameworkCore;
using Poortland.Api.Data;

namespace Poortland.Api.Domein;

// Rekenmotor van de tijdsregistratie (TS-18, hoofdstuk 3). Alles in minuten, op de minuut exact,
// dagen volgens de klok van Brussel.
//   R5/R6  geen vaste aftrek (Jef 9 dec): pauze = gat tussen werkblokken; het rooster heeft per dag een eigen pauze
//   R8     verschil = gewerkt min roostertijd; saldo = som van de verschillen sinds de start, min recuperatie
//   R9     afwezigheid vult (een deel van) de roostertijd in
//   R10    feestdag: roostertijd 0
//   R12    open blok op een vorige dag: onvolledig, telt niet mee
public record Werkblok(DateTimeOffset In, DateTimeOffset? Uit);

public record DagRegel(
    DateOnly Datum, int RoosterMin, string? RoosterBegin, string? RoosterEinde,
    int BrutoMin, int PauzeMin, int GewerktMin, int VerschilMin, string Status,
    string? Afwezig, string? AfwezigDeel, bool AfwezigAangevraagd, string? Feestdag, bool Gecorrigeerd,
    string? In, string? Uit, bool Open, int RecuperatieMin);

public static class Tijdrekening
{
    public static readonly TimeZoneInfo Brussel = TimeZoneInfo.FindSystemTimeZoneById("Europe/Brussels");
    // Geen vaste pauzeaftrek meer (Jef 9 dec, TS-18 L02): gewerkt = som van de werkblokken; een pauze is een gat tussen blokken.

    public static DateTimeOffset Lokaal(DateTimeOffset t) => TimeZoneInfo.ConvertTime(t, Brussel);
    public static DateOnly DagVan(DateTimeOffset t) => DateOnly.FromDateTime(Lokaal(t).DateTime);
    public static DateOnly Vandaag => DagVan(DateTimeOffset.UtcNow);
    public static string Uur(DateTimeOffset t) => Lokaal(t).ToString("HH:mm");
    // Begin van een lokale dag als tijdstip (rekening houdend met zomer- en wintertijd).
    public static DateTimeOffset BeginVan(DateOnly d)
    {
        var lokaal = d.ToDateTime(TimeOnly.MinValue);
        // In UTC: Npgsql schrijft naar timestamptz enkel een DateTimeOffset met offset 0.
        return new DateTimeOffset(lokaal, Brussel.GetUtcOffset(lokaal)).ToUniversalTime();
    }
    public static DateTimeOffset Op(DateOnly d, TimeOnly t)
    {
        var lokaal = d.ToDateTime(t);
        return new DateTimeOffset(lokaal, Brussel.GetUtcOffset(lokaal)).ToUniversalTime();
    }

    // Wettelijke feestdagen in België.
    public static Dictionary<DateOnly, string> WettelijkeFeestdagen(int jaar)
    {
        var p = Pasen(jaar);
        return new()
        {
            [new DateOnly(jaar, 1, 1)] = "Nieuwjaar",
            [p.AddDays(1)] = "Paasmaandag",
            [new DateOnly(jaar, 5, 1)] = "Dag van de Arbeid",
            [p.AddDays(39)] = "O.L.H. Hemelvaart",
            [p.AddDays(50)] = "Pinkstermaandag",
            [new DateOnly(jaar, 7, 21)] = "Nationale feestdag",
            [new DateOnly(jaar, 8, 15)] = "O.L.V. Hemelvaart",
            [new DateOnly(jaar, 11, 1)] = "Allerheiligen",
            [new DateOnly(jaar, 11, 11)] = "Wapenstilstand",
            [new DateOnly(jaar, 12, 25)] = "Kerstmis"
        };
    }

    static DateOnly Pasen(int y)
    {
        int a = y % 19, b = y / 100, c = y % 100, d = b / 4, e = b % 4, f = (b + 8) / 25, g = (b - f + 1) / 3;
        int h = (19 * a + b - d - g + 15) % 30, i = c / 4, k = c % 4, l = (32 + 2 * e + 2 * i - h - k) % 7;
        int m = (a + 11 * h + 22 * l) / 451, maand = (h + l - 7 * m + 114) / 31, dag = (h + l - 7 * m + 114) % 31 + 1;
        return new DateOnly(y, maand, dag);
    }

    public record RoosterDag(string Begin, string Einde, int Pauze = 0);
    public static RoosterDag?[] LeesDagen(string json)
    {
        try
        {
            var lijst = JsonSerializer.Deserialize<JsonElement[]>(json) ?? [];
            return Enumerable.Range(0, 7).Select(i => i < lijst.Length && lijst[i].ValueKind == JsonValueKind.Object
                && lijst[i].TryGetProperty("begin", out var b) && lijst[i].TryGetProperty("einde", out var e)
                ? new RoosterDag(b.GetString() ?? "", e.GetString() ?? "",
                    lijst[i].TryGetProperty("pauze", out var p) && p.ValueKind == JsonValueKind.Number ? p.GetInt32() : 0) : null).ToArray();
        }
        catch { return new RoosterDag?[7]; }
    }
    public static int Minuten(string hhmm) => TimeOnly.TryParse(hhmm, out var t) ? t.Hour * 60 + t.Minute : 0;
    public static int RoosterMinuten(RoosterDag? d)
    {
        if (d is null) return 0;
        return Math.Max(0, Minuten(d.Einde) - Minuten(d.Begin) - d.Pauze);
    }

    // Alle gegevens die de berekening nodig heeft voor een groep medewerkers en een periode.
    public class Gegevens
    {
        public Dictionary<Guid, List<(DateOnly Vanaf, RoosterDag?[] Dagen)>> Roosters = new();
        public Dictionary<Guid, List<TijdMoment>> Momenten = new();
        public Dictionary<Guid, List<TijdAfwezigheid>> Afwezigheden = new();
        public HashSet<(Guid, DateOnly)> Gecorrigeerd = new();
        public Dictionary<DateOnly, (string Naam, string Soort)> Feestdagen = new();
        public Dictionary<Guid, DateOnly?> Start = new();
    }

    public static async Task<Gegevens> Laad(PoortlandDbContext db, IReadOnlyCollection<Guid> ids, DateOnly van, DateOnly tot)
    {
        var g = new Gegevens();
        var sjablonen = await db.TijdRoosters.AsNoTracking().Where(r => r.VerwijderdOp == null).ToDictionaryAsync(r => r.Id, r => LeesDagen(r.Dagen));
        foreach (var k in await db.TijdMedewerkerRoosters.AsNoTracking().Where(k => ids.Contains(k.MedewerkerId) && k.VerwijderdOp == null)
            .OrderBy(k => k.GeldigVanaf).ToListAsync())
            if (sjablonen.TryGetValue(k.RoosterId, out var dagen))
                (g.Roosters.TryGetValue(k.MedewerkerId, out var l) ? l : g.Roosters[k.MedewerkerId] = []).Add((k.GeldigVanaf, dagen));
        var begin = BeginVan(van); var einde = BeginVan(tot.AddDays(1));
        foreach (var m in await db.TijdMomenten.AsNoTracking()
            .Where(m => ids.Contains(m.MedewerkerId) && m.Actief && m.VerwijderdOp == null && m.Tijdstip >= begin && m.Tijdstip < einde)
            .OrderBy(m => m.Tijdstip).ThenBy(m => m.AangemaaktOp).ToListAsync())
            (g.Momenten.TryGetValue(m.MedewerkerId, out var l) ? l : g.Momenten[m.MedewerkerId] = []).Add(m);
        foreach (var a in await db.TijdAfwezigheden.AsNoTracking()
            .Where(a => ids.Contains(a.MedewerkerId) && a.VerwijderdOp == null && a.Van <= tot && a.Tot >= van
                && (a.Status == "goedgekeurd" || a.Status == "gemeld" || a.Status == "aangevraagd")).ToListAsync())
            (g.Afwezigheden.TryGetValue(a.MedewerkerId, out var l) ? l : g.Afwezigheden[a.MedewerkerId] = []).Add(a);
        foreach (var c in await db.TijdCorrecties.AsNoTracking()
            .Where(c => ids.Contains(c.MedewerkerId) && c.VerwijderdOp == null && c.Datum >= van && c.Datum <= tot)
            .Select(c => new { c.MedewerkerId, c.Datum }).ToListAsync())
            g.Gecorrigeerd.Add((c.MedewerkerId, c.Datum));
        for (var j = van.Year; j <= tot.Year; j++)
            foreach (var (d, n) in WettelijkeFeestdagen(j)) g.Feestdagen[d] = (n, "feestdag");
        foreach (var f in await db.TijdFeestdagen.AsNoTracking().Where(f => f.VerwijderdOp == null && f.Datum >= van && f.Datum <= tot).ToListAsync())
            g.Feestdagen[f.Datum] = (f.Naam, f.Soort);
        foreach (var m in await db.Medewerkers.AsNoTracking().Where(m => ids.Contains(m.Id)).Select(m => new { m.Id, m.TijdStart }).ToListAsync())
            g.Start[m.Id] = m.TijdStart;
        return g;
    }

    public static RoosterDag? RoosterOp(Gegevens g, Guid mw, DateOnly d)
    {
        if (!g.Roosters.TryGetValue(mw, out var lijst)) return null;
        var geldig = lijst.LastOrDefault(r => r.Vanaf <= d);
        return geldig.Dagen is null ? null : geldig.Dagen[((int)d.DayOfWeek + 6) % 7];
    }

    // Werkblokken van een dag: in gevolgd door uit. Een uit zonder in of een in zonder uit op een
    // vorige dag maakt de dag onvolledig; vandaag is een open blok gewoon bezig.
    public static (List<Werkblok> Blokken, bool Onvolledig) Blokken(List<TijdMoment> momenten)
    {
        var blokken = new List<Werkblok>(); var onvolledig = false; DateTimeOffset? open = null;
        foreach (var m in momenten.OrderBy(m => m.Tijdstip).ThenBy(m => m.AangemaaktOp))
        {
            if (m.Soort == "in") { if (open is not null) onvolledig = true; open = m.Tijdstip; }
            else if (open is { } o) { blokken.Add(new Werkblok(o, m.Tijdstip)); open = null; }
            else onvolledig = true;
        }
        if (open is { } rest) blokken.Add(new Werkblok(rest, null));
        return (blokken, onvolledig);
    }

    public static DagRegel Dag(Gegevens g, Guid mw, DateOnly d, DateTimeOffset nu)
    {
        var vandaag = DagVan(nu);
        var feest = g.Feestdagen.TryGetValue(d, out var f) ? f : ((string, string)?)null;
        var rd = RoosterOp(g, mw, d);
        var rooster = feest is { Item2: "feestdag" } ? 0 : RoosterMinuten(rd);
        var momenten = g.Momenten.TryGetValue(mw, out var alle) ? alle.Where(m => DagVan(m.Tijdstip) == d).ToList() : [];
        var (blokken, onvolledig) = Blokken(momenten);
        var open = blokken.Any(b => b.Uit is null);
        if (open && d < vandaag) onvolledig = true;
        var bruto = blokken.Sum(b => (int)(((b.Uit ?? (d == vandaag ? new DateTimeOffset(nu.Year, nu.Month, nu.Day, nu.Hour, nu.Minute, 0, nu.Offset) : b.In)) - b.In).TotalMinutes));
        bruto = Math.Max(0, bruto);
        var gewerkt = bruto;
        // Geregistreerde pauze: de gaten tussen de afgesloten werkblokken van die dag.
        var pauze = 0;
        for (var i = 1; i < blokken.Count; i++) if (blokken[i - 1].Uit is { } u0) pauze += Math.Max(0, (int)(blokken[i].In - u0).TotalMinutes);

        // Afwezigheid: goedgekeurd of gemeld vult in; collectieve vakantie geldt voor iedereen als vakantie.
        var afw = g.Afwezigheden.TryGetValue(mw, out var la) ? la.FirstOrDefault(a => a.Van <= d && a.Tot >= d && a.Status is "goedgekeurd" or "gemeld")
            ?? la.FirstOrDefault(a => a.Van <= d && a.Tot >= d && a.Status == "aangevraagd") : null;
        string? afwType = afw?.Type, afwDeel = afw?.Deel; var aangevraagd = afw?.Status == "aangevraagd";
        if (afw is null && feest is { Item2: "collectieve_vakantie" }) { afwType = "vakantie"; afwDeel = "dag"; }
        var ingevuld = afwType is null || aangevraagd ? 0 : afwDeel == "dag" ? rooster : rooster / 2;
        var recuperatie = afwType == "recuperatie" && !aangevraagd ? ingevuld : 0;
        var verschil = gewerkt - (rooster - ingevuld);

        string status;
        if (onvolledig) { status = "onvolledig"; verschil = 0; }
        else if (open) status = "bezig";
        else if (blokken.Count > 0) status = g.Gecorrigeerd.Contains((mw, d)) ? "gecorrigeerd" : "volledig";
        else if (afwType is not null && !aangevraagd) status = "afwezig";
        else if (feest is { Item2: "feestdag" }) status = "feestdag";
        else if (rooster == 0) status = "geen_rooster";
        else if (d >= vandaag) status = "nog_niet";
        else status = "niet_ingeklokt";
        if (d > vandaag || (d == vandaag && status is "nog_niet")) verschil = 0;

        var eerste = blokken.FirstOrDefault(); var laatste = blokken.LastOrDefault();
        return new DagRegel(d, rooster, rd?.Begin, rd?.Einde, bruto, pauze, gewerkt, verschil, status,
            afwType, afwDeel, aangevraagd, feest?.Item1, g.Gecorrigeerd.Contains((mw, d)),
            eerste is null ? null : Uur(eerste.In), laatste?.Uit is { } u ? Uur(u) : null, open && d == vandaag, recuperatie);
    }

    public static List<DagRegel> Periode(Gegevens g, Guid mw, DateOnly van, DateOnly tot, DateTimeOffset nu)
    {
        var lijst = new List<DagRegel>();
        for (var d = van; d <= tot; d = d.AddDays(1)) lijst.Add(Dag(g, mw, d, nu));
        return lijst;
    }

    // Saldo sinds de start van de medewerker tot vandaag: verschillen min opgenomen recuperatie.
    // Een dag die vandaag nog bezig is, telt al mee met wat er gewerkt is.
    public static async Task<Dictionary<Guid, int>> Saldo(PoortlandDbContext db, IReadOnlyCollection<Guid> ids, DateTimeOffset nu)
    {
        var vandaag = DagVan(nu);
        var starts = await db.Medewerkers.AsNoTracking().Where(m => ids.Contains(m.Id)).Select(m => new { m.Id, m.TijdStart }).ToListAsync();
        var eerste = await db.TijdMedewerkerRoosters.AsNoTracking().Where(k => ids.Contains(k.MedewerkerId) && k.VerwijderdOp == null)
            .GroupBy(k => k.MedewerkerId).Select(x => new { x.Key, van = x.Min(k => k.GeldigVanaf) }).ToDictionaryAsync(x => x.Key, x => x.van);
        var uit = new Dictionary<Guid, int>();
        var vanAlle = starts.Select(s => s.TijdStart ?? (eerste.TryGetValue(s.Id, out var e) ? e : vandaag)).DefaultIfEmpty(vandaag).Min();
        if (vanAlle > vandaag) vanAlle = vandaag;
        var g = await Laad(db, ids, vanAlle, vandaag);
        foreach (var s in starts)
        {
            var van = s.TijdStart ?? (eerste.TryGetValue(s.Id, out var e) ? e : vandaag);
            var som = 0;
            for (var d = van; d <= vandaag; d = d.AddDays(1))
            {
                var r = Dag(g, s.Id, d, nu);
                // Vandaag telt pas mee als de dag afgerond is.
                if (d == vandaag && r.Status is "bezig" or "nog_niet") continue;
                som += r.VerschilMin - r.RecuperatieMin;
            }
            uit[s.Id] = som;
        }
        return uit;
    }

    // Vakantiedagen in een jaar: per werkdag volgens rooster 1 of 0,5; feestdagen en dagen zonder rooster tellen niet.
    public static decimal VakantieDagen(Gegevens g, Guid mw, TijdAfwezigheid a, int jaar)
    {
        decimal som = 0;
        for (var d = a.Van; d <= a.Tot; d = d.AddDays(1))
        {
            if (d.Year != jaar) continue;
            if (g.Feestdagen.TryGetValue(d, out var f) && f.Soort == "feestdag") continue;
            if (RoosterMinuten(RoosterOp(g, mw, d)) == 0) continue;
            som += a.Deel == "dag" ? 1m : 0.5m;
        }
        return som;
    }
}
