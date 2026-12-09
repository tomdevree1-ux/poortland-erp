namespace Poortland.Api.Data;

// Tijdsregistratie (TS-18, migratie 0106, Tom 9 dec).

public class TijdRooster : BasisEntiteit
{
    public string Naam { get; set; } = "";
    public string Type { get; set; } = "vast";
    // Zeven dagen, maandag eerst: {"begin":"08:00","einde":"16:30"} of null (geen werkdag).
    public string Dagen { get; set; } = "[null,null,null,null,null,null,null]";
}

public class TijdMedewerkerRooster : BasisEntiteit
{
    public Guid MedewerkerId { get; set; }
    public Guid RoosterId { get; set; }
    public DateOnly GeldigVanaf { get; set; }
}

public class TijdMoment : BasisEntiteit
{
    public Guid MedewerkerId { get; set; }
    public string Soort { get; set; } = "in";
    public DateTimeOffset Tijdstip { get; set; }
    public string Bron { get; set; } = "klok";
    public bool Actief { get; set; } = true;
}

public class TijdCorrectie : BasisEntiteit
{
    public Guid MedewerkerId { get; set; }
    public DateOnly Datum { get; set; }
    public string Wat { get; set; } = "";
    public Guid? OudMomentId { get; set; }
    public Guid? NieuwMomentId { get; set; }
    public string Reden { get; set; } = "";
}

public class TijdAfwezigheid : BasisEntiteit
{
    public Guid MedewerkerId { get; set; }
    public string Type { get; set; } = "vakantie";
    public DateOnly Van { get; set; }
    public DateOnly Tot { get; set; }
    public string Deel { get; set; } = "dag";
    public string? Notitie { get; set; }
    public string Status { get; set; } = "aangevraagd";
    public string? RedenAfwijzing { get; set; }
    public Guid? BeslistDoor { get; set; }
    public DateTimeOffset? BeslistOp { get; set; }
}

public class TijdVerlofteller : BasisEntiteit
{
    public Guid MedewerkerId { get; set; }
    public int Jaar { get; set; }
    public decimal Dagen { get; set; }
}

public class TijdFeestdag : BasisEntiteit
{
    public DateOnly Datum { get; set; }
    public string Naam { get; set; } = "";
    public string Soort { get; set; } = "feestdag";
}
