using Microsoft.EntityFrameworkCore;
using Poortland.Api.Auth;
using Poortland.Api.Data;

namespace Poortland.Api.Achtergrond;

// Warm-up right after start (Tom 14 dec, TS-15 L01): the first click after a deploy took a few seconds because the
// EF model, the query compilation and the database pool were still cold. Read only, nothing is changed.
public class Opwarmen(IServiceScopeFactory scopes, ILogger<Opwarmen> log) : BackgroundService
{
    protected override async Task ExecuteAsync(CancellationToken stop)
    {
        await Task.Delay(TimeSpan.FromSeconds(2), stop);
        var start = DateTimeOffset.UtcNow;
        try
        {
            using var scope = scopes.CreateScope();
            var db = scope.ServiceProvider.GetRequiredService<PoortlandDbContext>();
            var claims = scope.ServiceProvider.GetRequiredService<ClaimsContext>();
            claims.VulAlsSysteem();
            await DbClaims.ZetClaims(db, claims, stop);
            // The tables behind the busiest screens: leads, dossiers, offers, articles, planning, jobs, time.
            await db.Leads.AsNoTracking().Where(x => x.VerwijderdOp == null).Take(1).ToListAsync(stop);
            await db.Projecten.AsNoTracking().Include(p => p.Klant).Take(1).ToListAsync(stop);
            await db.Offertes.AsNoTracking().Include(o => o.Regels).Take(1).ToListAsync(stop);
            await db.Artikelen.AsNoTracking().Take(1).ToListAsync(stop);
            await db.Projectregels.AsNoTracking().Take(1).ToListAsync(stop);
            await db.Werkbonnen.AsNoTracking().Include(w => w.Regels).Take(1).ToListAsync(stop);
            await db.Medewerkers.AsNoTracking().Take(1).ToListAsync(stop);
            log.LogInformation("Opgewarmd in {Ms} ms", (DateTimeOffset.UtcNow - start).TotalMilliseconds);
        }
        catch (Exception fout) when (fout is not OperationCanceledException)
        {
            log.LogWarning(fout, "Opwarmen mislukt; de eerste aanvraag is dan wat trager");
        }
    }
}
