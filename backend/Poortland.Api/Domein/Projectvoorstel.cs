using System.Text.Json;
using Microsoft.EntityFrameworkCore;
using Poortland.Api.Data;

namespace Poortland.Api.Domein;

/* Projectvoorstel op de offerte (Tom 8 dec, TS-05 L19, migratie 0094).
   Op een offerte van een lead bestaat het project nog niet: de verkoper legt het hoofdproject
   en eventuele subprojecten (model, algemene info, kleur, materiaal, maten, doorzichtigheid)
   vast op de offerte zelf. Wordt er een dossier van gemaakt (handmatig of bij akkoord), dan
   vult dit voorstel het nieuwe project in. Wordt de offerte nooit goedgekeurd, dan blijft het
   enkel op de offerte staan. Een offerte die al aan een project hangt, bewerkt het project zelf. */
public record VoorstelItem(bool Hoofd, string? Naam, string? Model = null, string? Kleur = null,
    string? AlgemeneInfo = null, string? AlgemeneInfoVrij = null, string? Materiaal = null,
    int? BreedteMm = null, int? HoogteMm = null, int? DiepteMm = null, string? Doorzichtigheid = null);

public static class TyperingRegels
{
    public static readonly string[] AlgemeneInfoCodes = ["EV", "DV", "VH", "SR", "DSR", "SV", "DSV", "AFSP", "balustrade", "trapleuning", "raambeveiliging", "vrij"];
    public static readonly string[] Materialen = ["staal", "aluminium", "inox", "metaal_hout", "metaal_andere", "hout_massief"];
    public static readonly string[] Doorzichtigheden = ["d0", "d0_25", "d25_80", "d80_100"];

    public static string? Leeg(string? s) => string.IsNullOrWhiteSpace(s) ? null : s.Trim();

    public static string? TyperingFout(string? model, string? kleur, string? info, string? vrij)
    {
        if (model is { Length: > 120 }) return "Het model is hoogstens 120 tekens.";
        if (kleur is { Length: > 200 }) return "De kleur is hoogstens 200 tekens.";
        if (info is not null && !AlgemeneInfoCodes.Contains(info)) return "Kies de algemene info uit de lijst.";
        if (vrij is { Length: > 200 }) return "De vrije ingave is hoogstens 200 tekens.";
        return null;
    }

    public static string? ProductFout(string? materiaal, int? b, int? h, int? d, string? doorzicht)
    {
        if (materiaal is not null && !Materialen.Contains(materiaal)) return "Onbekend materiaal.";
        if (doorzicht is not null && !Doorzichtigheden.Contains(doorzicht)) return "Onbekende doorzichtigheid.";
        if (new[] { b, h, d }.Any(x => x is < 1 or > 100000)) return "Een maat ligt tussen 1 en 100000 mm.";
        return null;
    }
}

public static class Projectvoorstel
{
    static readonly JsonSerializerOptions Json = new(JsonSerializerDefaults.Web);

    // Controleert en zet om naar de jsonb tekst; een leeg voorstel wordt null.
    public static string? Naar(List<VoorstelItem>? items)
    {
        if (items is null) return null;
        var schoon = new List<VoorstelItem>();
        var hoofd = 0;
        foreach (var i in items)
        {
            var info = TyperingRegels.Leeg(i.AlgemeneInfo);
            var item = new VoorstelItem(i.Hoofd, TyperingRegels.Leeg(i.Naam), TyperingRegels.Leeg(i.Model), TyperingRegels.Leeg(i.Kleur),
                info, info == "vrij" ? TyperingRegels.Leeg(i.AlgemeneInfoVrij) : null, TyperingRegels.Leeg(i.Materiaal),
                i.BreedteMm, i.HoogteMm, i.DiepteMm, TyperingRegels.Leeg(i.Doorzichtigheid));
            if (TyperingRegels.TyperingFout(item.Model, item.Kleur, item.AlgemeneInfo, item.AlgemeneInfoVrij) is { } tf) throw new DomeinFout(tf);
            if (TyperingRegels.ProductFout(item.Materiaal, item.BreedteMm, item.HoogteMm, item.DiepteMm, item.Doorzichtigheid) is { } pf) throw new DomeinFout(pf);
            if (item.Naam is { Length: > 120 }) throw new DomeinFout("De naam van een subproject is hoogstens 120 tekens.");
            if (item.Hoofd) hoofd++;
            else if (item.Naam is null) throw new DomeinFout("Geef elk subproject een naam, bijvoorbeeld poort oprit.");
            schoon.Add(item);
        }
        if (hoofd > 1) throw new DomeinFout("Een offerte heeft één hoofdproject.");
        if (schoon.Count > 30) throw new DomeinFout("Hoogstens 30 subprojecten per offerte.");
        // Niets ingevuld: niets bewaren.
        var leeg = schoon.All(i => !i.Hoofd ? false : new object?[] { i.Model, i.Kleur, i.AlgemeneInfo, i.Materiaal, i.BreedteMm, i.HoogteMm, i.DiepteMm, i.Doorzichtigheid }.All(v => v is null));
        return leeg ? null : JsonSerializer.Serialize(schoon, Json);
    }

    public static List<VoorstelItem> Uit(string? json) =>
        string.IsNullOrWhiteSpace(json) ? [] : JsonSerializer.Deserialize<List<VoorstelItem>>(json, Json) ?? [];

    // Vult het project aan met het voorstel: enkel lege velden, en subprojecten die er nog niet zijn (op naam).
    public static async Task PasToe(PoortlandDbContext db, Project project, string? json, Guid? door)
    {
        var items = Uit(json);
        if (items.Count == 0) return;
        if (items.FirstOrDefault(i => i.Hoofd) is { } h)
        {
            project.Model ??= h.Model; project.Kleur ??= h.Kleur;
            if (project.AlgemeneInfo is null) { project.AlgemeneInfo = h.AlgemeneInfo; project.AlgemeneInfoVrij = h.AlgemeneInfoVrij; }
            project.Materiaal ??= h.Materiaal; project.BreedteMm ??= h.BreedteMm; project.HoogteMm ??= h.HoogteMm;
            project.DiepteMm ??= h.DiepteMm; project.Doorzichtigheid ??= h.Doorzichtigheid;
        }
        var bestaande = await db.Subprojecten.Where(s => s.ProjectId == project.Id && s.VerwijderdOp == null)
            .Select(s => s.Naam).ToListAsync();
        var volgnummer = bestaande.Count;
        foreach (var s in items.Where(i => !i.Hoofd && i.Naam is not null))
        {
            if (bestaande.Any(n => string.Equals(n, s.Naam, StringComparison.OrdinalIgnoreCase))) continue;
            db.Subprojecten.Add(new Subproject
            {
                ProjectId = project.Id, Naam = s.Naam!, Soort = "poort", Volgnummer = volgnummer++, AangemaaktDoor = door,
                Model = s.Model, Kleur = s.Kleur, AlgemeneInfo = s.AlgemeneInfo, AlgemeneInfoVrij = s.AlgemeneInfoVrij,
                Materiaal = s.Materiaal, BreedteMm = s.BreedteMm, HoogteMm = s.HoogteMm, DiepteMm = s.DiepteMm,
                Doorzichtigheid = s.Doorzichtigheid
            });
            bestaande.Add(s.Naam!);
        }
    }
}
