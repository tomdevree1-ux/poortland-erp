namespace Poortland.Api.Data;

// Samenstelling van een dossier (migratie 0051, Tom 2026-11-18): subprojecten met
// een eigen locatie, onderdelen per subproject en de regels van het globaal
// overzicht met de LSB waarop elke regel komt.

public class Subproject : BasisEntiteit
{
    public Guid ProjectId { get; set; }
    public string Naam { get; set; } = "";
    public string? Locatie { get; set; }
    // Eigen werfadres van het subproject; leeg betekent gelijk aan het project (migratie 0055).
    public string? Werfadres { get; set; }
    // poort, afsluiting, garagepoort of overkapping (de groepen uit het datamodel).
    public string Soort { get; set; } = "poort";
    public string? Type { get; set; }
    public int Volgnummer { get; set; }
    // Typering (0082, Tom 7 dec): model, kleur (leeg = uit de productfiches) en algemene info.
    public string? Model { get; set; }
    public string? Kleur { get; set; }
    // Product en type (Tom 8 dec, 0096): poort, overkapping, afspanning, balustrade, trapleuning,
    // raambeveiliging of vrije ingave (tekst in AlgemeneInfoVrij); bij een poort het type (EV, DV ...).
    // Kleur als RAL-code met lakklasse. AlgemeneInfo is vervangen door Product en ProductType.
    public string? Product { get; set; }
    public string? ProductType { get; set; }
    public string? RalCode { get; set; }
    public string? Lakklasse { get; set; }
    public string? AlgemeneInfo { get; set; }
    public string? AlgemeneInfoVrij { get; set; }
    // Zoals de productfiche, zonder gewicht (0086, Tom 7 dec).
    public string? Materiaal { get; set; }
    public int? BreedteMm { get; set; }
    public int? HoogteMm { get; set; }
    public int? DiepteMm { get; set; }
    // Vrij tekstveld naast de maten (0100, Tom 8 dec).
    public string? Aanvulling { get; set; }
    // MAT, GLANS, GST of FST (0102; codes van Jef, Tom 10 dec, TS-06 L86).
    public string? Glansgraad { get; set; }
    public string? Doorzichtigheid { get; set; }
}

public class SubprojectOnderdeel : BasisEntiteit
{
    public Guid SubprojectId { get; set; }
    public Guid? OuderId { get; set; }
    public string Naam { get; set; } = "";
    public int? BreedteMm { get; set; }
    public int? HoogteMm { get; set; }
    public int Volgnummer { get; set; }
}

public class Projectregel : BasisEntiteit
{
    // plaatsing, herstelling of onderhoud: bij welke werktegel de lijn hoort (migratie 0062).
    public string Werksoort { get; set; } = "plaatsing";
    // Behandeling per lijn (migratie 0060, Tom 6 dec).
    public string? Voorbehandeling { get; set; }
    public string? RalCode { get; set; }
    public string? Lakklasse { get; set; }
    // Productfiche per lijn (migratie 0065).
    public string? Model { get; set; }
    public string? Materiaal { get; set; }
    public int? BreedteMm { get; set; }
    public int? HoogteMm { get; set; }
    public int? DiepteMm { get; set; }
    // Second wing of a double wing (DV) line (0118, TS-06 L93).
    public int? TweedeBreedteMm { get; set; }
    public int? TweedeHoogteMm { get; set; }
    public int? TweedeDiepteMm { get; set; }
    public bool MaatStandaard { get; set; }
    public string? Doorzichtigheid { get; set; }
    public string? Gewicht { get; set; }
    public string? ToeleverancierVoorbehandeling { get; set; }
    public string? ToeleverancierLakwerk { get; set; }
    public string? Leverancier { get; set; }
    public string? Commentaar { get; set; }
    public Guid ProjectId { get; set; }
    public Guid? SubprojectId { get; set; }
    public Guid? OnderdeelId { get; set; }
    // accessoires, afsluitingen, automatisering, hekwerk of opdracht; herstelling en onderhoud enkel opdracht (0068).
    public string Rubriek { get; set; } = "accessoires";
    public Guid? ArtikelId { get; set; }
    public string? ArtikelCode { get; set; }
    // Hoort bij deze regel; het artikel zelf blijft ongewijzigd.
    public string Omschrijving { get; set; } = "";
    public decimal Aantal { get; set; } = 1;
    // Enkel bij een opdracht: plaatsing, automatisatie of herstelling.
    public string? OpdrachtSoort { get; set; }
    public DateOnly? GeplandeDatum { get; set; }
    public WerkbonType? LsbType { get; set; }
    public int? LsbPlaatsingNummer { get; set; }
    // Herstelling en onderhoud: de bon (het bezoek) waar deze lijn bij hoort (0075, TS-06 L35).
    public Guid? WerkbonId { get; set; }
    public int Volgnummer { get; set; }
    // Status van de lijn, los van de LSB. Artikellijnen hebben een andere set
    // dan opdrachtlijnen (migratie 0053). Leeg tot er een status gekozen is.
    public string? Status { get; set; }
}

// Kenmerken per rubriek (afsluitingen, hekwerk) en subproject (migratie 0059, Tom 6 dec).
public class RubriekKenmerk : BasisEntiteit
{
    public Guid ProjectId { get; set; }
    public Guid? SubprojectId { get; set; }
    public string Rubriek { get; set; } = "hekwerk";
    public string? Model { get; set; }
    public string? Materiaal { get; set; }
    public string? Doorzichtigheid { get; set; }
    public string? Gewicht { get; set; }
    // EV, DV, ESR, ESV of VH (migratie 0063).
    public string? Poorttype { get; set; }
    // Inschatting bij de opdracht van de plaatsing (0080, Tom 7 dec).
    public int? AantalPlaatsers { get; set; }
    public int? DagenWerk { get; set; }
    public decimal? UrenWerk { get; set; }
    public string? Transport { get; set; }
}

// Notitie bij een lijn (0076, TS-06 L37): een journaal, enkel bijschrijven.
public class ProjectregelNotitie : BasisEntiteit
{
    public Guid ProjectregelId { get; set; }
    public string Tekst { get; set; } = "";
}
