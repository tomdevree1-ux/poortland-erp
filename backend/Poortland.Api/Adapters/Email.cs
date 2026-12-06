using System.Text;
using System.Text.Json;

namespace Poortland.Api.Adapters;

// TS-13: adapters met een duidelijke interface zodat de aanbieder vervangbaar is.
public interface IEmailVerzender
{
    // ookNaar en cc: extra ontvangers; html: opgemaakte versie naast de platte tekst (verzendwizard, TS-05 L10).
    Task Verzend(string naar, string onderwerp, string tekst, (byte[] inhoud, string naam)? bijlage = null,
        IReadOnlyList<string>? ookNaar = null, IReadOnlyList<string>? cc = null, string? html = null);
}

// Dev modus: logt naar de console, verstuurt niets (bouwspec 6.4).
public class ConsoleEmailVerzender(ILogger<ConsoleEmailVerzender> log) : IEmailVerzender
{
    public Task Verzend(string naar, string onderwerp, string tekst, (byte[] inhoud, string naam)? bijlage = null,
        IReadOnlyList<string>? ookNaar = null, IReadOnlyList<string>? cc = null, string? html = null)
    {
        // Adres gemaskeerd zodat er geen PII in de logs belandt (audit privacy 7).
        log.LogInformation("EMAIL (console modus) naar {Naar} (+{Extra} extra, {Cc} cc): {Onderwerp} | bijlage: {Bijlage}",
            Maskeer(naar), ookNaar?.Count ?? 0, cc?.Count ?? 0, onderwerp, bijlage?.naam ?? "geen");
        return Task.CompletedTask;
    }

    public static string Maskeer(string email)
    {
        var at = email.IndexOf('@');
        if (at <= 1) return "***";
        return $"{email[0]}***{email[at..]}";
    }
}

// Brevo (EU) conform TBD-3. Actief via Email:Modus = brevo plus een api sleutel.
public class BrevoEmailVerzender(IHttpClientFactory httpFactory, IConfiguration config) : IEmailVerzender
{
    public async Task Verzend(string naar, string onderwerp, string tekst, (byte[] inhoud, string naam)? bijlage = null,
        IReadOnlyList<string>? ookNaar = null, IReadOnlyList<string>? cc = null, string? html = null)
    {
        var sleutel = config["Email:BrevoApiKey"]
            ?? throw new InvalidOperationException("Email:BrevoApiKey ontbreekt");
        // Algemeen adres van Poortland, ook het antwoordadres (Tom 6 dec, TS-05 L10).
        var afzender = config["Email:Afzender"] ?? "info@poortland.be";
        var http = httpFactory.CreateClient();
        http.DefaultRequestHeaders.Add("api-key", sleutel);
        var body = new Dictionary<string, object?>
        {
            ["sender"] = new { email = afzender, name = "Poortland" },
            ["to"] = new[] { naar }.Concat(ookNaar ?? []).Select(e => new { email = e }).ToArray(),
            ["replyTo"] = new { email = afzender, name = "Poortland" },
            ["subject"] = onderwerp,
            ["textContent"] = tekst
        };
        if (cc is { Count: > 0 }) body["cc"] = cc.Select(e => new { email = e }).ToArray();
        if (!string.IsNullOrWhiteSpace(html)) body["htmlContent"] = html;
        if (bijlage is { } b)
            body["attachment"] = new[] { new { content = Convert.ToBase64String(b.inhoud), name = b.naam } };
        var antwoord = await http.PostAsync("https://api.brevo.com/v3/smtp/email",
            new StringContent(JsonSerializer.Serialize(body), Encoding.UTF8, "application/json"));
        antwoord.EnsureSuccessStatusCode();
    }
}
