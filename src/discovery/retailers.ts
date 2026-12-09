/**
 * Established multi-brand retailers in NL/BE (registrable domains, exact match only, so look-alikes
 * such as wehkampoutlet.com never match wehkamp.nl).
 * Being on this list means "an established business, not a fake shop". It does NOT mean the
 * retailer is authorized by the brand: that stays the brand's own authorizedDomains list.
 * Add a domain only after checking it is the retailer's real site.
 */
export const KNOWN_RETAILERS = [
  // Department stores, general retail
  "wehkamp.nl", "debijenkorf.nl", "debijenkorf.be", "hema.nl", "hema.com", "blokker.nl", "action.com", "kruidvat.nl", "kruidvat.be",
  "fonq.nl", "fonq.be", "ikea.com", "decathlon.nl", "decathlon.be", "coolblue.nl", "coolblue.be", "mediamarkt.nl", "fnac.be", "vandenborre.be",
  // Fashion
  "zalando.nl", "zalando.be", "zalando.de", "zalando.fr", "zalando.at", "zalando.ch", "zalando.it", "zalando.es", "zalando.pl", "zalando.se",
  "zalando.dk", "zalando.fi", "zalando.co.uk", "zalando.ie", "aboutyou.nl", "aboutyou.de", "boozt.com", "otrium.nl", "otrium.be", "otrium.com",
  // Price comparison sites: they show every shop's product photos, sell nothing themselves
  "idealo.de", "idealo.at", "idealo.fr", "idealo.it", "idealo.es", "idealo.co.uk", "pricespy.co.uk", "prisjakt.nu", "kieskeurig.nl", "kieskeurig.be",
  "beslist.nl", "beslist.be", "tweakers.net", "geizhals.de", "geizhals.at", "billiger.de", "guenstiger.de",
  // Toys, baby, kids
  "intertoys.nl", "prenatal.nl", "babypark.nl", "baby-dump.nl", "babydeals.be", "babyplanet.nl", "dreambaby.be", "dreamland.be", "heutink.nl",
];
