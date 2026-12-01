import { COMPANY } from "@/lib/site";

export const metadata = { title: "Privacyverklaring" };

export default function Privacy() {
  const who = [COMPANY.legalName ?? COMPANY.name, COMPANY.kvk && `KvK ${COMPANY.kvk}`].filter(Boolean).join(", ");
  return (
    <main className="mx-auto max-w-2xl space-y-6 px-4 py-16 text-white/70 [&_h2]:mt-8 [&_h2]:text-white">
      <h1 className="text-4xl font-bold text-white">Privacyverklaring</h1>
      <p>
        {who} (&quot;Unfake&quot;) is verantwoordelijk voor de verwerking van de persoonsgegevens hieronder.
        {COMPANY.email && (
          <>
            {" "}Vragen of verzoeken stuur je naar <a className="link" href={`mailto:${COMPANY.email}`}>{COMPANY.email}</a>.
          </>
        )}
      </p>

      <h2>Gratis merkscan</h2>
      <p>
        Als je een gratis scan aanvraagt, bewaren we je bedrijfsnaam, website, naam (als je die invult), e-mailadres en bericht. We gebruiken
        die om de scan te doen en contact met je op te nemen, op basis van je toestemming. Om misbruik van het formulier te beperken slaan we
        een versleutelde afgeleide (hash) van je IP-adres op, nooit het IP-adres zelf. Aanvragen die niet tot een samenwerking leiden,
        verwijderen we automatisch na 12 maanden.
      </p>

      <h2>Klanten</h2>
      <p>
        Voor klanten verwerken we accountgegevens (naam, e-mailadres) om toegang te geven tot het klantportaal, en de gegevens die nodig zijn
        om namens het merk op te treden, zoals de machtiging. Dat doen we om de overeenkomst uit te voeren.
      </p>

      <h2>Onderzoek naar merkmisbruik</h2>
      <p>
        Bij het onderzoeken van websites en domeinen leggen we feiten vast over de website zelf (zoals inhoud, registratiedatum en hosting).
        Persoonsgegevens uit WHOIS- of RDAP-registraties slaan we niet op.
      </p>

      <h2>Verwerkers en opslag</h2>
      <p>
        Gegevens staan in een database in de EU (Supabase, regio Frankfurt). De website draait bij Vercel. Voor zoekopdrachten gebruiken we
        DataForSEO; daarbij sturen we alleen merknamen en zoektermen mee, geen persoonsgegevens. We verkopen geen gegevens en gebruiken geen
        advertentie-trackers.
      </p>

      <h2>Je rechten</h2>
      <p>
        Je kunt ons vragen je gegevens in te zien, te corrigeren of te verwijderen, en je toestemming intrekken. Je kunt ook een klacht indienen
        bij de Autoriteit Persoonsgegevens.
      </p>
    </main>
  );
}
