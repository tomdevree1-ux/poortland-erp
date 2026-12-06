using System.Net;
using System.Text;

namespace Poortland.Api.Domein;

// Handtekening onder mails van het platform: die van Jef (Tom 6 dec, TS-05 L10).
// Opgebouwd zoals "Poortland email handtekening.html" in de huisstijl: tabellen en
// inline stijlen omdat mailprogramma's geen stylesheet lezen.
public static class EmailHandtekening
{
    public const string Naam = "Jef Robberechts";
    public const string Functie = "Zaakvoerder";
    public const string Telefoon = "015 43 21 11";
    public const string Mobiel = "+32 496 56 04 60";
    public const string Email = "jef.robberechts@poortland.be";
    public const string Web = "www.poortland.be";
    public const string Adres = "Hombeeksesteenweg 164-166, 2800 Mechelen";
    public const string Slogan = "Handgemaakte poorten en overkappingen op maat";

    public static string Html => $"""
<table cellpadding="0" cellspacing="0" border="0" style="border-collapse:collapse;font-family:Arial,Helvetica,sans-serif;color:#2A332A">
  <tr>
    <td valign="middle" style="padding:2px 22px 0 0;">
      <table cellpadding="0" cellspacing="0" border="0" style="border-collapse:collapse">
        <tr><td style="width:56px;height:56px;border:1.5px solid #141C15;text-align:center;vertical-align:middle;font-family:Georgia,serif;font-size:30px;color:#141C15;line-height:56px;">P</td></tr>
      </table>
    </td>
    <td valign="top" style="border-left:2px solid #8A6A3C;padding:1px 0 1px 22px;">
      <div style="font-family:Georgia,'Times New Roman',serif;font-size:18px;font-weight:bold;color:#141C15;line-height:1.2;">{Naam}</div>
      <div style="font-size:12.5px;color:#6E6450;letter-spacing:.4px;padding-top:2px;">{Functie}</div>
      <div style="font-size:12.5px;color:#2A332A;padding-top:11px;line-height:1.9;">
        <span style="color:#8A6A3C;font-weight:bold;">T</span>&nbsp; {Telefoon}&nbsp;&nbsp;
        <span style="color:#8A6A3C;font-weight:bold;">M</span>&nbsp; {Mobiel}<br>
        <span style="color:#8A6A3C;font-weight:bold;">E</span>&nbsp; <a href="mailto:{Email}" style="color:#2A332A;text-decoration:none;">{Email}</a>&nbsp;&nbsp;
        <span style="color:#8A6A3C;font-weight:bold;">W</span>&nbsp; <a href="https://{Web}" style="color:#2A332A;text-decoration:none;">{Web}</a>
      </div>
      <div style="font-size:11px;color:#9C8E72;padding-top:11px;line-height:1.6;">
        {Adres}<br>
        <span style="font-family:Georgia,serif;font-style:italic;color:#6E6450;">{Slogan}</span>
      </div>
    </td>
  </tr>
</table>
""";

    public static string Tekst =>
        $"{Naam}\n{Functie}\nT {Telefoon}  M {Mobiel}\nE {Email}  W {Web}\n{Adres}\n{Slogan}";

    // Vrije tekst uit de wizard naar html: lege regel = nieuwe alinea, enter = regeleinde.
    public static string Bericht(string tekst)
    {
        var sb = new StringBuilder("<div style=\"font-family:Arial,Helvetica,sans-serif;font-size:14px;line-height:1.55;color:#2A332A\">");
        foreach (var alinea in tekst.Replace("\r\n", "\n").Split("\n\n", StringSplitOptions.RemoveEmptyEntries))
            sb.Append("<p style=\"margin:0 0 14px\">").Append(WebUtility.HtmlEncode(alinea.Trim('\n')).Replace("\n", "<br>")).Append("</p>");
        sb.Append("<div style=\"padding-top:10px\">").Append(Html).Append("</div></div>");
        return sb.ToString();
    }
}
