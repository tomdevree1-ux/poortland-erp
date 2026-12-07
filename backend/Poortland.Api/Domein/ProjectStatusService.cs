using Microsoft.EntityFrameworkCore;
using Poortland.Api.Data;

namespace Poortland.Api.Domein;

// Projectstatus volgt de plaatsing (Tom 7 dec, TS-06 L59, migratie 0089):
//   Plaatsing plannen  zet de planner zelf (kanban); vanaf dan staan de plaatsings en
//                      automatisatiebonnen onder Te plannen.
//   Plaatsing gepland  vanzelf zodra al die bonnen een tijdstip in de agenda hebben.
//   Geplaatst          vanzelf zodra al die bonnen door de klant getekend zijn.
// Haalt de planner een bon terug uit de agenda, dan gaat het project terug naar Plaatsing plannen.
// Draait onder de rol systeem (0091 geeft systeem U en S op project); de aanroeper wisselt.
public static class ProjectStatusService
{
    public static async Task Volg(PoortlandDbContext db, Guid projectId)
    {
        var project = await db.Projecten.FirstOrDefaultAsync(p => p.Id == projectId && p.VerwijderdOp == null);
        if (project is null || project.Status is not (OrderStatus.PlaatsingPlannen or OrderStatus.PlaatsingGepland)) return;
        var bonnen = await db.Werkbonnen.AsNoTracking()
            .Where(w => w.ProjectId == projectId && w.VerwijderdOp == null
                && (w.Type == WerkbonType.Plaatsing || w.Type == WerkbonType.Automatisatie))
            .Select(w => new { w.Status, w.GeplandStart }).ToListAsync();
        if (bonnen.Count == 0) return;
        if (bonnen.All(b => b.Status is WerkbonStatus.KlantGetekend or WerkbonStatus.VerwerktInFacturatie))
            project.Status = OrderStatus.Geplaatst;
        else if (project.Status == OrderStatus.PlaatsingPlannen && bonnen.All(b => b.GeplandStart != null))
            project.Status = OrderStatus.PlaatsingGepland;
        else if (project.Status == OrderStatus.PlaatsingGepland && bonnen.Any(b => b.GeplandStart == null))
            project.Status = OrderStatus.PlaatsingPlannen;
    }
}
