using Microsoft.EntityFrameworkCore;
using Poortland.Api.Adapters;
using Poortland.Api.Data;

namespace Poortland.Api.Domein;

// "Vraag foto's aan" sent from the portal (Tom 10 dec, TS-04 L33): same small mail wizard as a quote,
// the mail leaves through the platform mailer (info@poortland.be) and is logged as communication,
// so it shows on the lead and, after conversion, in the Communicatie tab of the dossier.
public static class FotoAanvraag
{
    // Placeholder in the editable text; replaced by the personal upload link when sending.
    public const string LinkPlaats = "[uploadlink]";

    public static string Link(IConfiguration config, string token) =>
        $"{(config["Site:Origin"] ?? config["Frontend:Origin"] ?? "").TrimEnd('/')}/upload/{token}";

    public static async Task<VerzendVoorstel> Voorstel(PoortlandDbContext db, Lead lead)
    {
        var persoon = await OfferteOntvanger.Gekozen(db, lead.KlantId, lead.KlantId is null ? lead.Id : null);
        var aan = persoon?.Email ?? lead.Email;
        var voornaam = persoon is not null
            ? (string.IsNullOrWhiteSpace(persoon.Voornaam) ? persoon.Naam : persoon.Voornaam)
            : (lead.Voornaam ?? lead.Naam ?? lead.Bedrijfsnaam);
        var aanspreking = string.IsNullOrWhiteSpace(voornaam) ? "Beste," : $"Beste {voornaam!.Trim()},";
        var tekst = $"{aanspreking}\n\nBedankt voor uw aanvraag.\n\n"
            + "Om uw dossier zo goed mogelijk te kunnen voorbereiden, ontvangen wij graag enkele foto's van de huidige situatie en van de plaats waar u de poort wenst te laten plaatsen.\n\n"
            + "Gelieve indien mogelijk meerdere duidelijke foto's te maken vanuit verschillende hoeken. Zorg ervoor dat zowel de volledige doorgang als de directe omgeving goed zichtbaar zijn. Hoe meer informatie we vooraf hebben, hoe beter we uw aanvraag kunnen voorbereiden.\n\n"
            + $"Via onderstaande persoonlijke link kunt u eenvoudig uw foto's uploaden:\n\n{LinkPlaats}\n\n"
            + "Wanneer u deze link opent op een smartphone, kunt u ervoor kiezen om bestaande foto's te uploaden of onmiddellijk nieuwe foto's te nemen met uw camera. Wanneer u de link opent op een laptop of computer, kunt u eenvoudig bestaande foto's selecteren en uploaden.\n\n"
            + "Alvast hartelijk bedankt voor uw medewerking.\n\nMet vriendelijke groeten,";
        return new VerzendVoorstel(aan, await Kandidaten(db, lead), "Foto's voor uw poortaanvraag", tekst, EmailHandtekening.Html, "");
    }

    static async Task<List<VerzendKandidaat>> Kandidaten(PoortlandDbContext db, Lead lead)
    {
        var lijst = new List<VerzendKandidaat>();
        var naam = string.Join(" ", new[] { lead.Voornaam, lead.Naam }.Where(x => !string.IsNullOrWhiteSpace(x)));
        if (!string.IsNullOrWhiteSpace(lead.Email)) lijst.Add(new(naam, lead.Email!, "Klant"));
        var personen = await db.Contactpersonen.AsNoTracking()
            .Where(c => c.VerwijderdOp == null && c.Email != null && c.Email != ""
                && (c.LeadId == lead.Id || (lead.KlantId != null && c.KlantId == lead.KlantId)))
            .ToListAsync();
        foreach (var c in personen)
            lijst.Add(new(string.Join(" ", new[] { c.Voornaam, c.Naam }.Where(x => !string.IsNullOrWhiteSpace(x))), c.Email!,
                string.IsNullOrWhiteSpace(c.Functie) ? "Contactpersoon" : c.Functie!));
        return lijst.GroupBy(k => k.Email.ToLowerInvariant()).Select(g => g.First()).ToList();
    }

    static readonly System.Text.RegularExpressions.Regex EmailVorm = new(@"^[^@\s]+@[^@\s]+\.[^@\s]+$");

    public static async Task Verzend(PoortlandDbContext db, IEmailVerzender email, IConfiguration config,
        Lead lead, VerzendInvoer invoer, Guid? door)
    {
        var aan = (invoer.Aan ?? []).Select(e => e.Trim()).Where(e => e != "")
            .Distinct(StringComparer.OrdinalIgnoreCase).ToList();
        if (aan.Count == 0) throw new DomeinFout("Vul minstens één ontvanger in.");
        if (aan.FirstOrDefault(e => !EmailVorm.IsMatch(e)) is { } fout) throw new DomeinFout($"{fout} is geen geldig e-mailadres.");
        var voorstel = await Voorstel(db, lead);
        var onderwerp = string.IsNullOrWhiteSpace(invoer.Onderwerp) ? voorstel.Onderwerp : invoer.Onderwerp!.Trim();
        var bericht = string.IsNullOrWhiteSpace(invoer.Tekst) ? voorstel.Tekst : invoer.Tekst!.Trim();

        // Keep an active link so an earlier mail keeps working; otherwise make a new one (30 days).
        if (lead.UploadToken is null || lead.UploadTokenGeldigTot is null || lead.UploadTokenGeldigTot < DateTimeOffset.UtcNow)
            lead.UploadToken = Convert.ToBase64String(System.Security.Cryptography.RandomNumberGenerator.GetBytes(32))
                .Replace('+', '-').Replace('/', '_').TrimEnd('=');
        lead.UploadTokenGeldigTot = DateTimeOffset.UtcNow.AddDays(30);
        lead.UploadLinkVerstuurdOp = DateTimeOffset.UtcNow;
        var link = Link(config, lead.UploadToken);
        // The link must always be in the mail, also when someone removed the placeholder.
        bericht = bericht.Contains(LinkPlaats) ? bericht.Replace(LinkPlaats, link) : $"{bericht}\n\n{link}";

        await email.Verzend(aan[0], onderwerp, $"{bericht}\n\n{EmailHandtekening.Tekst}", null,
            aan.Skip(1).ToList(), null, EmailHandtekening.Bericht(bericht));
        db.Communicaties.Add(new Communicatie
        {
            KlantId = lead.KlantId, LeadId = lead.Id, ProjectId = lead.OmgezetProjectId,
            Onderwerp = onderwerp, Inhoud = $"Aan: {string.Join(", ", aan)}\n\n{bericht}",
            VerzondenOp = DateTimeOffset.UtcNow, Status = CommunicatieStatus.Verzonden, AangemaaktDoor = door
        });
        await db.SaveChangesAsync();
    }
}
