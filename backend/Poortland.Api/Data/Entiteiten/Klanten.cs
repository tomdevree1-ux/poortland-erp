namespace Poortland.Api.Data;

// Klanten, hun contactpersonen en de contactmomenten.
// Opgesplitst uit Entiteiten.cs (audit 2026-10-05); enkel verplaatst, niets gewijzigd.

public class Klant : BasisEntiteit
{
    public KlantType Type { get; set; }
    public string Naam { get; set; } = "";
    public string? Voornaam { get; set; }
    public string? Bedrijfsnaam { get; set; }
    public string? BtwNummer { get; set; }
    public string? Straat { get; set; }
    public string? Postcode { get; set; }
    public string? Gemeente { get; set; }
    public string Land { get; set; } = "BE";
    public string? Email { get; set; }
    public string? Telefoon { get; set; }
    // Opdrachtgever en eindklant (migratie 0064): algemeen mobiel, facturatieadres, btw-plichtig.
    public string? Mobiel { get; set; }
    public string? FacturatieEmail { get; set; }
    public bool BtwPlichtig { get; set; }
    public Taal Communicatietaal { get; set; } = Taal.Nl;
    public string? Communicatievoorkeur { get; set; }
    public List<Contactpersoon> Contactpersonen { get; set; } = new();
}

public class Contactpersoon : BasisEntiteit
{
    // Hoort bij een klant OF bij een lead (minstens een van beide, migratie 0039).
    public Guid? KlantId { get; set; }
    public Guid? LeadId { get; set; }
    public KlantType Type { get; set; } = KlantType.Particulier;
    public string Naam { get; set; } = "";
    public string? Voornaam { get; set; }
    public string? Functie { get; set; }
    public string? Email { get; set; }
    public string? Telefoon { get; set; }
    public string? Bedrijfsnaam { get; set; }
    public string? BtwNummer { get; set; }
    public bool OntvangtOfferte { get; set; }
    // nl, fr of en, en een vrije opmerking (migratie 0064).
    public string? Taal { get; set; }
    public string? Opmerking { get; set; }
    // Eigen klantfiche van deze persoon (Maak klant, 0101, Tom 8 dec).
    public Guid? EigenKlantId { get; set; }
}

public class Contactmoment : BasisEntiteit
{
    public Guid KlantId { get; set; }
    public Guid? ProjectId { get; set; }
    public Guid MedewerkerId { get; set; }
    public string Type { get; set; } = "telefoon";
    public DateTimeOffset Datum { get; set; }
    public string? Notitie { get; set; }
}

// Laatste VIES antwoord per btw nummer (0115, Tom 10 dec, TS-04 L29): VIES is vaak even te druk;
// dan geldt het laatst gekende antwoord, en een recent antwoord hoeft niet opnieuw opgevraagd te worden.
public class BtwControle
{
    public string Nummer { get; set; } = "";
    public string Status { get; set; } = "";
    public string? Naam { get; set; }
    public string? Straat { get; set; }
    public string? Postcode { get; set; }
    public string? Gemeente { get; set; }
    public DateTimeOffset GecontroleerdOp { get; set; }
}
