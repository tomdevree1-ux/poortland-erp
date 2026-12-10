using System.Text.Json.Serialization;

namespace Poortland.Api.Data;

// Van dossier tot offerte, order, opvolgtaak en communicatie.
// Opgesplitst uit Entiteiten.cs (audit 2026-10-05); enkel verplaatst, niets gewijzigd.

public class Project : BasisEntiteit
{
    public Guid KlantId { get; set; }
    // Het dossier waaronder dit project valt (migratie 0054). Een dossier per klant.
    public Guid DossierId { get; set; }
    // Naam binnen het dossier, standaard Project 1, Project 2 ... en hernoembaar.
    public string? Naam { get; set; }
    public int Volgnummer { get; set; }
    public int Nummer { get; set; }
    public string Werfadres { get; set; } = "";
    public string? Omschrijving { get; set; }
    // Een project start als Concept en wordt pas na valideren Aangemaakt (migratie 0071).
    public OrderStatus Status { get; set; } = OrderStatus.Concept;
    // Gevalideerd: de inhoud ligt vast tot iemand het project ontgrendelt (migratie 0071).
    public bool Vergrendeld { get; set; }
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
    // Hoofdproject zoals een subproject (0083): locatie, soort en type.
    public string? Locatie { get; set; }
    public string? Soort { get; set; }
    public string? Type { get; set; }
    public DateTimeOffset? GevalideerdOp { get; set; }
    public Guid? GevalideerdDoor { get; set; }
    public int GarantieMaanden { get; set; } = 24;
    public DateOnly? VerwachteOpleverdatum { get; set; }
    // Aantal plaatsingskolommen in het globaal overzicht (migratie 0051).
    public int LsbPlaatsingen { get; set; } = 3;
    // eindklant of opdrachtgever: wie de offerte en factuur krijgt (migratie 0064).
    public string FactuurAan { get; set; } = "eindklant";
    // Opdrachtgever die voor de eindklant bestelt, per project (migratie 0069; was op het dossier).
    public Guid? OpdrachtgeverKlantId { get; set; }
    public Klant? Klant { get; set; }
    public Dossier? Dossier { get; set; }
    public List<Offerte> Offertes { get; set; } = new();
}

// Het dossier van een klant (migratie 0054): een per klant, groepeert de projecten.
public class Dossier : BasisEntiteit
{
    public Guid KlantId { get; set; }
    public int Nummer { get; set; }
    public Klant? Klant { get; set; }
    public List<Project> Projecten { get; set; } = new();
}

// De velden na IsActief komen uit het productbestand dat Poortland aanleverde
// (export 25 september 2026). Zijn indeling blijft leidend, zie migratie 0048.
public class Artikel : BasisEntiteit
{
    public string Code { get; set; } = "";
    public string Naam { get; set; } = "";
    public string Omschrijving { get; set; } = "";
    public ArtikelEenheid Eenheid { get; set; } = ArtikelEenheid.Stuk;
    public decimal Basisprijs { get; set; }
    public BtwTarief BtwDefault { get; set; } = BtwTarief.P21;
    public bool IsActief { get; set; } = true;

    public string? Categorie1 { get; set; }
    public string? Categorie2 { get; set; }
    public string? Leverancier { get; set; }
    public string? LeverancierNummer { get; set; }
    public string? Merk { get; set; }
    public string? Model { get; set; }
    public string? Type { get; set; }
    public string? StdMaten { get; set; }
    // Het nummer uit het bestand van Poortland. Niet uniek, enkel ter herkenning.
    public int? PoortlandId { get; set; }
    public bool PrijsOntbreekt { get; set; }
    // Aangemaakt vanuit de artikelzoeker door verkoop of planning; de beheerder kijkt het na (0104).
    public bool TeControleren { get; set; }
}

public class Offerte : BasisEntiteit
{
    // Een raming of offerte hangt aan een project of, zolang er nog geen dossier is,
    // aan een lead (TS-04 sectie 11, migratie 0056). LeadId blijft staan na de verhuis.
    public Guid? ProjectId { get; set; }
    public Guid? LeadId { get; set; }
    public string Nummer { get; set; } = "";
    public int VersieOfferte { get; set; } = 1;
    public OfferteSoort Soort { get; set; } = OfferteSoort.Offerte;
    public string? Model { get; set; }
    public Guid? UitRamingId { get; set; }
    public bool BtwVerlegd { get; set; }
    public OfferteStatus Status { get; set; } = OfferteStatus.Nieuw;
    public Taal Taal { get; set; } = Taal.Nl;
    public DateOnly GeldigTot { get; set; }
    public decimal KortingPercentage { get; set; }
    public decimal KortingBedrag { get; set; }
    public decimal TotaalExclBtw { get; set; }
    public decimal TotaalBtw { get; set; }
    public decimal TotaalInclBtw { get; set; }
    public DateTimeOffset? VerzondenOp { get; set; }
    public DateTimeOffset? BeslistOp { get; set; }
    public string? WeigerReden { get; set; }
    public string? OndertekendDocumentPad { get; set; }
    public DateTimeOffset? OndertekendOp { get; set; }
    public string? EsignatureReferentie { get; set; }
    public Project? Project { get; set; }
    // Niet serialiseren: de lead bevat o.a. het uploadtoken. De frontend gebruikt LeadId.
    [JsonIgnore] public Lead? Lead { get; set; }
    // Algemeen (migratie 0058): offertedatum en een opmerking voor de klant.
    public DateOnly OfferteDatum { get; set; } = DateOnly.FromDateTime(DateTime.Today);
    public string? Opmerking { get; set; }
    // Projectvoorstel (0094, Tom 8 dec): hoofdproject en subprojecten zolang er geen project is.
    public string? Projectvoorstel { get; set; }
    // 0097 (Tom 8 dec): nieuwe offerte in een bestaand dossier met een eigen voorstel; bij akkoord
    // komen haar projecten erbij en blijven de bestaande projecten onaangeroerd.
    public bool EigenProjecten { get; set; }
    public List<Offerteregel> Regels { get; set; } = new();
    [JsonIgnore] public List<OfferteBijlage> Bijlagen { get; set; } = new();
}

// Foto's op offerteniveau; ze komen mee op de pdf (migratie 0058).
public class OfferteBijlage : BasisEntiteit
{
    public Guid OfferteId { get; set; }
    public int Volgnummer { get; set; }
    public string Bestandsnaam { get; set; } = "";
    public string ContentType { get; set; } = "";
    public string BestandPad { get; set; } = "";
}

public class Offerteregel : BasisEntiteit
{
    public Guid OfferteId { get; set; }
    public int Volgnummer { get; set; }
    public string Soort { get; set; } = "product";
    public Guid? ArtikelId { get; set; }
    public string Omschrijving { get; set; } = "";
    public string? Detail { get; set; }
    public decimal Aantal { get; set; } = 1;
    public ArtikelEenheid Eenheid { get; set; } = ArtikelEenheid.Stuk;
    public decimal Eenheidsprijs { get; set; }
    public decimal KortingBedrag { get; set; }
    // De korting zoals ingegeven: procent of bedrag (migratie 0058). KortingBedrag is
    // het toegepaste bedrag waarmee de prijsmotor rekent.
    public string KortingSoort { get; set; } = "bedrag";
    public decimal KortingWaarde { get; set; }
    public BtwTarief Btw { get; set; } = BtwTarief.P21;
    public decimal Totaal { get; set; }
    // (Sub)project waar de lijn bij hoort (0095, Tom 8 dec): leeg is het hoofdproject, anders de
    // sleutel van het subproject uit het projectvoorstel (= het id van het subproject).
    public Guid? Groep { get; set; }
}

public class Order : BasisEntiteit
{
    public Guid OfferteId { get; set; }
    public DateOnly DatumGoedkeuring { get; set; }
    public OrderStatus Status { get; set; } = OrderStatus.Aangemaakt;
    public Offerte? Offerte { get; set; }
}

public class Opvolgtaak : BasisEntiteit
{
    public OpvolgtaakType Type { get; set; }
    public Guid? OfferteId { get; set; }
    public Guid? LeadId { get; set; }
    public Guid MedewerkerId { get; set; }
    public DateOnly DueDatum { get; set; }
    public OpvolgtaakStatus Status { get; set; } = OpvolgtaakStatus.Open;
    public string? Omschrijving { get; set; }
}

public class Communicatie : BasisEntiteit
{
    // Klant of lead: een offerte verzonden vanaf een lead heeft nog geen klant (migratie 0056).
    public Guid? KlantId { get; set; }
    public Guid? LeadId { get; set; }
    public Guid? ProjectId { get; set; }
    public Guid? OfferteId { get; set; }
    public string Kanaal { get; set; } = "email";
    public string Onderwerp { get; set; } = "";
    public string? Inhoud { get; set; }
    public string? InhoudPad { get; set; }
    public DateTimeOffset VerzondenOp { get; set; }
    public CommunicatieStatus Status { get; set; } = CommunicatieStatus.Gelogd;
}

public class Notificatie : BasisEntiteit
{
    public Guid MedewerkerId { get; set; }
    public string Type { get; set; } = "";
    public string Titel { get; set; } = "";
    public string? Boodschap { get; set; }
    public string? EntiteitType { get; set; }
    public Guid? EntiteitId { get; set; }
    public DateTimeOffset? GelezenOp { get; set; }
}
