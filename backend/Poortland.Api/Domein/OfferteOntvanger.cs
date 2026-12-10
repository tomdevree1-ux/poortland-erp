using Microsoft.EntityFrameworkCore;
using Poortland.Api.Data;

namespace Poortland.Api.Domein;

/* Wie ontvangt de offerte (Tom 10 dec, TS-04 L20, migratie 0111).
   Per klant en per lead precies één persoon: de hoofdcontact (geen enkele contactpersoon
   aangeduid) of één contactpersoon. Een unieke index bewaakt dat in de databank; daarom
   eerst de andere uitzetten en bewaren, en pas daarna de nieuwe aanzetten. */
public static class OfferteOntvanger
{
    /// <summary>Zet de ontvanger. persoonId null betekent: de hoofdcontact ontvangt de offerte.</summary>
    public static async Task Zet(PoortlandDbContext db, Guid? klantId, Guid? leadId, Guid? persoonId)
    {
        Contactpersoon? gekozen = null;
        if (persoonId is { } pid)
        {
            gekozen = await db.Contactpersonen.FirstOrDefaultAsync(c => c.Id == pid && c.VerwijderdOp == null)
                ?? throw new DomeinFout("Contactpersoon niet gevonden.");
            if (!((klantId != null && gekozen.KlantId == klantId) || (leadId != null && gekozen.LeadId == leadId)))
                throw new DomeinFout("Deze contactpersoon hoort niet bij deze fiche.");
        }
        // De groep: alles wat dezelfde klant of lead deelt, ook via de gekozen persoon.
        var klanten = new[] { klantId, gekozen?.KlantId }.Where(i => i != null).Select(i => i!.Value).Distinct().ToList();
        var leads = new[] { leadId, gekozen?.LeadId }.Where(i => i != null).Select(i => i!.Value).Distinct().ToList();
        await using var transactie = db.Database.CurrentTransaction is null ? await db.Database.BeginTransactionAsync() : null;
        var aan = await db.Contactpersonen
            .Where(c => c.VerwijderdOp == null && c.OntvangtOfferte && c.Id != persoonId
                && ((c.KlantId != null && klanten.Contains(c.KlantId.Value)) || (c.LeadId != null && leads.Contains(c.LeadId.Value))))
            .ToListAsync();
        foreach (var c in aan) c.OntvangtOfferte = false;
        await db.SaveChangesAsync();
        if (gekozen is { OntvangtOfferte: false })
        {
            gekozen.OntvangtOfferte = true;
            await db.SaveChangesAsync();
        }
        if (transactie is not null) await transactie.CommitAsync();
    }

    /// <summary>De aangeduide contactpersoon met een e-mailadres, of null als de hoofdcontact ontvangt.</summary>
    public static async Task<Contactpersoon?> Gekozen(PoortlandDbContext db, Guid? klantId, Guid? leadId)
    {
        if (klantId is null && leadId is null) return null;
        return await db.Contactpersonen.AsNoTracking()
            .Where(c => c.VerwijderdOp == null && c.OntvangtOfferte && c.Email != null && c.Email != ""
                && (klantId != null ? c.KlantId == klantId : c.LeadId == leadId))
            .FirstOrDefaultAsync();
    }
}
