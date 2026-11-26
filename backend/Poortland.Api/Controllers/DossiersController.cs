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
                OfferteWaarde = p.Offertes.Where(o => o.VerwijderdOp == null)
                    .OrderByDescending(o => o.VersieOfferte)
                    .Select(o => (decimal?)o.TotaalExclBtw).FirstOrDefault()
            })
            .ToListAsync();
        return Ok(new { dossier, projecten });
    }
}
