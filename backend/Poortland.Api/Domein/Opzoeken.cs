using System.Collections.Concurrent;
using System.Reflection;
using System.Text.Json;
using System.Text.RegularExpressions;
using Microsoft.EntityFrameworkCore;
using Poortland.Api.Data;

namespace Poortland.Api.Domein;

/* Opzoekdienst voor formulieren in het platform en op de website (Tom 10 dec, TS-04 L19).
   Postcode: enkel België en Nederland. België uit de ingebedde postcodelijst van bpost
   (open data via optiosteam/belgian-region-zip, MIT; Brusselse gemeenten in het Nederlands),
   dus altijd beschikbaar en zonder externe oproep. Nederland via de PDOK Locatieserver
   (open data van de overheid, BAG): een volledige postcode (1234 AB) geeft woonplaats en straat.
   Btw: de officiële VIES REST dienst van de Europese Commissie. Een storing bij VIES of PDOK
   blokkeert nooit een formulier: de dienst meldt dan enkel dat de controle niet lukte. */

public record PostcodeResultaat(string Land, string Postcode, List<string> Gemeenten, string? Straat);
public record BtwResultaat(string Status, string? Land, string? Nummer, string? Weergave, string? Naam,
    string? Straat, string? Postcode, string? Gemeente);

public partial class OpzoekDienst(HttpClient http, ILogger<OpzoekDienst> log, PoortlandDbContext db)
{
    static readonly Lazy<Dictionary<string, List<string>>> Belgie = new(() =>
    {
        using var s = Assembly.GetExecutingAssembly().GetManifestResourceStream("Poortland.Api.Data.postcodes_be.json")
            ?? throw new InvalidOperationException("postcodes_be.json ontbreekt in de build");
        return JsonSerializer.Deserialize<Dictionary<string, List<string>>>(s)!;
    });

    // Eenvoudige cache: dezelfde opzoeking binnen 12 uur gaat niet opnieuw naar buiten.
    static readonly ConcurrentDictionary<string, (DateTimeOffset Tot, object? Waarde)> Cache = new();
    static T? UitCache<T>(string sleutel) where T : class =>
        Cache.TryGetValue(sleutel, out var c) && c.Tot > DateTimeOffset.UtcNow ? c.Waarde as T : null;
    static void InCache(string sleutel, object? waarde, TimeSpan duur)
    {
        if (Cache.Count > 5000) Cache.Clear();
        Cache[sleutel] = (DateTimeOffset.UtcNow + duur, waarde);
    }

    [GeneratedRegex(@"^(\d{4})\s?([A-Za-z]{2})$")] private static partial Regex NlPostcode();
    [GeneratedRegex(@"^\d{4}$")] private static partial Regex BePostcode();

    /// <summary>Land afleiden uit de vorm: 1234 AB is Nederland, vier cijfers is België tenzij land NL gevraagd is.</summary>
    public async Task<PostcodeResultaat?> Postcode(string? code, string? land, CancellationToken ct)
    {
        var c = (code ?? "").Trim().ToUpperInvariant();
        var l = (land ?? "").Trim().ToUpperInvariant();
        if (l is not ("" or "BE" or "NL")) return null;
        var nl = NlPostcode().Match(c);
        if (nl.Success && l != "BE")
            return await Nederland($"{nl.Groups[1].Value}{nl.Groups[2].Value}", ct);
        if (BePostcode().IsMatch(c) && l != "NL")
            return Belgie.Value.TryGetValue(c, out var g) ? new PostcodeResultaat("BE", c, g, null) : null;
        return null;
    }

    async Task<PostcodeResultaat?> Nederland(string pc, CancellationToken ct)
    {
        var sleutel = "nl:" + pc;
        if (Cache.TryGetValue(sleutel, out var c) && c.Tot > DateTimeOffset.UtcNow) return c.Waarde as PostcodeResultaat;
        try
        {
            var url = $"https://api.pdok.nl/bzk/locatieserver/search/v3_1/free?q=postcode:{pc}&fq=type:postcode&rows=1&fl=woonplaatsnaam,straatnaam,postcode";
            using var doc = JsonDocument.Parse(await http.GetStringAsync(url, ct));
            var docs = doc.RootElement.GetProperty("response").GetProperty("docs");
            PostcodeResultaat? r = null;
            if (docs.GetArrayLength() > 0)
            {
                var d = docs[0];
                var plaats = d.TryGetProperty("woonplaatsnaam", out var w) ? w.GetString() : null;
                var straat = d.TryGetProperty("straatnaam", out var s) ? s.GetString() : null;
                if (!string.IsNullOrWhiteSpace(plaats))
                    r = new PostcodeResultaat("NL", $"{pc[..4]} {pc[4..]}", [plaats!], straat);
            }
            InCache(sleutel, r, TimeSpan.FromHours(12));
            return r;
        }
        catch (Exception e) when (e is not OperationCanceledException)
        {
            log.LogWarning(e, "PDOK opzoeking mislukt voor {Postcode}", pc);
            return null;
        }
    }

    [GeneratedRegex(@"[^0-9A-Z]")] private static partial Regex NietAlfanum();

    /// <summary>Normaliseer en controleer een btw nummer in VIES. Zonder landcode geldt België.</summary>
    public async Task<BtwResultaat> Btw(string? invoer, CancellationToken ct)
    {
        var s = NietAlfanum().Replace((invoer ?? "").ToUpperInvariant(), "");
        string land, nummer;
        if (s.Length >= 2 && char.IsLetter(s[0]) && char.IsLetter(s[1])) { land = s[..2]; nummer = s[2..]; }
        else { land = "BE"; nummer = s; }
        if (land == "GR") land = "EL";
        if (land == "BE" && nummer.Length == 9) nummer = "0" + nummer;
        if (nummer.Length < 8 || nummer.Length > 12 || (land == "BE" && !Regex.IsMatch(nummer, @"^[01]\d{9}$")))
            return new BtwResultaat("ongeldig_formaat", land, nummer, null, null, null, null, null);
        // Belgisch nummer: modulo 97 controle vooraf, zo gaat een tikfout niet eerst naar VIES.
        if (land == "BE" && 97 - (long.Parse(nummer[..8]) % 97) != long.Parse(nummer[8..]))
            return new BtwResultaat("ongeldig", land, nummer, Weergave(land, nummer), null, null, null, null);

        var sleutel = $"btw:{land}{nummer}";
        var bewaard = UitCache<BtwResultaat>(sleutel);
        if (bewaard is not null) return bewaard;
        // Laatst gekend antwoord uit de database (0115): jonger dan 30 dagen geldt het zonder VIES te vragen.
        BtwControle? gekend = null;
        try { gekend = await db.BtwControles.AsNoTracking().FirstOrDefaultAsync(b => b.Nummer == land + nummer, ct); }
        catch (Exception e) when (e is not OperationCanceledException) { log.LogWarning(e, "btw_controle niet leesbaar"); }
        BtwResultaat UitGekend(BtwControle g) => new(g.Status, land, nummer, Weergave(land, nummer), g.Naam, g.Straat, g.Postcode, g.Gemeente);
        if (gekend is not null && gekend.GecontroleerdOp > DateTimeOffset.UtcNow.AddDays(-30))
        {
            var r0 = UitGekend(gekend); InCache(sleutel, r0, TimeSpan.FromHours(12)); return r0;
        }
        try
        {
            /* VIES antwoordt geregeld "te druk" (MS_MAX_CONCURRENT_REQ, Europees gedeeld) of "land even weg"
               (MS_UNAVAILABLE), vaak enkele seconden na elkaar, en een antwoord kan tot 6 s duren. Daarom tot
               vijf pogingen met oplopende pauzes (1, 2, 3, 4 s), samen hoogstens 25 s (Tom 10 dec, TS-04 L29). */
            using var tijd = CancellationTokenSource.CreateLinkedTokenSource(ct);
            tijd.CancelAfter(TimeSpan.FromSeconds(25));
            JsonDocument? doc = null; string? fout = null; var geldig = false;
            for (var poging = 1; poging <= 5; poging++)
            {
                try
                {
                    doc?.Dispose(); doc = null;
                    doc = JsonDocument.Parse(await http.GetStringAsync(
                        $"https://ec.europa.eu/taxation_customs/vies/rest-api/ms/{land}/vat/{nummer}", tijd.Token));
                    var e = doc.RootElement;
                    fout = e.TryGetProperty("userError", out var u) ? u.GetString() : null;
                    geldig = e.TryGetProperty("isValid", out var v) && v.GetBoolean();
                    if (geldig || fout == "INVALID") break;
                }
                catch (HttpRequestException) { }
                catch (TaskCanceledException) when (!ct.IsCancellationRequested) { }
                catch (JsonException) { }
                if (tijd.IsCancellationRequested || poging == 5) break;
                try { await Task.Delay(poging * 1000, tijd.Token); } catch (TaskCanceledException) when (!ct.IsCancellationRequested) { break; }
            }
            using var _ = doc;
            // Enkel VALID of INVALID is een antwoord; al de rest is een storing: dan het laatst gekende antwoord.
            if (doc is null || (!geldig && fout != "INVALID"))
            {
                log.LogInformation("VIES gaf geen antwoord voor {Land}{Nummer}: {Fout}", land, nummer, fout);
                return gekend is not null ? UitGekend(gekend)
                    : new BtwResultaat("niet_bereikbaar", land, nummer, Weergave(land, nummer), null, null, null, null);
            }
            var r = doc.RootElement;
            BtwResultaat res;
            if (!geldig) res = new BtwResultaat("ongeldig", land, nummer, Weergave(land, nummer), null, null, null, null);
            else
            {
                var naam = Leeg(r.TryGetProperty("name", out var n) ? n.GetString() : null);
                var (straat, postcode, gemeente) = Adres(r.TryGetProperty("address", out var a) ? a.GetString() : null);
                // Belgische gemeente in de schrijfwijze van onze lijst (Brussel i.p.v. Bruxelles); NL postcode als 1234 AB.
                if (land == "BE" && postcode is not null && Belgie.Value.TryGetValue(postcode, out var namen)
                    && !namen.Contains(gemeente ?? "", StringComparer.OrdinalIgnoreCase) && namen.Count == 1) gemeente = namen[0];
                if (land == "NL" && postcode is { Length: 6 }) postcode = $"{postcode[..4]} {postcode[4..]}";
                res = new BtwResultaat("geldig", land, nummer, Weergave(land, nummer), naam is null ? null : Netjes(naam), straat, postcode, gemeente);
            }
            InCache(sleutel, res, TimeSpan.FromHours(12));
            await Bewaar(land + nummer, res, ct);
            return res;
        }
        catch (Exception e) when (e is not OperationCanceledException || !ct.IsCancellationRequested)
        {
            log.LogWarning(e, "VIES opzoeking mislukt voor {Land}{Nummer}", land, nummer);
            return gekend is not null ? UitGekend(gekend)
                : new BtwResultaat("niet_bereikbaar", land, nummer, Weergave(land, nummer), null, null, null, null);
        }
    }

    async Task Bewaar(string sleutel, BtwResultaat r, CancellationToken ct)
    {
        try
        {
            var rij = await db.BtwControles.FirstOrDefaultAsync(b => b.Nummer == sleutel, ct);
            if (rij is null) db.BtwControles.Add(rij = new BtwControle { Nummer = sleutel });
            rij.Status = r.Status; rij.Naam = r.Naam; rij.Straat = r.Straat; rij.Postcode = r.Postcode; rij.Gemeente = r.Gemeente;
            rij.GecontroleerdOp = DateTimeOffset.UtcNow;
            await db.SaveChangesAsync(ct);
        }
        catch (Exception e) when (e is not OperationCanceledException) { log.LogWarning(e, "btw_controle niet bewaard voor {Nummer}", sleutel); }
    }

    static string Weergave(string land, string nummer) =>
        land == "BE" && nummer.Length == 10 ? $"BE {nummer[..4]}.{nummer[4..7]}.{nummer[7..]}" : $"{land} {nummer}";

    static string? Leeg(string? s) => string.IsNullOrWhiteSpace(s) || s.Trim() == "---" ? null : s.Trim();

    // VIES geeft "Straat 1\n2800 Mechelen" (BE) of "\nSTRAAT 00001\n2611ET DELFT\n" (NL).
    static (string?, string?, string?) Adres(string? adres)
    {
        if (Leeg(adres) is not { } a) return (null, null, null);
        var regels = a.Split('\n', StringSplitOptions.RemoveEmptyEntries | StringSplitOptions.TrimEntries);
        if (regels.Length == 0) return (null, null, null);
        var laatste = regels[^1];
        var m = Regex.Match(laatste, @"^(\d{4}\s?[A-Z]{2}|\d{4,5})\s+(.+)$", RegexOptions.IgnoreCase);
        var straat = regels.Length > 1 ? Netjes(Regex.Replace(string.Join(", ", regels[..^1]), @"\b0+(\d)", "$1")) : null;
        return m.Success ? (straat, m.Groups[1].Value.ToUpperInvariant(), Netjes(m.Groups[2].Value)) : (Netjes(a.Replace('\n', ' ')), null, null);
    }

    // VIES geeft vaak alles in hoofdletters; zet dat om naar een leesbare vorm. Gemengde tekst blijft zoals hij is.
    static string Netjes(string s)
    {
        if (s.Any(char.IsLower)) return s.Trim();
        var t = System.Globalization.CultureInfo.GetCultureInfo("nl-BE").TextInfo.ToTitleCase(s.ToLowerInvariant().Trim());
        // Rechtsvormen blijven in hoofdletters.
        return Regex.Replace(t, @"\b(Bv|Nv|Bvba|Cvba|Cv|Vzw|Sa|Srl|Sprl|Scrl|Sc|Asbl|Comm\.?V|Vof|B\.V\.|N\.V\.)\b", m => m.Value.ToUpperInvariant());
    }
}
