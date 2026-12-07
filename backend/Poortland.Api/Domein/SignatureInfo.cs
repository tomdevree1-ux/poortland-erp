using Microsoft.EntityFrameworkCore;
using Poortland.Api.Data;

namespace Poortland.Api.Domein;

// Short signature summary per quote for the lists on the lead and the dossier (0077):
// online or manual, how it came in and when.
public record SignatureSummary(string Provider, string? Channel, DateTimeOffset? SignedAt);

public static class SignatureInfo
{
    public static async Task<Dictionary<Guid, SignatureSummary>> For(PoortlandDbContext db, IEnumerable<Guid> quoteIds)
    {
        var ids = quoteIds.ToList();
        if (ids.Count == 0) return [];
        var docs = await db.SigningDocuments.AsNoTracking()
            .Where(d => ids.Contains(d.QuoteId) && d.Status == SigningStatus.Signed)
            .Select(d => new { d.QuoteId, d.Provider, d.ManualChannel, d.SignedAt }).ToListAsync();
        return docs.GroupBy(d => d.QuoteId)
            .ToDictionary(g => g.Key, g => g.OrderByDescending(d => d.SignedAt).Select(d => new SignatureSummary(d.Provider, d.ManualChannel, d.SignedAt)).First());
    }
}
