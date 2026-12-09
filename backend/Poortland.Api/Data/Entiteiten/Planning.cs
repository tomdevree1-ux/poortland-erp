namespace Poortland.Api.Data;

// TS-08 planning: ploegen en planningsitems.
// Opgesplitst uit Entiteiten.cs (audit 2026-10-05); enkel verplaatst, niets gewijzigd.

// TS-08 planning
public class Ploeg : BasisEntiteit
{
    public string Naam { get; set; } = "";
    public bool IsActief { get; set; } = true;
    public List<PloegLid> Leden { get; set; } = [];
}

// Toeleverancier voor voorbehandeling (verzinkerij) of lakwerk (lakkerij), 0103 (Tom 8 dec).
public class Toeleverancier : BasisEntiteit
{
    public string Soort { get; set; } = "lakkerij";
    public string Naam { get; set; } = "";
    public string? Adres { get; set; }
    public string? Telefoon { get; set; }
    public string? Email { get; set; }
    public string? BtwNummer { get; set; }
    public bool IsActief { get; set; } = true;
}

// Mensen die manueel aan een bon zijn toegevoegd (0108).
public class WerkbonMedewerker
{
    public Guid WerkbonId { get; set; }
    public Guid MedewerkerId { get; set; }
}

public class PloegLid
{
    public Guid PloegId { get; set; }
    public Guid MedewerkerId { get; set; }
}

public class Planningsitem : BasisEntiteit
{
    public Guid ProjectId { get; set; }
    public Projectfase Fase { get; set; }
    public Guid? MedewerkerId { get; set; }
    public Guid? PloegId { get; set; }
    public DateOnly GeplandeDatum { get; set; }
    public string Status { get; set; } = "gepland";
    public string? BenodigdeMaterialen { get; set; }
    public string? Klantafspraken { get; set; }
    public Project? Project { get; set; }
}

// TS-09 veld en werkbon
