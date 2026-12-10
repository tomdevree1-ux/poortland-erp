using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Microsoft.AspNetCore.RateLimiting;
using Poortland.Api.Domein;

namespace Poortland.Api.Controllers;

/* Publieke opzoekingen voor het platform en de websiteformulieren (Tom 10 dec, TS-04 L19).
   Zonder login, want het formulier op de website gebruikt ze ook; een limiet per ip voorkomt misbruik.
   Er komen geen gegevens uit de databank van Poortland terug, enkel open data. */
[ApiController]
[Route("api/v1/opzoeken")]
[AllowAnonymous]
[EnableRateLimiting("opzoeken")]
public class OpzoekenController(OpzoekDienst dienst) : ControllerBase
{
    [HttpGet("postcode")]
    public async Task<IActionResult> Postcode([FromQuery] string? code, [FromQuery] string? land, CancellationToken ct)
    {
        var r = await dienst.Postcode(code, land, ct);
        return r is null ? NotFound() : Ok(r);
    }

    [HttpGet("btw")]
    public async Task<IActionResult> Btw([FromQuery] string? nummer, CancellationToken ct) =>
        Ok(await dienst.Btw(nummer, ct));
}
