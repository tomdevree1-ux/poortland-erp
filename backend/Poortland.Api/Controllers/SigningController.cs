using System.Security.Cryptography;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;
using Poortland.Api.Adapters;
using Poortland.Api.Auth;
using Poortland.Api.Data;
using Poortland.Api.Domein;

namespace Poortland.Api.Controllers;

// Signing of quotes for staff (TS-05 section 6, migration 0077). This part covers the
// manual signature: a printed quote signed on paper and returned by post, e-mail, at the
// office, during a site visit or via WhatsApp. Uploading it counts as the client's
// approval (Tom, 7 Dec 2026): the quote is approved and the order is created.
[ApiController]
[Route("api/v1")]
[Authorize]
public class SigningController(PoortlandDbContext db, ClaimsContext claims, SupabaseOpslag storage, OfferteService quotes) : ControllerBase
{
    public const string Bucket = "signed_documents";
    static readonly string[] Channels = ["post", "email", "phone", "office", "site_visit", "whatsapp", "other"];
    static readonly Dictionary<string, string> AllowedTypes = new()
    {
        ["application/pdf"] = "pdf", ["image/jpeg"] = "jpg", ["image/png"] = "png", ["image/heic"] = "heic", ["message/rfc822"] = "eml"
    };
    const long MaxBytes = 20 * 1024 * 1024;

    [HttpPost("offertes/{id:guid}/manual-signature")]
    [VereistRol("verkoop")]
    [RequestSizeLimit(MaxBytes + 1024 * 1024)]
    public async Task<IActionResult> UploadManual(Guid id, [FromForm] IFormFile? file, [FromForm] string channel,
        [FromForm] DateOnly? signedOn, [FromForm] string? signerName, [FromForm] string? note)
    {
        // Het bewijs is optioneel (Tom 8 dec): een akkoord per e-mail of telefoon kan ook zonder bestand.
        if (file is { Length: 0 }) file = null;
        if (file is not null && file.Length > MaxBytes) return BadRequest(new { fout = "Het bestand is groter dan 20 MB." });
        var ext = "";
        if (file is not null && !AllowedTypes.TryGetValue(file.ContentType, out ext!))
            return BadRequest(new { fout = "Enkel een pdf, een foto (jpg, png, heic) of een e-mail (eml)." });
        if (!Channels.Contains(channel)) return BadRequest(new { fout = "Kies hoe de getekende offerte binnenkwam." });
        var date = signedOn ?? DateOnly.FromDateTime(DateTime.Today);
        if (date > DateOnly.FromDateTime(DateTime.Today)) return BadRequest(new { fout = "De datum van ondertekening ligt in de toekomst." });

        var quote = await db.Offertes.FirstOrDefaultAsync(o => o.Id == id && o.VerwijderdOp == null);
        if (quote is null) return NotFound();
        // Een prijsraming is vrijblijvend: geen akkoord, geen dossier of order (Tom 9 dec, TS-05 L28).
        if (quote.Soort == OfferteSoort.Prijsraming) return BadRequest(new { fout = "Een prijsraming kan niet goedgekeurd worden. Zet ze eerst om naar een offerte." });
        if (quote.Status is not (OfferteStatus.Nieuw or OfferteStatus.Verzonden or OfferteStatus.Verlopen))
            return Conflict(new { fout = "Deze versie kan niet meer getekend worden." });

        byte[]? bytes = null;
        string? hash = null;
        if (file is not null)
        {
            using var buffer = new MemoryStream();
            await file.CopyToAsync(buffer);
            bytes = buffer.ToArray();
            hash = Convert.ToHexString(SHA256.HashData(bytes)).ToLowerInvariant();
        }
        var now = DateTimeOffset.UtcNow;

        // Everything in one transaction: when the approval fails (for example because the
        // project already has an approved quote) nothing is signed and no file is stored.
        await using var tx = await db.Database.BeginTransactionAsync();
        // A quote handed over on paper was never sent from the platform: it becomes sent first,
        // an expired one back to sent, so the approval follows the usual status path.
        if (quote.Status is OfferteStatus.Nieuw or OfferteStatus.Verlopen)
        {
            quote.Status = OfferteStatus.Verzonden;
            quote.VerzondenOp ??= now;
            await db.SaveChangesAsync();
        }
        await quotes.Akkoord(quote.Id);
        quote = await db.Offertes.FirstAsync(o => o.Id == id);

        string? path = file is null ? null : $"quotes/{quote.Nummer}-v{quote.VersieOfferte}/manual-{Guid.NewGuid():N}.{ext}";
        // One group per quote number, so every version of the same quote shares its history.
        var groupId = await db.SigningDocuments
            .Where(d => d.Title == $"Offerte {quote.Nummer}").Select(d => (Guid?)d.GroupId).FirstOrDefaultAsync() ?? Guid.NewGuid();
        // Open online signing links for this quote no longer apply.
        var open = await db.SigningDocuments
            .Where(d => d.QuoteId == quote.Id && Enumerable.Contains(SigningStatus.Open, d.Status)).ToListAsync();
        foreach (var d in open)
        {
            db.SigningEvents.Add(Event(d, "superseded", d.Status, SigningStatus.Superseded, "Manueel getekende versie opgeladen."));
            d.Status = SigningStatus.Superseded;
        }
        var doc = new SigningDocument
        {
            Id = Guid.NewGuid(), QuoteId = quote.Id, GroupId = groupId, Title = $"Offerte {quote.Nummer}",
            Lang = quote.Taal.ToString().ToLowerInvariant(), Version = quote.VersieOfferte,
            Status = SigningStatus.Signed, Provider = "manual",
            SignedAt = new DateTimeOffset(date.ToDateTime(new TimeOnly(12, 0)), TimeSpan.Zero),
            SignerName = string.IsNullOrWhiteSpace(signerName) ? null : signerName.Trim(),
            SignedPdfPath = path, PdfHash = hash, ManualChannel = channel,
            ManualNote = string.IsNullOrWhiteSpace(note) ? null : note.Trim(),
            UploadedBy = claims.MedewerkerId, CreatedAt = now, UpdatedAt = now
        };
        db.SigningDocuments.Add(doc);
        db.SigningEvents.Add(Event(doc, "created", null, SigningStatus.Signed, file is null
            ? $"Akkoord van de klant geregistreerd ({channel}), zonder bewijsstuk."
            : $"Akkoord van de klant met bewijsstuk opgeladen ({channel}), {file.Length / 1024} kB."));
        db.SigningEvents.Add(Event(doc, "signed", null, SigningStatus.Signed, file is null
            ? $"Akkoord op {date:dd/MM/yyyy}, via {channel}."
            : $"Akkoord op {date:dd/MM/yyyy}, via {channel}. SHA-256 {hash}."));
        quote.OndertekendDocumentPad = path is null ? null : $"{Bucket}/{path}";
        quote.OndertekendOp = doc.SignedAt;
        quote.EsignatureReferentie = $"manual:{doc.Id}";
        await db.SaveChangesAsync();
        // The file last, right before the commit: a failed upload rolls everything back.
        if (file is not null && path is not null && bytes is not null) await storage.Upload(Bucket, path, bytes, file.ContentType);
        await tx.CommitAsync();
        return Ok(new { doc.Id, doc.Status, doc.Provider, doc.ManualChannel, doc.SignedAt });
    }

    // Signature of a quote: who, how and when, with a temporary link to the file (30 minutes).
    [HttpGet("offertes/{id:guid}/signature")]
    public async Task<IActionResult> Signature(Guid id)
    {
        var doc = await db.SigningDocuments.AsNoTracking()
            .Where(d => d.QuoteId == id && d.Status == SigningStatus.Signed)
            .OrderByDescending(d => d.SignedAt).FirstOrDefaultAsync();
        if (doc is null) return Ok(null);
        string? url = null;
        if (doc.SignedPdfPath is { } p) { try { url = await storage.SignedUrl(Bucket, p, 1800); } catch { } }
        var events = await db.SigningEvents.AsNoTracking().Where(e => e.DocumentId == doc.Id)
            .OrderBy(e => e.CreatedAt).Select(e => new { e.Action, e.Description, e.CreatedAt, e.ActorType }).ToListAsync();
        return Ok(new
        {
            doc.Id, doc.Provider, doc.ManualChannel, doc.ManualNote, doc.SignedAt, doc.SignerName, doc.PdfHash,
            doc.Version, url, events
        });
    }

    SigningEvent Event(SigningDocument d, string action, string? from, string? to, string? description) => new()
    {
        Id = Guid.NewGuid(), DocumentId = d.Id, Action = action, OldStatus = from, NewStatus = to,
        ActorType = "staff", ActorId = claims.MedewerkerId, DocumentVersion = d.Version,
        Ip = HttpContext.Connection.RemoteIpAddress?.ToString(), UserAgent = Request.Headers.UserAgent.ToString(),
        Description = description, CreatedAt = DateTimeOffset.UtcNow
    };
}
