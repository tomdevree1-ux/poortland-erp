using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;
using Poortland.Api.Adapters;
using Poortland.Api.Auth;
using Poortland.Api.Data;
using Poortland.Api.Domein;

namespace Poortland.Api.Controllers;

public record LeadInvoer(LeadKanaal Kanaal, string? Naam, string? Voornaam, string? Email, string? Telefoon,
    string? EersteVraag, Guid? EigenaarId, DateOnly? Opvolgdatum,
    string? TypeAanvraag, string? Gemeente, string? GewensteTiming,
    string? KlantType, string? Bedrijfsnaam, string? BtwNummer, string? Straat, string? Postcode,
    List<ContactpersoonInvoer>? Contactpersonen = null, Guid? OpdrachtgeverKlantId = null, Taal? Communicatietaal = null);
public record LeadOpdrachtgeverInvoer(Guid? KlantId);
public record LeadOfferteAanInvoer(string OfferteAan);
public record LeadWijziging(string? Naam, string? Voornaam, string? Email, string? Telefoon, string? EersteVraag,
    string? TypeAanvraag, string? KlantType, string? Bedrijfsnaam, string? BtwNummer,
    string? Straat, string? Postcode, string? Gemeente, string? GewensteTiming, DateOnly? Opvolgdatum,
    string? WizardGegevens, Taal? Communicatietaal = null);
public record VerliesInvoer(string Reden);
public record KolomInvoer(LeadStatus Status);

[ApiController]
[Route("api/v1/leads")]
[Authorize]
public class LeadsController(PoortlandDbContext db, ClaimsContext claims, LeadService service,
    SupabaseOpslag opslag) : ControllerBase
{
    const string BucketUploads = "lead_uploads";
    static readonly string[] FotoTypes = ["image/jpeg", "image/png", "image/webp", "image/heic"];

    [HttpGet]
    public async Task<IActionResult> Lijst([FromQuery] LeadStatus? status, [FromQuery] LeadKanaal? kanaal,
        [FromQuery] Guid? eigenaar, [FromQuery] string? zoek, [FromQuery] bool archief = false)
    {
        var query = db.Leads.AsNoTracking().Where(l => l.VerwijderdOp == null);
        query = archief ? query.Where(l => l.GearchiveerdOp != null) : query.Where(l => l.GearchiveerdOp == null);
        if (status is { } s) query = query.Where(l => l.Status == s);
        if (kanaal is { } k) query = query.Where(l => l.Kanaal == k);
        if (eigenaar is { } e) query = query.Where(l => l.EigenaarId == e);
        if (!string.IsNullOrWhiteSpace(zoek))
        {
            // Serverzijdig zoeken met relevantie en fouttolerantie (0027, zoekregels README).
            var ids = await db.Database
                .SqlQuery<Guid>($@"select id as ""Value"" from zoek_leads({zoek}, {archief})")
                .ToListAsync();
            var treffers = await query.Where(l => ids.Contains(l.Id)).ToListAsync();
            var ogT = await OpdrachtgeverNamen(treffers);
            return Ok(ids.Select(i => treffers.FirstOrDefault(l => l.Id == i)).Where(l => l is not null)
                .Select(l => Lijstrij(l!, ogT)).ToList());
        }
        var leads = await query.OrderByDescending(l => l.AangemaaktOp).Take(200).ToListAsync();
        var og = await OpdrachtgeverNamen(leads);
        return Ok(leads.Select(l => Lijstrij(l, og)));
    }

    // Teller voor het menu (Tom 8 dec): hoeveel actieve leads er nog in Nieuw staan.
    [HttpGet("teller-nieuw")]
    public async Task<IActionResult> TellerNieuw() =>
        Ok(new { aantal = await db.Leads.AsNoTracking()
            .CountAsync(l => l.VerwijderdOp == null && l.GearchiveerdOp == null && l.Status == LeadStatus.Nieuw) });

    // Naam van de opdrachtgever per klant-id, voor het label op het leadbord (0067).
    async Task<Dictionary<Guid, string>> OpdrachtgeverNamen(List<Lead> leads)
    {
        var ids = leads.Where(l => l.OpdrachtgeverKlantId != null).Select(l => l.OpdrachtgeverKlantId!.Value).Distinct().ToList();
        if (ids.Count == 0) return [];
        var klanten = await db.Klanten.AsNoTracking().Where(k => ids.Contains(k.Id))
            .Select(k => new { k.Id, k.Bedrijfsnaam, k.Voornaam, k.Naam }).ToListAsync();
        return klanten.ToDictionary(k => k.Id,
            k => !string.IsNullOrWhiteSpace(k.Bedrijfsnaam) ? k.Bedrijfsnaam! : $"{k.Voornaam} {k.Naam}".Trim());
    }

    // Smalle lijstprojectie zonder de wizardblob en detailvelden (audit performantie 3).
    static object Lijstrij(Lead l, Dictionary<Guid, string> og) => new
    {
        l.OpdrachtgeverKlantId,
        OpdrachtgeverNaam = l.OpdrachtgeverKlantId is { } o && og.TryGetValue(o, out var n) ? n : null,
        l.Id, l.Kanaal, l.Status, l.StatusManueel, l.EigenaarId, l.Naam, l.Voornaam, l.Email, l.Telefoon,
        l.EersteVraag, l.Opvolgdatum, l.TypeAanvraag, l.KlantType,
        l.Bedrijfsnaam, l.BtwNummer, l.Straat, l.Postcode, l.Gemeente, l.GearchiveerdOp, l.OmgezetProjectId, l.AangemaaktOp
    };

    [HttpGet("{id:guid}")]
    public async Task<IActionResult> Detail(Guid id, [FromServices] IConfiguration config)
    {
        var lead = await db.Leads.AsNoTracking()
            .Include(l => l.Bijlagen.Where(b => b.VerwijderdOp == null))
            .FirstOrDefaultAsync(l => l.Id == id && l.VerwijderdOp == null);
        if (lead is null) return NotFound();
        // Signed urls parallel ophalen (audit snelheid 1).
        var fotos = await Task.WhenAll(lead.Bijlagen.Select(async b =>
            (object)new { b.Id, b.Bestandsnaam, url = await opslag.SignedUrl(BucketUploads, b.BestandPad, 600) }));
        // Contactpersonen van deze lead; na omzetting zijn ze ook aan de klant
        // gekoppeld en dus op beide fiches dezelfde bron (migratie 0039).
        var contactpersonen = await db.Contactpersonen.AsNoTracking()
            .Where(c => c.LeadId == id && c.VerwijderdOp == null)
            .OrderBy(c => c.AangemaaktOp).ToListAsync();
        // Fotostatus (feedback 2026-08-06): foto's aanwezig = ontvangen, anders
        // actieve uploadlink = link verstuurd, anders nog geen foto's.
        // Ramingen en offertes van deze lead: los op de lead of op het project van haar dossier.
        var projectId = lead.OmgezetProjectId;
        var offertes = await db.Offertes.AsNoTracking()
            .Where(o => o.VerwijderdOp == null && (o.LeadId == id || (projectId != null && o.ProjectId == projectId)))
            .OrderByDescending(o => o.AangemaaktOp)
            .Select(o => new { o.Id, o.Nummer, o.Soort, o.Status, o.VersieOfferte, o.TotaalInclBtw, o.ProjectId, o.AangemaaktOp, o.UitRamingId })
            .ToListAsync();
        // How each quote was signed (online or manual), for the label in the list (0077).
        var signatures = await Domein.SignatureInfo.For(db, offertes.Select(o => o.Id));
        var opdrachtgever = lead.OpdrachtgeverKlantId is { } og
            ? await db.Klanten.AsNoTracking()
                .Include(k => k.Contactpersonen.Where(c => c.VerwijderdOp == null))
                .FirstOrDefaultAsync(k => k.Id == og && k.VerwijderdOp == null)
            : null;
        // Everything the portal sent about this lead, also after conversion (TS-04 L33).
        var communicatie = await db.Communicaties.AsNoTracking()
            .Where(c => c.VerwijderdOp == null && (c.LeadId == id || (projectId != null && c.ProjectId == projectId)))
            .OrderByDescending(c => c.VerzondenOp).Take(50)
            .Select(c => new { c.Id, c.Onderwerp, c.Inhoud, c.Kanaal, c.Status, c.VerzondenOp, c.OfferteId })
            .ToListAsync();
        var tokenActief = lead.UploadToken != null && lead.UploadTokenGeldigTot > DateTimeOffset.UtcNow;
        var fotoStatus = fotos.Length > 0 ? "fotosOntvangen" : tokenActief ? "linkVerstuurd" : "nogGeenFotos";
        return Ok(new
        {
            lead.Id, lead.KlantId, lead.Kanaal, lead.Status, lead.StatusManueel, lead.EigenaarId, lead.Opvolgdatum,
            lead.Naam, lead.Voornaam, lead.Email, lead.Telefoon, lead.EersteVraag,
            lead.VerliesReden, lead.OmgezetProjectId, lead.TypeAanvraag,
            lead.KlantType, lead.Bedrijfsnaam, lead.BtwNummer, lead.Straat, lead.Postcode, lead.Gemeente,
            lead.GewensteTiming, lead.Communicatietaal, lead.PrivacyAkkoord, lead.PrivacyAkkoordOp, lead.WizardGegevens,
            lead.GearchiveerdOp, lead.AangemaaktOp, fotos, contactpersonen, communicatie,
            offertes = offertes.Select(o => new { o.Id, o.Nummer, o.Soort, o.Status, o.VersieOfferte, o.TotaalInclBtw, o.ProjectId, o.AangemaaktOp, o.UitRamingId, signature = signatures.GetValueOrDefault(o.Id) }),
            opdrachtgever, lead.OfferteAan,
            lead.UploadToken, lead.UploadTokenGeldigTot, lead.UploadLinkVerstuurdOp, tokenActief, fotoStatus,
            uploadUrl = lead.UploadToken == null ? null :
                $"{(config["Site:Origin"] ?? config["Frontend:Origin"] ?? "").TrimEnd('/')}/upload/{lead.UploadToken}"
        });
    }

    // Foto-opvraag: genereer een cryptografisch veilige uploadlink voor deze lead.
    // Opnieuw genereren overschrijft de oude token (de oude link vervalt vanzelf).
    [HttpPost("{id:guid}/uploadlink")]
    [VereistRol("verkoop")]
    public async Task<IActionResult> MaakUploadlink(Guid id, [FromServices] IConfiguration config)
    {
        var lead = await db.Leads.FirstOrDefaultAsync(l => l.Id == id && l.VerwijderdOp == null);
        if (lead is null) return NotFound();
        var token = Convert.ToBase64String(System.Security.Cryptography.RandomNumberGenerator.GetBytes(32))
            .Replace('+', '-').Replace('/', '_').TrimEnd('=');
        lead.UploadToken = token;
        lead.UploadTokenGeldigTot = DateTimeOffset.UtcNow.AddDays(30);
        lead.UploadLinkVerstuurdOp = DateTimeOffset.UtcNow;
        await db.SaveChangesAsync();
        // De link leeft op de publieke website. Site:Origin komt uit de omgevings-
        // configuratie (rol_uit.sh) en past zich dus vanzelf aan per omgeving,
        // inclusief het echte productiedomein.
        var siteOrigin = (config["Site:Origin"] ?? config["Frontend:Origin"] ?? "").TrimEnd('/');
        return Ok(new { token, geldigTot = lead.UploadTokenGeldigTot, url = $"{siteOrigin}/upload/{token}" });
    }

    // "Vraag foto's aan" through the portal (Tom 10 dec, TS-04 L33): proposal for the mail wizard.
    [HttpGet("{id:guid}/fotos-aanvragen")]
    [VereistRol("verkoop")]
    public async Task<IActionResult> FotoAanvraagVoorstel(Guid id)
    {
        var lead = await db.Leads.AsNoTracking().FirstOrDefaultAsync(l => l.Id == id && l.VerwijderdOp == null);
        if (lead is null) return NotFound();
        return Ok(await Domein.FotoAanvraag.Voorstel(db, lead));
    }

    // Sends the request with the personal upload link and logs it as communication.
    [HttpPost("{id:guid}/fotos-aanvragen")]
    [VereistRol("verkoop")]
    public async Task<IActionResult> FotosAanvragen(Guid id, Domein.VerzendInvoer invoer,
        [FromServices] Adapters.IEmailVerzender email, [FromServices] IConfiguration config)
    {
        var lead = await db.Leads.FirstOrDefaultAsync(l => l.Id == id && l.VerwijderdOp == null);
        if (lead is null) return NotFound();
        await Domein.FotoAanvraag.Verzend(db, email, config, lead, invoer, claims.MedewerkerId);
        return Ok(new { verzonden = true });
    }

    // Uploadlink manueel intrekken.
    [HttpDelete("{id:guid}/uploadlink")]
    [VereistRol("verkoop")]
    public async Task<IActionResult> TrekUploadlinkIn(Guid id)
    {
        var lead = await db.Leads.FirstOrDefaultAsync(l => l.Id == id && l.VerwijderdOp == null);
        if (lead is null) return NotFound();
        lead.UploadToken = null;
        lead.UploadTokenGeldigTot = null;
        await db.SaveChangesAsync();
        return Ok(new { ingetrokken = true });
    }

    // Contactpersonen bij de lead: zelfde venster en velden als bij de klant.
    // Bij de omzetting koppelt de service ze automatisch aan de nieuwe klant.
    [HttpPost("{id:guid}/contactpersonen")]
    [VereistRol("verkoop")]
    public async Task<IActionResult> MaakContactpersoon(Guid id, ContactpersoonInvoer invoer)
    {
        if (ContactpersoonControle.Fout(invoer) is { } cf) return BadRequest(cf);
        var bestaat = await db.Leads.AnyAsync(l => l.Id == id && l.VerwijderdOp == null);
        if (!bestaat) return NotFound();
        var persoon = new Contactpersoon
        {
            LeadId = id, Naam = invoer.Naam, Voornaam = invoer.Voornaam, Functie = invoer.Functie,
            Email = invoer.Email, Telefoon = invoer.Telefoon,
            Type = invoer.Type,
            Bedrijfsnaam = invoer.Type == KlantType.Bedrijf ? invoer.Bedrijfsnaam : null,
            BtwNummer = invoer.Type == KlantType.Bedrijf ? invoer.BtwNummer : null,
            OntvangtOfferte = false, // via OfferteOntvanger: precies één ontvanger (TS-04 L20)
            Taal = invoer.Taal is "nl" or "fr" or "en" ? invoer.Taal : null, Opmerking = invoer.Opmerking,
            AangemaaktDoor = claims.MedewerkerId
        };
        db.Contactpersonen.Add(persoon);
        await db.SaveChangesAsync();
        if (invoer.OntvangtOfferte) await OfferteOntvanger.Zet(db, null, id, persoon.Id);
        return Ok(persoon);
    }

    [HttpPatch("{id:guid}/contactpersonen/{persoonId:guid}")]
    [VereistRol("verkoop")]
    public async Task<IActionResult> WijzigContactpersoon(Guid id, Guid persoonId, ContactpersoonInvoer invoer)
    {
        if (ContactpersoonControle.Fout(invoer) is { } cf) return BadRequest(cf);
        var persoon = await db.Contactpersonen
            .FirstOrDefaultAsync(c => c.Id == persoonId && c.LeadId == id && c.VerwijderdOp == null);
        if (persoon is null) return NotFound();
        persoon.Naam = invoer.Naam; persoon.Voornaam = invoer.Voornaam; persoon.Functie = invoer.Functie;
        persoon.Email = invoer.Email; persoon.Telefoon = invoer.Telefoon;
        persoon.Type = invoer.Type;
        persoon.Bedrijfsnaam = invoer.Type == KlantType.Bedrijf ? invoer.Bedrijfsnaam : null;
        persoon.BtwNummer = invoer.Type == KlantType.Bedrijf ? invoer.BtwNummer : null;
        var wasOntvanger = persoon.OntvangtOfferte;
        if (!invoer.OntvangtOfferte) persoon.OntvangtOfferte = false;
        persoon.Taal = invoer.Taal is "nl" or "fr" or "en" ? invoer.Taal : null; persoon.Opmerking = invoer.Opmerking;
        await db.SaveChangesAsync();
        if (invoer.OntvangtOfferte && !wasOntvanger) await OfferteOntvanger.Zet(db, null, id, persoon.Id);
        return Ok(persoon);
    }

    // Wie ontvangt de offerte (TS-04 L20): contactpersoonId null = de hoofdcontact. Na omzetting geldt het ook voor de klant.
    [HttpPut("{id:guid}/offerte-ontvanger")]
    [VereistRol("verkoop")]
    public async Task<IActionResult> ZetOfferteOntvanger(Guid id, OfferteOntvangerInvoer invoer)
    {
        var lead = await db.Leads.AsNoTracking().FirstOrDefaultAsync(l => l.Id == id && l.VerwijderdOp == null);
        if (lead is null) return NotFound();
        await OfferteOntvanger.Zet(db, lead.KlantId, id, invoer.ContactpersoonId);
        return NoContent();
    }

    // Maak klant (Tom 8 dec, 0101): eigen klantfiche voor deze contactpersoon; blijft contactpersoon.
    [HttpPost("{id:guid}/contactpersonen/{persoonId:guid}/maak-klant")]
    [VereistRol("verkoop")]
    public async Task<IActionResult> MaakKlantVanContactpersoon(Guid id, Guid persoonId)
    {
        var persoon = await db.Contactpersonen
            .FirstOrDefaultAsync(c => c.Id == persoonId && c.LeadId == id && c.VerwijderdOp == null);
        if (persoon is null) return NotFound();
        var klant = await Domein.Contactklant.Maak(db, persoon, claims.MedewerkerId);
        return Ok(new { klantId = klant.Id });
    }

    [HttpDelete("{id:guid}/contactpersonen/{persoonId:guid}")]
    [VereistRol("verkoop")]
    public async Task<IActionResult> VerwijderContactpersoon(Guid id, Guid persoonId)
    {
        var persoon = await db.Contactpersonen
            .FirstOrDefaultAsync(c => c.Id == persoonId && c.LeadId == id && c.VerwijderdOp == null);
        if (persoon is null) return NotFound();
        persoon.VerwijderdOp = DateTimeOffset.UtcNow; // soft delete (TS-01)
        await db.SaveChangesAsync();
        return Ok(new { persoon.Id, verwijderd = true });
    }

    [HttpPost]
    [VereistRol("verkoop")]
    public async Task<IActionResult> Maak(LeadInvoer invoer)
    {
        if (ContactpersoonControle.MailFout(invoer.Email) is { } mf) return BadRequest(mf);
        foreach (var cp in (invoer.Contactpersonen ?? []).Where(p => !string.IsNullOrWhiteSpace(p.Naam)))
            if (ContactpersoonControle.Fout(cp) is { } cf) return BadRequest(cf);
        var lead = new Lead
        {
            Kanaal = invoer.Kanaal, Naam = invoer.Naam, Voornaam = invoer.Voornaam, Email = invoer.Email, Telefoon = invoer.Telefoon,
            EersteVraag = invoer.EersteVraag, Opvolgdatum = invoer.Opvolgdatum,
            TypeAanvraag = invoer.TypeAanvraag, Gemeente = invoer.Gemeente,
            GewensteTiming = invoer.GewensteTiming,
            KlantType = invoer.KlantType,
            Bedrijfsnaam = invoer.KlantType == "bedrijf" ? invoer.Bedrijfsnaam : null,
            BtwNummer = invoer.KlantType == "bedrijf" ? invoer.BtwNummer : null,
            Straat = invoer.Straat, Postcode = invoer.Postcode,
            Communicatietaal = invoer.Communicatietaal ?? Taal.Nl,
            OpdrachtgeverKlantId = invoer.OpdrachtgeverKlantId,
            EigenaarId = invoer.EigenaarId ?? claims.MedewerkerId!.Value,
            AangemaaktDoor = claims.MedewerkerId
        };
        db.Leads.Add(lead);
        // Eerst de lead bewaren: EF kent de koppeling contactpersoon-lead niet als
        // relatie, dus in een gezamenlijke save kan de contactpersoon vóór de lead
        // vertrekken en dan schendt de insert de foreign key.
        await db.SaveChangesAsync();
        // Extra contactpersonen die meteen bij het aanmaken meegegeven worden
        // (feedback 2026-08-06): zelfde velden als het losse endpoint hieronder.
        var personen = (invoer.Contactpersonen ?? []).Where(p => !string.IsNullOrWhiteSpace(p.Naam)).ToList();
        if (personen.Count > 0)
        {
            foreach (var p in personen)
            {
                db.Contactpersonen.Add(new Contactpersoon
                {
                    LeadId = lead.Id, Naam = p.Naam, Voornaam = p.Voornaam, Functie = p.Functie,
                    Email = p.Email, Telefoon = p.Telefoon,
                    Type = p.Type,
                    Bedrijfsnaam = p.Type == KlantType.Bedrijf ? p.Bedrijfsnaam : null,
                    BtwNummer = p.Type == KlantType.Bedrijf ? p.BtwNummer : null,
                    // Precies één ontvanger (TS-04 L20): enkel de eerste aangevinkte telt.
                    OntvangtOfferte = p.OntvangtOfferte && ReferenceEquals(p, personen.First(x => x.OntvangtOfferte)),
                    AangemaaktDoor = claims.MedewerkerId
                });
            }
            await db.SaveChangesAsync();
        }
        return CreatedAtAction(nameof(Detail), new { id = lead.Id }, lead);
    }

    // Alle contactvelden en de wizard blijven bewerkbaar in het ERP.
    [HttpPatch("{id:guid}")]
    [VereistRol("verkoop")]
    public async Task<IActionResult> Wijzig(Guid id, LeadWijziging invoer)
    {
        if (invoer.Email is not null && ContactpersoonControle.MailFout(invoer.Email) is { } mf) return BadRequest(mf);
        var lead = await db.Leads.FirstOrDefaultAsync(l => l.Id == id && l.VerwijderdOp == null);
        if (lead is null) return NotFound();
        if (invoer.Naam is not null) lead.Naam = invoer.Naam;
        if (invoer.Voornaam is not null) lead.Voornaam = invoer.Voornaam;
        if (invoer.Email is not null) lead.Email = invoer.Email;
        if (invoer.Telefoon is not null) lead.Telefoon = invoer.Telefoon;
        if (invoer.EersteVraag is not null) lead.EersteVraag = invoer.EersteVraag;
        if (invoer.TypeAanvraag is not null) lead.TypeAanvraag = invoer.TypeAanvraag;
        if (invoer.KlantType is not null) lead.KlantType = invoer.KlantType;
        if (invoer.Bedrijfsnaam is not null) lead.Bedrijfsnaam = invoer.Bedrijfsnaam;
        if (invoer.BtwNummer is not null) lead.BtwNummer = invoer.BtwNummer;
        if (invoer.Straat is not null) lead.Straat = invoer.Straat;
        if (invoer.Postcode is not null) lead.Postcode = invoer.Postcode;
        if (invoer.Gemeente is not null) lead.Gemeente = invoer.Gemeente;
        if (invoer.GewensteTiming is not null) lead.GewensteTiming = invoer.GewensteTiming;
        if (invoer.Opvolgdatum is { } datum) lead.Opvolgdatum = datum;
        if (invoer.WizardGegevens is not null) lead.WizardGegevens = invoer.WizardGegevens;
        if (invoer.Communicatietaal is { } taal) lead.Communicatietaal = taal;
        await service.HerberekenKolom(lead);
        // SSOT: heeft de lead al een klant, dan gaan gewijzigde contactgegevens ook naar
        // de klant (en via de klant naar de andere leads van die klant).
        if (lead.KlantId is { } klantId && (invoer.Naam ?? invoer.Voornaam ?? invoer.Email ?? invoer.Telefoon
            ?? invoer.Straat ?? invoer.Postcode ?? invoer.Gemeente ?? invoer.Bedrijfsnaam ?? invoer.BtwNummer) is not null
            | invoer.Communicatietaal is not null)
        {
            var klant = await db.Klanten.FirstOrDefaultAsync(k => k.Id == klantId && k.VerwijderdOp == null);
            if (klant is not null)
            {
                if (invoer.Naam is not null) klant.Naam = invoer.Naam;
                if (invoer.Voornaam is not null) klant.Voornaam = invoer.Voornaam;
                if (invoer.Email is not null) klant.Email = invoer.Email;
                if (invoer.Telefoon is not null) klant.Telefoon = invoer.Telefoon;
                if (invoer.Straat is not null) klant.Straat = invoer.Straat;
                if (invoer.Postcode is not null) klant.Postcode = invoer.Postcode;
                if (invoer.Gemeente is not null) klant.Gemeente = invoer.Gemeente;
                if (invoer.Bedrijfsnaam is not null) klant.Bedrijfsnaam = invoer.Bedrijfsnaam;
                if (invoer.BtwNummer is not null) klant.BtwNummer = invoer.BtwNummer;
                if (invoer.Communicatietaal is { } kt) klant.Communicatietaal = kt;
                var andere = await db.Leads.Where(l => l.KlantId == klantId && l.Id != lead.Id && l.VerwijderdOp == null).ToListAsync();
                foreach (var l in andere)
                {
                    l.Voornaam = klant.Voornaam; l.Naam = klant.Naam;
                    l.Bedrijfsnaam = klant.Bedrijfsnaam; l.BtwNummer = klant.BtwNummer;
                    l.Straat = klant.Straat; l.Postcode = klant.Postcode; l.Gemeente = klant.Gemeente;
                    l.Email = klant.Email; l.Telefoon = klant.Telefoon;
                }
            }
        }
        await db.SaveChangesAsync();
        return Ok(lead);
    }

    // FR-001: publieke captatie vanaf de website met Turnstile (TS-04 sectie 2).
    // Het contactformulier en de offertewizard komen hier samen binnen.
    [HttpPost("webformulier")]
    [AllowAnonymous]
    [Microsoft.AspNetCore.RateLimiting.EnableRateLimiting("webformulier")]
    [RequestSizeLimit(60 * 1024 * 1024)]
    public async Task<IActionResult> Webformulier([FromForm] WebformulierInvoer invoer,
        [FromServices] TurnstileValidator turnstile)
    {
        if (!await turnstile.Valideer(invoer.TurnstileToken, HttpContext.Connection.RemoteIpAddress?.ToString()))
            return BadRequest(new { fout = "Verificatie mislukt. Probeer opnieuw." });
        if (!invoer.PrivacyAkkoord)
            return BadRequest(new { fout = "Ga akkoord met de verwerking van je gegevens." });
        // Telefoonnummer van elk land: + of ++ vooraan mag, enkel cijfers en scheidingstekens, 8 tot 17 cijfers (TS-04 L25).
        if (!string.IsNullOrWhiteSpace(invoer.Telefoon) && !TelefoonNummer.Geldig(invoer.Telefoon))
            return BadRequest(new { fout = "Geef een geldig telefoonnummer, bijvoorbeeld +32 15 43 21 11." });
        if (invoer.Fotos is { Count: > 5 })
            return BadRequest(new { fout = "Maximaal 5 foto's per aanvraag." });

        claims.VulAlsSysteem();
        await DbClaims.ZetClaims(db, claims, HttpContext.RequestAborted);
        db.IdentiteitJson = claims.NaarJwtClaimsJson();
        var eigenaar = await db.Database
            .SqlQuery<Guid>($@"select m.id as ""Value"" from medewerker m
                join medewerker_rol r on r.medewerker_id = m.id
                where m.is_actief and m.verwijderd_op is null and r.rol in ('verkoop','beheerder')
                order by r.rol desc limit 1")
            .FirstOrDefaultAsync();
        if (eigenaar == Guid.Empty)
            return StatusCode(503, new { fout = "Nog geen medewerkers ingericht." });

        // De websitewizard zet een regel "Adres: ..." voor de opmerking. Het adres hoort in
        // de contactgegevens, niet in de opmerking van de klant (Tom 6 dec).
        var vraagRegels = (invoer.Vraag ?? "").Split('\n');
        var adresRegel = vraagRegels.FirstOrDefault(r => r.TrimStart().StartsWith("Adres:", StringComparison.OrdinalIgnoreCase));
        var vraag = string.Join('\n', vraagRegels.Where(r => r != adresRegel)).Trim();
        var straat = invoer.Straat;
        if (string.IsNullOrWhiteSpace(straat) && adresRegel is not null && string.IsNullOrWhiteSpace(invoer.Postcode))
            straat = adresRegel.Trim()["Adres:".Length..].Trim() is { Length: > 0 } a ? a : null;

        var lead = new Lead
        {
            Kanaal = invoer.Soort == "offerteaanvraag" ? LeadKanaal.OfferteaanvraagWebsite : LeadKanaal.ContactWebsite,
            Naam = invoer.Naam, Voornaam = invoer.Voornaam, Email = invoer.Email, Telefoon = invoer.Telefoon,
            Straat = straat, Postcode = invoer.Postcode, Gemeente = invoer.Gemeente,
            KlantType = invoer.KlantType, Bedrijfsnaam = invoer.Bedrijfsnaam, BtwNummer = invoer.BtwNummer,
            EersteVraag = vraag.Length > 0 ? vraag : null,
            TypeAanvraag = invoer.TypeAanvraag, GewensteTiming = invoer.GewensteTiming,
            // Voorkeurstaal uit het webformulier (TS-04 L23); onbekend of leeg = Nederlands.
            Communicatietaal = (invoer.Taal ?? "").Trim().ToLowerInvariant() switch { "fr" => Taal.Fr, "en" => Taal.En, _ => Taal.Nl },
            PrivacyAkkoord = true, PrivacyAkkoordOp = DateTimeOffset.UtcNow,
            WizardGegevens = string.IsNullOrWhiteSpace(invoer.WizardGegevens) ? null : invoer.WizardGegevens,
            EigenaarId = eigenaar,
            Opvolgdatum = DateOnly.FromDateTime(DateTime.Today.AddDays(2))
        };
        db.Leads.Add(lead);
        await db.SaveChangesAsync();

        if (invoer.Fotos is not null)
        {
            foreach (var foto in invoer.Fotos)
            {
                if (foto.Length == 0 || foto.Length > 10 * 1024 * 1024) continue;
                if (!FotoTypes.Contains(foto.ContentType)) continue;
                await BewaarFoto(lead.Id, foto); // valideert de inhoud en slaat vervalste bestanden over
            }
            await db.SaveChangesAsync();
        }
        return Ok(new { boodschap = "Bedankt. We nemen binnen twee werkdagen contact op." });
    }

    public record WebformulierInvoer(string? Soort, string Naam, string? Voornaam, string Email, string? Telefoon,
        string? Straat, string? Postcode, string? Gemeente, string? TypeAanvraag, string? GewensteTiming,
        string? KlantType, string? Bedrijfsnaam, string? BtwNummer, string? Vraag,
        bool PrivacyAkkoord, string? WizardGegevens, string? TurnstileToken, IFormFileCollection? Fotos, string? Taal = null);

    async Task<bool> BewaarFoto(Guid leadId, IFormFile foto)
    {
        using var geheugen = new MemoryStream();
        await foto.CopyToAsync(geheugen);
        var bytes = geheugen.ToArray();
        // Inhoud valideren, niet de header (audit sectie 7): geen echte afbeelding, geen opslag.
        if (!Bestandsvalidatie.IsGeldigeAfbeelding(bytes)) return false;
        var extensie = Path.GetExtension(foto.FileName);
        if (string.IsNullOrWhiteSpace(extensie)) extensie = ".jpg";
        var pad = $"{leadId}/{Guid.NewGuid()}{extensie}";
        await opslag.Upload(BucketUploads, pad, bytes, foto.ContentType);
        db.LeadBijlagen.Add(new LeadBijlage
        {
            LeadId = leadId, Bestandsnaam = foto.FileName, ContentType = foto.ContentType, BestandPad = pad,
            AangemaaktDoor = claims.MedewerkerId
        });
        return true;
    }

    [HttpPost("{id:guid}/fotos")]
    [VereistRol("verkoop")]
    [RequestSizeLimit(20 * 1024 * 1024)]
    public async Task<IActionResult> UploadFoto(Guid id, [FromForm] IFormFile bestand)
    {
        if (!FotoTypes.Contains(bestand.ContentType))
            return BadRequest(new { fout = "Toegelaten formaten: jpeg, png, webp of heic." });
        var lead = await db.Leads.FirstOrDefaultAsync(l => l.Id == id && l.VerwijderdOp == null);
        if (lead is null) return NotFound();
        if (!await BewaarFoto(id, bestand))
            return BadRequest(new { fout = "Dit bestand is geen geldige afbeelding." });
        await db.SaveChangesAsync();
        return Ok(new { boodschap = "Foto toegevoegd." });
    }

    [HttpDelete("{id:guid}/fotos/{bijlageId:guid}")]
    [VereistRol("verkoop")]
    public async Task<IActionResult> VerwijderFoto(Guid id, Guid bijlageId)
    {
        var bijlage = await db.LeadBijlagen.FirstOrDefaultAsync(b => b.Id == bijlageId && b.LeadId == id && b.VerwijderdOp == null);
        if (bijlage is null) return NotFound();
        bijlage.VerwijderdOp = DateTimeOffset.UtcNow; // soft delete, opruiming volgt retentie
        await db.SaveChangesAsync();
        return Ok(new { bijlage.Id, verwijderd = true });
    }

    // Archiveren haalt de lead uit de inbox zonder het statusmodel te raken.
    [HttpPost("{id:guid}/archiveer")]
    [VereistRol("verkoop")]
    public async Task<IActionResult> Archiveer(Guid id)
    {
        var lead = await db.Leads.FirstOrDefaultAsync(l => l.Id == id && l.VerwijderdOp == null);
        if (lead is null) return NotFound();
        lead.GearchiveerdOp = DateTimeOffset.UtcNow;
        await db.SaveChangesAsync();
        return Ok(new { lead.Id, gearchiveerd = true });
    }

    [HttpPost("{id:guid}/herstel")]
    [VereistRol("verkoop")]
    public async Task<IActionResult> Herstel(Guid id)
    {
        var lead = await db.Leads.FirstOrDefaultAsync(l => l.Id == id && l.VerwijderdOp == null);
        if (lead is null) return NotFound();
        lead.GearchiveerdOp = null;
        await db.SaveChangesAsync();
        return Ok(new { lead.Id, gearchiveerd = false });
    }

    // Verwijderen is aan de beheerder (rollenmatrix: lead D) en blijft soft delete.
    [HttpDelete("{id:guid}")]
    [VereistRol("beheerder")]
    public async Task<IActionResult> Verwijder(Guid id)
    {
        var lead = await db.Leads.FirstOrDefaultAsync(l => l.Id == id && l.VerwijderdOp == null);
        if (lead is null) return NotFound();
        lead.VerwijderdOp = DateTimeOffset.UtcNow;
        await db.SaveChangesAsync();
        return Ok(new { lead.Id, verwijderd = true });
    }

    // Slepen op het leadbord (TS-04 sectie 3).
    // Opdrachtgever kiezen of loskoppelen (0067). Loskoppelen zet de offerte terug naar de eindklant.
    [HttpPut("{id:guid}/opdrachtgever")]
    [VereistRol("verkoop")]
    public async Task<IActionResult> ZetOpdrachtgever(Guid id, LeadOpdrachtgeverInvoer invoer)
    {
        var lead = await db.Leads.FirstOrDefaultAsync(l => l.Id == id && l.VerwijderdOp == null);
        if (lead is null) return NotFound();
        if (invoer.KlantId is { } kid)
        {
            if (kid == lead.KlantId) return BadRequest(new { fout = "De eindklant kan niet zijn eigen opdrachtgever zijn." });
            if (!await db.Klanten.AnyAsync(k => k.Id == kid && k.VerwijderdOp == null)) return NotFound();
        }
        lead.OpdrachtgeverKlantId = invoer.KlantId;
        if (invoer.KlantId is null) lead.OfferteAan = "eindklant";
        await db.SaveChangesAsync();
        return Ok(new { lead.Id, lead.OpdrachtgeverKlantId, lead.OfferteAan });
    }

    [HttpPut("{id:guid}/offerte-aan")]
    [VereistRol("verkoop")]
    public async Task<IActionResult> ZetOfferteAan(Guid id, LeadOfferteAanInvoer invoer)
    {
        if (invoer.OfferteAan is not ("eindklant" or "opdrachtgever")) return BadRequest(new { fout = "Kies eindklant of opdrachtgever." });
        var lead = await db.Leads.FirstOrDefaultAsync(l => l.Id == id && l.VerwijderdOp == null);
        if (lead is null) return NotFound();
        if (invoer.OfferteAan == "opdrachtgever" && lead.OpdrachtgeverKlantId is null)
            return BadRequest(new { fout = "Deze lead heeft nog geen opdrachtgever." });
        lead.OfferteAan = invoer.OfferteAan;
        await db.SaveChangesAsync();
        return Ok(new { lead.Id, lead.OfferteAan });
    }

    [HttpPost("{id:guid}/kolom")]
    [VereistRol("verkoop")]
    public async Task<IActionResult> ZetKolom(Guid id, KolomInvoer invoer) =>
        Ok(await service.ZetKolom(id, invoer.Status));

    [HttpPost("{id:guid}/omzetten")]
    [VereistRol("verkoop")]
    public async Task<IActionResult> Omzetten(Guid id, OmzettenVerzoek verzoek)
    {
        var (lead, project) = await service.Omzetten(id, verzoek);
        return Ok(new { lead, projectId = project.Id });
    }

    [HttpPost("{id:guid}/verliezen")]
    [VereistRol("verkoop")]
    public async Task<IActionResult> Verliezen(Guid id, VerliesInvoer invoer) =>
        Ok(await service.Verliezen(id, invoer.Reden));

    [HttpPost("{id:guid}/heractiveer")]
    [VereistRol("verkoop")]
    public async Task<IActionResult> Heractiveer(Guid id) => Ok(await service.Heractiveer(id));
}

public record OfferteOntvangerInvoer(Guid? ContactpersoonId);

static class TelefoonNummer
{
    static readonly System.Text.RegularExpressions.Regex Vorm = new(@"^\+{0,2}[0-9 ()./-]+$");
    public static bool Geldig(string t)
    {
        var s = t.Trim();
        var cijfers = s.Count(char.IsDigit);
        return Vorm.IsMatch(s) && cijfers is >= 8 and <= 17;
    }
}
