using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;
using Poortland.Api.Auth;
using Poortland.Api.Data;

namespace Poortland.Api.Controllers;

// De catalogus van Poortland: 910 artikelen uit het bestand van 25 september
// 2026, in de indeling van Poortland zelf. De lijst is te groot om in een keer
// te tonen, dus zoeken en filteren gebeurt in de databank en niet in het scherm.
[ApiController]
[Route("api/v1/artikelen")]
[Authorize]
public class ArtikelenController(PoortlandDbContext db, ClaimsContext claims) : ControllerBase
{
    const int PaginaGrootte = 50;

    public record ArtikelInvoer(string Code, string Naam, string Omschrijving, ArtikelEenheid Eenheid,
        decimal Basisprijs, BtwTarief BtwDefault, bool IsActief,
        string? Categorie1, string? Categorie2, string? Leverancier, string? LeverancierNummer,
        string? Merk, string? Model, string? Type, string? StdMaten, bool CodeLater = false);
    public record SamenvoegInvoer(Guid DoelId);

    static string? Leeg(string? v) => string.IsNullOrWhiteSpace(v) ? null : v.Trim();

    IQueryable<Artikel> Basis(string? zoek, string? categorie1, string? categorie2,
        string? leverancier, string? merk, bool alleenActief, bool teControleren = false)
    {
        var q = db.Artikelen.AsNoTracking().Where(a => a.VerwijderdOp == null);
        if (teControleren) q = q.Where(a => a.TeControleren);
        if (alleenActief) q = q.Where(a => a.IsActief);
        if (Leeg(categorie1) is { } c1) q = q.Where(a => a.Categorie1 == c1);
        if (Leeg(categorie2) is { } c2) q = q.Where(a => a.Categorie2 == c2);
        if (Leeg(leverancier) is { } lv) q = q.Where(a => a.Leverancier == lv);
        if (Leeg(merk) is { } mk) q = q.Where(a => a.Merk == mk);
        if (Leeg(zoek) is { } z)
        {
            var t = $"%{z}%";
            q = q.Where(a => EF.Functions.ILike(a.Naam, t)
                || EF.Functions.ILike(a.Code, t)
                || (a.Merk != null && EF.Functions.ILike(a.Merk, t))
                || (a.LeverancierNummer != null && EF.Functions.ILike(a.LeverancierNummer, t)));
        }
        return q;
    }

    [HttpGet]
    public async Task<IActionResult> Lijst(string? zoek, string? categorie1, string? categorie2,
        string? leverancier, string? merk, bool alleenActief = true, int pagina = 0, bool teControleren = false)
    {
        var q = Basis(zoek, categorie1, categorie2, leverancier, merk, alleenActief, teControleren);
        var aantal = await q.CountAsync();
        var naTeKijken = await db.Artikelen.CountAsync(a => a.VerwijderdOp == null && a.TeControleren);
        var rijen = await q.OrderBy(a => a.Code)
            .Skip(Math.Max(pagina, 0) * PaginaGrootte).Take(PaginaGrootte)
            .Select(a => new
            {
                a.Id, a.Code, a.Naam, a.Eenheid, a.Basisprijs, a.BtwDefault, a.IsActief,
                a.Categorie1, a.Categorie2, a.Leverancier, a.Merk, a.PrijsOntbreekt, a.TeControleren
            }).ToListAsync();
        return Ok(new { aantal, pagina, paginaGrootte = PaginaGrootte, rijen, naTeKijken });
    }

    // De volledige actieve catalogus in een lichte vorm voor het zoekveld (Tom 6 dec:
    // zoeken moet sneller). Met ± 900 artikelen is dat een kleine download die de
    // browser bewaart en lokaal filtert, zodat elke toetsaanslag meteen treffers geeft.
    [HttpGet("keuzelijst")]
    public async Task<IActionResult> Keuzelijst()
    {
        var rijen = await db.Artikelen.AsNoTracking()
            .Where(a => a.VerwijderdOp == null && a.IsActief)
            .OrderBy(a => a.Code)
            .Select(a => new { a.Id, a.Code, a.Naam, a.Eenheid, a.Merk, a.Categorie2, a.Basisprijs, a.BtwDefault, a.PrijsOntbreekt })
            .ToListAsync();
        return Ok(rijen);
    }

    // De keuzelijsten van de filters, rechtstreeks uit de gegevens zodat ze
    // meegroeien wanneer Poortland een categorie of leverancier toevoegt.
    [HttpGet("filters")]
    public async Task<IActionResult> Filters()
    {
        var basis = db.Artikelen.AsNoTracking().Where(a => a.VerwijderdOp == null);
        return Ok(new
        {
            categorieen = await basis.Where(a => a.Categorie1 != null)
                .GroupBy(a => new { C1 = a.Categorie1!, C2 = a.Categorie2 })
                .Select(g => new { g.Key.C1, g.Key.C2, aantal = g.Count() })
                .OrderBy(x => x.C1).ThenBy(x => x.C2).ToListAsync(),
            leveranciers = await basis.Where(a => a.Leverancier != null)
                .GroupBy(a => a.Leverancier!).Select(g => new { naam = g.Key, aantal = g.Count() })
                .OrderBy(x => x.naam).ToListAsync(),
            merken = await basis.Where(a => a.Merk != null)
                .GroupBy(a => a.Merk!).Select(g => new { naam = g.Key, aantal = g.Count() })
                .OrderBy(x => x.naam).ToListAsync()
        });
    }

    [HttpGet("{id:guid}")]
    public async Task<IActionResult> Detail(Guid id)
    {
        var a = await db.Artikelen.AsNoTracking()
            .FirstOrDefaultAsync(x => x.Id == id && x.VerwijderdOp == null);
        return a is null ? NotFound() : Ok(a);
    }

    // Nieuw artikel (Tom 9 dec, 0104): de beheerder, en vanuit de artikelzoeker ook verkoop en
    // planning. Wie geen beheerder is, maakt een artikel dat nagekeken moet worden (te_controleren).
    // Code later: tijdelijke code NIEUW-<volgnummer>, ook na te kijken. Codes van Poortland 1 op 1.
    [HttpPost]
    [VereistRol("beheerder", "verkoop", "planning")]
    public async Task<IActionResult> Maak(ArtikelInvoer invoer)
    {
        var beheerder = claims.Rollen.Contains("beheerder");
        var code = Leeg(invoer.Code);
        if (invoer.CodeLater)
        {
            var bestaande = await db.Artikelen.Where(a => a.Code.StartsWith("NIEUW-")).Select(a => a.Code).ToListAsync();
            var hoogste = bestaande.Select(c => int.TryParse(c[6..], out var n) ? n : 0).DefaultIfEmpty(0).Max();
            code = $"NIEUW-{hoogste + 1}";
        }
        if (code is null) return BadRequest(new { fout = "Vul een code in of kies Code later.", veld = "artikel-code" });
        if (Leeg(invoer.Naam) is null) return BadRequest(new { fout = "Geef het artikel een naam.", veld = "artikel-naam" });
        if (code.Length > 40) return BadRequest(new { fout = "De code is hoogstens 40 tekens.", veld = "artikel-code" });
        if (invoer.Naam.Trim().Length > 200) return BadRequest(new { fout = "De naam is hoogstens 200 tekens.", veld = "artikel-naam" });
        if (invoer.Basisprijs < 0) return BadRequest(new { fout = "De prijs kan niet negatief zijn.", veld = "artikel-prijs" });
        if (await db.Artikelen.Where(a => a.Code == code && a.VerwijderdOp == null).Select(a => a.Naam).FirstOrDefaultAsync() is { } bestaat)
            return BadRequest(new { fout = $"De code {code} bestaat al: {bestaat}.", veld = "artikel-code" });
        var artikel = new Artikel { AangemaaktDoor = claims.MedewerkerId };
        Vul(artikel, invoer with { Code = code, IsActief = true });
        artikel.TeControleren = !beheerder || invoer.CodeLater;
        db.Artikelen.Add(artikel);
        await db.SaveChangesAsync();
        return Ok(new { artikel.Id, artikel.Code, artikel.Naam, eenheid = artikel.Eenheid, artikel.Merk, artikel.Categorie2, artikel.TeControleren, artikel.Basisprijs, artikel.BtwDefault, artikel.PrijsOntbreekt });
    }

    // Nagekeken: de markering verdwijnt (beheerder).
    [HttpPost("{id:guid}/goedkeuren")]
    [VereistRol("beheerder")]
    public async Task<IActionResult> Goedkeuren(Guid id)
    {
        var artikel = await db.Artikelen.FirstOrDefaultAsync(a => a.Id == id && a.VerwijderdOp == null);
        if (artikel is null) return NotFound();
        if (artikel.Code.StartsWith("NIEUW-"))
            return BadRequest(new { fout = "Geef dit artikel eerst zijn echte code van Poortland." });
        artikel.TeControleren = false;
        await db.SaveChangesAsync();
        return Ok(new { artikel.Id });
    }

    // Dubbel artikel samenvoegen met een bestaand artikel (beheerder): alle lijnen van dossiers,
    // offertes en bonnen wijzen voortaan naar het doel, het dubbele artikel verdwijnt (soft delete).
    [HttpPost("{id:guid}/samenvoegen")]
    [VereistRol("beheerder")]
    public async Task<IActionResult> Samenvoegen(Guid id, SamenvoegInvoer invoer)
    {
        if (id == invoer.DoelId) return BadRequest(new { fout = "Kies een ander artikel." });
        var bron = await db.Artikelen.FirstOrDefaultAsync(a => a.Id == id && a.VerwijderdOp == null);
        var doel = await db.Artikelen.FirstOrDefaultAsync(a => a.Id == invoer.DoelId && a.VerwijderdOp == null);
        if (bron is null || doel is null) return NotFound();
        foreach (var r in await db.Projectregels.Where(r => r.ArtikelId == id).ToListAsync()) { r.ArtikelId = doel.Id; r.ArtikelCode = doel.Code; }
        foreach (var r in await db.Offerteregels.Where(r => r.ArtikelId == id).ToListAsync()) r.ArtikelId = doel.Id;
        foreach (var r in await db.Werkbonregels.Where(r => r.ArtikelId == id).ToListAsync()) { r.ArtikelId = doel.Id; r.ArtikelCode = doel.Code; }
        bron.VerwijderdOp = DateTimeOffset.UtcNow;
        await db.SaveChangesAsync();
        return Ok(new { doel.Id });
    }

    [HttpPatch("{id:guid}")]
    [VereistRol("beheerder")]
    public async Task<IActionResult> Wijzig(Guid id, ArtikelInvoer invoer)
    {
        var artikel = await db.Artikelen.FirstOrDefaultAsync(a => a.Id == id && a.VerwijderdOp == null);
        if (artikel is null) return NotFound();
        if (string.IsNullOrWhiteSpace(invoer.Naam))
            return BadRequest(new { fout = "De naam is verplicht." });
        // De code wijzigt enkel bij een nieuw artikel dat nog nagekeken wordt (bv. NIEUW-3 naar de echte code).
        var code = Leeg(invoer.Code) ?? artikel.Code;
        if (code != artikel.Code)
        {
            if (!artikel.TeControleren) return BadRequest(new { fout = "De code van een nagekeken artikel wijzigt niet." });
            if (await db.Artikelen.AnyAsync(a => a.Code == code && a.Id != id && a.VerwijderdOp == null))
                return BadRequest(new { fout = $"De code {code} bestaat al." });
        }
        Vul(artikel, invoer with { Code = code });
        await db.SaveChangesAsync();
        return Ok(artikel);
    }

    [HttpDelete("{id:guid}")]
    [VereistRol("beheerder")]
    public async Task<IActionResult> Verwijder(Guid id)
    {
        var artikel = await db.Artikelen.FirstOrDefaultAsync(a => a.Id == id && a.VerwijderdOp == null);
        if (artikel is null) return NotFound();
        artikel.VerwijderdOp = DateTimeOffset.UtcNow;
        await db.SaveChangesAsync();
        return Ok(new { id, verwijderd = true });
    }

    static void Vul(Artikel a, ArtikelInvoer i)
    {
        a.Code = i.Code.Trim();
        a.Naam = i.Naam.Trim();
        a.Omschrijving = Leeg(i.Omschrijving) ?? i.Naam.Trim();
        a.Eenheid = i.Eenheid;
        a.Basisprijs = i.Basisprijs;
        // Zodra er een prijs ingevuld is, verdwijnt de markering dat ze ontbreekt.
        a.PrijsOntbreekt = i.Basisprijs <= 0;
        a.BtwDefault = i.BtwDefault;
        a.IsActief = i.IsActief;
        a.Categorie1 = Leeg(i.Categorie1);
        a.Categorie2 = Leeg(i.Categorie2);
        a.Leverancier = Leeg(i.Leverancier);
        a.LeverancierNummer = Leeg(i.LeverancierNummer);
        a.Merk = Leeg(i.Merk);
        a.Model = Leeg(i.Model);
        a.Type = Leeg(i.Type);
        a.StdMaten = Leeg(i.StdMaten);
    }
}
