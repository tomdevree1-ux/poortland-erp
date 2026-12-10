using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Poortland.Api.Auth;
using Poortland.Api.Data;
using Poortland.Api.Domein;

namespace Poortland.Api.Controllers;

public record WeigerInvoer(string Reden);
public record HeractiveerInvoer(DateOnly NieuweGeldigheid);
public record MaakOfferteInvoer(Taal? Taal, OfferteSoort? Soort);

[ApiController]
[Route("api/v1")]
[Authorize]
public class OffertesController(OfferteService service) : ControllerBase
{
    [HttpPost("projecten/{projectId:guid}/offertes")]
    [VereistRol("verkoop")]
    public async Task<IActionResult> Maak(Guid projectId, MaakOfferteInvoer invoer) =>
        Ok(await service.Maak(projectId, invoer.Taal, invoer.Soort ?? OfferteSoort.Offerte));

    // TS-04 sectie 11: raming of offerte rechtstreeks op de lead.
    [HttpPost("leads/{leadId:guid}/offertes")]
    [VereistRol("verkoop")]
    public async Task<IActionResult> MaakVoorLead(Guid leadId, MaakOfferteInvoer invoer) =>
        Ok(await service.MaakVoorLead(leadId, invoer.Taal, invoer.Soort ?? OfferteSoort.Offerte));

    [HttpGet("offertes/{id:guid}")]
    public async Task<IActionResult> Detail(Guid id) => Ok(await service.Laad(id));

    [HttpPatch("offertes/{id:guid}")]
    [VereistRol("verkoop")]
    public async Task<IActionResult> Bewaar(Guid id, OfferteInvoer invoer) =>
        Ok(await service.BewaarInhoud(id, invoer));

    // Een prijsraming omzetten naar een offerte na het plaatsbezoek.
    [HttpPost("offertes/{id:guid}/naar-offerte")]
    [VereistRol("verkoop")]
    public async Task<IActionResult> NaarOfferte(Guid id) => Ok(await service.ZetOmNaarOfferte(id));

    // Raming en offerte: naar welke offerte een raming omgezet werd, of uit welke raming een offerte komt.
    [HttpGet("offertes/{id:guid}/omzetting")]
    public async Task<IActionResult> Omzetting(Guid id) => Ok(await service.Omzetting(id));

    [HttpPost("offertes/{id:guid}/nieuwe-versie")]
    [VereistRol("verkoop")]
    public async Task<IActionResult> NieuweVersie(Guid id) => Ok(await service.NieuweVersie(id));

    [HttpPost("offertes/{id:guid}/verzenden")]
    [VereistRol("verkoop")]
    public async Task<IActionResult> Verzenden(Guid id, [FromBody] VerzendInvoer? invoer = null) =>
        Ok(await service.Verzenden(id, invoer));

    [HttpDelete("offertes/{id:guid}")]
    [VereistRol("verkoop")]
    public async Task<IActionResult> Verwijder(Guid id)
    {
        await service.Verwijder(id);
        return NoContent();
    }

    // Verzendwizard (TS-05 L10): voorgestelde ontvanger, keuzes, onderwerp, tekst en handtekening.
    [HttpGet("offertes/{id:guid}/verzendvoorstel")]
    [VereistRol("verkoop")]
    public async Task<IActionResult> Verzendvoorstel(Guid id) => Ok(await service.Voorstel(id));

    [HttpPost("offertes/{id:guid}/akkoord")]
    [VereistRol("verkoop")]
    public async Task<IActionResult> Akkoord(Guid id)
    {
        var (offerte, order) = await service.Akkoord(id);
        return Ok(new { offerte, order });
    }

    [HttpPost("offertes/{id:guid}/weigeren")]
    [VereistRol("verkoop")]
    public async Task<IActionResult> Weigeren(Guid id, WeigerInvoer invoer) =>
        Ok(await service.Weigeren(id, invoer.Reden));

    [HttpPost("offertes/{id:guid}/heractiveren")]
    [VereistRol("verkoop")]
    public async Task<IActionResult> Heractiveren(Guid id, HeractiveerInvoer invoer) =>
        Ok(await service.Heractiveren(id, invoer.NieuweGeldigheid));

    // Foto's op offerteniveau; ze komen mee op de pdf (Tom 2026-12-06).
    [HttpGet("offertes/{id:guid}/fotos")]
    public async Task<IActionResult> Fotos(Guid id) => Ok(await service.Fotos(id));

    [HttpPost("offertes/{id:guid}/fotos")]
    [VereistRol("verkoop")]
    [RequestSizeLimit(20 * 1024 * 1024)]
    public async Task<IActionResult> UploadFoto(Guid id, [FromForm] IFormFile bestand)
    {
        using var geheugen = new MemoryStream();
        await bestand.CopyToAsync(geheugen);
        await service.VoegFotoToe(id, bestand.FileName, bestand.ContentType, geheugen.ToArray());
        return Ok(await service.Fotos(id));
    }

    [HttpDelete("offertes/{id:guid}/fotos/{fotoId:guid}")]
    [VereistRol("verkoop")]
    public async Task<IActionResult> VerwijderFoto(Guid id, Guid fotoId)
    {
        await service.VerwijderFoto(id, fotoId);
        return Ok(await service.Fotos(id));
    }

    [HttpGet("offertes/{id:guid}/pdf")]
    public async Task<IActionResult> Pdf(Guid id)
    {
        var (bytes, offerte) = await service.GenereerPdf(id);
        return File(bytes, "application/pdf", $"{offerte.Nummer}.pdf");
    }
}
