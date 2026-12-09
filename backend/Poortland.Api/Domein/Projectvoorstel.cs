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
    int? BreedteMm = null, int? HoogteMm = null, int? DiepteMm = null, string? Doorzichtigheid = null,
    // Sleutel van een subproject: wordt het id van het subproject, en offertelijnen verwijzen ernaar (0095).
    Guid? Sleutel = null,
    string? Product = null, string? ProductType = null, string? RalCode = null, string? Lakklasse = null,
    string? Aanvulling = null, string? Glansgraad = null);

public static class TyperingRegels
{
    // Glansgraad van het lakwerk (0102, Tom 8 dec).
    public static readonly string[] Glansgraden = ["MAT", "GLANS", "STR", "FSTR"];
    public static string? GlansFout(string? g) => Leeg(g) is { } w && !Glansgraden.Contains(w) ? "Onbekende glansgraad." : null;
    public static readonly string[] Producten = ["poort", "overkapping", "afspanning", "balustrade", "trapleuning", "raambeveiliging", "vrij"];
    public static readonly string[] PoortTypes = ["EV", "DV", "VH", "SR", "DSR", "SV", "DSV"];
    // Types bij een overkapping (Tom 8 dec).
    public static readonly string[] OverkappingTypes = ["Comfortline Plus", "Black"];
    public static string[]? TypesVoor(string? product) => product switch { "poort" => PoortTypes, "overkapping" => OverkappingTypes, _ => null };
    public static string? TypeVoor(string? product, string? type) => TypesVoor(product) is null ? null : Leeg(type);
    public static readonly string[] Lakklassen = ["A", "B", "C"];
    // Bij trapleuning en raambeveiliging is materiaal vrije tekst (Tom 8 dec).
    public static bool VrijMateriaal(string? product) => product is "trapleuning" or "raambeveiliging";

    // Product, type, RAL en lakklasse (0096). Geeft een fouttekst of null.
    public static string? ProductKeuzeFout(string? product, string? type, string? vrij, string? ral, string? lak)
    {
        if (product is not null && !Producten.Contains(product)) return "Kies het product uit de lijst.";
        if (type is not null && (TypesVoor(product) is not { } lijst || !lijst.Contains(type))) return "Een type kies je enkel bij een poort of overkapping, uit de lijst.";
        if (vrij is { Length: > 200 }) return "De vrije ingave is hoogstens 200 tekens.";
        if (ral is { Length: > 12 }) return "Onbekende RAL-code.";
        if (lak is not null && !Lakklassen.Contains(lak)) return "Kies de lakklasse uit de lijst.";
        return null;
    }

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

    public static string? ProductFout(string? materiaal, int? b, int? h, int? d, string? doorzicht, string? product = null)
    {
        if (VrijMateriaal(product)) { if (materiaal is { Length: > 120 }) return "Het materiaal is hoogstens 120 tekens."; }
        else if (materiaal is not null && !Materialen.Contains(materiaal)) return "Onbekend materiaal.";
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
        var k = -1;
        foreach (var i in items)
        {
            k++;
            var product = TyperingRegels.Leeg(i.Product);
            var item = new VoorstelItem(i.Hoofd, TyperingRegels.Leeg(i.Naam), TyperingRegels.Leeg(i.Model), TyperingRegels.Leeg(i.Kleur),
                null, product == "vrij" ? TyperingRegels.Leeg(i.AlgemeneInfoVrij) : null, TyperingRegels.Leeg(i.Materiaal),
                i.BreedteMm, i.HoogteMm, i.DiepteMm, TyperingRegels.Leeg(i.Doorzichtigheid),
                i.Hoofd ? null : i.Sleutel ?? Guid.NewGuid(),
                product, TyperingRegels.TypeVoor(product, i.ProductType), TyperingRegels.Leeg(i.RalCode), TyperingRegels.Leeg(i.Lakklasse),
                TyperingRegels.Leeg(i.Aanvulling), TyperingRegels.Leeg(i.Glansgraad));
            if (TyperingRegels.GlansFout(item.Glansgraad) is { } gf) throw new DomeinFout(gf);
            if (item.Aanvulling is { Length: > 200 }) throw new DomeinFout("Aanvulling is hoogstens 200 tekens.");
            if (TyperingRegels.TyperingFout(item.Model, item.Kleur, null, null) is { } tf) throw new DomeinFout(tf);
            if (TyperingRegels.ProductKeuzeFout(item.Product, item.ProductType, item.AlgemeneInfoVrij, item.RalCode, item.Lakklasse) is { } kf) throw new DomeinFout(kf);
            if (TyperingRegels.ProductFout(item.Materiaal, item.BreedteMm, item.HoogteMm, item.DiepteMm, item.Doorzichtigheid, item.Product) is { } pf) throw new DomeinFout(pf);
            if (item.Naam is { Length: > 120 }) throw new DomeinFout("De naam van een subproject is hoogstens 120 tekens.", $"voorstel-{k}-naam");
            if (item.Hoofd) hoofd++;
            else if (item.Naam is null) throw new DomeinFout("Geef dit subproject een naam, bijvoorbeeld poort oprit.", $"voorstel-{k}-naam");
            schoon.Add(item);
        }
        if (hoofd > 1) throw new DomeinFout("Een offerte heeft één hoofdproject.");
        if (schoon.Count > 30) throw new DomeinFout("Hoogstens 30 subprojecten per offerte.");
        // Niets ingevuld: niets bewaren.
        var leeg = schoon.All(i => !i.Hoofd ? false : new object?[] { i.Naam, i.Product, i.ProductType, i.RalCode, i.Lakklasse, i.Model, i.Kleur, i.AlgemeneInfo, i.Materiaal, i.BreedteMm, i.HoogteMm, i.DiepteMm, i.Doorzichtigheid, i.Aanvulling, i.Glansgraad }.All(v => v is null));
        return leeg ? null : JsonSerializer.Serialize(schoon, Json);
    }

    public static List<VoorstelItem> Uit(string? json) =>
        string.IsNullOrWhiteSpace(json) ? [] : JsonSerializer.Deserialize<List<VoorstelItem>>(json, Json) ?? [];

    // Vult het project aan met het voorstel: enkel lege velden, en subprojecten die er nog niet zijn (op naam).
    // Namen per groep voor de offerte en de pdf: subprojecten uit het voorstel en uit het project.
    public static async Task<(string? hoofd, Dictionary<Guid, string> subs)> GroepNamen(PoortlandDbContext db, Offerte offerte)
    {
        var items = Uit(offerte.Projectvoorstel);
        var subs = items.Where(i => !i.Hoofd && i.Sleutel is not null && i.Naam is not null)
            .ToDictionary(i => i.Sleutel!.Value, i => i.Naam!);
        string? hoofd = items.FirstOrDefault(i => i.Hoofd)?.Naam;
        if (offerte.ProjectId is { } pid)
        {
            foreach (var s in await db.Subprojecten.AsNoTracking().Where(s => s.ProjectId == pid && s.VerwijderdOp == null)
                         .Select(s => new { s.Id, s.Naam }).ToListAsync())
                subs.TryAdd(s.Id, s.Naam);
            var p = await db.Projecten.AsNoTracking().Where(p => p.Id == pid).Select(p => new { p.Naam, p.Volgnummer }).FirstOrDefaultAsync();
            if (hoofd is null && p?.Naam is { } n && n != $"Project {p.Volgnummer}") hoofd = n;
        }
        return (hoofd, subs);
    }

    public static async Task PasToe(PoortlandDbContext db, Project project, string? json, Guid? door, IReadOnlyCollection<Guid>? offertes = null, bool alsAanvulling = false)
    {
        var items = Uit(json);
        if (items.Count == 0) return;
        // Aanvulling (0097): heeft het dossier al een ingevuld hoofdproject, dan wordt het hoofdproject
        // van de offerte een nieuw subproject en schuiven zijn lijnen mee (Tom 8 dec).
        var hoofdBezet = project.Product is not null || (!string.IsNullOrWhiteSpace(project.Naam) && project.Naam != $"Project {project.Volgnummer}");
        if (alsAanvulling && hoofdBezet && items.FirstOrDefault(i => i.Hoofd) is { } ah
            && !string.Equals(ah.Naam, project.Naam, StringComparison.OrdinalIgnoreCase)
            && new object?[] { ah.Naam, ah.Product, ah.Model, ah.Materiaal, ah.RalCode, ah.BreedteMm, ah.HoogteMm }.Any(v => v is not null))
        {
            var nieuw = Guid.NewGuid();
            if (offertes is { Count: > 0 })
                foreach (var r in await db.Offerteregels.Where(r => offertes.Contains(r.OfferteId) && r.Groep == null).ToListAsync())
                    r.Groep = nieuw;
            items = items.Select(i => i.Hoofd ? i with { Hoofd = false, Sleutel = nieuw, Naam = i.Naam ?? i.Product ?? "Project uit offerte" } : i).ToList();
        }
        if (items.FirstOrDefault(i => i.Hoofd) is { } h)
        {
            // Een eigen naam van het hoofdproject vervangt de standaardnaam (Project 1, Project 2 ...).
            if (h.Naam is { } naam && (string.IsNullOrWhiteSpace(project.Naam) || project.Naam == $"Project {project.Volgnummer}"))
                project.Naam = naam;
            project.Model ??= h.Model; project.Kleur ??= h.Kleur;
            if (project.Product is null) { project.Product = h.Product; project.ProductType = h.ProductType; project.AlgemeneInfoVrij ??= h.AlgemeneInfoVrij; }
            project.RalCode ??= h.RalCode; project.Lakklasse ??= h.Lakklasse;
            project.Materiaal ??= h.Materiaal; project.BreedteMm ??= h.BreedteMm; project.HoogteMm ??= h.HoogteMm;
            project.DiepteMm ??= h.DiepteMm; project.Doorzichtigheid ??= h.Doorzichtigheid; project.Aanvulling ??= h.Aanvulling; project.Glansgraad ??= h.Glansgraad;
        }
        var bestaande = await db.Subprojecten.Where(s => s.ProjectId == project.Id && s.VerwijderdOp == null)
            .Select(s => s.Naam).ToListAsync();
        var volgnummer = bestaande.Count;
        var bestaandeIds = await db.Subprojecten.Where(s => s.ProjectId == project.Id && s.VerwijderdOp == null)
            .Select(s => new { s.Id, s.Naam }).ToListAsync();
        foreach (var s in items.Where(i => !i.Hoofd && i.Naam is not null))
        {
            var zelfdeNaam = bestaandeIds.FirstOrDefault(b => string.Equals(b.Naam, s.Naam, StringComparison.OrdinalIgnoreCase));
            if (zelfdeNaam is not null || bestaande.Any(n => string.Equals(n, s.Naam, StringComparison.OrdinalIgnoreCase)))
            {
                // Bestaat er al een subproject met die naam: de offertelijnen wijzen voortaan daarnaar.
                if (zelfdeNaam is not null && s.Sleutel is { } oud && offertes is { Count: > 0 })
                    foreach (var r in await db.Offerteregels.Where(r => offertes.Contains(r.OfferteId) && r.Groep == oud).ToListAsync())
                        r.Groep = zelfdeNaam.Id;
                continue;
            }
            db.Subprojecten.Add(new Subproject
            {
                Id = s.Sleutel ?? Guid.NewGuid(),
                ProjectId = project.Id, Naam = s.Naam!, Soort = s.Product == "overkapping" ? "overkapping" : "poort", Volgnummer = volgnummer++, AangemaaktDoor = door,
                Model = s.Model, Kleur = s.Kleur, AlgemeneInfo = null, AlgemeneInfoVrij = s.AlgemeneInfoVrij,
                Product = s.Product, ProductType = s.ProductType, RalCode = s.RalCode, Lakklasse = s.Lakklasse,
                Materiaal = s.Materiaal, BreedteMm = s.BreedteMm, HoogteMm = s.HoogteMm, DiepteMm = s.DiepteMm,
                Doorzichtigheid = s.Doorzichtigheid, Aanvulling = s.Aanvulling, Glansgraad = s.Glansgraad
            });
            bestaande.Add(s.Naam!);
        }
    }
}
