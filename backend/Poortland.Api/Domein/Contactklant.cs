using Microsoft.EntityFrameworkCore;
using Poortland.Api.Data;

namespace Poortland.Api.Domein;

// Maak klant (Tom 8 dec, 0101): een contactpersoon (bv. een architect) krijgt een eigen
// klantfiche met dezelfde gegevens en blijft contactpersoon. Die klant kan de factuur van een
// project krijgen; dat vervangt de opdrachtgever in de schermen.
public static class Contactklant
{
    public static async Task<Klant> Maak(PoortlandDbContext db, Contactpersoon persoon, Guid? door)
    {
        if (persoon.EigenKlantId is { } bestaand
            && await db.Klanten.FirstOrDefaultAsync(k => k.Id == bestaand && k.VerwijderdOp == null) is { } klant)
            return klant;
        var taal = persoon.Taal switch { "fr" => Taal.Fr, "en" => Taal.En, _ => Taal.Nl };
        klant = new Klant
        {
            Type = persoon.Type, Naam = persoon.Naam, Voornaam = persoon.Voornaam,
            Bedrijfsnaam = persoon.Type == KlantType.Bedrijf ? persoon.Bedrijfsnaam : null,
            BtwNummer = persoon.Type == KlantType.Bedrijf ? persoon.BtwNummer : null,
            BtwPlichtig = persoon.Type == KlantType.Bedrijf && !string.IsNullOrWhiteSpace(persoon.BtwNummer),
            Email = persoon.Email, Telefoon = persoon.Telefoon, Communicatietaal = taal,
            AangemaaktDoor = door
        };
        db.Klanten.Add(klant);
        // Save the client first: its id comes from the database, so linking it in the same save
        // sent an empty id and broke the foreign key (Tom 10 dec, TS-04 L32).
        await db.SaveChangesAsync();
        persoon.EigenKlantId = klant.Id;
        await db.SaveChangesAsync();
        return klant;
    }
}
