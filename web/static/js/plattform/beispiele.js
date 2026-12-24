// biome-ignore-all format: erzeugt, eine Reihe von Zahlen bleibt auf einer Zeile
// biome-ignore-all lint/suspicious/noThenProperty: «then» heisst im Rechner «danach»
// Erzeugt von web/plattform_beispiele.py aus web/plattform_beispiele.yaml. Nicht von Hand ändern.
//
// Beispiele für die Vorschau im Browser (attrappe.js) und für den Server auf dem Laptop
// (server/werkzeuge/beispiele.js). Personen und Texte sind erfunden. Die Zahlen sind echte Läufe
// des Modells, welche Fassung es war, steht in MODEL.

export const MODEL = {
 "version": "2.0.0",
 "commit": "95fcc7b606a7fe67c39871ef988d2626a3b4bc99",
 "data_as_of": "2025-12-31"
};

/** Fonds, Rente und Verlauf mit geltendem Recht, zum Vergleich. */
export const REFERENCE = {
 "card": {
  "fund_months": {
   "2050": -1.8234,
   "2070": -13.4178
  },
  "fund_low_high": {
   "2050": [-14.9207, 9.2362],
   "2070": [-60.0801, 21.683]
  },
  "pension_2050": null,
  "who_pays": {
   "2030_2050": {
    "employees": 0.0,
    "employers": 0.0,
    "federal": 0.0,
    "consumption": 0.0,
    "pensioners": 0.0,
    "other": 0.0
   },
   "2051_2070": {
    "employees": 0.0,
    "employers": 0.0,
    "federal": 0.0,
    "consumption": 0.0,
    "pensioners": 0.0,
    "other": 0.0
   }
  },
  "starts": null,
  "latest_start": null,
  "legal_path": [],
  "measures": [],
  "model": {
   "version": "2.0.0",
   "commit": "95fcc7b606a7fe67c39871ef988d2626a3b4bc99",
   "data_as_of": "2025-12-31"
  }
 },
 "runs": {
  "base": {
   "years": {
    "from": 2025,
    "to": 2070
   },
   "yearly": {
    "fund_ratio": [113.1706, 103.1559, 98.6117, 96.2191, 90.735, 87.2366, 79.9312, 75.6667, 68.4072, 63.9022, 56.3913, 51.6496, 44.4634, 39.8393, 33.708, 29.7511, 23.8273, 19.8531, 14.5811, 10.8999, 5.7915, 1.9267, -2.9022, -6.7123, -11.3693, -15.1954, -19.7875, -23.845, -28.2748, -32.3974, -36.8285, -41.3185, -46.0586, -51.2124, -56.1275, -61.4276, -66.1708, -71.6788, -76.3573, -82.0095, -86.5252, -92.209, -96.4324, -102.1715, -106.1436, -111.815]
   },
   "landmarks": {
    "fund_used_up_first": 2045,
    "fund_below_one_expenditure_first": 2027
   }
  },
  "low": {
   "years": {
    "from": 2025,
    "to": 2070
   },
   "yearly": {
    "fund_ratio": [113.1706, 102.892, 97.9323, 94.831, 88.3425, 83.4922, 74.605, 68.2731, 58.7944, 51.4745, 41.1536, 32.7961, 22.1329, 13.0209, 2.628, -6.7631, -17.4077, -27.6982, -38.5145, -49.5185, -60.6258, -72.7553, -84.4892, -97.7201, -109.877, -124.3388, -136.8918, -152.792, -166.2779, -183.3911, -197.1754, -215.7403, -229.7954, -250.2232, -265.9307, -287.9943, -303.5796, -326.9427, -343.0702, -367.8797, -384.5031, -410.7009, -427.172, -454.9157, -471.7815, -500.6671]
   },
   "landmarks": {
    "fund_used_up_first": 2039,
    "fund_below_one_expenditure_first": 2027
   }
  },
  "high": {
   "years": {
    "from": 2025,
    "to": 2070
   },
   "yearly": {
    "fund_ratio": [113.1706, 103.3654, 99.2212, 97.5234, 92.9784, 90.7508, 84.9255, 82.5753, 77.3565, 75.4309, 70.4685, 68.981, 64.863, 64.1906, 61.7626, 62.5031, 60.5676, 61.9327, 61.2506, 63.6587, 63.4288, 66.3543, 67.0831, 70.9339, 72.2388, 76.9683, 78.6012, 83.9554, 86.5286, 92.6033, 95.2784, 101.6942, 103.8449, 110.3236, 113.2773, 120.5033, 123.3681, 130.9229, 134.0547, 142.1031, 145.5793, 154.2335, 157.728, 166.9945, 170.8786, 180.6917]
   },
   "landmarks": {
    "fund_used_up_first": null,
    "fund_below_one_expenditure_first": 2027
   }
  }
 }
};

export const PEOPLE = [
 {
  "id": "beispiel-a",
  "handle": "beispielperson-a",
  "name": "Beispielperson A",
  "headline": "Professur für Volkswirtschaft, Beispiel-Hochschule",
  "speaks_for": "",
  "verification": "Person bestätigt über die Mail-Adresse der Beispiel-Hochschule, März 2027",
  "interests": [],
  "about": "Forscht zu Steuern und Sozialversicherungen. Unterrichtet öffentliche Finanzen."
 },
 {
  "id": "beispiel-b",
  "handle": "beispielperson-b",
  "name": "Beispielperson B",
  "headline": "Fachstelle Statistik, Beispiel-Amt",
  "speaks_for": "",
  "verification": "Person bestätigt über ein Gespräch, März 2027",
  "interests": [
   {
    "group": "job",
    "organisation": "Beispiel-Amt",
    "role": "Fachstelle Statistik",
    "paid": true,
    "until": null
   }
  ],
  "about": "Arbeitet seit zwanzig Jahren mit Bevölkerungszahlen."
 },
 {
  "id": "beispiel-c",
  "handle": "beispielperson-c",
  "name": "Beispielperson C",
  "headline": "Versicherungsmathematik, pensioniert",
  "speaks_for": "",
  "verification": "Person bestätigt über einen Link auf der eigenen Webseite und ein Gespräch, April 2027",
  "interests": [
   {
    "group": "interest_group",
    "organisation": "Beispiel-Verein",
    "role": "Vorstand",
    "paid": false,
    "until": null
   }
  ],
  "about": "Hat Pensionskassen berechnet und schreibt heute über die erste Säule."
 },
 {
  "id": "beispiel-d",
  "handle": "beispielperson-d",
  "name": "Beispielperson D",
  "headline": "Mitglied eines kantonalen Parlaments, Beispiel-Partei",
  "speaks_for": "",
  "verification": "Person bestätigt über die Webseite des Parlaments, März 2027",
  "interests": [
   {
    "group": "job",
    "organisation": "Beispiel-Treuhand",
    "role": "Leitung",
    "paid": true,
    "until": null
   },
   {
    "group": "board",
    "organisation": "Beispiel-Pensionskasse",
    "role": "Stiftungsrat",
    "paid": true,
    "until": null
   },
   {
    "group": "party",
    "organisation": "Beispiel-Partei",
    "role": "kantonales Parlament",
    "paid": true,
    "until": null
   }
  ],
  "about": "Führt ein kleines Treuhandbüro."
 },
 {
  "id": "beispiel-e",
  "handle": "beispielperson-e",
  "name": "Beispielperson E",
  "headline": "Leitung Sozialpolitik, Beispiel-Verband",
  "speaks_for": "Beispiel-Verband",
  "verification": "Person bestätigt über die Mail-Adresse des Beispiel-Verbands, April 2027",
  "interests": [
   {
    "group": "job",
    "organisation": "Beispiel-Verband",
    "role": "Leitung Sozialpolitik",
    "paid": true,
    "until": null
   }
  ],
  "about": "Beschäftigt sich seit zehn Jahren damit, wie Sozialwerke bezahlt werden."
 },
 {
  "id": "beispiel-f",
  "handle": "beispielperson-f",
  "name": "Beispielperson F",
  "headline": "Soziologie der Familie, Beispiel-Hochschule",
  "speaks_for": "",
  "verification": "Person bestätigt über den ORCID-Eintrag der Beispiel-Hochschule, Mai 2027",
  "interests": [],
  "about": "Untersucht, wie sich Erwerbsarbeit und Betreuung verteilen."
 },
 {
  "id": "beispiel-g",
  "handle": "beispielperson-g",
  "name": "Beispielperson G",
  "headline": "Beratung für Sozialversicherungen, Beispiel-Büro",
  "speaks_for": "",
  "verification": "Person bestätigt über die Mail-Adresse des Beispiel-Büros und die eigene Webseite, Mai 2027",
  "interests": [
   {
    "group": "job",
    "organisation": "Beispiel-Büro",
    "role": "eigenes Unternehmen",
    "paid": true,
    "until": null
   }
  ],
  "about": "Berät Gemeinden und Pensionskassen."
 }
];

/** Alle, als die man die Vorschau ansehen oder angemeldet sein kann. */
export const ACCOUNTS = [
 {
  "id": "beispiel-team",
  "name": "Beispielperson T",
  "what": "Team",
  "role": "team"
 },
 {
  "id": "beispiel-team-2",
  "name": "Beispielperson U",
  "what": "Team, zweite Person",
  "role": "team"
 },
 {
  "id": "beispiel-a",
  "name": "Beispielperson A",
  "what": "bestätigte Person mit einem Vorschlag",
  "role": "member",
  "verified": true
 },
 {
  "id": "beispiel-b",
  "name": "Beispielperson B",
  "what": "bestätigte Person mit einem Vorschlag",
  "role": "member",
  "verified": true
 },
 {
  "id": "beispiel-c",
  "name": "Beispielperson C",
  "what": "bestätigte Person mit einem Vorschlag",
  "role": "member",
  "verified": true
 },
 {
  "id": "beispiel-d",
  "name": "Beispielperson D",
  "what": "bestätigte Person mit einem Vorschlag",
  "role": "member",
  "verified": true
 },
 {
  "id": "beispiel-e",
  "name": "Beispielperson E",
  "what": "bestätigte Person mit einem Vorschlag",
  "role": "member",
  "verified": true
 },
 {
  "id": "beispiel-f",
  "name": "Beispielperson F",
  "what": "bestätigte Person mit einem Vorschlag",
  "role": "member",
  "verified": true
 },
 {
  "id": "beispiel-g",
  "name": "Beispielperson G",
  "what": "bestätigte Person mit einem Vorschlag",
  "role": "member",
  "verified": true
 },
 {
  "id": "beispiel-h",
  "name": "Beispielperson H",
  "what": "Konto, Bestätigung wartet",
  "role": "member",
  "pending": true
 },
 {
  "id": "beispiel-i",
  "name": "Beispielperson I",
  "what": "Konto, noch nicht bestätigt",
  "role": "member"
 },
 {
  "id": "beispiel-j",
  "name": "Beispielperson J",
  "what": "gesperrt",
  "role": "member",
  "blocked": true
 }
];

/** Veröffentlichte Vorschläge, einer je Person. Die ersten sechs sind kurz, der letzte ist eine ganze Begründung. */
export const PROPOSALS = [
 {
  "code": "K7M2QX",
  "owner": "beispiel-a",
  "title": "Die Kosten auf alle verteilen",
  "summary": "Ab 2030 etwas höhere Lohnbeiträge und Mehrwertsteuer, dafür steigen die Renten etwas langsamer.",
  "kind": "proposal",
  "editions": [
   {
    "number": 1,
    "published_at": "2027-03-02T09:00:00.000Z",
    "change_note": ""
   },
   {
    "number": 2,
    "published_at": "2027-03-12T09:00:00.000Z",
    "change_note": "Gewicht der Löhne 40 statt 30 Prozent"
   }
  ],
  "content": {
   "format": 1,
   "settings": {
    "scenario": "base",
    "values": {
     "contribution_rate_employee": {
      "reform": {
       "value": 0.0455,
       "start": 2030
      }
     },
     "contribution_rate_employer": {
      "reform": {
       "value": 0.0455,
       "start": 2030
      }
     },
     "vat_ahv_standard_rate_points": {
      "reform": {
       "value": 1.9,
       "start": 2030
      }
     },
     "pension_index_wage_weight": {
      "reform": {
       "value": 0.4,
       "start": 2030
      }
     }
    }
   },
   "model": {
    "version": "2.0.0",
    "commit": "95fcc7b606a7fe67c39871ef988d2626a3b4bc99",
    "data_as_of": "2025-12-31"
   },
   "summary": "Ab 2030 etwas höhere Lohnbeiträge und Mehrwertsteuer, dafür steigen die Renten etwas langsamer.",
   "goal": {
    "text": "Niemand soll die Last allein tragen. Alle, die arbeiten, einkaufen oder eine Rente beziehen, leisten einen kleinen Teil.",
    "tests": [],
    "why": "",
    "evidence": []
   },
   "steps": [
    {
     "id": "m1",
     "title": "Lohnbeitrag je 4,55 statt 4,35 Prozent",
     "levers": [
      "contribution_rate_employee",
      "contribution_rate_employer"
     ],
     "why": "Lohnbeiträge treffen nur Erwerbstätige. Darum bleibt dieser Schritt klein.",
     "alternatives": [],
     "evidence": [
      "b1"
     ],
     "affected": ""
    },
    {
     "id": "m2",
     "title": "Mehrwertsteuer für die AHV 1,9 statt 1,4 Punkte",
     "levers": [
      "vat_ahv_standard_rate_points"
     ],
     "why": "Die Mehrwertsteuer zahlen auch Pensionierte.",
     "alternatives": [],
     "evidence": [
      "b1"
     ],
     "affected": ""
    },
    {
     "id": "m3",
     "title": "Renten folgen den Löhnen zu 40 statt 50 Prozent",
     "levers": [
      "pension_index_wage_weight"
     ],
     "why": "Zusammen bleibt jeder einzelne Schritt klein.",
     "alternatives": [],
     "evidence": [
      "b1"
     ],
     "affected": ""
    }
   ],
   "evidence": [
    {
     "id": "b1",
     "ref": "text",
     "short": "Beispielquelle",
     "at": "Seite 12",
     "kind": "other",
     "says": "Hier steht, was die Quelle sagt.",
     "certainty": 2,
     "because": "Beispiel"
    }
   ],
   "side_effects": [],
   "objections": [
    {
     "id": "g1",
     "step": "m1",
     "text": "Die Mehrwertsteuer trifft tiefe Einkommen stärker.",
     "evidence": [],
     "answer": ""
    },
    {
     "id": "g2",
     "step": "m1",
     "text": "Höhere Beiträge machen Arbeit teurer.",
     "evidence": [],
     "answer": ""
    }
   ],
   "assumptions": [],
   "open": [
    {
     "id": "o1",
     "text": "Ob es für tiefe Einkommen einen Ausgleich braucht, lässt dieser Vorschlag offen."
    }
   ],
   "turning_point": ""
  },
  "card": {
   "fund_months": {
    "2050": 15.8172,
    "2070": 27.7276
   },
   "fund_low_high": {
    "2050": [2.4671, 27.0813],
    "2070": [-18.5443, 62.5034]
   },
   "pension_2050": -24.03,
   "who_pays": {
    "2030_2050": {
     "employees": 1.160863,
     "employers": 1.160863,
     "federal": -0.101256,
     "consumption": 2.150014,
     "pensioners": 0.501265,
     "other": 0.0
    },
    "2051_2070": {
     "employees": 1.505213,
     "employers": 1.505213,
     "federal": -0.368479,
     "consumption": 2.805978,
     "pensioners": 1.824154,
     "other": 0.0
    }
   },
   "starts": 2030,
   "latest_start": 2030,
   "legal_path": [
    "law",
    "constitution"
   ],
   "measures": [
    "contribution_rate_employee",
    "contribution_rate_employer",
    "pension_index_wage_weight",
    "vat_ahv_standard_rate_points"
   ],
   "model": {
    "version": "2.0.0",
    "commit": "95fcc7b606a7fe67c39871ef988d2626a3b4bc99",
    "data_as_of": "2025-12-31"
   }
  },
  "result": {
   "model": {
    "version": "2.0.0",
    "commit": "95fcc7b606a7fe67c39871ef988d2626a3b4bc99",
    "data_as_of": "2025-12-31"
   },
   "runs": {
    "base": {
     "years": {
      "from": 2025,
      "to": 2070
     },
     "yearly": {
      "fund_ratio": [113.1706, 103.1559, 98.6117, 96.2191, 90.735, 92.6214, 91.1967, 93.0727, 91.5124, 93.3133, 91.9068, 93.9993, 93.1356, 95.9913, 95.5336, 99.1977, 100.0406, 104.4873, 105.5779, 110.6582, 112.0138, 117.2923, 118.2415, 123.7387, 125.632, 131.8096, 133.6211, 140.1671, 142.179, 148.8732, 150.3073, 156.8247, 158.5227, 165.3243, 167.0312, 174.4217, 176.3983, 184.108, 185.7764, 193.8294, 196.451, 205.2226, 207.9494, 217.5062, 220.8225, 231.0631]
     },
     "landmarks": {
      "fund_used_up_first": null,
      "fund_below_one_expenditure_first": 2027
     }
    },
    "low": {
     "years": {
      "from": 2025,
      "to": 2070
     },
     "yearly": {
      "fund_ratio": [113.1706, 102.892, 97.9323, 94.831, 88.3425, 88.7993, 85.7131, 85.4374, 81.5799, 80.4796, 76.1316, 74.5045, 69.9968, 68.2439, 63.5368, 61.6647, 57.4543, 55.4633, 50.9443, 48.5996, 43.7183, 40.6206, 34.8933, 30.9216, 25.0596, 20.559, 14.1427, 8.8176, 1.8768, -4.3987, -12.146, -19.6185, -27.9624, -36.3214, -45.0802, -54.215, -63.1977, -72.9859, -82.1315, -92.6737, -102.0482, -113.0349, -122.2498, -133.6942, -142.7939, -154.5362]
     },
     "landmarks": {
      "fund_used_up_first": 2052,
      "fund_below_one_expenditure_first": 2027
     }
    },
    "high": {
     "years": {
      "from": 2025,
      "to": 2070
     },
     "yearly": {
      "fund_ratio": [113.1706, 103.3654, 99.2212, 97.5234, 92.9784, 96.2056, 96.3321, 100.1977, 100.7477, 105.2045, 106.4614, 111.8916, 114.2286, 121.1241, 124.3372, 132.7683, 137.8789, 147.7522, 153.4754, 164.7258, 171.1698, 183.3243, 189.6282, 202.8305, 210.9097, 225.6771, 233.9364, 249.9181, 258.8433, 275.7105, 284.1047, 301.441, 310.6032, 328.9176, 338.1923, 357.8607, 367.4846, 387.9243, 396.8648, 418.1354, 428.639, 451.1435, 461.3611, 485.1712, 496.0202, 520.8614]
     },
     "landmarks": {
      "fund_used_up_first": null,
      "fund_below_one_expenditure_first": 2027
     }
    }
   },
   "without": {
    "base": {
     "years": {
      "from": 2025,
      "to": 2070
     },
     "yearly": {
      "fund_ratio": [113.1706, 103.1559, 98.6117, 96.2191, 90.735, 87.2366, 79.9312, 75.6667, 68.4072, 63.9022, 56.3913, 51.6496, 44.4634, 39.8393, 33.708, 29.7511, 23.8273, 19.8531, 14.5811, 10.8999, 5.7915, 1.9267, -2.9022, -6.7123, -11.3693, -15.1954, -19.7875, -23.845, -28.2748, -32.3974, -36.8285, -41.3185, -46.0586, -51.2124, -56.1275, -61.4276, -66.1708, -71.6788, -76.3573, -82.0095, -86.5252, -92.209, -96.4324, -102.1715, -106.1436, -111.815]
     },
     "landmarks": {
      "fund_used_up_first": 2045,
      "fund_below_one_expenditure_first": 2027
     }
    },
    "low": {
     "years": {
      "from": 2025,
      "to": 2070
     },
     "yearly": {
      "fund_ratio": [113.1706, 102.892, 97.9323, 94.831, 88.3425, 83.4922, 74.605, 68.2731, 58.7944, 51.4745, 41.1536, 32.7961, 22.1329, 13.0209, 2.628, -6.7631, -17.4077, -27.6982, -38.5145, -49.5185, -60.6258, -72.7553, -84.4892, -97.7201, -109.877, -124.3388, -136.8918, -152.792, -166.2779, -183.3911, -197.1754, -215.7403, -229.7954, -250.2232, -265.9307, -287.9943, -303.5796, -326.9427, -343.0702, -367.8797, -384.5031, -410.7009, -427.172, -454.9157, -471.7815, -500.6671]
     },
     "landmarks": {
      "fund_used_up_first": 2039,
      "fund_below_one_expenditure_first": 2027
     }
    },
    "high": {
     "years": {
      "from": 2025,
      "to": 2070
     },
     "yearly": {
      "fund_ratio": [113.1706, 103.3654, 99.2212, 97.5234, 92.9784, 90.7508, 84.9255, 82.5753, 77.3565, 75.4309, 70.4685, 68.981, 64.863, 64.1906, 61.7626, 62.5031, 60.5676, 61.9327, 61.2506, 63.6587, 63.4288, 66.3543, 67.0831, 70.9339, 72.2388, 76.9683, 78.6012, 83.9554, 86.5286, 92.6033, 95.2784, 101.6942, 103.8449, 110.3236, 113.2773, 120.5033, 123.3681, 130.9229, 134.0547, 142.1031, 145.5793, 154.2335, 157.728, 166.9945, 170.8786, 180.6917]
     },
     "landmarks": {
      "fund_used_up_first": null,
      "fund_below_one_expenditure_first": 2027
     }
    }
   },
   "effects": [
    {
     "step": "m1",
     "by_year": {
      "2050": 69.6642,
      "2070": 151.5339
     },
     "who_pays": {
      "2030_2050": {
       "employees": 1.160863,
       "employers": 1.160863,
       "federal": 0.0,
       "consumption": 0.0,
       "pensioners": 0.0,
       "other": 0.0
      },
      "2051_2070": {
       "employees": 1.505213,
       "employers": 1.505213,
       "federal": 0.0,
       "consumption": 0.0,
       "pensioners": 0.0,
       "other": 0.0
      }
     },
     "legal": {
      "path": "law",
      "articles": [
       "Art. 5 und 13 AHVG"
      ]
     }
    },
    {
     "step": "m2",
     "by_year": {
      "2050": 64.6491,
      "2070": 141.2491
     },
     "who_pays": {
      "2030_2050": {
       "employees": 0.0,
       "employers": 0.0,
       "federal": 0.0,
       "consumption": 2.150014,
       "pensioners": 0.0,
       "other": 0.0
      },
      "2051_2070": {
       "employees": 0.0,
       "employers": 0.0,
       "federal": 0.0,
       "consumption": 2.805978,
       "pensioners": 0.0,
       "other": 0.0
      }
     },
     "legal": {
      "path": "constitution",
      "articles": [
       "Art. 130 BV"
      ]
     }
    },
    {
     "step": "m3",
     "by_year": {
      "2050": 11.196,
      "2070": 44.6384
     },
     "who_pays": {
      "2030_2050": {
       "employees": 0.0,
       "employers": 0.0,
       "federal": -0.101256,
       "consumption": 0.0,
       "pensioners": 0.501265,
       "other": 0.0
      },
      "2051_2070": {
       "employees": 0.0,
       "employers": 0.0,
       "federal": -0.368479,
       "consumption": 0.0,
       "pensioners": 1.824154,
       "other": 0.0
      }
     },
     "legal": {
      "path": "law",
      "articles": [
       "Art. 33ter AHVG"
      ]
     }
    },
    {
     "step": "together",
     "by_year": {
      "2050": 1.4957,
      "2070": 5.4568
     }
    }
   ],
   "who_pays": {
    "2030_2050": {
     "employees": 1.160863,
     "employers": 1.160863,
     "federal": -0.101256,
     "consumption": 2.150014,
     "pensioners": 0.501265,
     "other": 0.0
    },
    "2051_2070": {
     "employees": 1.505213,
     "employers": 1.505213,
     "federal": -0.368479,
     "consumption": 2.805978,
     "pensioners": 1.824154,
     "other": 0.0
    }
   },
   "pension": {
    "2030": {
     "with": 1959.809,
     "without": 1959.809
    },
    "2040": {
     "with": 1989.715,
     "without": 1996.415
    },
    "2050": {
     "with": 2024.513,
     "without": 2048.543
    },
    "2070": {
     "with": 2161.689,
     "without": 2216.102
    }
   },
   "placeholders": {},
   "turning_points": {},
   "computed_at": "2027-03-12T09:00:00.000Z"
  }
 },
 {
  "code": "R4TW8H",
  "owner": "beispiel-b",
  "title": "Länger arbeiten: 66, später 67",
  "summary": "Das Rentenalter steigt ab 2030 in kleinen Schritten auf 66 und ab 2036 auf 67.",
  "kind": "proposal",
  "editions": [
   {
    "number": 1,
    "published_at": "2027-04-28T09:00:00.000Z",
    "change_note": ""
   }
  ],
  "content": {
   "format": 1,
   "settings": {
    "scenario": "base",
    "values": {
     "reference_age_men": {
      "reform": {
       "value": 66,
       "start": 2030,
       "per_year": 0.25,
       "then": [
        {
         "value": 67,
         "start": 2036,
         "per_year": 0.25
        }
       ]
      }
     },
     "reference_age_women": {
      "reform": {
       "value": 66,
       "start": 2030,
       "per_year": 0.25,
       "then": [
        {
         "value": 67,
         "start": 2036,
         "per_year": 0.25
        }
       ]
      }
     }
    }
   },
   "model": {
    "version": "2.0.0",
    "commit": "95fcc7b606a7fe67c39871ef988d2626a3b4bc99",
    "data_as_of": "2025-12-31"
   },
   "summary": "Das Rentenalter steigt ab 2030 in kleinen Schritten auf 66 und ab 2036 auf 67.",
   "goal": {
    "text": "Wer länger lebt, soll auch etwas länger arbeiten.",
    "tests": [],
    "why": "",
    "evidence": []
   },
   "steps": [
    {
     "id": "m1",
     "title": "Rentenalter 66 ab 2033, 67 ab 2039",
     "levers": [
      "reference_age_men",
      "reference_age_women"
     ],
     "why": "Jeder Schritt sind drei Monate pro Jahrgang. So bleibt Zeit zum Planen.",
     "alternatives": [],
     "evidence": [
      "b1"
     ],
     "affected": ""
    }
   ],
   "evidence": [
    {
     "id": "b1",
     "ref": "text",
     "short": "Beispielquelle",
     "at": "Seite 12",
     "kind": "other",
     "says": "Hier steht, was die Quelle sagt.",
     "certainty": 2,
     "because": "Beispiel"
    }
   ],
   "side_effects": [],
   "objections": [
    {
     "id": "g1",
     "step": "m1",
     "text": "Menschen mit schwerer Arbeit halten oft nicht bis 67 durch.",
     "evidence": [],
     "answer": ""
    }
   ],
   "assumptions": [],
   "open": [
    {
     "id": "o1",
     "text": "Eine Lösung für körperlich harte Berufe fehlt hier."
    }
   ],
   "turning_point": ""
  },
  "card": {
   "fund_months": {
    "2050": 15.269,
    "2070": 29.6604
   },
   "fund_low_high": {
    "2050": [1.9343, 26.4801],
    "2070": [-15.7635, 63.6124]
   },
   "pension_2050": -4.663,
   "who_pays": {
    "2030_2050": {
     "employees": 0.374254,
     "employers": 0.374254,
     "federal": -0.957667,
     "consumption": 0.005598,
     "pensioners": 4.740923,
     "other": 0.000287
    },
    "2051_2070": {
     "employees": 0.65604,
     "employers": 0.65604,
     "federal": -1.682759,
     "consumption": 0.026569,
     "pensioners": 8.330488,
     "other": 0.00136
    }
   },
   "starts": 2030,
   "latest_start": 2036,
   "legal_path": [
    "law"
   ],
   "measures": [
    "reference_age_men",
    "reference_age_women"
   ],
   "model": {
    "version": "2.0.0",
    "commit": "95fcc7b606a7fe67c39871ef988d2626a3b4bc99",
    "data_as_of": "2025-12-31"
   }
  },
  "result": {
   "model": {
    "version": "2.0.0",
    "commit": "95fcc7b606a7fe67c39871ef988d2626a3b4bc99",
    "data_as_of": "2025-12-31"
   },
   "runs": {
    "base": {
     "years": {
      "from": 2025,
      "to": 2070
     },
     "yearly": {
      "fund_ratio": [113.1706, 103.1934, 98.7371, 96.4691, 91.1579, 88.936, 84.3483, 83.8103, 80.9513, 81.1662, 77.4829, 77.2601, 74.7314, 76.8405, 77.5235, 82.4378, 83.9905, 89.0739, 91.3871, 97.4369, 99.8199, 106.2922, 109.4199, 116.4809, 119.5858, 127.2414, 130.2074, 138.1961, 141.9121, 150.4074, 153.7273, 162.1597, 164.3978, 172.5597, 175.4494, 184.1551, 186.749, 195.7545, 198.4459, 207.6605, 210.5634, 220.3039, 222.9061, 233.1024, 236.2369, 247.17]
     },
     "landmarks": {
      "fund_used_up_first": null,
      "fund_below_one_expenditure_first": 2027
     }
    },
    "low": {
     "years": {
      "from": 2025,
      "to": 2070
     },
     "yearly": {
      "fund_ratio": [113.1706, 102.9322, 98.0677, 95.1042, 88.8097, 85.2554, 79.0842, 76.4618, 71.3372, 68.7049, 62.2305, 58.4169, 52.3474, 49.7669, 45.9178, 45.0299, 41.6235, 40.2699, 36.9329, 35.527, 31.7936, 29.8196, 25.9509, 23.5195, 19.141, 16.119, 11.1417, 7.2815, 1.9647, -2.5787, -8.5433, -14.0922, -20.9251, -27.6847, -35.0858, -42.6217, -50.382, -58.698, -66.751, -75.7624, -84.0469, -93.6621, -101.9803, -112.2188, -120.6503, -131.3627]
     },
     "landmarks": {
      "fund_used_up_first": 2052,
      "fund_below_one_expenditure_first": 2027
     }
    },
    "high": {
     "years": {
      "from": 2025,
      "to": 2070
     },
     "yearly": {
      "fund_ratio": [113.1706, 103.4022, 99.344, 97.7664, 93.385, 92.4281, 89.3319, 90.7325, 89.9615, 92.7908, 91.6435, 94.6547, 95.2405, 101.4616, 106.0544, 115.9505, 121.6637, 132.1563, 139.1149, 151.3329, 158.6625, 172.0223, 180.7315, 195.4672, 204.4826, 220.6677, 229.7839, 247.1168, 257.7359, 276.3578, 286.6383, 305.782, 314.627, 334.0425, 344.3412, 365.0521, 374.7739, 396.2961, 406.1807, 428.2847, 438.4292, 461.5743, 470.946, 494.974, 504.9697, 530.1033]
     },
     "landmarks": {
      "fund_used_up_first": null,
      "fund_below_one_expenditure_first": 2027
     }
    }
   },
   "without": {
    "base": {
     "years": {
      "from": 2025,
      "to": 2070
     },
     "yearly": {
      "fund_ratio": [113.1706, 103.1559, 98.6117, 96.2191, 90.735, 87.2366, 79.9312, 75.6667, 68.4072, 63.9022, 56.3913, 51.6496, 44.4634, 39.8393, 33.708, 29.7511, 23.8273, 19.8531, 14.5811, 10.8999, 5.7915, 1.9267, -2.9022, -6.7123, -11.3693, -15.1954, -19.7875, -23.845, -28.2748, -32.3974, -36.8285, -41.3185, -46.0586, -51.2124, -56.1275, -61.4276, -66.1708, -71.6788, -76.3573, -82.0095, -86.5252, -92.209, -96.4324, -102.1715, -106.1436, -111.815]
     },
     "landmarks": {
      "fund_used_up_first": 2045,
      "fund_below_one_expenditure_first": 2027
     }
    },
    "low": {
     "years": {
      "from": 2025,
      "to": 2070
     },
     "yearly": {
      "fund_ratio": [113.1706, 102.892, 97.9323, 94.831, 88.3425, 83.4922, 74.605, 68.2731, 58.7944, 51.4745, 41.1536, 32.7961, 22.1329, 13.0209, 2.628, -6.7631, -17.4077, -27.6982, -38.5145, -49.5185, -60.6258, -72.7553, -84.4892, -97.7201, -109.877, -124.3388, -136.8918, -152.792, -166.2779, -183.3911, -197.1754, -215.7403, -229.7954, -250.2232, -265.9307, -287.9943, -303.5796, -326.9427, -343.0702, -367.8797, -384.5031, -410.7009, -427.172, -454.9157, -471.7815, -500.6671]
     },
     "landmarks": {
      "fund_used_up_first": 2039,
      "fund_below_one_expenditure_first": 2027
     }
    },
    "high": {
     "years": {
      "from": 2025,
      "to": 2070
     },
     "yearly": {
      "fund_ratio": [113.1706, 103.3654, 99.2212, 97.5234, 92.9784, 90.7508, 84.9255, 82.5753, 77.3565, 75.4309, 70.4685, 68.981, 64.863, 64.1906, 61.7626, 62.5031, 60.5676, 61.9327, 61.2506, 63.6587, 63.4288, 66.3543, 67.0831, 70.9339, 72.2388, 76.9683, 78.6012, 83.9554, 86.5286, 92.6033, 95.2784, 101.6942, 103.8449, 110.3236, 113.2773, 120.5033, 123.3681, 130.9229, 134.0547, 142.1031, 145.5793, 154.2335, 157.728, 166.9945, 170.8786, 180.6917]
     },
     "landmarks": {
      "fund_used_up_first": null,
      "fund_below_one_expenditure_first": 2027
     }
    }
   },
   "effects": [
    {
     "step": "m1",
     "by_year": {
      "2050": 142.4368,
      "2070": 358.9851
     },
     "who_pays": {
      "2030_2050": {
       "employees": 0.374254,
       "employers": 0.374254,
       "federal": -0.957667,
       "consumption": 0.005598,
       "pensioners": 4.740923,
       "other": 0.000287
      },
      "2051_2070": {
       "employees": 0.65604,
       "employers": 0.65604,
       "federal": -1.682759,
       "consumption": 0.026569,
       "pensioners": 8.330488,
       "other": 0.00136
      }
     },
     "legal": {
      "path": "law",
      "articles": [
       "Art. 21 AHVG"
      ]
     }
    },
    {
     "step": "together",
     "by_year": {
      "2050": -0.0,
      "2070": -0.0
     }
    }
   ],
   "who_pays": {
    "2030_2050": {
     "employees": 0.374254,
     "employers": 0.374254,
     "federal": -0.957667,
     "consumption": 0.005598,
     "pensioners": 4.740923,
     "other": 0.000287
    },
    "2051_2070": {
     "employees": 0.65604,
     "employers": 0.65604,
     "federal": -1.682759,
     "consumption": 0.026569,
     "pensioners": 8.330488,
     "other": 0.00136
    }
   },
   "pension": {
    "2030": {
     "with": 1960.548,
     "without": 1959.809
    },
    "2040": {
     "with": 2001.258,
     "without": 1996.415
    },
    "2050": {
     "with": 2043.879,
     "without": 2048.543
    },
    "2070": {
     "with": 2201.911,
     "without": 2216.102
    }
   },
   "placeholders": {},
   "turning_points": {},
   "computed_at": "2027-04-28T09:00:00.000Z"
  }
 },
 {
  "code": "N9CF3P",
  "owner": "beispiel-c",
  "title": "Volle Renten für Ehepaare, bezahlt mit Lohnbeiträgen",
  "summary": "Ehepaare bekommen ab 2030 zwei volle Renten. Dafür steigen die Lohnbeiträge.",
  "kind": "proposal",
  "editions": [
   {
    "number": 1,
    "published_at": "2027-04-09T09:00:00.000Z",
    "change_note": ""
   }
  ],
  "content": {
   "format": 1,
   "settings": {
    "scenario": "base",
    "values": {
     "couple_pension_cap_factor": {
      "reform": {
       "value": 2,
       "start": 2030
      }
     },
     "contribution_rate_employee": {
      "reform": {
       "value": 0.049,
       "start": 2030
      }
     },
     "contribution_rate_employer": {
      "reform": {
       "value": 0.049,
       "start": 2030
      }
     }
    }
   },
   "model": {
    "version": "2.0.0",
    "commit": "95fcc7b606a7fe67c39871ef988d2626a3b4bc99",
    "data_as_of": "2025-12-31"
   },
   "summary": "Ehepaare bekommen ab 2030 zwei volle Renten. Dafür steigen die Lohnbeiträge.",
   "goal": {
    "text": "Ehepaare sollen gleich viel Rente bekommen wie zwei Unverheiratete.",
    "tests": [],
    "why": "",
    "evidence": []
   },
   "steps": [
    {
     "id": "m1",
     "title": "Ehepaare zusammen bis 200 statt 150 Prozent der Höchstrente",
     "levers": [
      "couple_pension_cap_factor"
     ],
     "why": "Zwei Menschen haben zweimal Beiträge bezahlt.",
     "alternatives": [],
     "evidence": [
      "b1"
     ],
     "affected": ""
    },
    {
     "id": "m2",
     "title": "Lohnbeitrag je 4,90 statt 4,35 Prozent",
     "levers": [
      "contribution_rate_employee",
      "contribution_rate_employer"
     ],
     "why": "Wer mehr Leistung will, soll sagen, wer sie bezahlt.",
     "alternatives": [],
     "evidence": [
      "b1"
     ],
     "affected": ""
    }
   ],
   "evidence": [
    {
     "id": "b1",
     "ref": "text",
     "short": "Beispielquelle",
     "at": "Seite 12",
     "kind": "other",
     "says": "Hier steht, was die Quelle sagt.",
     "certainty": 2,
     "because": "Beispiel"
    }
   ],
   "side_effects": [],
   "objections": [
    {
     "id": "g1",
     "step": "m1",
     "text": "Verwitwete und Geschiedene haben nichts davon, zahlen aber mit.",
     "evidence": [],
     "answer": ""
    }
   ],
   "assumptions": [],
   "open": [
    {
     "id": "o1",
     "text": "Ob die Vorteile der Ehe bei der Witwenrente bleiben sollen."
    }
   ],
   "turning_point": ""
  },
  "card": {
   "fund_months": {
    "2050": 7.7436,
    "2070": 8.0284
   },
   "fund_low_high": {
    "2050": [-5.6706, 19.0919],
    "2070": [-38.608, 43.0302]
   },
   "pension_2050": 128.366,
   "who_pays": {
    "2030_2050": {
     "employees": 3.192374,
     "employers": 3.192374,
     "federal": 0.906526,
     "consumption": 0.0,
     "pensioners": -4.487752,
     "other": 0.0
    },
    "2051_2070": {
     "employees": 4.139337,
     "employers": 4.139337,
     "federal": 1.163508,
     "consumption": 0.0,
     "pensioners": -5.759942,
     "other": 0.0
    }
   },
   "starts": 2030,
   "latest_start": 2030,
   "legal_path": [
    "law"
   ],
   "measures": [
    "contribution_rate_employee",
    "contribution_rate_employer",
    "couple_pension_cap_factor"
   ],
   "model": {
    "version": "2.0.0",
    "commit": "95fcc7b606a7fe67c39871ef988d2626a3b4bc99",
    "data_as_of": "2025-12-31"
   }
  },
  "result": {
   "model": {
    "version": "2.0.0",
    "commit": "95fcc7b606a7fe67c39871ef988d2626a3b4bc99",
    "data_as_of": "2025-12-31"
   },
   "runs": {
    "base": {
     "years": {
      "from": 2025,
      "to": 2070
     },
     "yearly": {
      "fund_ratio": [113.1706, 103.1559, 98.6117, 96.2191, 90.735, 85.7292, 82.231, 81.7427, 78.1061, 77.4873, 73.4973, 72.7991, 69.1238, 68.7748, 66.3284, 66.9298, 64.4699, 65.1819, 63.5175, 64.7206, 62.9602, 64.0564, 62.7346, 64.1354, 62.8893, 64.5302, 63.1575, 64.7725, 63.8093, 65.4901, 64.2357, 65.6693, 63.7485, 64.7909, 63.2754, 64.5773, 62.9636, 64.2311, 62.7507, 64.1462, 62.9169, 64.575, 63.4678, 65.4141, 64.6636, 66.9034]
     },
     "landmarks": {
      "fund_used_up_first": null,
      "fund_below_one_expenditure_first": 2027
     }
    },
    "low": {
     "years": {
      "from": 2025,
      "to": 2070
     },
     "yearly": {
      "fund_ratio": [113.1706, 102.892, 97.9323, 94.831, 88.3425, 82.0285, 76.8381, 74.1639, 68.186, 64.6138, 57.6804, 53.2081, 45.9105, 40.8968, 34.0298, 29.0107, 21.7025, 15.9344, 8.6112, 2.3406, -5.5079, -12.8254, -21.1435, -29.3054, -38.1237, -47.2548, -56.6421, -66.9939, -77.0577, -88.4738, -99.0932, -111.8135, -123.0141, -137.2775, -149.5184, -164.9581, -177.2717, -193.7625, -206.4803, -224.0509, -237.0874, -255.641, -268.5804, -288.1995, -301.3241, -321.7334]
     },
     "landmarks": {
      "fund_used_up_first": 2043,
      "fund_below_one_expenditure_first": 2027
     }
    },
    "high": {
     "years": {
      "from": 2025,
      "to": 2070
     },
     "yearly": {
      "fund_ratio": [113.1706, 103.3654, 99.2212, 97.5234, 92.9784, 89.2036, 87.2895, 88.8268, 87.3442, 89.4322, 88.1116, 90.8094, 90.3294, 94.0851, 95.4756, 100.9358, 102.5768, 108.7774, 111.8127, 119.2543, 122.4693, 130.4962, 134.8164, 144.0092, 148.7891, 159.0995, 163.9851, 175.1051, 181.1601, 193.1039, 198.9368, 211.3061, 216.204, 228.8582, 235.0999, 248.8397, 254.6469, 268.8253, 274.9168, 289.7817, 296.2388, 311.9214, 318.1504, 334.6946, 341.353, 358.5848]
     },
     "landmarks": {
      "fund_used_up_first": null,
      "fund_below_one_expenditure_first": 2027
     }
    }
   },
   "without": {
    "base": {
     "years": {
      "from": 2025,
      "to": 2070
     },
     "yearly": {
      "fund_ratio": [113.1706, 103.1559, 98.6117, 96.2191, 90.735, 87.2366, 79.9312, 75.6667, 68.4072, 63.9022, 56.3913, 51.6496, 44.4634, 39.8393, 33.708, 29.7511, 23.8273, 19.8531, 14.5811, 10.8999, 5.7915, 1.9267, -2.9022, -6.7123, -11.3693, -15.1954, -19.7875, -23.845, -28.2748, -32.3974, -36.8285, -41.3185, -46.0586, -51.2124, -56.1275, -61.4276, -66.1708, -71.6788, -76.3573, -82.0095, -86.5252, -92.209, -96.4324, -102.1715, -106.1436, -111.815]
     },
     "landmarks": {
      "fund_used_up_first": 2045,
      "fund_below_one_expenditure_first": 2027
     }
    },
    "low": {
     "years": {
      "from": 2025,
      "to": 2070
     },
     "yearly": {
      "fund_ratio": [113.1706, 102.892, 97.9323, 94.831, 88.3425, 83.4922, 74.605, 68.2731, 58.7944, 51.4745, 41.1536, 32.7961, 22.1329, 13.0209, 2.628, -6.7631, -17.4077, -27.6982, -38.5145, -49.5185, -60.6258, -72.7553, -84.4892, -97.7201, -109.877, -124.3388, -136.8918, -152.792, -166.2779, -183.3911, -197.1754, -215.7403, -229.7954, -250.2232, -265.9307, -287.9943, -303.5796, -326.9427, -343.0702, -367.8797, -384.5031, -410.7009, -427.172, -454.9157, -471.7815, -500.6671]
     },
     "landmarks": {
      "fund_used_up_first": 2039,
      "fund_below_one_expenditure_first": 2027
     }
    },
    "high": {
     "years": {
      "from": 2025,
      "to": 2070
     },
     "yearly": {
      "fund_ratio": [113.1706, 103.3654, 99.2212, 97.5234, 92.9784, 90.7508, 84.9255, 82.5753, 77.3565, 75.4309, 70.4685, 68.981, 64.863, 64.1906, 61.7626, 62.5031, 60.5676, 61.9327, 61.2506, 63.6587, 63.4288, 66.3543, 67.0831, 70.9339, 72.2388, 76.9683, 78.6012, 83.9554, 86.5286, 92.6033, 95.2784, 101.6942, 103.8449, 110.3236, 113.2773, 120.5033, 123.3681, 130.9229, 134.0547, 142.1031, 145.5793, 154.2335, 157.728, 166.9945, 170.8786, 180.6917]
     },
     "landmarks": {
      "fund_used_up_first": null,
      "fund_below_one_expenditure_first": 2027
     }
    }
   },
   "effects": [
    {
     "step": "m1",
     "by_year": {
      "2050": -101.7426,
      "2070": -216.1093
     },
     "who_pays": {
      "2030_2050": {
       "employees": 0.0,
       "employers": 0.0,
       "federal": 0.906526,
       "consumption": 0.0,
       "pensioners": -4.487752,
       "other": 0.0
      },
      "2051_2070": {
       "employees": 0.0,
       "employers": 0.0,
       "federal": 1.163508,
       "consumption": 0.0,
       "pensioners": -5.759942,
       "other": 0.0
      }
     },
     "legal": {
      "path": "law",
      "articles": [
       "Art. 35 AHVG"
      ]
     }
    },
    {
     "step": "m2",
     "by_year": {
      "2050": 191.4766,
      "2070": 414.3697
     },
     "who_pays": {
      "2030_2050": {
       "employees": 3.192374,
       "employers": 3.192374,
       "federal": 0.0,
       "consumption": 0.0,
       "pensioners": 0.0,
       "other": 0.0
      },
      "2051_2070": {
       "employees": 4.139337,
       "employers": 4.139337,
       "federal": 0.0,
       "consumption": 0.0,
       "pensioners": 0.0,
       "other": 0.0
      }
     },
     "legal": {
      "path": "law",
      "articles": [
       "Art. 5 und 13 AHVG"
      ]
     }
    },
    {
     "step": "together",
     "by_year": {
      "2050": -10.0084,
      "2070": -19.5419
     }
    }
   ],
   "who_pays": {
    "2030_2050": {
     "employees": 3.192374,
     "employers": 3.192374,
     "federal": 0.906526,
     "consumption": 0.0,
     "pensioners": -4.487752,
     "other": 0.0
    },
    "2051_2070": {
     "employees": 4.139337,
     "employers": 4.139337,
     "federal": 1.163508,
     "consumption": 0.0,
     "pensioners": -5.759942,
     "other": 0.0
    }
   },
   "pension": {
    "2030": {
     "with": 2085.168,
     "without": 1959.809
    },
    "2040": {
     "with": 2121.068,
     "without": 1996.415
    },
    "2050": {
     "with": 2176.909,
     "without": 2048.543
    },
    "2070": {
     "with": 2355.382,
     "without": 2216.102
    }
   },
   "placeholders": {},
   "turning_points": {},
   "computed_at": "2027-04-09T09:00:00.000Z"
  }
 },
 {
  "code": "H6XV2D",
  "owner": "beispiel-d",
  "title": "Renten näher an den Preisen, 45 Beitragsjahre",
  "summary": "Die Renten folgen ab 2030 stärker den Preisen, und eine volle Rente braucht ein Beitragsjahr mehr.",
  "kind": "proposal",
  "editions": [
   {
    "number": 1,
    "published_at": "2027-03-18T09:00:00.000Z",
    "change_note": ""
   }
  ],
  "content": {
   "format": 1,
   "settings": {
    "scenario": "base",
    "values": {
     "pension_index_wage_weight": {
      "reform": {
       "value": 0.25,
       "start": 2030
      }
     },
     "full_pension_contribution_years": {
      "reform": {
       "value": 45,
       "start": 2030,
       "per_year": 0.25
      }
     }
    }
   },
   "model": {
    "version": "2.0.0",
    "commit": "95fcc7b606a7fe67c39871ef988d2626a3b4bc99",
    "data_as_of": "2025-12-31"
   },
   "summary": "Die Renten folgen ab 2030 stärker den Preisen, und eine volle Rente braucht ein Beitragsjahr mehr.",
   "goal": {
    "text": "Die Ausgaben sollen langsamer wachsen, ohne höhere Beiträge und Steuern.",
    "tests": [],
    "why": "",
    "evidence": []
   },
   "steps": [
    {
     "id": "m1",
     "title": "Renten folgen den Löhnen zu 25 statt 50 Prozent",
     "levers": [
      "pension_index_wage_weight"
     ],
     "why": "Die Kaufkraft der Renten bleibt erhalten. Nur der Abstand zu den Löhnen wächst.",
     "alternatives": [],
     "evidence": [
      "b1"
     ],
     "affected": ""
    },
    {
     "id": "m2",
     "title": "Volle Rente nach 45 statt 44 Beitragsjahren",
     "levers": [
      "full_pension_contribution_years"
     ],
     "why": "Menschen arbeiten heute länger als früher.",
     "alternatives": [],
     "evidence": [
      "b1"
     ],
     "affected": ""
    }
   ],
   "evidence": [
    {
     "id": "b1",
     "ref": "text",
     "short": "Beispielquelle",
     "at": "Seite 12",
     "kind": "other",
     "says": "Hier steht, was die Quelle sagt.",
     "certainty": 2,
     "because": "Beispiel"
    }
   ],
   "side_effects": [],
   "objections": [
    {
     "id": "g1",
     "step": "m1",
     "text": "Wer nur die AHV hat, fällt gegenüber den Erwerbstätigen langsam zurück.",
     "evidence": [],
     "answer": ""
    }
   ],
   "assumptions": [],
   "open": [
    {
     "id": "o1",
     "text": "Wie viele Menschen dann Ergänzungsleistungen brauchen."
    }
   ],
   "turning_point": ""
  },
  "card": {
   "fund_months": {
    "2050": 2.5587,
    "2070": 4.0247
   },
   "fund_low_high": {
    "2050": [-10.8814, 13.9003],
    "2070": [-44.7466, 40.5113]
   },
   "pension_2050": -75.512,
   "who_pays": {
    "2030_2050": {
     "employees": 0.0,
     "employers": 0.0,
     "federal": -0.319921,
     "consumption": 0.0,
     "pensioners": 1.583767,
     "other": 0.0
    },
    "2051_2070": {
     "employees": 0.0,
     "employers": 0.0,
     "federal": -1.12457,
     "consumption": 0.0,
     "pensioners": 5.567178,
     "other": 0.0
    }
   },
   "starts": 2030,
   "latest_start": 2030,
   "legal_path": [
    "law"
   ],
   "measures": [
    "full_pension_contribution_years",
    "pension_index_wage_weight"
   ],
   "model": {
    "version": "2.0.0",
    "commit": "95fcc7b606a7fe67c39871ef988d2626a3b4bc99",
    "data_as_of": "2025-12-31"
   }
  },
  "result": {
   "model": {
    "version": "2.0.0",
    "commit": "95fcc7b606a7fe67c39871ef988d2626a3b4bc99",
    "data_as_of": "2025-12-31"
   },
   "runs": {
    "base": {
     "years": {
      "from": 2025,
      "to": 2070
     },
     "yearly": {
      "fund_ratio": [113.1706, 103.1559, 98.6117, 96.2191, 90.735, 87.2512, 80.5904, 76.6939, 69.8013, 65.7418, 59.6322, 55.9567, 50.1697, 46.9698, 42.1053, 39.6824, 35.7555, 33.922, 30.7947, 29.6246, 27.1375, 26.362, 24.0155, 23.4409, 21.5201, 21.3229, 19.8658, 20.042, 18.9889, 19.4377, 18.6739, 19.2988, 18.3582, 18.9257, 18.221, 19.1333, 18.8006, 20.0574, 20.1333, 21.8634, 22.1957, 24.3208, 25.401, 28.3423, 29.9474, 33.5388]
     },
     "landmarks": {
      "fund_used_up_first": null,
      "fund_below_one_expenditure_first": 2027
     }
    },
    "low": {
     "years": {
      "from": 2025,
      "to": 2070
     },
     "yearly": {
      "fund_ratio": [113.1706, 102.892, 97.9323, 94.831, 88.3425, 83.5067, 75.2435, 69.271, 60.1506, 53.2636, 44.2238, 36.892, 27.5182, 19.7687, 10.5963, 2.6766, -6.2804, -14.5353, -23.4404, -32.0659, -41.0367, -50.2677, -59.6115, -69.8074, -79.6046, -90.6781, -100.8622, -112.8414, -123.4507, -136.3409, -147.4378, -161.3022, -172.5915, -187.7681, -199.8586, -216.1966, -228.5539, -245.6698, -258.2834, -276.2492, -288.5289, -307.4132, -320.6351, -340.2347, -352.7511, -372.8884]
     },
     "landmarks": {
      "fund_used_up_first": 2039,
      "fund_below_one_expenditure_first": 2027
     }
    },
    "high": {
     "years": {
      "from": 2025,
      "to": 2070
     },
     "yearly": {
      "fund_ratio": [113.1706, 103.3654, 99.2212, 97.5234, 92.9784, 90.7656, 85.604, 83.6296, 78.7857, 77.3168, 73.8659, 73.4803, 70.859, 71.6627, 70.5385, 72.8688, 73.2053, 76.8015, 78.4666, 83.4987, 86.3088, 92.4751, 95.7464, 102.9803, 107.3127, 115.8355, 121.2034, 130.9981, 137.3048, 148.1687, 155.2481, 167.0298, 173.7365, 186.2099, 193.746, 207.439, 215.5304, 230.1084, 238.8344, 254.5141, 263.0811, 279.7439, 289.9625, 308.1185, 318.3431, 337.5941]
     },
     "landmarks": {
      "fund_used_up_first": null,
      "fund_below_one_expenditure_first": 2027
     }
    }
   },
   "without": {
    "base": {
     "years": {
      "from": 2025,
      "to": 2070
     },
     "yearly": {
      "fund_ratio": [113.1706, 103.1559, 98.6117, 96.2191, 90.735, 87.2366, 79.9312, 75.6667, 68.4072, 63.9022, 56.3913, 51.6496, 44.4634, 39.8393, 33.708, 29.7511, 23.8273, 19.8531, 14.5811, 10.8999, 5.7915, 1.9267, -2.9022, -6.7123, -11.3693, -15.1954, -19.7875, -23.845, -28.2748, -32.3974, -36.8285, -41.3185, -46.0586, -51.2124, -56.1275, -61.4276, -66.1708, -71.6788, -76.3573, -82.0095, -86.5252, -92.209, -96.4324, -102.1715, -106.1436, -111.815]
     },
     "landmarks": {
      "fund_used_up_first": 2045,
      "fund_below_one_expenditure_first": 2027
     }
    },
    "low": {
     "years": {
      "from": 2025,
      "to": 2070
     },
     "yearly": {
      "fund_ratio": [113.1706, 102.892, 97.9323, 94.831, 88.3425, 83.4922, 74.605, 68.2731, 58.7944, 51.4745, 41.1536, 32.7961, 22.1329, 13.0209, 2.628, -6.7631, -17.4077, -27.6982, -38.5145, -49.5185, -60.6258, -72.7553, -84.4892, -97.7201, -109.877, -124.3388, -136.8918, -152.792, -166.2779, -183.3911, -197.1754, -215.7403, -229.7954, -250.2232, -265.9307, -287.9943, -303.5796, -326.9427, -343.0702, -367.8797, -384.5031, -410.7009, -427.172, -454.9157, -471.7815, -500.6671]
     },
     "landmarks": {
      "fund_used_up_first": 2039,
      "fund_below_one_expenditure_first": 2027
     }
    },
    "high": {
     "years": {
      "from": 2025,
      "to": 2070
     },
     "yearly": {
      "fund_ratio": [113.1706, 103.3654, 99.2212, 97.5234, 92.9784, 90.7508, 84.9255, 82.5753, 77.3565, 75.4309, 70.4685, 68.981, 64.863, 64.1906, 61.7626, 62.5031, 60.5676, 61.9327, 61.2506, 63.6587, 63.4288, 66.3543, 67.0831, 70.9339, 72.2388, 76.9683, 78.6012, 83.9554, 86.5286, 92.6033, 95.2784, 101.6942, 103.8449, 110.3236, 113.2773, 120.5033, 123.3681, 130.9229, 134.0547, 142.1031, 145.5793, 154.2335, 157.728, 166.9945, 170.8786, 180.6917]
     },
     "landmarks": {
      "fund_used_up_first": null,
      "fund_below_one_expenditure_first": 2027
     }
    }
   },
   "effects": [
    {
     "step": "m1",
     "by_year": {
      "2050": 29.5085,
      "2070": 120.2554
     },
     "who_pays": {
      "2030_2050": {
       "employees": 0.0,
       "employers": 0.0,
       "federal": -0.260263,
       "consumption": 0.0,
       "pensioners": 1.288433,
       "other": 0.0
      },
      "2051_2070": {
       "employees": 0.0,
       "employers": 0.0,
       "federal": -0.953149,
       "consumption": 0.0,
       "pensioners": 4.718557,
       "other": 0.0
      }
     },
     "legal": {
      "path": "law",
      "articles": [
       "Art. 33ter AHVG"
      ]
     }
    },
    {
     "step": "m2",
     "by_year": {
      "2050": 6.7632,
      "2070": 23.5559
     },
     "who_pays": {
      "2030_2050": {
       "employees": 0.0,
       "employers": 0.0,
       "federal": -0.061014,
       "consumption": 0.0,
       "pensioners": 0.302049,
       "other": 0.0
      },
      "2051_2070": {
       "employees": 0.0,
       "employers": 0.0,
       "federal": -0.180316,
       "consumption": 0.0,
       "pensioners": 0.892654,
       "other": 0.0
      }
     },
     "legal": {
      "path": "law",
      "articles": [
       "Art. 29ter AHVG"
      ]
     }
    },
    {
     "step": "together",
     "by_year": {
      "2050": 0.2466,
      "2070": 1.5426
     }
    }
   ],
   "who_pays": {
    "2030_2050": {
     "employees": 0.0,
     "employers": 0.0,
     "federal": -0.319921,
     "consumption": 0.0,
     "pensioners": 1.583767,
     "other": 0.0
    },
    "2051_2070": {
     "employees": 0.0,
     "employers": 0.0,
     "federal": -1.12457,
     "consumption": 0.0,
     "pensioners": 5.567178,
     "other": 0.0
    }
   },
   "pension": {
    "2030": {
     "with": 1959.48,
     "without": 1959.809
    },
    "2040": {
     "with": 1961.115,
     "without": 1996.415
    },
    "2050": {
     "with": 1973.03,
     "without": 2048.543
    },
    "2070": {
     "with": 2055.938,
     "without": 2216.102
    }
   },
   "placeholders": {},
   "turning_points": {},
   "computed_at": "2027-03-18T09:00:00.000Z"
  }
 },
 {
  "code": "T3JQ7M",
  "owner": "beispiel-e",
  "title": "Mehr Geld vom Bund",
  "summary": "Der Bund übernimmt ab 2030 ein Viertel der Ausgaben statt ein Fünftel.",
  "kind": "proposal",
  "editions": [
   {
    "number": 1,
    "published_at": "2027-04-14T09:00:00.000Z",
    "change_note": ""
   }
  ],
  "content": {
   "format": 1,
   "settings": {
    "scenario": "base",
    "values": {
     "federal_contribution_rate": {
      "reform": {
       "value": 0.25,
       "start": 2030
      }
     }
    }
   },
   "model": {
    "version": "2.0.0",
    "commit": "95fcc7b606a7fe67c39871ef988d2626a3b4bc99",
    "data_as_of": "2025-12-31"
   },
   "summary": "Der Bund übernimmt ab 2030 ein Viertel der Ausgaben statt ein Fünftel.",
   "goal": {
    "text": "Die AHV soll stärker aus Steuern bezahlt werden.",
    "tests": [],
    "why": "",
    "evidence": []
   },
   "steps": [
    {
     "id": "m1",
     "title": "Der Bund zahlt 25 statt 20,2 Prozent der Ausgaben",
     "levers": [
      "federal_contribution_rate"
     ],
     "why": "Die direkte Bundessteuer zahlen vor allem hohe Einkommen.",
     "alternatives": [],
     "evidence": [
      "b1"
     ],
     "affected": ""
    }
   ],
   "evidence": [
    {
     "id": "b1",
     "ref": "text",
     "short": "Beispielquelle",
     "at": "Seite 12",
     "kind": "other",
     "says": "Hier steht, was die Quelle sagt.",
     "certainty": 2,
     "because": "Beispiel"
    }
   ],
   "side_effects": [],
   "objections": [
    {
     "id": "g1",
     "step": "m1",
     "text": "Dem Bund fehlt das Geld an anderer Stelle, solange er keine neuen Einnahmen hat.",
     "evidence": [],
     "answer": ""
    }
   ],
   "assumptions": [],
   "open": [
    {
     "id": "o1",
     "text": "Woher der Bund das Geld nimmt."
    }
   ],
   "turning_point": ""
  },
  "card": {
   "fund_months": {
    "2050": 11.3122,
    "2070": 14.9257
   },
   "fund_low_high": {
    "2050": [-1.2378, 21.9276],
    "2070": [-28.4281, 47.518]
   },
   "pension_2050": 0.0,
   "who_pays": {
    "2030_2050": {
     "employees": 0.0,
     "employers": 0.0,
     "federal": 3.632542,
     "consumption": 0.0,
     "pensioners": 0.0,
     "other": 0.0
    },
    "2051_2070": {
     "employees": 0.0,
     "employers": 0.0,
     "federal": 4.659188,
     "consumption": 0.0,
     "pensioners": 0.0,
     "other": 0.0
    }
   },
   "starts": 2030,
   "latest_start": 2030,
   "legal_path": [
    "law"
   ],
   "measures": [
    "federal_contribution_rate"
   ],
   "model": {
    "version": "2.0.0",
    "commit": "95fcc7b606a7fe67c39871ef988d2626a3b4bc99",
    "data_as_of": "2025-12-31"
   }
  },
  "result": {
   "model": {
    "version": "2.0.0",
    "commit": "95fcc7b606a7fe67c39871ef988d2626a3b4bc99",
    "data_as_of": "2025-12-31"
   },
   "runs": {
    "base": {
     "years": {
      "from": 2025,
      "to": 2070
     },
     "yearly": {
      "fund_ratio": [113.1706, 103.1559, 98.6117, 96.2191, 90.735, 92.109, 89.5813, 90.2829, 87.6982, 88.3225, 85.3507, 85.9491, 83.2842, 84.2798, 82.8635, 84.8181, 83.2701, 85.381, 84.6777, 87.3123, 86.4025, 88.9406, 88.5284, 91.4345, 91.056, 94.2686, 93.6974, 96.9451, 96.8673, 100.2055, 99.7454, 102.8796, 101.668, 104.5247, 103.9239, 107.1605, 106.3754, 109.629, 109.002, 112.4603, 112.1074, 115.9032, 115.6104, 119.7841, 119.8676, 124.3809]
     },
     "landmarks": {
      "fund_used_up_first": null,
      "fund_below_one_expenditure_first": 2027
     }
    },
    "low": {
     "years": {
      "from": 2025,
      "to": 2070
     },
     "yearly": {
      "fund_ratio": [113.1706, 102.892, 97.9323, 94.831, 88.3425, 88.3647, 84.2684, 82.9303, 78.1674, 76.0347, 70.3224, 67.3967, 61.3555, 57.9969, 52.4603, 49.168, 43.0943, 39.1471, 33.1559, 28.8031, 22.2107, 16.8912, 9.9561, 3.9453, -3.4839, -10.3146, -18.3478, -26.2551, -34.8068, -43.6745, -52.8498, -62.9013, -72.74, -84.1294, -94.6941, -107.0261, -117.731, -130.9708, -141.9974, -156.1281, -167.3834, -182.3015, -193.4834, -209.2397, -220.5158, -236.9009]
     },
     "landmarks": {
      "fund_used_up_first": 2047,
      "fund_below_one_expenditure_first": 2027
     }
    },
    "high": {
     "years": {
      "from": 2025,
      "to": 2070
     },
     "yearly": {
      "fund_ratio": [113.1706, 103.3654, 99.2212, 97.5234, 92.9784, 95.6233, 94.5633, 97.1534, 96.5712, 99.7208, 99.2322, 102.998, 103.3046, 108.1257, 110.2797, 116.7623, 119.0346, 126.2663, 129.9442, 138.4021, 142.1335, 151.1428, 155.9945, 166.1776, 171.4228, 182.7299, 187.9972, 200.1195, 206.5888, 219.5066, 225.656, 238.993, 244.132, 257.8132, 264.4297, 279.2453, 285.3463, 300.6082, 306.9985, 322.9674, 329.7224, 346.5287, 353.0, 370.6972, 377.5975, 395.9829]
     },
     "landmarks": {
      "fund_used_up_first": null,
      "fund_below_one_expenditure_first": 2027
     }
    }
   },
   "without": {
    "base": {
     "years": {
      "from": 2025,
      "to": 2070
     },
     "yearly": {
      "fund_ratio": [113.1706, 103.1559, 98.6117, 96.2191, 90.735, 87.2366, 79.9312, 75.6667, 68.4072, 63.9022, 56.3913, 51.6496, 44.4634, 39.8393, 33.708, 29.7511, 23.8273, 19.8531, 14.5811, 10.8999, 5.7915, 1.9267, -2.9022, -6.7123, -11.3693, -15.1954, -19.7875, -23.845, -28.2748, -32.3974, -36.8285, -41.3185, -46.0586, -51.2124, -56.1275, -61.4276, -66.1708, -71.6788, -76.3573, -82.0095, -86.5252, -92.209, -96.4324, -102.1715, -106.1436, -111.815]
     },
     "landmarks": {
      "fund_used_up_first": 2045,
      "fund_below_one_expenditure_first": 2027
     }
    },
    "low": {
     "years": {
      "from": 2025,
      "to": 2070
     },
     "yearly": {
      "fund_ratio": [113.1706, 102.892, 97.9323, 94.831, 88.3425, 83.4922, 74.605, 68.2731, 58.7944, 51.4745, 41.1536, 32.7961, 22.1329, 13.0209, 2.628, -6.7631, -17.4077, -27.6982, -38.5145, -49.5185, -60.6258, -72.7553, -84.4892, -97.7201, -109.877, -124.3388, -136.8918, -152.792, -166.2779, -183.3911, -197.1754, -215.7403, -229.7954, -250.2232, -265.9307, -287.9943, -303.5796, -326.9427, -343.0702, -367.8797, -384.5031, -410.7009, -427.172, -454.9157, -471.7815, -500.6671]
     },
     "landmarks": {
      "fund_used_up_first": 2039,
      "fund_below_one_expenditure_first": 2027
     }
    },
    "high": {
     "years": {
      "from": 2025,
      "to": 2070
     },
     "yearly": {
      "fund_ratio": [113.1706, 103.3654, 99.2212, 97.5234, 92.9784, 90.7508, 84.9255, 82.5753, 77.3565, 75.4309, 70.4685, 68.981, 64.863, 64.1906, 61.7626, 62.5031, 60.5676, 61.9327, 61.2506, 63.6587, 63.4288, 66.3543, 67.0831, 70.9339, 72.2388, 76.9683, 78.6012, 83.9554, 86.5286, 92.6033, 95.2784, 101.6942, 103.8449, 110.3236, 113.2773, 120.5033, 123.3681, 130.9229, 134.0547, 142.1031, 145.5793, 154.2335, 157.728, 166.9945, 170.8786, 180.6917]
     },
     "landmarks": {
      "fund_used_up_first": null,
      "fund_below_one_expenditure_first": 2027
     }
    }
   },
   "effects": [
    {
     "step": "m1",
     "by_year": {
      "2050": 109.464,
      "2070": 236.1959
     },
     "who_pays": {
      "2030_2050": {
       "employees": 0.0,
       "employers": 0.0,
       "federal": 3.632542,
       "consumption": 0.0,
       "pensioners": 0.0,
       "other": 0.0
      },
      "2051_2070": {
       "employees": 0.0,
       "employers": 0.0,
       "federal": 4.659188,
       "consumption": 0.0,
       "pensioners": 0.0,
       "other": 0.0
      }
     },
     "legal": {
      "path": "law",
      "articles": [
       "Art. 103 AHVG"
      ]
     }
    },
    {
     "step": "together",
     "by_year": {
      "2050": -0.0,
      "2070": 0.0
     }
    }
   ],
   "who_pays": {
    "2030_2050": {
     "employees": 0.0,
     "employers": 0.0,
     "federal": 3.632542,
     "consumption": 0.0,
     "pensioners": 0.0,
     "other": 0.0
    },
    "2051_2070": {
     "employees": 0.0,
     "employers": 0.0,
     "federal": 4.659188,
     "consumption": 0.0,
     "pensioners": 0.0,
     "other": 0.0
    }
   },
   "pension": {
    "2030": {
     "with": 1959.809,
     "without": 1959.809
    },
    "2040": {
     "with": 1996.415,
     "without": 1996.415
    },
    "2050": {
     "with": 2048.543,
     "without": 2048.543
    },
    "2070": {
     "with": 2216.102,
     "without": 2216.102
    }
   },
   "placeholders": {},
   "turning_points": {},
   "computed_at": "2027-04-14T09:00:00.000Z"
  }
 },
 {
  "code": "W8PD5K",
  "owner": "beispiel-f",
  "title": "Höhere Gutschriften für Eltern",
  "summary": "Wer Kinder grosszieht oder Angehörige pflegt, bekommt ab 2030 höhere Gutschriften für die Rente.",
  "kind": "proposal",
  "editions": [
   {
    "number": 1,
    "published_at": "2027-05-03T09:00:00.000Z",
    "change_note": ""
   }
  ],
  "content": {
   "format": 1,
   "settings": {
    "scenario": "base",
    "values": {
     "credit_effect_factor": {
      "reform": {
       "value": 1.5,
       "start": 2030
      }
     }
    }
   },
   "model": {
    "version": "2.0.0",
    "commit": "95fcc7b606a7fe67c39871ef988d2626a3b4bc99",
    "data_as_of": "2025-12-31"
   },
   "summary": "Wer Kinder grosszieht oder Angehörige pflegt, bekommt ab 2030 höhere Gutschriften für die Rente.",
   "goal": {
    "text": "Wer Kinder grosszieht, soll im Alter besser gestellt sein. Der Fonds ist hier nicht das Ziel.",
    "tests": [],
    "why": "",
    "evidence": []
   },
   "steps": [
    {
     "id": "m1",
     "title": "Gutschriften für Erziehung und Betreuung anderthalbmal so hoch",
     "levers": [
      "credit_effect_factor"
     ],
     "why": "Die Gutschriften gibt es schon. Man muss nichts Neues aufbauen.",
     "alternatives": [],
     "evidence": [
      "b1"
     ],
     "affected": ""
    }
   ],
   "evidence": [
    {
     "id": "b1",
     "ref": "text",
     "short": "Beispielquelle",
     "at": "Seite 12",
     "kind": "other",
     "says": "Hier steht, was die Quelle sagt.",
     "certainty": 2,
     "because": "Beispiel"
    }
   ],
   "side_effects": [],
   "objections": [
    {
     "id": "g1",
     "step": "m1",
     "text": "Die Lücke im Fonds wird etwas grösser.",
     "evidence": [],
     "answer": ""
    }
   ],
   "assumptions": [],
   "open": [
    {
     "id": "o1",
     "text": "Wer die Mehrkosten bezahlt."
    }
   ],
   "turning_point": ""
  },
  "card": {
   "fund_months": {
    "2050": -3.2076,
    "2070": -17.8301
   },
   "fund_low_high": {
    "2050": [-16.2333, 7.8086],
    "2070": [-64.3104, 17.2295]
   },
   "pension_2050": 25.339,
   "who_pays": {
    "2030_2050": {
     "employees": 0.0,
     "employers": 0.0,
     "federal": 0.104803,
     "consumption": 0.0,
     "pensioners": -0.518826,
     "other": 0.0
    },
    "2051_2070": {
     "employees": 0.0,
     "employers": 0.0,
     "federal": 0.274233,
     "consumption": 0.0,
     "pensioners": -1.35759,
     "other": 0.0
    }
   },
   "starts": 2030,
   "latest_start": 2030,
   "legal_path": [
    "law"
   ],
   "measures": [
    "credit_effect_factor"
   ],
   "model": {
    "version": "2.0.0",
    "commit": "95fcc7b606a7fe67c39871ef988d2626a3b4bc99",
    "data_as_of": "2025-12-31"
   }
  },
  "result": {
   "model": {
    "version": "2.0.0",
    "commit": "95fcc7b606a7fe67c39871ef988d2626a3b4bc99",
    "data_as_of": "2025-12-31"
   },
   "runs": {
    "base": {
     "years": {
      "from": 2025,
      "to": 2070
     },
     "yearly": {
      "fund_ratio": [113.1706, 103.1559, 98.6117, 96.2191, 90.735, 87.1519, 79.6705, 75.188, 67.6796, 62.8642, 55.0306, 49.8855, 42.3028, 37.1796, 30.5668, 26.008, 19.5541, 14.885, 8.9994, 4.521, -1.2418, -5.9936, -11.5588, -16.3633, -21.802, -26.7299, -32.1283, -37.3855, -42.7061, -48.1123, -53.4293, -59.2782, -64.8753, -71.482, -77.3791, -84.2477, -89.9451, -97.091, -102.7499, -110.1229, -115.6453, -123.1344, -128.3369, -135.9734, -140.9487, -148.5842]
     },
     "landmarks": {
      "fund_used_up_first": 2043,
      "fund_below_one_expenditure_first": 2027
     }
    },
    "low": {
     "years": {
      "from": 2025,
      "to": 2070
     },
     "yearly": {
      "fund_ratio": [113.1706, 102.892, 97.9323, 94.831, 88.3425, 83.4083, 74.3473, 67.8008, 58.0782, 50.4549, 39.82, 31.0715, 20.0259, 10.433, -0.4232, -10.3925, -21.5441, -32.4986, -43.8977, -55.6574, -67.3763, -80.3367, -92.7539, -106.9123, -119.7916, -135.2773, -148.5716, -165.5835, -179.888, -198.1897, -212.7883, -232.6144, -247.4634, -269.251, -285.882, -309.4282, -325.9281, -350.8576, -367.9431, -394.4203, -412.0485, -440.0196, -457.496, -487.1316, -505.0504, -535.9202]
     },
     "landmarks": {
      "fund_used_up_first": 2038,
      "fund_below_one_expenditure_first": 2027
     }
    },
    "high": {
     "years": {
      "from": 2025,
      "to": 2070
     },
     "yearly": {
      "fund_ratio": [113.1706, 103.3654, 99.2212, 97.5234, 92.9784, 90.6655, 84.6618, 82.0906, 76.6189, 74.377, 69.0846, 67.1839, 62.6587, 61.4732, 58.549, 58.6689, 56.1852, 56.832, 55.5137, 57.0968, 56.1907, 58.1995, 58.1661, 60.9877, 61.4823, 65.0717, 65.8689, 69.9815, 71.6326, 76.3807, 78.141, 83.1567, 84.43, 89.4222, 91.3809, 97.0162, 98.9306, 104.8388, 107.0073, 113.3434, 115.8463, 122.7214, 125.2898, 132.7071, 135.6592, 143.5789]
     },
     "landmarks": {
      "fund_used_up_first": null,
      "fund_below_one_expenditure_first": 2027
     }
    }
   },
   "without": {
    "base": {
     "years": {
      "from": 2025,
      "to": 2070
     },
     "yearly": {
      "fund_ratio": [113.1706, 103.1559, 98.6117, 96.2191, 90.735, 87.2366, 79.9312, 75.6667, 68.4072, 63.9022, 56.3913, 51.6496, 44.4634, 39.8393, 33.708, 29.7511, 23.8273, 19.8531, 14.5811, 10.8999, 5.7915, 1.9267, -2.9022, -6.7123, -11.3693, -15.1954, -19.7875, -23.845, -28.2748, -32.3974, -36.8285, -41.3185, -46.0586, -51.2124, -56.1275, -61.4276, -66.1708, -71.6788, -76.3573, -82.0095, -86.5252, -92.209, -96.4324, -102.1715, -106.1436, -111.815]
     },
     "landmarks": {
      "fund_used_up_first": 2045,
      "fund_below_one_expenditure_first": 2027
     }
    },
    "low": {
     "years": {
      "from": 2025,
      "to": 2070
     },
     "yearly": {
      "fund_ratio": [113.1706, 102.892, 97.9323, 94.831, 88.3425, 83.4922, 74.605, 68.2731, 58.7944, 51.4745, 41.1536, 32.7961, 22.1329, 13.0209, 2.628, -6.7631, -17.4077, -27.6982, -38.5145, -49.5185, -60.6258, -72.7553, -84.4892, -97.7201, -109.877, -124.3388, -136.8918, -152.792, -166.2779, -183.3911, -197.1754, -215.7403, -229.7954, -250.2232, -265.9307, -287.9943, -303.5796, -326.9427, -343.0702, -367.8797, -384.5031, -410.7009, -427.172, -454.9157, -471.7815, -500.6671]
     },
     "landmarks": {
      "fund_used_up_first": 2039,
      "fund_below_one_expenditure_first": 2027
     }
    },
    "high": {
     "years": {
      "from": 2025,
      "to": 2070
     },
     "yearly": {
      "fund_ratio": [113.1706, 103.3654, 99.2212, 97.5234, 92.9784, 90.7508, 84.9255, 82.5753, 77.3565, 75.4309, 70.4685, 68.981, 64.863, 64.1906, 61.7626, 62.5031, 60.5676, 61.9327, 61.2506, 63.6587, 63.4288, 66.3543, 67.0831, 70.9339, 72.2388, 76.9683, 78.6012, 83.9554, 86.5286, 92.6033, 95.2784, 101.6942, 103.8449, 110.3236, 113.2773, 120.5033, 123.3681, 130.9229, 134.0547, 142.1031, 145.5793, 154.2335, 157.728, 166.9945, 170.8786, 180.6917]
     },
     "landmarks": {
      "fund_used_up_first": null,
      "fund_below_one_expenditure_first": 2027
     }
    }
   },
   "effects": [
    {
     "step": "m1",
     "by_year": {
      "2050": -11.5345,
      "2070": -36.7692
     },
     "who_pays": {
      "2030_2050": {
       "employees": 0.0,
       "employers": 0.0,
       "federal": 0.104803,
       "consumption": 0.0,
       "pensioners": -0.518826,
       "other": 0.0
      },
      "2051_2070": {
       "employees": 0.0,
       "employers": 0.0,
       "federal": 0.274233,
       "consumption": 0.0,
       "pensioners": -1.35759,
       "other": 0.0
      }
     },
     "legal": {
      "path": "law",
      "articles": [
       "Art. 29sexies und 29septies AHVG"
      ]
     }
    },
    {
     "step": "together",
     "by_year": {
      "2050": 0.0,
      "2070": 0.0
     }
    }
   ],
   "who_pays": {
    "2030_2050": {
     "employees": 0.0,
     "employers": 0.0,
     "federal": 0.104803,
     "consumption": 0.0,
     "pensioners": -0.518826,
     "other": 0.0
    },
    "2051_2070": {
     "employees": 0.0,
     "employers": 0.0,
     "federal": 0.274233,
     "consumption": 0.0,
     "pensioners": -1.35759,
     "other": 0.0
    }
   },
   "pension": {
    "2030": {
     "with": 1961.715,
     "without": 1959.809
    },
    "2040": {
     "with": 2011.299,
     "without": 1996.415
    },
    "2050": {
     "with": 2073.881,
     "without": 2048.543
    },
    "2070": {
     "with": 2250.455,
     "without": 2216.102
    }
   },
   "placeholders": {},
   "turning_points": {},
   "computed_at": "2027-05-03T09:00:00.000Z"
  }
 },
 {
  "code": "Q5KB9T",
  "owner": "beispiel-g",
  "title": "Rentenalter 66 und etwas mehr Mehrwertsteuer",
  "summary": "Das Rentenalter steigt ab 2030 in vier Schritten auf 66. Dazu kommen 0,3 Punkte mehr Mehrwertsteuer.",
  "kind": "proposal",
  "editions": [
   {
    "number": 1,
    "published_at": "2027-05-19T09:00:00.000Z",
    "change_note": ""
   }
  ],
  "content": {
   "format": 1,
   "settings": {
    "scenario": "base",
    "values": {
     "reference_age_men": {
      "reform": {
       "value": 66,
       "start": 2030,
       "per_year": 0.25
      }
     },
     "reference_age_women": {
      "reform": {
       "value": 66,
       "start": 2030,
       "per_year": 0.25
      }
     },
     "vat_ahv_standard_rate_points": {
      "reform": {
       "value": 1.7,
       "start": 2030
      }
     }
    }
   },
   "model": {
    "version": "2.0.0",
    "commit": "95fcc7b606a7fe67c39871ef988d2626a3b4bc99",
    "data_as_of": "2025-12-31"
   },
   "summary": "Das Rentenalter steigt ab 2030 in vier Schritten auf 66. Dazu kommen 0,3 Punkte mehr Mehrwertsteuer.",
   "goal": {
    "text": "Ende 2050 liegt im AHV-Fonds wieder so viel, wie die AHV in einem Jahr ausgibt. Und das Geld ist nie aufgebraucht.",
    "tests": [
     {
      "quantity": "fund_ratio",
      "year": 2050,
      "min": 100
     },
     {
      "landmark": "fund_used_up_first",
      "never_until": 2130
     }
    ],
    "why": "Das Gesetz nennt diesen Betrag als Richtwert. Ohne Änderung ist das Geld [[m fund_used_up_first ohne]] aufgebraucht.",
    "evidence": [
     "b1"
    ]
   },
   "steps": [
    {
     "id": "m1",
     "title": "Rentenalter 66 für Frauen und Männer",
     "levers": [
      "reference_age_men",
      "reference_age_women"
     ],
     "written_for": {
      "reference_age_men": 66,
      "reference_age_women": 66
     },
     "why": "Wir leben länger und beziehen die Rente länger. Ein Jahr mehr verteilt die Last auf alle Jahrgänge. Vier kleine Schritte geben Zeit zum Planen, wie bei der letzten Reform.",
     "alternatives": [
      {
       "id": "a1",
       "text": "67 statt 66, dafür ohne Mehrwertsteuer",
       "settings": {
        "scenario": "base",
        "values": {
         "reference_age_men": {
          "reform": {
           "value": 67,
           "start": 2030,
           "per_year": 0.25
          }
         },
         "reference_age_women": {
          "reform": {
           "value": 67,
           "start": 2030,
           "per_year": 0.25
          }
         }
        }
       },
       "why_not": "Erreicht das Ziel auch. Es trifft aber Menschen mit schwerer Arbeit stärker."
      },
      {
       "id": "a2",
       "text": "66 erst ab 2035",
       "settings": {
        "scenario": "base",
        "values": {
         "reference_age_men": {
          "reform": {
           "value": 66,
           "start": 2035,
           "per_year": 0.25
          }
         },
         "reference_age_women": {
          "reform": {
           "value": 66,
           "start": 2035,
           "per_year": 0.25
          }
         },
         "vat_ahv_standard_rate_points": {
          "reform": {
           "value": 1.7,
           "start": 2030,
           "per_year": null
          }
         }
        }
       },
       "why_not": "Verfehlt das Ziel 2050."
      }
     ],
     "evidence": [
      "b2",
      "b3"
     ],
     "affected": "Wer 1965 geboren ist, wartet drei Monate länger. Ab Jahrgang 1968 ist es ein ganzes Jahr."
    },
    {
     "id": "m2",
     "title": "0,3 Prozentpunkte mehr Mehrwertsteuer",
     "levers": [
      "vat_ahv_standard_rate_points"
     ],
     "written_for": {
      "vat_ahv_standard_rate_points": 1.7
     },
     "why": "Mit Rentenalter 66 allein fehlen für das Ziel noch [[need vat_points m1 2050]] Punkte. 0,3 lässt etwas Reserve.",
     "alternatives": [
      {
       "id": "a3",
       "text": "0,2 Punkte statt 0,3",
       "settings": {
        "scenario": "base",
        "values": {
         "reference_age_men": {
          "reform": {
           "value": 66,
           "start": 2030,
           "per_year": 0.25
          }
         },
         "reference_age_women": {
          "reform": {
           "value": 66,
           "start": 2030,
           "per_year": 0.25
          }
         },
         "vat_ahv_standard_rate_points": {
          "reform": {
           "value": 1.6,
           "start": 2030,
           "per_year": null
          }
         }
        }
       },
       "why_not": "Verfehlt das Ziel knapp."
      },
      {
       "id": "a4",
       "text": "0,2 Lohnprozente statt Mehrwertsteuer",
       "settings": {
        "scenario": "base",
        "values": {
         "reference_age_men": {
          "reform": {
           "value": 66,
           "start": 2030,
           "per_year": 0.25
          }
         },
         "reference_age_women": {
          "reform": {
           "value": 66,
           "start": 2030,
           "per_year": 0.25
          }
         },
         "contribution_rate_employee": {
          "reform": {
           "value": 0.0445,
           "start": 2030,
           "per_year": null
          }
         },
         "contribution_rate_employer": {
          "reform": {
           "value": 0.0445,
           "start": 2030,
           "per_year": null
          }
         }
        }
       },
       "why_not": "Erreicht das Ziel auch. Das zahlen aber nur die Erwerbstätigen und ihre Arbeitgebenden."
      }
     ],
     "evidence": [
      "b4"
     ],
     "affected": "Auch Rentnerinnen und Rentner, nicht nur Erwerbstätige."
    }
   ],
   "evidence": [
    {
     "id": "b1",
     "ref": "quelle:ahvg_2026",
     "short": "AHV-Gesetz",
     "at": "Art. 107 Abs. 3",
     "kind": "law",
     "says": "Der AHV-Ausgleichsfonds darf in der Regel nicht unter den Betrag einer Jahresausgabe sinken.",
     "certainty": 4,
     "because": "Geltendes Recht."
    },
    {
     "id": "b2",
     "ref": "quelle:bsv_hintergrund_referenzalter_2026",
     "short": "BSV, Methodik 2026",
     "at": "S. 2 und 7",
     "kind": "official",
     "main": true,
     "says": "Steigt das Rentenalter, beziehen fast alle ihre Rente entsprechend später. Gearbeitet wird im Mittel etwa halb so viel länger.",
     "certainty": 3,
     "because": "Stützt sich auf die Erfahrung mit den Frauen, deren Rentenalter schon gestiegen ist."
    },
    {
     "id": "b3",
     "ref": "quelle:bbl_2022_1711",
     "short": "Bundesrat, Botschaft 2022",
     "at": "S. 27 bis 31",
     "kind": "official",
     "says": "Bei Rentenalter 66 rechnet der Bund 2033 mit 36 000 bis 90 000 zusätzlichen Vollzeitstellen.",
     "certainty": 2,
     "because": "Weite Spanne, je nach Lage am Arbeitsmarkt."
    },
    {
     "id": "b4",
     "ref": "bedarf:vat_points@2050",
     "short": "OpenAHV, Finanzierungsbedarf",
     "at": "Ziel 100 Prozent im Jahr 2050",
     "kind": "model",
     "main": true,
     "says": "So viel fehlt mit Rentenalter 66 allein.",
     "certainty": 3,
     "because": "Gilt nur für das mittlere Szenario des BFS."
    },
    {
     "id": "b5",
     "ref": "quelle:edi_abstimmung_2026_11_29",
     "short": "EDI, Abstimmung vom 29. November 2026",
     "at": "erster Absatz",
     "kind": "official",
     "says": "Volk und Stände lehnten 0,4 Prozentpunkte mehr Mehrwertsteuer für die AHV ab.",
     "certainty": 4,
     "because": "Amtliche Mitteilung, Ergebnis noch vorläufig."
    }
   ],
   "side_effects": [
    {
     "id": "n1",
     "step": "m1",
     "text": "Mehr Kosten ausserhalb der AHV. Für 2032 rechnete der Bund mit 250 Millionen Franken mehr bei der IV und 72 Millionen mehr bei den Ergänzungsleistungen zur IV. Bei den Ergänzungsleistungen zur AHV waren es 248 Millionen weniger.",
     "evidence": [
      "b3"
     ],
     "in_model": false
    },
    {
     "id": "n2",
     "step": "m2",
     "text": "Alltägliches wird etwas teurer. Wer wenig verdient, spürt das eher.",
     "evidence": [],
     "in_model": false
    }
   ],
   "objections": [
    {
     "id": "g1",
     "step": "m1",
     "text": "Am 3. März 2024 lehnten die Stimmenden Rentenalter 66 ab.",
     "evidence": [
      "b3"
     ],
     "answer": "Damals wäre das Alter danach mit der Lebenserwartung weiter gestiegen. Hier bleibt es bei 66."
    },
    {
     "id": "g2",
     "step": "m1",
     "text": "Wer schwer arbeitet, hält oft nicht bis 66 durch.",
     "evidence": [],
     "answer": ""
    },
    {
     "id": "g3",
     "step": "m2",
     "main": true,
     "text": "Volk und Stände haben am 29. November 2026 Nein gesagt zu mehr Mehrwertsteuer für die AHV.",
     "evidence": [
      "b5"
     ],
     "answer": "Damals waren es 0,4 Punkte für die 13. Altersrente. Hier sind es 0,3 Punkte, und das Rentenalter steigt mit."
    }
   ],
   "assumptions": [
    {
     "ref": "szenario:bevoelkerung",
     "certainty": 2,
     "comment": "Zuwanderung und Geburten schwanken stark. Das ist die grösste Unsicherheit."
    },
    {
     "ref": "annahme:neue_renten",
     "certainty": 2,
     "comment": ""
    },
    {
     "ref": "regler:reference_age_pass_through_labour",
     "certainty": 3,
     "comment": "Siehe Beleg BSV."
    },
    {
     "ref": "annahme:selbststaendige",
     "certainty": null,
     "comment": ""
    }
   ],
   "open": [
    {
     "id": "o1",
     "text": "Was gilt für Menschen, die mit 65 nicht mehr arbeiten können? Ein Ausgleich kostet Geld, das hier noch fehlt."
    },
    {
     "id": "o2",
     "text": "Wie viele gehen trotzdem mit 65 und nehmen die Kürzung in Kauf?"
    }
   ],
   "turning_point": "Liegen die nächsten Szenarien des BFS näher beim tiefen, braucht es mehr als diesen Vorschlag."
  },
  "card": {
   "fund_months": {
    "2050": 13.3397,
    "2070": 20.4429
   },
   "fund_low_high": {
    "2050": [0.3289, 24.2938],
    "2070": [-24.6214, 54.1748]
   },
   "pension_2050": -2.866,
   "who_pays": {
    "2030_2050": {
     "employees": 0.216837,
     "employers": 0.216837,
     "federal": -0.593099,
     "consumption": 1.292133,
     "pensioners": 2.936134,
     "other": 9e-05
    },
    "2051_2070": {
     "employees": 0.328387,
     "employers": 0.328387,
     "federal": -0.855452,
     "consumption": 1.695407,
     "pensioners": 4.234913,
     "other": 0.000498
    }
   },
   "starts": 2030,
   "latest_start": 2030,
   "legal_path": [
    "law",
    "constitution"
   ],
   "measures": [
    "reference_age_men",
    "reference_age_women",
    "vat_ahv_standard_rate_points"
   ],
   "model": {
    "version": "2.0.0",
    "commit": "95fcc7b606a7fe67c39871ef988d2626a3b4bc99",
    "data_as_of": "2025-12-31"
   }
  },
  "result": {
   "model": {
    "version": "2.0.0",
    "commit": "95fcc7b606a7fe67c39871ef988d2626a3b4bc99",
    "data_as_of": "2025-12-31"
   },
   "runs": {
    "base": {
     "years": {
      "from": 2025,
      "to": 2070
     },
     "yearly": {
      "fund_ratio": [113.1706, 103.1927, 98.7338, 96.46, 91.138, 90.2441, 87.3945, 88.688, 87.5515, 89.617, 87.4592, 88.9769, 87.0086, 88.7791, 88.0059, 90.8102, 89.8846, 92.9861, 93.0835, 96.8743, 96.9141, 100.8078, 101.426, 105.7524, 106.3903, 111.1643, 111.6239, 116.5241, 117.6393, 122.8054, 123.4943, 128.4901, 128.2741, 132.9361, 133.3466, 138.4768, 138.6954, 143.9145, 144.2173, 149.6157, 150.2147, 155.9908, 156.4708, 162.6962, 163.6517, 170.3572]
     },
     "landmarks": {
      "fund_used_up_first": null,
      "fund_below_one_expenditure_first": 2027
     }
    },
    "low": {
     "years": {
      "from": 2025,
      "to": 2070
     },
     "yearly": {
      "fund_ratio": [113.1706, 102.9315, 98.0639, 95.0933, 88.7856, 86.552, 82.1109, 81.3121, 77.9027, 77.1101, 72.1439, 70.0447, 64.6061, 61.9104, 56.8957, 54.2942, 48.6872, 45.5028, 40.0936, 36.6119, 30.6825, 26.3593, 20.1488, 15.1819, 8.4536, 2.7405, -4.6111, -11.3603, -19.1581, -26.7909, -35.2473, -44.0445, -53.2703, -63.4112, -73.3228, -84.4002, -94.563, -106.5402, -117.0074, -129.8444, -140.5831, -154.1693, -164.8509, -179.2842, -190.1184, -205.178]
     },
     "landmarks": {
      "fund_used_up_first": 2049,
      "fund_below_one_expenditure_first": 2027
     }
    },
    "high": {
     "years": {
      "from": 2025,
      "to": 2070
     },
     "yearly": {
      "fund_ratio": [113.1706, 103.4016, 99.3408, 97.7575, 93.3655, 93.7374, 92.3793, 95.6087, 96.5557, 101.2314, 101.6096, 106.3676, 107.4393, 113.1199, 116.0086, 123.4604, 126.47, 134.8611, 139.4973, 149.318, 154.2029, 164.8217, 170.915, 182.7831, 189.266, 202.4487, 208.9885, 223.1094, 231.0698, 246.222, 253.809, 269.4189, 275.806, 291.6709, 299.539, 316.6771, 324.0739, 341.7589, 349.3035, 367.6198, 375.5796, 394.7878, 402.2008, 422.4058, 430.4021, 451.4566]
     },
     "landmarks": {
      "fund_used_up_first": null,
      "fund_below_one_expenditure_first": 2027
     }
    }
   },
   "without": {
    "base": {
     "years": {
      "from": 2025,
      "to": 2070
     },
     "yearly": {
      "fund_ratio": [113.1706, 103.1559, 98.6117, 96.2191, 90.735, 87.2366, 79.9312, 75.6667, 68.4072, 63.9022, 56.3913, 51.6496, 44.4634, 39.8393, 33.708, 29.7511, 23.8273, 19.8531, 14.5811, 10.8999, 5.7915, 1.9267, -2.9022, -6.7123, -11.3693, -15.1954, -19.7875, -23.845, -28.2748, -32.3974, -36.8285, -41.3185, -46.0586, -51.2124, -56.1275, -61.4276, -66.1708, -71.6788, -76.3573, -82.0095, -86.5252, -92.209, -96.4324, -102.1715, -106.1436, -111.815]
     },
     "landmarks": {
      "fund_used_up_first": 2045,
      "fund_below_one_expenditure_first": 2027
     }
    },
    "low": {
     "years": {
      "from": 2025,
      "to": 2070
     },
     "yearly": {
      "fund_ratio": [113.1706, 102.892, 97.9323, 94.831, 88.3425, 83.4922, 74.605, 68.2731, 58.7944, 51.4745, 41.1536, 32.7961, 22.1329, 13.0209, 2.628, -6.7631, -17.4077, -27.6982, -38.5145, -49.5185, -60.6258, -72.7553, -84.4892, -97.7201, -109.877, -124.3388, -136.8918, -152.792, -166.2779, -183.3911, -197.1754, -215.7403, -229.7954, -250.2232, -265.9307, -287.9943, -303.5796, -326.9427, -343.0702, -367.8797, -384.5031, -410.7009, -427.172, -454.9157, -471.7815, -500.6671]
     },
     "landmarks": {
      "fund_used_up_first": 2039,
      "fund_below_one_expenditure_first": 2027
     }
    },
    "high": {
     "years": {
      "from": 2025,
      "to": 2070
     },
     "yearly": {
      "fund_ratio": [113.1706, 103.3654, 99.2212, 97.5234, 92.9784, 90.7508, 84.9255, 82.5753, 77.3565, 75.4309, 70.4685, 68.981, 64.863, 64.1906, 61.7626, 62.5031, 60.5676, 61.9327, 61.2506, 63.6587, 63.4288, 66.3543, 67.0831, 70.9339, 72.2388, 76.9683, 78.6012, 83.9554, 86.5286, 92.6033, 95.2784, 101.6942, 103.8449, 110.3236, 113.2773, 120.5033, 123.3681, 130.9229, 134.0547, 142.1031, 145.5793, 154.2335, 157.728, 166.9945, 170.8786, 180.6917]
     },
     "landmarks": {
      "fund_used_up_first": null,
      "fund_below_one_expenditure_first": 2027
     }
    }
   },
   "effects": [
    {
     "step": "m1",
     "by_year": {
      "2050": 85.8355,
      "2070": 194.4593
     },
     "who_pays": {
      "2030_2050": {
       "employees": 0.216837,
       "employers": 0.216837,
       "federal": -0.593099,
       "consumption": 0.001749,
       "pensioners": 2.936134,
       "other": 9e-05
      },
      "2051_2070": {
       "employees": 0.328387,
       "employers": 0.328387,
       "federal": -0.855452,
       "consumption": 0.009734,
       "pensioners": 4.234913,
       "other": 0.000498
      }
     },
     "legal": {
      "path": "law",
      "articles": [
       "Art. 21 AHVG"
      ]
     }
    },
    {
     "step": "m2",
     "by_year": {
      "2050": 38.8123,
      "2070": 85.0881
     },
     "who_pays": {
      "2030_2050": {
       "employees": 0.0,
       "employers": 0.0,
       "federal": 0.0,
       "consumption": 1.290009,
       "pensioners": 0.0,
       "other": 0.0
      },
      "2051_2070": {
       "employees": 0.0,
       "employers": 0.0,
       "federal": 0.0,
       "consumption": 1.683587,
       "pensioners": 0.0,
       "other": 0.0
      }
     },
     "legal": {
      "path": "constitution",
      "articles": [
       "Art. 130 BV"
      ]
     }
    },
    {
     "step": "together",
     "by_year": {
      "2050": 1.7119,
      "2070": 2.6248
     }
    }
   ],
   "who_pays": {
    "2030_2050": {
     "employees": 0.216837,
     "employers": 0.216837,
     "federal": -0.593099,
     "consumption": 1.292133,
     "pensioners": 2.936134,
     "other": 9e-05
    },
    "2051_2070": {
     "employees": 0.328387,
     "employers": 0.328387,
     "federal": -0.855452,
     "consumption": 1.695407,
     "pensioners": 4.234913,
     "other": 0.000498
    }
   },
   "pension": {
    "2030": {
     "with": 1960.548,
     "without": 1959.809
    },
    "2040": {
     "with": 1998.072,
     "without": 1996.415
    },
    "2050": {
     "with": 2045.677,
     "without": 2048.543
    },
    "2070": {
     "with": 2209.304,
     "without": 2216.102
    }
   },
   "placeholders": {
    "m fund_used_up_first ohne": 2045,
    "need vat_points m1 2050": 0.217351
   },
   "turning_points": {},
   "computed_at": "2027-05-19T09:00:00.000Z"
  }
 }
];
