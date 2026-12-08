using Microsoft.EntityFrameworkCore;
using Poortland.Api.Data;

namespace Poortland.Api.Domein;

// Inschatting van het werk (mensen, werktijd, transport) per project, subproject en rubriek
// (0080, 0099). De agenda en het dossier houden de werktijd gelijk (Tom 8 dec, TS-06 L66):
//   een blok in de agenda is standaard zo lang als de werktijd (hoogstens een werkdag);
//   wie het blok in de agenda langer of korter maakt, past de werktijd in het dossier aan;
//   wie de werktijd in het dossier wijzigt, past de geplande blokken van die bonnen aan.
public static class Inschatting
{
    public const int UrenPerDag = 8;
    static readonly TimeZoneInfo Brussel = TimeZoneInfo.FindSystemTimeZoneById("Europe/Brussels");

    // Welke rubriek de inschatting van een bon draagt.
    public static string RubriekVan(WerkbonType type) => type switch
    {
        WerkbonType.Plaatsing => "opdracht",
        WerkbonType.Automatisatie => "automatisering",
        WerkbonType.Herstelling => "herstelling",
        _ => "onderhoud"
    };

    public static IEnumerable<WerkbonType> TypesVan(string rubriek) => rubriek switch
    {
        "opdracht" => [WerkbonType.Plaatsing],
        "automatisering" => [WerkbonType.Automatisatie],
        "herstelling" => [WerkbonType.Herstelling],
        "onderhoud" => [WerkbonType.Onderhoud],
        _ => []
    };

    public static decimal Uren(RubriekKenmerk k) => (k.DagenWerk ?? 0) * UrenPerDag + (k.UrenWerk ?? 0);

    // Van het dossier naar de agenda: geplande, nog niet getekende bonnen van dit (sub)project
    // en deze rubriek krijgen een einde volgens de nieuwe werktijd (hoogstens een werkdag, tot 19:00).
    public static async Task PasAgendaAan(PoortlandDbContext db, Guid projectId, Guid? subprojectId, string rubriek, decimal uren)
    {
        if (uren <= 0) return;
        var types = TypesVan(rubriek).ToList();
        if (types.Count == 0) return;
        var bonnen = await db.Werkbonnen.Where(w => w.ProjectId == projectId && w.SubprojectId == subprojectId
                && w.VerwijderdOp == null && w.GeplandStart != null
                && Enumerable.Contains(types, w.Type)
                && w.Status != WerkbonStatus.KlantGetekend && w.Status != WerkbonStatus.VerwerktInFacturatie)
            .ToListAsync();
        var minuten = (int)Math.Round(Math.Min(uren, UrenPerDag) * 60 / 15) * 15;
        foreach (var bon in bonnen)
        {
            var start = bon.GeplandStart!.Value;
            var lokaal = TimeZoneInfo.ConvertTime(start, Brussel);
            var grens = new DateTimeOffset(lokaal.Date.AddHours(19), lokaal.Offset);
            var eind = start.AddMinutes(Math.Max(15, minuten));
            bon.GeplandEind = eind > grens ? grens : eind;
        }
    }

    // Van de agenda naar het dossier: de nieuwe duur van een blok wordt de werktijd van zijn
    // (sub)project en rubriek. Maakt de inschatting aan als die er nog niet is.
    public static async Task PasDossierAan(PoortlandDbContext db, Werkbon bon, TimeSpan duur)
    {
        var rubriek = RubriekVan(bon.Type);
        var k = await db.RubriekKenmerken.FirstOrDefaultAsync(x => x.ProjectId == bon.ProjectId
            && x.SubprojectId == bon.SubprojectId && x.Rubriek == rubriek && x.VerwijderdOp == null);
        if (k is null)
        {
            k = new RubriekKenmerk { ProjectId = bon.ProjectId, SubprojectId = bon.SubprojectId, Rubriek = rubriek };
            db.RubriekKenmerken.Add(k);
        }
        var uren = (decimal)Math.Round(duur.TotalHours * 4) / 4;
        var dagen = (int)Math.Floor(uren / UrenPerDag);
        k.DagenWerk = dagen;
        k.UrenWerk = Math.Round(uren - dagen * UrenPerDag, 1);
    }
}
