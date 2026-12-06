using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;
using Poortland.Api.Data;

namespace Poortland.Api.Controllers;

// Dossierniveau boven de projecten (migratie 0054). Een dossier per klant
// groepeert de projecten. De rechten volgen het domein project (RLS).
[ApiController]
[Route("api/v1/dossiers")]
[Authorize]
public class DossiersController(PoortlandDbContext db) : ControllerBase
{
    [HttpGet]
    public async Task<IActionResult> Lijst()
    {
        var dossiers = await db.Dossiers.AsNoTracking()
            .Include(d => d.Klant)
            .Where(d => d.VerwijderdOp == null)
            .OrderByDescending(d => d.GewijzigdOp).Take(200)
            .Select(d => new
            {
                d.Id, d.Nummer, d.AangemaaktOp, d.GewijzigdOp,
                Klant = new { d.Klant!.Id, d.Klant.Naam, d.Klant.Voornaam, d.Klant.Bedrijfsnaam, d.Klant.Gemeente, d.Klant.Telefoon },
                AantalProjecten = db.Projecten.Count(p => p.DossierId == d.Id && p.VerwijderdOp == null)
            })
            .ToListAsync();
        return Ok(dossiers);
    }

    [HttpGet("{id:guid}")]
    public async Task<IActionResult> Detail(Guid id)
    {
        var dossier = await db.Dossiers.AsNoTracking()
            .Include(d => d.Klant)
            .FirstOrDefaultAsync(d => d.Id == id && d.VerwijderdOp == null);
        if (dossier is null) return NotFound();
        var projecten = await db.Projecten.AsNoTracking()
            .Where(p => p.DossierId == id && p.VerwijderdOp == null)
            .OrderBy(p => p.Volgnummer)
            .Select(p => new
            {
                p.Id, p.Nummer, p.Naam, p.Volgnummer, p.Werfadres, p.Status, p.AangemaaktOp,
                // Subprojecten voor de projectenlijst links op het dossier (Tom 6 dec).
                Subprojecten = db.Subprojecten.Where(s => s.ProjectId == p.Id && s.VerwijderdOp == null)
                    .OrderBy(s => s.Volgnummer).ThenBy(s => s.AangemaaktOp)
                    .Select(s => new { s.Id, s.Naam }).ToList(),
                OfferteWaarde = p.Offertes.Where(o => o.VerwijderdOp == null)
                    .OrderByDescending(o => o.VersieOfferte)
                    .Select(o => (decimal?)o.TotaalExclBtw).FirstOrDefault()
            })
            .ToListAsync();
        // De opdrachtgever die bestelt voor deze eindklant (migratie 0064), met contactpersonen.
        var opdrachtgever = dossier.OpdrachtgeverKlantId is { } og
            ? await db.Klanten.AsNoTracking()
                .Include(k => k.Contactpersonen.Where(c => c.VerwijderdOp == null))
                .FirstOrDefaultAsync(k => k.Id == og && k.VerwijderdOp == null)
            : null;
        return Ok(new { dossier, projecten, opdrachtgever });
    }

    public record OpdrachtgeverInvoer(Guid? KlantId);

    // Opdrachtgever van het dossier kiezen of loskoppelen (migratie 0064). De opdrachtgever
    // is zelf een klant (firma of natuurlijk persoon), nooit de eindklant zelf.
    [HttpPut("{id:guid}/opdrachtgever")]
    public async Task<IActionResult> ZetOpdrachtgever(Guid id, OpdrachtgeverInvoer invoer)
    {
        var dossier = await db.Dossiers.FirstOrDefaultAsync(d => d.Id == id && d.VerwijderdOp == null);
        if (dossier is null) return NotFound();
        if (invoer.KlantId is { } kid)
        {
            if (kid == dossier.KlantId) return BadRequest(new { fout = "De eindklant kan niet zijn eigen opdrachtgever zijn." });
            if (!await db.Klanten.AnyAsync(k => k.Id == kid && k.VerwijderdOp == null)) return NotFound();
        }
        dossier.OpdrachtgeverKlantId = invoer.KlantId;
        // Zonder opdrachtgever gaan offertes en facturen terug naar de eindklant.
        if (invoer.KlantId is null)
            foreach (var p in await db.Projecten.Where(p => p.DossierId == id && p.FactuurAan == "opdrachtgever").ToListAsync())
                p.FactuurAan = "eindklant";
        await db.SaveChangesAsync();
        return Ok(new { dossier.Id, dossier.OpdrachtgeverKlantId });
    }

    // Offertes, orders en factuurvoorstellen op dossierniveau (Tom 6 dec): alles van
    // alle projecten samen, met per regel het project. De data blijft op het project
    // hangen (planning en werkbonnen hebben dat nodig); dit is enkel de weergave.
    // Ramingen en offertes die nog op een lead van deze klant hangen, komen er ook bij.
    // RLS filtert wat de gebruiker niet mag zien (bv. facturatie voor montage).
    [HttpGet("{id:guid}/financieel")]
    public async Task<IActionResult> Financieel(Guid id)
    {
        var dossier = await db.Dossiers.AsNoTracking()
            .FirstOrDefaultAsync(d => d.Id == id && d.VerwijderdOp == null);
        if (dossier is null) return NotFound();
        var projecten = await db.Projecten.AsNoTracking()
            .Where(p => p.DossierId == id && p.VerwijderdOp == null)
            .Select(p => new { p.Id, p.Nummer, p.Naam, p.Volgnummer }).ToListAsync();
        var projectIds = projecten.Select(p => p.Id).ToList();

        var offertes = await db.Offertes.AsNoTracking()
            .Where(o => o.VerwijderdOp == null && (
                (o.ProjectId != null && projectIds.Contains(o.ProjectId.Value)) ||
                (o.ProjectId == null && o.Lead != null && o.Lead.KlantId == dossier.KlantId)))
            .OrderByDescending(o => o.OfferteDatum).ThenByDescending(o => o.VersieOfferte)
            .Select(o => new
            {
                o.Id, o.Nummer, o.VersieOfferte, o.Soort, o.Status, o.OfferteDatum, o.GeldigTot,
                o.TotaalExclBtw, o.ProjectId, o.LeadId
            }).ToListAsync();
        var offerteIds = offertes.Select(o => o.Id).ToList();
        var orders = await db.Orders.AsNoTracking()
            .Where(o => offerteIds.Contains(o.OfferteId) && o.VerwijderdOp == null)
            .Select(o => new { o.Id, o.OfferteId, o.DatumGoedkeuring, o.Status }).ToListAsync();
        var facturen = await db.Factuurvoorstellen.AsNoTracking()
            .Where(f => projectIds.Contains(f.ProjectId) && f.VerwijderdOp == null)
            .OrderByDescending(f => f.AangemaaktOp)
            .Select(f => new
            {
                f.Id, f.Soort, f.Status, f.TotaalExclBtw, f.TotaalInclBtw, f.ExactNummer,
                f.AangemaaktOp, f.GefactureerdOp, f.ProjectId
            }).ToListAsync();
        return Ok(new { projecten, offertes, orders, facturen });
    }
}
