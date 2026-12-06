using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;
using Poortland.Api.Auth;
using Poortland.Api.Data;

namespace Poortland.Api.Controllers;

[ApiController]
[Route("api/v1/projecten")]
[Authorize]
public class ProjectenController(PoortlandDbContext db, ClaimsContext claims) : ControllerBase
{
    // FR-006: dossieroverzicht met zoeken en filteren (TS-06 sectie 3).
    [HttpGet]
    public async Task<IActionResult> Lijst([FromQuery] OrderStatus? status, [FromQuery] string? zoek)
    {
        var query = db.Projecten.AsNoTracking()
            .Include(p => p.Klant)
            .Where(p => p.VerwijderdOp == null);
        if (status is { } s) query = query.Where(p => p.Status == s);
        List<Guid>? zoekIds = null;
        if (!string.IsNullOrWhiteSpace(zoek))
        {
            // Serverzijdig zoeken met relevantie en fouttolerantie (0027, zoekregels README).
            zoekIds = await db.Database
                .SqlQuery<Guid>($@"select id as ""Value"" from zoek_projecten({zoek})")
                .ToListAsync();
            query = query.Where(p => zoekIds.Contains(p.Id));
        }
        var projecten = await query.OrderByDescending(p => p.AangemaaktOp).Take(200)
            .Select(p => new
            {
                p.Id, p.Nummer, p.Werfadres, p.Omschrijving, p.Status, p.GarantieMaanden, p.VerwachteOpleverdatum,
                p.AangemaaktOp, p.Naam, p.Volgnummer,
                // Het dossier boven het project: de lijst toont één rij per dossier (Tom 6 dec).
                p.DossierId, DossierNummer = p.Dossier!.Nummer,
                Klant = new { p.Klant!.Id, p.Klant.Naam, p.Klant.Voornaam, p.Klant.Bedrijfsnaam, p.Klant.Gemeente, p.Klant.Telefoon },
                OfferteWaarde = p.Offertes.Where(o => o.VerwijderdOp == null)
                    .OrderByDescending(o => o.VersieOfferte)
                    .Select(o => (decimal?)o.TotaalExclBtw).FirstOrDefault()
            })
            .ToListAsync();
        if (zoekIds is not null)
            projecten = zoekIds.Select(i => projecten.FirstOrDefault(p => p.Id == i))
                .Where(p => p is not null).ToList()!;
        return Ok(projecten);
    }

    // FR-006: het volledige dossier op 1 scherm (TS-06 sectie 2).
    [HttpGet("{id:guid}")]
    public async Task<IActionResult> Detail(Guid id)
    {
        var project = await db.Projecten.AsNoTracking()
            .Include(p => p.Klant)
            .FirstOrDefaultAsync(p => p.Id == id && p.VerwijderdOp == null);
        if (project is null) return NotFound();
        var offertes = await db.Offertes.AsNoTracking()
            .Where(o => o.ProjectId == id && o.VerwijderdOp == null)
            .OrderByDescending(o => o.VersieOfferte).ToListAsync();
        var order = await db.Orders.AsNoTracking()
            .Where(o => offertes.Select(x => x.Id).Contains(o.OfferteId) && o.VerwijderdOp == null)
            .FirstOrDefaultAsync();
        var communicatie = await db.Communicaties.AsNoTracking()
            .Where(c => c.ProjectId == id && c.VerwijderdOp == null)
            .OrderByDescending(c => c.VerzondenOp).Take(50).ToListAsync();
        var contactmomenten = await db.Contactmomenten.AsNoTracking()
            .Where(c => c.ProjectId == id && c.VerwijderdOp == null)
            .OrderByDescending(c => c.Datum).Take(50).ToListAsync();
        // De lead waaruit dit project ontstond: ramingen en offertes worden daar opgemaakt (TS-06 sectie 9.7).
        var leadId = await db.Leads.AsNoTracking()
            .Where(l => l.OmgezetProjectId == id && l.VerwijderdOp == null)
            .Select(l => (Guid?)l.Id).FirstOrDefaultAsync();
        return Ok(new { project, offertes, order, communicatie, contactmomenten, leadId });
    }

    // Verwijderen is aan de beheerder (rollenmatrix: project D) en blijft soft delete.
    // Handig om testdossiers op te kuisen; de audit trail bewaart de historiek en
    // onderliggende records blijven onbereikbaar via het verborgen dossier.
    [HttpDelete("{id:guid}")]
    [VereistRol("beheerder")]
    public async Task<IActionResult> Verwijder(Guid id)
    {
        var project = await db.Projecten.FirstOrDefaultAsync(p => p.Id == id && p.VerwijderdOp == null);
        if (project is null) return NotFound();
        project.VerwijderdOp = DateTimeOffset.UtcNow;
        await db.SaveChangesAsync();
        return Ok(new { project.Id, verwijderd = true });
    }

    // Een nieuw project onder een dossier (migratie 0054). Standaard Project N.
    [HttpPost]
    [VereistRol("verkoop")]
    public async Task<IActionResult> Maak(ProjectAanmaken invoer)
    {
        var dossier = await db.Dossiers.FirstOrDefaultAsync(d => d.Id == invoer.DossierId && d.VerwijderdOp == null);
        if (dossier is null) return NotFound();
        var volgnummer = await db.Projecten.CountAsync(p => p.DossierId == dossier.Id && p.VerwijderdOp == null) + 1;
        var project = new Project
        {
            DossierId = dossier.Id,
            KlantId = dossier.KlantId,
            Naam = string.IsNullOrWhiteSpace(invoer.Naam) ? $"Project {volgnummer}" : invoer.Naam!.Trim(),
            Volgnummer = volgnummer,
            Werfadres = invoer.Werfadres ?? "",
            AangemaaktDoor = claims.MedewerkerId
        };
        db.Projecten.Add(project);
        await db.SaveChangesAsync();
        return Ok(new { project.Id, project.Nummer, project.Naam, project.Volgnummer, project.Werfadres });
    }

    // Een project hernoemen of het werfadres aanpassen.
    public record FactuurAanInvoer(string FactuurAan);

    // Wie de offerte en factuur van dit project krijgt: eindklant of opdrachtgever (0064).
    [HttpPut("{id:guid}/factuur-aan")]
    public async Task<IActionResult> ZetFactuurAan(Guid id, FactuurAanInvoer invoer)
    {
        if (invoer.FactuurAan is not ("eindklant" or "opdrachtgever")) return BadRequest(new { fout = "Kies eindklant of opdrachtgever." });
        var project = await db.Projecten.FirstOrDefaultAsync(p => p.Id == id && p.VerwijderdOp == null);
        if (project is null) return NotFound();
        if (invoer.FactuurAan == "opdrachtgever" &&
            !await db.Dossiers.AnyAsync(d => d.Id == project.DossierId && d.OpdrachtgeverKlantId != null))
            return BadRequest(new { fout = "Dit dossier heeft nog geen opdrachtgever." });
        project.FactuurAan = invoer.FactuurAan;
        await db.SaveChangesAsync();
        return Ok(new { project.Id, project.FactuurAan });
    }

    // Projectkanban in de planning (Tom 6 dec): slepen naar een kolom wijzigt de
    // status. Welke overgang welke rol mag, bewaakt de trigger uit 0005.
    [HttpPost("{id:guid}/status")]
    [VereistRol("verkoop", "planning", "productie", "montage", "boekhouding")]
    public async Task<IActionResult> ZetStatus(Guid id, ProjectStatusInvoer invoer)
    {
        var project = await db.Projecten.FirstOrDefaultAsync(p => p.Id == id && p.VerwijderdOp == null);
        if (project is null) return NotFound();
        if (project.Status == invoer.Status) return Ok(new { project.Id, project.Status });
        project.Status = invoer.Status;
        await db.SaveChangesAsync();
        return Ok(new { project.Id, project.Status });
    }

    [HttpPatch("{id:guid}")]
    [VereistRol("verkoop")]
    public async Task<IActionResult> Wijzig(Guid id, ProjectWijziging invoer)
    {
        var project = await db.Projecten.FirstOrDefaultAsync(p => p.Id == id && p.VerwijderdOp == null);
        if (project is null) return NotFound();
        if (!string.IsNullOrWhiteSpace(invoer.Naam)) project.Naam = invoer.Naam!.Trim();
        if (invoer.Werfadres is not null) project.Werfadres = invoer.Werfadres;
        await db.SaveChangesAsync();
        return Ok(new { project.Id, project.Naam, project.Werfadres });
    }
}

public record ProjectAanmaken(Guid DossierId, string? Naam, string? Werfadres);
public record ProjectWijziging(string? Naam, string? Werfadres);
public record ProjectStatusInvoer(OrderStatus Status);
