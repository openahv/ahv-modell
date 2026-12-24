// biome-ignore-all format: erzeugt, eine Reihe von Zahlen bleibt auf einer Zeile
// biome-ignore-all lint/suspicious/noThenProperty: «then» heisst im Rechner «danach»
// Erzeugt von web/plattform_beispiele.py aus web/plattform_beispiele.yaml. Nicht von Hand ändern.
//
// Beispiele für die Vorschau im Browser (attrappe.js) und für den Server auf dem Laptop
// (server/werkzeuge/beispiele.js). Personen und Texte sind erfunden. Die Zahlen sind echte Läufe
// des Modells, welche Fassung es war, steht in MODEL.

export const MODEL = {
 "version": "2.0.0",
 "commit": "856c89af33aa2d883366273cd9f88afedac7b5d2",
 "fingerprint": "916ac8661231f71b3a213c6dfe23cdd2f931608cc151dbe934e3869c2f76fb28",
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
   "commit": "856c89af33aa2d883366273cd9f88afedac7b5d2",
   "fingerprint": "916ac8661231f71b3a213c6dfe23cdd2f931608cc151dbe934e3869c2f76fb28",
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
    "fund_ratio": [113.1706, 103.1559, 98.6117, 96.2191, 90.735, 87.2366, 79.9312, 75.6667, 68.4072, 63.9022, 56.3913, 51.6496, 44.4634, 39.8393, 33.708, 29.7511, 23.8273, 19.8531, 14.5811, 10.8999, 5.7915, 1.9267, -2.9022, -6.7123, -11.3693, -15.1954, -19.7875, -23.845, -28.2748, -32.3974, -36.8285, -41.3185, -46.0586, -51.2124, -56.1275, -61.4276, -66.1708, -71.6788, -76.3573, -82.0095, -86.5252, -92.209, -96.4324, -102.1715, -106.1436, -111.815],
    "fund_2025_prices": [60359.4674, 59956.0287, 58994.1962, 58302.6194, 56813.9177, 55391.8526, 52750.6295, 50401.417, 47073.197, 44224.5629, 40322.8738, 37039.7758, 32831.7823, 29413.46, 25452.3898, 22419.9561, 18465.572, 15366.1935, 11554.9254, 8625.2064, 4711.9712, 1567.8045, -2419.6733, -5591.1181, -9711.4853, -12956.0607, -17332.0196, -20843.1013, -25302.5059, -28954.5345, -33782.484, -37873.4307, -43442.9695, -48218.6211, -54067.917, -58975.0857, -65119.3093, -70329.3109, -76727.8936, -82137.2857, -88674.9931, -94161.3691, -100854.1019, -106415.0328, -113129.2164, -118713.7601],
    "expenditure_2025_prices": [53334.9417, 58121.7752, 59824.7534, 60593.6313, 62615.2374, 63496.1521, 65995.0135, 66609.735, 68813.2087, 69206.6747, 71505.4727, 71713.6114, 73840.0753, 73830.1999, 75508.4723, 75358.4749, 77497.541, 77399.4378, 79245.8177, 79130.8768, 81360.4539, 81374.3538, 83373.1629, 83297.1684, 85418.3483, 85263.0158, 87590.8689, 87410.6899, 89487.9673, 89373.0337, 91729.1338, 91662.2605, 94321.0961, 94154.1249, 96330.4434, 96007.543, 98410.895, 98117.2908, 100485.3053, 100155.8542, 102484.6006, 102117.3474, 104585.3126, 104153.3529, 106581.2992, 106169.7703],
    "revenue_excl_capital_income_2025_prices": [55178.698, 56764.0519, 57925.0775, 58997.4236, 60281.2647, 61274.6641, 62601.3661, 63555.6153, 64841.0428, 65771.852, 67089.1691, 67982.4604, 69261.9012, 70111.4722, 71321.7589, 72163.5709, 73453.9124, 74274.8533, 75480.5405, 76308.0222, 77626.1759, 78477.0994, 79709.3319, 80517.975, 81769.0053, 82559.7924, 83839.1977, 84599.389, 85813.7311, 86584.129, 87855.862, 88612.2728, 89897.1502, 90623.9563, 91838.7113, 92561.2453, 93844.7547, 94594.702, 95896.6822, 96670.0487, 97996.1798, 98795.8277, 100185.9463, 101003.3547, 102407.3587, 103243.5808],
    "contributions_2025_prices": [39313.4179, 39858.1931, 40605.165, 41402.5663, 42166.0415, 42892.761, 43629.4773, 44372.7971, 45130.1932, 45897.1794, 46669.9266, 47439.6768, 48206.7718, 48980.0353, 49771.8366, 50563.2861, 51325.4053, 52071.9913, 52811.4385, 53566.853, 54337.4338, 55090.5536, 55826.2311, 56557.931, 57288.3504, 58018.4256, 58736.97, 59444.3331, 60150.0488, 60854.772, 61561.4366, 62245.1186, 62909.1523, 63584.5006, 64272.8174, 64972.3417, 65680.988, 66399.6002, 67130.9869, 67876.8251, 68636.7014, 69412.658, 70204.3824, 71007.7169, 71818.9497, 72635.3258],
    "federal_contribution_2025_prices": [10773.6582, 11740.5986, 12084.6002, 12239.9135, 12648.2779, 12826.2227, 13330.9927, 13455.1665, 13900.2682, 13979.7483, 14444.1055, 14486.1495, 14915.6952, 14913.7004, 15252.7114, 15222.4119, 15654.5033, 15634.6864, 16007.6552, 15984.4371, 16434.8117, 16437.6195, 16841.3789, 16826.028, 17254.5064, 17223.1292, 17693.3555, 17656.9594, 18076.5694, 18053.3528, 18529.285, 18515.7766, 19052.8614, 19019.1332, 19458.7496, 19393.5237, 19879.0008, 19819.6927, 20298.0317, 20231.4825, 20701.8893, 20627.7042, 21126.2331, 21038.9773, 21529.4224, 21446.2936],
    "vat_revenue_2025_prices": [4735.2397, 4811.0036, 4883.1686, 5005.2478, 5120.3685, 5212.5352, 5301.1483, 5391.2678, 5477.5281, 5565.1685, 5648.646, 5733.3757, 5819.3764, 5900.8476, 5983.4595, 6067.2279, 6158.6767, 6248.2616, 6336.9899, 6427.6342, 6520.0983, 6610.4672, 6698.7432, 6786.5419, 6874.1869, 6961.7906, 7048.0108, 7132.8892, 7217.57, 7302.1317, 7386.9263, 7468.9632, 7548.6424, 7629.6793, 7712.2723, 7796.2102, 7881.2426, 7967.4709, 8055.232, 8144.7272, 8235.9068, 8329.016, 8424.0172, 8520.4115, 8617.7535, 8715.7128],
    "pay_as_you_go_result_2025_prices": [1843.7563, -1357.7233, -1899.6759, -1596.2077, -2333.9726, -2221.488, -3393.6475, -3054.1197, -3972.1659, -3434.8226, -4416.3036, -3731.151, -4578.1741, -3718.7277, -4186.7134, -3194.904, -4043.6285, -3124.5845, -3765.2772, -2822.8546, -3734.278, -2897.2544, -3663.8309, -2779.1933, -3649.343, -2703.2234, -3751.6711, -2811.3009, -3674.2362, -2788.9047, -3873.2718, -3049.9877, -4423.9459, -3530.1686, -4491.7321, -3446.2978, -4566.1403, -3522.5887, -4588.6231, -3485.8055, -4488.4208, -3321.5196, -4399.3663, -3149.9981, -4173.9405, -2926.1895],
    "mean_pension_2025_prices": [1975.9989, 2126.2445, 2145.4008, 2128.7546, 2147.6821, 2123.1259, 2155.1022, 2131.9122, 2162.9428, 2138.5575, 2175.5001, 2150.5677, 2186.0618, 2161.0827, 2187.7867, 2162.7825, 2202.9192, 2178.2872, 2210.2903, 2186.0294, 2224.0415, 2200.0866, 2230.301, 2206.6749, 2242.6643, 2219.2546, 2260.623, 2237.3456, 2271.2475, 2248.1549, 2287.3008, 2264.4006, 2308.5311, 2285.7351, 2322.7143, 2300.1068, 2342.0206, 2319.6572, 2360.5466, 2338.4095, 2378.3894, 2356.4375, 2400.937, 2379.0918, 2422.4968, 2400.7774]
   },
   "landmarks": {
    "fund_below_one_expenditure_first": 2027,
    "fund_used_up_first": 2045,
    "fund_used_up_last": 2130,
    "fund_used_up_years": 86,
    "fund_debt_interest_first": 2043,
    "fund_negative_first": 2047,
    "fund_negative_last": 2130,
    "fund_negative_years": 84,
    "pay_as_you_go_negative_first": 2026,
    "solidarity_fund_empty_first": null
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
    "fund_below_one_expenditure_first": 2027,
    "fund_used_up_first": 2039,
    "fund_used_up_last": 2130,
    "fund_used_up_years": 92,
    "fund_debt_interest_first": 2038,
    "fund_negative_first": 2040,
    "fund_negative_last": 2130,
    "fund_negative_years": 91,
    "pay_as_you_go_negative_first": 2026,
    "solidarity_fund_empty_first": null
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
    "fund_below_one_expenditure_first": 2027,
    "fund_used_up_first": null,
    "fund_used_up_last": null,
    "fund_used_up_years": 0,
    "fund_debt_interest_first": null,
    "fund_negative_first": null,
    "fund_negative_last": null,
    "fund_negative_years": 0,
    "pay_as_you_go_negative_first": 2026,
    "solidarity_fund_empty_first": null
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
    "commit": "856c89af33aa2d883366273cd9f88afedac7b5d2",
    "fingerprint": "916ac8661231f71b3a213c6dfe23cdd2f931608cc151dbe934e3869c2f76fb28",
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
   "pension_2050": -26.0323,
   "who_pays": {
    "2030_2050": {
     "employees": 1.1609,
     "employers": 1.1609,
     "federal": -0.1013,
     "consumption": 2.15,
     "pensioners": 0.5013,
     "other": 0.0
    },
    "2051_2070": {
     "employees": 1.5052,
     "employers": 1.5052,
     "federal": -0.3685,
     "consumption": 2.806,
     "pensioners": 1.8242,
     "other": 0.0
    }
   },
   "starts": 2030,
   "latest_start": 2030,
   "legal_path": [
    "constitution"
   ],
   "measures": [
    "contribution_rate_employee",
    "contribution_rate_employer",
    "vat_ahv_standard_rate_points",
    "pension_index_wage_weight"
   ],
   "model": {
    "version": "2.0.0",
    "commit": "856c89af33aa2d883366273cd9f88afedac7b5d2",
    "fingerprint": "916ac8661231f71b3a213c6dfe23cdd2f931608cc151dbe934e3869c2f76fb28",
    "data_as_of": "2025-12-31"
   }
  },
  "result": {
   "model": {
    "version": "2.0.0",
    "commit": "856c89af33aa2d883366273cd9f88afedac7b5d2",
    "fingerprint": "916ac8661231f71b3a213c6dfe23cdd2f931608cc151dbe934e3869c2f76fb28",
    "data_as_of": "2025-12-31"
   },
   "runs": {
    "base": {
     "years": {
      "from": 2025,
      "to": 2070
     },
     "yearly": {
      "fund_ratio": [113.1706, 103.1559, 98.6117, 96.2191, 90.735, 92.6214, 91.1967, 93.0727, 91.5124, 93.3133, 91.9068, 93.9993, 93.1356, 95.9913, 95.5336, 99.1977, 100.0406, 104.4873, 105.5779, 110.6582, 112.0138, 117.2923, 118.2415, 123.7387, 125.632, 131.8096, 133.6211, 140.1671, 142.179, 148.8732, 150.3073, 156.8247, 158.5227, 165.3243, 167.0312, 174.4217, 176.3983, 184.108, 185.7764, 193.8294, 196.451, 205.2226, 207.9494, 217.5062, 220.8225, 231.0631],
      "fund_2025_prices": [60359.4674, 59956.0287, 58994.1962, 58302.6194, 56813.9177, 58811.0096, 60185.2473, 61995.4529, 62972.6159, 64579.0641, 65487.386, 67173.3233, 68301.0216, 70385.8155, 71895.0213, 74504.1668, 76774.6508, 80085.558, 82872.4232, 86734.0836, 90013.9235, 94271.6917, 97693.8366, 102142.4532, 106057.7149, 111070.2629, 115376.9101, 120779.9148, 125469.8823, 131208.2613, 136015.781, 141809.6251, 146777.1253, 152803.2891, 158024.342, 164462.6901, 170143.0459, 177049.1197, 183063.7567, 190372.5214, 197059.8359, 205120.5934, 212497.2641, 221344.8456, 229577.2438, 239296.1588],
      "expenditure_2025_prices": [53334.9417, 58121.7752, 59824.7534, 60593.6313, 62615.2374, 63496.1521, 65995.0135, 66609.735, 68813.2087, 69206.6747, 71254.1169, 71461.5009, 73335.0582, 73325.2046, 75256.2505, 75106.7315, 76743.4717, 76646.2485, 78494.0917, 78380.1601, 80359.6602, 80373.2656, 82622.2812, 82546.8701, 84419.3293, 84265.6677, 86346.3486, 86168.5326, 88247.8043, 88134.2512, 90491.7769, 90425.5864, 92590.5852, 92426.3854, 94607.6521, 94290.2706, 96453.904, 96165.9001, 98539.8114, 98216.5607, 100309.8946, 99950.2909, 102187.0062, 101764.8443, 103964.6047, 103563.1042],
      "revenue_excl_capital_income_2025_prices": [55178.698, 56764.0519, 57925.0775, 58997.4236, 60281.2647, 64642.9599, 66500.5863, 67521.1966, 68872.2542, 69869.6274, 71201.5125, 72160.3028, 73454.6397, 74368.8643, 75696.1202, 76604.3346, 77860.9066, 78748.3456, 80020.0147, 80914.8049, 82250.8949, 83168.6597, 84516.7854, 85390.5444, 86656.2174, 87512.1957, 88805.5017, 89629.0064, 90906.4412, 91739.7197, 93074.5148, 93891.796, 95135.9056, 95923.2637, 97200.1624, 97985.9511, 99283.9876, 100098.9016, 101467.0431, 102307.9161, 103653.9949, 104524.1175, 105937.8537, 106828.6027, 108258.5762, 109169.344],
      "contributions_2025_prices": [39313.4179, 39858.1931, 40605.165, 41402.5663, 42166.0415, 44864.8419, 45635.4303, 46412.9257, 47205.1446, 48007.3945, 48815.6703, 49620.8113, 50423.1751, 51231.9909, 52060.1969, 52888.0349, 53685.194, 54466.1058, 55239.5507, 56029.6968, 56835.7066, 57623.4527, 58392.9543, 59158.2956, 59922.2976, 60685.9394, 61437.5203, 62177.4059, 62915.5682, 63652.6925, 64391.8475, 65106.9631, 65801.5272, 66507.9259, 67227.8894, 67959.5758, 68700.8035, 69452.4554, 70217.469, 70997.5987, 71792.4118, 72604.0446, 73432.1701, 74272.4395, 75120.9703, 75974.881],
      "federal_contribution_2025_prices": [10773.6582, 11740.5986, 12084.6002, 12239.9135, 12648.2779, 12826.2227, 13330.9927, 13455.1665, 13900.2682, 13979.7483, 14393.3316, 14435.2232, 14813.6818, 14811.6913, 15201.7626, 15171.5598, 15502.1813, 15482.5422, 15855.8065, 15832.7923, 16232.6514, 16235.3997, 16689.7008, 16674.4678, 17052.7045, 17021.6649, 17441.9624, 17406.0436, 17826.0565, 17803.1187, 18279.3389, 18265.9684, 18703.2982, 18670.1299, 19110.7457, 19046.6347, 19483.6886, 19425.5118, 19905.0419, 19839.7453, 20262.5987, 20189.9588, 20641.7752, 20556.4985, 21000.8502, 20919.747],
      "vat_revenue_2025_prices": [4735.2397, 4811.0036, 4883.1686, 5005.2478, 5120.3685, 6608.7499, 7194.4155, 7316.7206, 7433.7881, 7552.7287, 7666.0196, 7781.0099, 7897.7251, 8008.2932, 8120.4093, 8234.0951, 8358.2041, 8479.7836, 8600.2006, 8723.2178, 8848.7048, 8971.3484, 9091.1515, 9210.3068, 9329.2537, 9448.1444, 9565.1575, 9680.3497, 9795.2735, 9910.0358, 10025.1143, 10136.45, 10244.5861, 10354.5648, 10466.6553, 10580.571, 10695.9721, 10812.9962, 10932.1005, 11053.5583, 11177.3021, 11303.6645, 11432.5947, 11563.4156, 11695.5227, 11828.4673],
      "pay_as_you_go_result_2025_prices": [1843.7563, -1357.7233, -1899.6759, -1596.2077, -2333.9726, 1146.8077, 505.5728, 911.4616, 59.0455, 662.9527, -52.6044, 698.8019, 119.5815, 1043.6598, 439.8697, 1497.6031, 1117.4349, 2102.0971, 1525.923, 2534.6448, 1891.2347, 2795.3941, 1894.5042, 2843.6743, 2236.888, 3246.528, 2459.1531, 3460.4739, 2658.6369, 3605.4685, 2582.7379, 3466.2097, 2545.3203, 3496.8783, 2592.5104, 3695.6805, 2830.0836, 3933.0015, 2927.2317, 4091.3553, 3344.1003, 4573.8265, 3750.8475, 5063.7585, 4293.9715, 5606.2398],
      "mean_pension_2025_prices": [1975.9989, 2126.2445, 2145.4008, 2128.7546, 2147.6821, 2123.1259, 2155.1022, 2131.9122, 2162.9428, 2138.5575, 2167.8129, 2142.9686, 2171.0374, 2146.2299, 2180.4451, 2155.5248, 2181.3923, 2157.001, 2189.2399, 2165.21, 2196.5842, 2172.925, 2210.1476, 2186.735, 2216.3573, 2193.2223, 2228.4204, 2205.4746, 2239.7024, 2216.9305, 2256.3913, 2233.8006, 2266.1172, 2243.74, 2281.1312, 2258.9284, 2295.4132, 2273.4949, 2314.8218, 2293.1135, 2327.9047, 2306.4188, 2345.8696, 2324.5255, 2363.0159, 2341.8298]
     },
     "landmarks": {
      "fund_below_one_expenditure_first": 2027,
      "fund_used_up_first": null,
      "fund_used_up_last": null,
      "fund_used_up_years": 0,
      "fund_debt_interest_first": null,
      "fund_negative_first": null,
      "fund_negative_last": null,
      "fund_negative_years": 0,
      "pay_as_you_go_negative_first": 2026,
      "solidarity_fund_empty_first": null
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
      "fund_below_one_expenditure_first": 2027,
      "fund_used_up_first": 2052,
      "fund_used_up_last": 2130,
      "fund_used_up_years": 79,
      "fund_debt_interest_first": 2051,
      "fund_negative_first": 2054,
      "fund_negative_last": 2130,
      "fund_negative_years": 77,
      "pay_as_you_go_negative_first": 2026,
      "solidarity_fund_empty_first": null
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
      "fund_below_one_expenditure_first": 2027,
      "fund_used_up_first": null,
      "fund_used_up_last": null,
      "fund_used_up_years": 0,
      "fund_debt_interest_first": null,
      "fund_negative_first": null,
      "fund_negative_last": null,
      "fund_negative_years": 0,
      "pay_as_you_go_negative_first": 2026,
      "solidarity_fund_empty_first": null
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
      "fund_ratio": [113.1706, 103.1559, 98.6117, 96.2191, 90.735, 87.2366, 79.9312, 75.6667, 68.4072, 63.9022, 56.3913, 51.6496, 44.4634, 39.8393, 33.708, 29.7511, 23.8273, 19.8531, 14.5811, 10.8999, 5.7915, 1.9267, -2.9022, -6.7123, -11.3693, -15.1954, -19.7875, -23.845, -28.2748, -32.3974, -36.8285, -41.3185, -46.0586, -51.2124, -56.1275, -61.4276, -66.1708, -71.6788, -76.3573, -82.0095, -86.5252, -92.209, -96.4324, -102.1715, -106.1436, -111.815],
      "fund_2025_prices": [60359.4674, 59956.0287, 58994.1962, 58302.6194, 56813.9177, 55391.8526, 52750.6295, 50401.417, 47073.197, 44224.5629, 40322.8738, 37039.7758, 32831.7823, 29413.46, 25452.3898, 22419.9561, 18465.572, 15366.1935, 11554.9254, 8625.2064, 4711.9712, 1567.8045, -2419.6733, -5591.1181, -9711.4853, -12956.0607, -17332.0196, -20843.1013, -25302.5059, -28954.5345, -33782.484, -37873.4307, -43442.9695, -48218.6211, -54067.917, -58975.0857, -65119.3093, -70329.3109, -76727.8936, -82137.2857, -88674.9931, -94161.3691, -100854.1019, -106415.0328, -113129.2164, -118713.7601],
      "expenditure_2025_prices": [53334.9417, 58121.7752, 59824.7534, 60593.6313, 62615.2374, 63496.1521, 65995.0135, 66609.735, 68813.2087, 69206.6747, 71505.4727, 71713.6114, 73840.0753, 73830.1999, 75508.4723, 75358.4749, 77497.541, 77399.4378, 79245.8177, 79130.8768, 81360.4539, 81374.3538, 83373.1629, 83297.1684, 85418.3483, 85263.0158, 87590.8689, 87410.6899, 89487.9673, 89373.0337, 91729.1338, 91662.2605, 94321.0961, 94154.1249, 96330.4434, 96007.543, 98410.895, 98117.2908, 100485.3053, 100155.8542, 102484.6006, 102117.3474, 104585.3126, 104153.3529, 106581.2992, 106169.7703],
      "revenue_excl_capital_income_2025_prices": [55178.698, 56764.0519, 57925.0775, 58997.4236, 60281.2647, 61274.6641, 62601.3661, 63555.6153, 64841.0428, 65771.852, 67089.1691, 67982.4604, 69261.9012, 70111.4722, 71321.7589, 72163.5709, 73453.9124, 74274.8533, 75480.5405, 76308.0222, 77626.1759, 78477.0994, 79709.3319, 80517.975, 81769.0053, 82559.7924, 83839.1977, 84599.389, 85813.7311, 86584.129, 87855.862, 88612.2728, 89897.1502, 90623.9563, 91838.7113, 92561.2453, 93844.7547, 94594.702, 95896.6822, 96670.0487, 97996.1798, 98795.8277, 100185.9463, 101003.3547, 102407.3587, 103243.5808],
      "contributions_2025_prices": [39313.4179, 39858.1931, 40605.165, 41402.5663, 42166.0415, 42892.761, 43629.4773, 44372.7971, 45130.1932, 45897.1794, 46669.9266, 47439.6768, 48206.7718, 48980.0353, 49771.8366, 50563.2861, 51325.4053, 52071.9913, 52811.4385, 53566.853, 54337.4338, 55090.5536, 55826.2311, 56557.931, 57288.3504, 58018.4256, 58736.97, 59444.3331, 60150.0488, 60854.772, 61561.4366, 62245.1186, 62909.1523, 63584.5006, 64272.8174, 64972.3417, 65680.988, 66399.6002, 67130.9869, 67876.8251, 68636.7014, 69412.658, 70204.3824, 71007.7169, 71818.9497, 72635.3258],
      "federal_contribution_2025_prices": [10773.6582, 11740.5986, 12084.6002, 12239.9135, 12648.2779, 12826.2227, 13330.9927, 13455.1665, 13900.2682, 13979.7483, 14444.1055, 14486.1495, 14915.6952, 14913.7004, 15252.7114, 15222.4119, 15654.5033, 15634.6864, 16007.6552, 15984.4371, 16434.8117, 16437.6195, 16841.3789, 16826.028, 17254.5064, 17223.1292, 17693.3555, 17656.9594, 18076.5694, 18053.3528, 18529.285, 18515.7766, 19052.8614, 19019.1332, 19458.7496, 19393.5237, 19879.0008, 19819.6927, 20298.0317, 20231.4825, 20701.8893, 20627.7042, 21126.2331, 21038.9773, 21529.4224, 21446.2936],
      "vat_revenue_2025_prices": [4735.2397, 4811.0036, 4883.1686, 5005.2478, 5120.3685, 5212.5352, 5301.1483, 5391.2678, 5477.5281, 5565.1685, 5648.646, 5733.3757, 5819.3764, 5900.8476, 5983.4595, 6067.2279, 6158.6767, 6248.2616, 6336.9899, 6427.6342, 6520.0983, 6610.4672, 6698.7432, 6786.5419, 6874.1869, 6961.7906, 7048.0108, 7132.8892, 7217.57, 7302.1317, 7386.9263, 7468.9632, 7548.6424, 7629.6793, 7712.2723, 7796.2102, 7881.2426, 7967.4709, 8055.232, 8144.7272, 8235.9068, 8329.016, 8424.0172, 8520.4115, 8617.7535, 8715.7128],
      "pay_as_you_go_result_2025_prices": [1843.7563, -1357.7233, -1899.6759, -1596.2077, -2333.9726, -2221.488, -3393.6475, -3054.1197, -3972.1659, -3434.8226, -4416.3036, -3731.151, -4578.1741, -3718.7277, -4186.7134, -3194.904, -4043.6285, -3124.5845, -3765.2772, -2822.8546, -3734.278, -2897.2544, -3663.8309, -2779.1933, -3649.343, -2703.2234, -3751.6711, -2811.3009, -3674.2362, -2788.9047, -3873.2718, -3049.9877, -4423.9459, -3530.1686, -4491.7321, -3446.2978, -4566.1403, -3522.5887, -4588.6231, -3485.8055, -4488.4208, -3321.5196, -4399.3663, -3149.9981, -4173.9405, -2926.1895],
      "mean_pension_2025_prices": [1975.9989, 2126.2445, 2145.4008, 2128.7546, 2147.6821, 2123.1259, 2155.1022, 2131.9122, 2162.9428, 2138.5575, 2175.5001, 2150.5677, 2186.0618, 2161.0827, 2187.7867, 2162.7825, 2202.9192, 2178.2872, 2210.2903, 2186.0294, 2224.0415, 2200.0866, 2230.301, 2206.6749, 2242.6643, 2219.2546, 2260.623, 2237.3456, 2271.2475, 2248.1549, 2287.3008, 2264.4006, 2308.5311, 2285.7351, 2322.7143, 2300.1068, 2342.0206, 2319.6572, 2360.5466, 2338.4095, 2378.3894, 2356.4375, 2400.937, 2379.0918, 2422.4968, 2400.7774]
     },
     "landmarks": {
      "fund_below_one_expenditure_first": 2027,
      "fund_used_up_first": 2045,
      "fund_used_up_last": 2130,
      "fund_used_up_years": 86,
      "fund_debt_interest_first": 2043,
      "fund_negative_first": 2047,
      "fund_negative_last": 2130,
      "fund_negative_years": 84,
      "pay_as_you_go_negative_first": 2026,
      "solidarity_fund_empty_first": null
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
      "fund_below_one_expenditure_first": 2027,
      "fund_used_up_first": 2039,
      "fund_used_up_last": 2130,
      "fund_used_up_years": 92,
      "fund_debt_interest_first": 2038,
      "fund_negative_first": 2040,
      "fund_negative_last": 2130,
      "fund_negative_years": 91,
      "pay_as_you_go_negative_first": 2026,
      "solidarity_fund_empty_first": null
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
      "fund_below_one_expenditure_first": 2027,
      "fund_used_up_first": null,
      "fund_used_up_last": null,
      "fund_used_up_years": 0,
      "fund_debt_interest_first": null,
      "fund_negative_first": null,
      "fund_negative_last": null,
      "fund_negative_years": 0,
      "pay_as_you_go_negative_first": 2026,
      "solidarity_fund_empty_first": null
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
     "legal": {
      "path": "law",
      "unclear": false,
      "articles": [
       "Art. 5 Abs. 1 AHVG (Selbstständige: Art. 8)",
       "Art. 13 AHVG"
      ]
     },
     "who_pays": {
      "2030_2050": {
       "employees": 1.1609,
       "employers": 1.1609,
       "federal": 0.0,
       "consumption": 0.0,
       "pensioners": 0.0,
       "other": 0.0
      },
      "2051_2070": {
       "employees": 1.5052,
       "employers": 1.5052,
       "federal": 0.0,
       "consumption": 0.0,
       "pensioners": 0.0,
       "other": 0.0
      }
     }
    },
    {
     "step": "m2",
     "by_year": {
      "2050": 64.6491,
      "2070": 141.2491
     },
     "legal": {
      "path": "constitution",
      "unclear": false,
      "articles": [
       "Art. 130 Abs. 1, 3 und 3ter BV: Die Höchstsätze sind ausgeschöpft"
      ]
     },
     "who_pays": {
      "2030_2050": {
       "employees": 0.0,
       "employers": 0.0,
       "federal": 0.0,
       "consumption": 2.15,
       "pensioners": 0.0,
       "other": 0.0
      },
      "2051_2070": {
       "employees": 0.0,
       "employers": 0.0,
       "federal": 0.0,
       "consumption": 2.806,
       "pensioners": 0.0,
       "other": 0.0
      }
     }
    },
    {
     "step": "m3",
     "by_year": {
      "2050": 11.196,
      "2070": 44.6384
     },
     "legal": {
      "path": "law",
      "unclear": false,
      "articles": [
       "Art. 33ter Abs. 2 und 3 AHVG"
      ]
     },
     "who_pays": {
      "2030_2050": {
       "employees": 0.0,
       "employers": 0.0,
       "federal": -0.1013,
       "consumption": 0.0,
       "pensioners": 0.5013,
       "other": 0.0
      },
      "2051_2070": {
       "employees": 0.0,
       "employers": 0.0,
       "federal": -0.3685,
       "consumption": 0.0,
       "pensioners": 1.8242,
       "other": 0.0
      }
     }
    },
    {
     "step": "together",
     "by_year": {
      "2050": 1.4958,
      "2070": 5.4568
     }
    }
   ],
   "who_pays": {
    "2030_2050": {
     "employees": 1.1609,
     "employers": 1.1609,
     "federal": -0.1013,
     "consumption": 2.15,
     "pensioners": 0.5013,
     "other": 0.0
    },
    "2051_2070": {
     "employees": 1.5052,
     "employers": 1.5052,
     "federal": -0.3685,
     "consumption": 2.806,
     "pensioners": 1.8242,
     "other": 0.0
    }
   },
   "pension": {
    "2030": {
     "with": 2123.1259,
     "without": 2123.1259
    },
    "2040": {
     "with": 2155.5248,
     "without": 2162.7825
    },
    "2050": {
     "with": 2193.2223,
     "without": 2219.2546
    },
    "2070": {
     "with": 2341.8298,
     "without": 2400.7774
    }
   },
   "placeholders": {},
   "alternatives": {},
   "turning_points": {
    "szenario:bevoelkerung": {
     "low": {
      "2050": 20.559,
      "2070": -154.5362
     },
     "high": {
      "2050": 225.6771,
      "2070": 520.8614
     }
    },
    "annahme:neue_renten": {
     "lang": {
      "2050": 121.4444,
      "2070": 193.8439
     },
     "kurz": {
      "2050": 153.1238,
      "2070": 308.4434
     }
    },
    "annahme:selbststaendige": {
     "eigener_weg": {
      "2050": 114.4865,
      "2070": 190.3991
     }
    },
    "annahme:strukturfaktor": {
     "tiefer": {
      "2050": 126.9494,
      "2070": 189.5969
     }
    },
    "annahme:bevoelkerung": {
     "eurostat": {
      "2050": 139.5028,
      "2070": 254.7337
     }
    },
    "annahme:mehrwertsteuer": {
     "langsamer": {
      "2050": 127.1372,
      "2070": 190.3897
     }
    },
    "annahme:stellen_2026": {
     "bund_dezember": {
      "2050": 148.2613,
      "2070": 267.5555
     },
     "bund_dezember_voruebergehend": {
      "2050": 130.8341,
      "2070": 228.7935
     },
     "bsv": {
      "2050": 128.0699,
      "2070": 223.0803
     }
    },
    "annahme:stellen_2025": {
     "betriebe": {
      "2050": 140.1634,
      "2070": 248.0112
     }
    },
    "annahme:pflege": {
     "halb": {
      "2050": 133.5528,
      "2070": 236.539
     },
     "ganz": {
      "2050": 135.2079,
      "2070": 241.5453
     }
    },
    "annahme:schuldzins": {
     "bund": {
      "2050": 131.8096,
      "2070": 231.0631
     }
    },
    "annahme:zins_der_iv": {
     "ein_prozent": {
      "2050": 128.1954,
      "2070": 224.8843
     }
    },
    "annahme:rendite": {
     "tiefer": {
      "2050": 121.8452,
      "2070": 204.0791
     }
    },
    "annahme:spielbanken": {
     "fest": {
      "2050": 131.2762,
      "2070": 227.0266
     }
    }
   },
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
    "commit": "856c89af33aa2d883366273cd9f88afedac7b5d2",
    "fingerprint": "916ac8661231f71b3a213c6dfe23cdd2f931608cc151dbe934e3869c2f76fb28",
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
   "pension_2050": -5.0519,
   "who_pays": {
    "2030_2050": {
     "employees": 0.3743,
     "employers": 0.3743,
     "federal": -0.9577,
     "consumption": 0.0056,
     "pensioners": 4.7409,
     "other": 0.0003
    },
    "2051_2070": {
     "employees": 0.656,
     "employers": 0.656,
     "federal": -1.6828,
     "consumption": 0.0266,
     "pensioners": 8.3305,
     "other": 0.0014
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
    "commit": "856c89af33aa2d883366273cd9f88afedac7b5d2",
    "fingerprint": "916ac8661231f71b3a213c6dfe23cdd2f931608cc151dbe934e3869c2f76fb28",
    "data_as_of": "2025-12-31"
   }
  },
  "result": {
   "model": {
    "version": "2.0.0",
    "commit": "856c89af33aa2d883366273cd9f88afedac7b5d2",
    "fingerprint": "916ac8661231f71b3a213c6dfe23cdd2f931608cc151dbe934e3869c2f76fb28",
    "data_as_of": "2025-12-31"
   },
   "runs": {
    "base": {
     "years": {
      "from": 2025,
      "to": 2070
     },
     "yearly": {
      "fund_ratio": [113.1706, 103.1934, 98.7371, 96.4691, 91.1579, 88.936, 84.3483, 83.8103, 80.9513, 81.1662, 77.4829, 77.2601, 74.7314, 76.8405, 77.5235, 82.4378, 83.9905, 89.0739, 91.3871, 97.4369, 99.8199, 106.2922, 109.4199, 116.4809, 119.5858, 127.2414, 130.2074, 138.1961, 141.9121, 150.4074, 153.7273, 162.1597, 164.3978, 172.5597, 175.4494, 184.1551, 186.749, 195.7545, 198.4459, 207.6605, 210.5634, 220.3039, 222.9061, 233.1024, 236.2369, 247.17],
      "fund_2025_prices": [60359.4674, 59977.8332, 59069.1983, 58454.1051, 57078.7116, 56139.3238, 54697.4686, 54242.0703, 53546.9584, 53726.1645, 53014.1445, 53030.4071, 52586.6899, 53587.4091, 54792.8331, 57607.6586, 60064.8866, 63569.6007, 66702.0462, 70938.0098, 74602.7868, 79319.912, 83572.8524, 88847.9929, 93520.7586, 99284.4174, 104314.7227, 110436.6376, 116017.1608, 122684.1166, 128611.2482, 135522.6317, 141375.906, 148209.2449, 154300.8783, 161513.5406, 167902.123, 175466.1797, 182239.3846, 190198.0282, 197427.1133, 205921.724, 213587.2167, 222593.0263, 230892.9745, 240617.621],
      "expenditure_2025_prices": [53334.9417, 58121.7752, 59824.7534, 60593.6313, 62615.2374, 63123.2914, 64847.1877, 64720.0346, 66147.1087, 66192.801, 68420.4572, 68638.7755, 70367.6414, 69738.5255, 70679.0301, 69880.1877, 71513.9129, 71367.2626, 72988.4739, 72804.0624, 74737.3608, 74624.4217, 76378.1319, 76276.9056, 78203.9032, 78028.3976, 80114.2575, 79912.9839, 81752.8589, 81567.8821, 83661.9567, 83573.5773, 85996.223, 85888.6995, 87946.1002, 87705.1562, 89907.9298, 89635.8492, 91833.2635, 91590.8648, 93761.3479, 93471.6622, 95819.3877, 95491.5078, 97737.8904, 97349.0234],
      "revenue_excl_capital_income_2025_prices": [55178.698, 56785.5753, 57977.2527, 59071.6569, 60390.3767, 61372.7507, 62621.6868, 63495.9138, 64697.866, 65620.4869, 66969.3329, 67921.002, 69198.9596, 70003.7682, 71129.7541, 71896.36, 73127.4684, 73968.9404, 75159.8213, 76005.9005, 77299.2012, 78156.4766, 79366.5438, 80194.6076, 81431.2247, 82244.7608, 83502.0288, 84283.7445, 85477.3085, 86259.8266, 87501.853, 88273.7854, 89526.137, 90276.0043, 91476.2249, 92227.1408, 93484.5558, 94252.4912, 95530.7601, 96331.0425, 97635.4386, 98458.8711, 99832.4689, 100683.3001, 102067.4905, 102928.6383],
      "contributions_2025_prices": [39313.4179, 39879.7165, 40657.3402, 41476.7997, 42275.1535, 43066.1655, 43881.6589, 44694.8151, 45525.5686, 46354.6167, 47173.2635, 47999.3352, 48845.2619, 49698.8496, 50555.3792, 51402.6892, 52204.3213, 52979.2644, 53747.358, 54533.1856, 55336.3109, 56119.2549, 56880.6067, 57635.4587, 58389.2895, 59144.5657, 59888.2198, 60619.8185, 61351.0046, 62080.3885, 62809.0073, 63511.6151, 64190.3741, 64876.7927, 65574.8106, 66286.1381, 67008.9133, 67740.977, 68483.2673, 69238.7735, 70009.1468, 70793.7454, 71593.8308, 72409.6674, 73237.3878, 74073.3618],
      "federal_contribution_2025_prices": [10773.6582, 11740.5986, 12084.6002, 12239.9135, 12648.2779, 12750.9049, 13099.1319, 13073.447, 13361.7159, 13370.9458, 13820.9324, 13865.0327, 14214.2636, 14087.1822, 14277.1641, 14115.7979, 14445.8104, 14416.187, 14743.6717, 14706.4206, 15096.9469, 15074.1332, 15428.3826, 15407.9349, 15797.1884, 15761.7363, 16183.08, 16142.4227, 16514.0775, 16476.7122, 16899.7152, 16881.8626, 17371.2371, 17349.5173, 17765.1122, 17716.4416, 18161.4018, 18106.4415, 18550.3192, 18501.3547, 18939.7923, 18881.2758, 19355.5163, 19289.2846, 19743.0539, 19664.5027],
      "vat_revenue_2025_prices": [4735.2397, 4811.0036, 4883.1686, 5005.2478, 5120.3685, 5212.5352, 5301.1483, 5391.2678, 5477.5281, 5565.1685, 5648.646, 5733.3757, 5819.3764, 5900.8476, 5983.4595, 6067.2279, 6161.8472, 6253.3163, 6343.9769, 6436.7307, 6531.5262, 6623.9396, 6713.8045, 6802.9022, 6891.8793, 6981.027, 7068.8029, 7155.1559, 7241.4602, 7327.5518, 7413.553, 7496.4842, 7576.6003, 7657.6205, 7740.0099, 7823.9702, 7909.2817, 7995.6896, 8083.3046, 8172.4794, 8263.4091, 8356.0179, 8450.4546, 8546.7504, 8644.449, 8743.1217],
      "pay_as_you_go_result_2025_prices": [1843.7563, -1336.1999, -1847.5007, -1521.9744, -2224.8607, -1750.5407, -2225.5009, -1224.1208, -1449.2427, -572.3141, -1451.1244, -717.7736, -1168.6818, 265.2427, 450.7241, 2016.1723, 1613.5554, 2601.6778, 2171.3474, 3201.8381, 2561.8404, 3532.0548, 2988.4118, 3917.702, 3227.3215, 4216.3632, 3387.7712, 4370.7606, 3724.4495, 4691.9445, 3839.8963, 4700.2081, 3529.9139, 4387.3048, 3530.1247, 4521.9846, 3576.626, 4616.642, 3697.4965, 4740.1777, 3874.0907, 4987.2089, 4013.0812, 5191.7922, 4329.6001, 5579.6149],
      "mean_pension_2025_prices": [1975.9989, 2126.2445, 2145.4008, 2128.7546, 2147.6821, 2123.9273, 2156.7044, 2134.6783, 2166.7022, 2141.8616, 2178.8204, 2153.2106, 2189.4608, 2165.1471, 2192.5279, 2168.029, 2207.3305, 2181.4341, 2212.2485, 2186.85, 2223.7869, 2198.809, 2228.0298, 2203.4692, 2238.453, 2214.2027, 2254.5963, 2230.5176, 2263.4748, 2239.6841, 2277.9621, 2254.4643, 2297.8077, 2274.5886, 2310.8411, 2287.8709, 2329.0792, 2306.4241, 2346.7593, 2324.5048, 2363.9801, 2341.9608, 2386.0592, 2364.174, 2407.1536, 2385.4032]
     },
     "landmarks": {
      "fund_below_one_expenditure_first": 2027,
      "fund_used_up_first": null,
      "fund_used_up_last": null,
      "fund_used_up_years": 0,
      "fund_debt_interest_first": null,
      "fund_negative_first": null,
      "fund_negative_last": null,
      "fund_negative_years": 0,
      "pay_as_you_go_negative_first": 2026,
      "solidarity_fund_empty_first": null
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
      "fund_below_one_expenditure_first": 2027,
      "fund_used_up_first": 2052,
      "fund_used_up_last": 2130,
      "fund_used_up_years": 79,
      "fund_debt_interest_first": 2050,
      "fund_negative_first": 2054,
      "fund_negative_last": 2130,
      "fund_negative_years": 77,
      "pay_as_you_go_negative_first": 2026,
      "solidarity_fund_empty_first": null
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
      "fund_below_one_expenditure_first": 2027,
      "fund_used_up_first": null,
      "fund_used_up_last": null,
      "fund_used_up_years": 0,
      "fund_debt_interest_first": null,
      "fund_negative_first": null,
      "fund_negative_last": null,
      "fund_negative_years": 0,
      "pay_as_you_go_negative_first": 2026,
      "solidarity_fund_empty_first": null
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
      "fund_ratio": [113.1706, 103.1559, 98.6117, 96.2191, 90.735, 87.2366, 79.9312, 75.6667, 68.4072, 63.9022, 56.3913, 51.6496, 44.4634, 39.8393, 33.708, 29.7511, 23.8273, 19.8531, 14.5811, 10.8999, 5.7915, 1.9267, -2.9022, -6.7123, -11.3693, -15.1954, -19.7875, -23.845, -28.2748, -32.3974, -36.8285, -41.3185, -46.0586, -51.2124, -56.1275, -61.4276, -66.1708, -71.6788, -76.3573, -82.0095, -86.5252, -92.209, -96.4324, -102.1715, -106.1436, -111.815],
      "fund_2025_prices": [60359.4674, 59956.0287, 58994.1962, 58302.6194, 56813.9177, 55391.8526, 52750.6295, 50401.417, 47073.197, 44224.5629, 40322.8738, 37039.7758, 32831.7823, 29413.46, 25452.3898, 22419.9561, 18465.572, 15366.1935, 11554.9254, 8625.2064, 4711.9712, 1567.8045, -2419.6733, -5591.1181, -9711.4853, -12956.0607, -17332.0196, -20843.1013, -25302.5059, -28954.5345, -33782.484, -37873.4307, -43442.9695, -48218.6211, -54067.917, -58975.0857, -65119.3093, -70329.3109, -76727.8936, -82137.2857, -88674.9931, -94161.3691, -100854.1019, -106415.0328, -113129.2164, -118713.7601],
      "expenditure_2025_prices": [53334.9417, 58121.7752, 59824.7534, 60593.6313, 62615.2374, 63496.1521, 65995.0135, 66609.735, 68813.2087, 69206.6747, 71505.4727, 71713.6114, 73840.0753, 73830.1999, 75508.4723, 75358.4749, 77497.541, 77399.4378, 79245.8177, 79130.8768, 81360.4539, 81374.3538, 83373.1629, 83297.1684, 85418.3483, 85263.0158, 87590.8689, 87410.6899, 89487.9673, 89373.0337, 91729.1338, 91662.2605, 94321.0961, 94154.1249, 96330.4434, 96007.543, 98410.895, 98117.2908, 100485.3053, 100155.8542, 102484.6006, 102117.3474, 104585.3126, 104153.3529, 106581.2992, 106169.7703],
      "revenue_excl_capital_income_2025_prices": [55178.698, 56764.0519, 57925.0775, 58997.4236, 60281.2647, 61274.6641, 62601.3661, 63555.6153, 64841.0428, 65771.852, 67089.1691, 67982.4604, 69261.9012, 70111.4722, 71321.7589, 72163.5709, 73453.9124, 74274.8533, 75480.5405, 76308.0222, 77626.1759, 78477.0994, 79709.3319, 80517.975, 81769.0053, 82559.7924, 83839.1977, 84599.389, 85813.7311, 86584.129, 87855.862, 88612.2728, 89897.1502, 90623.9563, 91838.7113, 92561.2453, 93844.7547, 94594.702, 95896.6822, 96670.0487, 97996.1798, 98795.8277, 100185.9463, 101003.3547, 102407.3587, 103243.5808],
      "contributions_2025_prices": [39313.4179, 39858.1931, 40605.165, 41402.5663, 42166.0415, 42892.761, 43629.4773, 44372.7971, 45130.1932, 45897.1794, 46669.9266, 47439.6768, 48206.7718, 48980.0353, 49771.8366, 50563.2861, 51325.4053, 52071.9913, 52811.4385, 53566.853, 54337.4338, 55090.5536, 55826.2311, 56557.931, 57288.3504, 58018.4256, 58736.97, 59444.3331, 60150.0488, 60854.772, 61561.4366, 62245.1186, 62909.1523, 63584.5006, 64272.8174, 64972.3417, 65680.988, 66399.6002, 67130.9869, 67876.8251, 68636.7014, 69412.658, 70204.3824, 71007.7169, 71818.9497, 72635.3258],
      "federal_contribution_2025_prices": [10773.6582, 11740.5986, 12084.6002, 12239.9135, 12648.2779, 12826.2227, 13330.9927, 13455.1665, 13900.2682, 13979.7483, 14444.1055, 14486.1495, 14915.6952, 14913.7004, 15252.7114, 15222.4119, 15654.5033, 15634.6864, 16007.6552, 15984.4371, 16434.8117, 16437.6195, 16841.3789, 16826.028, 17254.5064, 17223.1292, 17693.3555, 17656.9594, 18076.5694, 18053.3528, 18529.285, 18515.7766, 19052.8614, 19019.1332, 19458.7496, 19393.5237, 19879.0008, 19819.6927, 20298.0317, 20231.4825, 20701.8893, 20627.7042, 21126.2331, 21038.9773, 21529.4224, 21446.2936],
      "vat_revenue_2025_prices": [4735.2397, 4811.0036, 4883.1686, 5005.2478, 5120.3685, 5212.5352, 5301.1483, 5391.2678, 5477.5281, 5565.1685, 5648.646, 5733.3757, 5819.3764, 5900.8476, 5983.4595, 6067.2279, 6158.6767, 6248.2616, 6336.9899, 6427.6342, 6520.0983, 6610.4672, 6698.7432, 6786.5419, 6874.1869, 6961.7906, 7048.0108, 7132.8892, 7217.57, 7302.1317, 7386.9263, 7468.9632, 7548.6424, 7629.6793, 7712.2723, 7796.2102, 7881.2426, 7967.4709, 8055.232, 8144.7272, 8235.9068, 8329.016, 8424.0172, 8520.4115, 8617.7535, 8715.7128],
      "pay_as_you_go_result_2025_prices": [1843.7563, -1357.7233, -1899.6759, -1596.2077, -2333.9726, -2221.488, -3393.6475, -3054.1197, -3972.1659, -3434.8226, -4416.3036, -3731.151, -4578.1741, -3718.7277, -4186.7134, -3194.904, -4043.6285, -3124.5845, -3765.2772, -2822.8546, -3734.278, -2897.2544, -3663.8309, -2779.1933, -3649.343, -2703.2234, -3751.6711, -2811.3009, -3674.2362, -2788.9047, -3873.2718, -3049.9877, -4423.9459, -3530.1686, -4491.7321, -3446.2978, -4566.1403, -3522.5887, -4588.6231, -3485.8055, -4488.4208, -3321.5196, -4399.3663, -3149.9981, -4173.9405, -2926.1895],
      "mean_pension_2025_prices": [1975.9989, 2126.2445, 2145.4008, 2128.7546, 2147.6821, 2123.1259, 2155.1022, 2131.9122, 2162.9428, 2138.5575, 2175.5001, 2150.5677, 2186.0618, 2161.0827, 2187.7867, 2162.7825, 2202.9192, 2178.2872, 2210.2903, 2186.0294, 2224.0415, 2200.0866, 2230.301, 2206.6749, 2242.6643, 2219.2546, 2260.623, 2237.3456, 2271.2475, 2248.1549, 2287.3008, 2264.4006, 2308.5311, 2285.7351, 2322.7143, 2300.1068, 2342.0206, 2319.6572, 2360.5466, 2338.4095, 2378.3894, 2356.4375, 2400.937, 2379.0918, 2422.4968, 2400.7774]
     },
     "landmarks": {
      "fund_below_one_expenditure_first": 2027,
      "fund_used_up_first": 2045,
      "fund_used_up_last": 2130,
      "fund_used_up_years": 86,
      "fund_debt_interest_first": 2043,
      "fund_negative_first": 2047,
      "fund_negative_last": 2130,
      "fund_negative_years": 84,
      "pay_as_you_go_negative_first": 2026,
      "solidarity_fund_empty_first": null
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
      "fund_below_one_expenditure_first": 2027,
      "fund_used_up_first": 2039,
      "fund_used_up_last": 2130,
      "fund_used_up_years": 92,
      "fund_debt_interest_first": 2038,
      "fund_negative_first": 2040,
      "fund_negative_last": 2130,
      "fund_negative_years": 91,
      "pay_as_you_go_negative_first": 2026,
      "solidarity_fund_empty_first": null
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
      "fund_below_one_expenditure_first": 2027,
      "fund_used_up_first": null,
      "fund_used_up_last": null,
      "fund_used_up_years": 0,
      "fund_debt_interest_first": null,
      "fund_negative_first": null,
      "fund_negative_last": null,
      "fund_negative_years": 0,
      "pay_as_you_go_negative_first": 2026,
      "solidarity_fund_empty_first": null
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
     "legal": {
      "path": "law",
      "unclear": false,
      "articles": [
       "Art. 21 Abs. 1 AHVG"
      ]
     },
     "who_pays": {
      "2030_2050": {
       "employees": 0.3743,
       "employers": 0.3743,
       "federal": -0.9577,
       "consumption": 0.0056,
       "pensioners": 4.7409,
       "other": 0.0003
      },
      "2051_2070": {
       "employees": 0.656,
       "employers": 0.656,
       "federal": -1.6828,
       "consumption": 0.0266,
       "pensioners": 8.3305,
       "other": 0.0014
      }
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
     "employees": 0.3743,
     "employers": 0.3743,
     "federal": -0.9577,
     "consumption": 0.0056,
     "pensioners": 4.7409,
     "other": 0.0003
    },
    "2051_2070": {
     "employees": 0.656,
     "employers": 0.656,
     "federal": -1.6828,
     "consumption": 0.0266,
     "pensioners": 8.3305,
     "other": 0.0014
    }
   },
   "pension": {
    "2030": {
     "with": 2123.9273,
     "without": 2123.1259
    },
    "2040": {
     "with": 2168.029,
     "without": 2162.7825
    },
    "2050": {
     "with": 2214.2027,
     "without": 2219.2546
    },
    "2070": {
     "with": 2385.4032,
     "without": 2400.7774
    }
   },
   "placeholders": {},
   "alternatives": {},
   "turning_points": {
    "szenario:bevoelkerung": {
     "low": {
      "2050": 16.119,
      "2070": -131.3627
     },
     "high": {
      "2050": 220.6677,
      "2070": 530.1033
     }
    },
    "annahme:neue_renten": {
     "lang": {
      "2050": 117.8808,
      "2070": 211.6248
     },
     "kurz": {
      "2050": 146.4367,
      "2070": 320.9407
     }
    },
    "annahme:selbststaendige": {
     "eigener_weg": {
      "2050": 108.0851,
      "2070": 202.8012
     }
    },
    "annahme:strukturfaktor": {
     "tiefer": {
      "2050": 122.2015,
      "2070": 205.0104
     }
    },
    "annahme:bevoelkerung": {
     "eurostat": {
      "2050": 135.1005,
      "2070": 271.4193
     }
    },
    "annahme:mehrwertsteuer": {
     "langsamer": {
      "2050": 123.5154,
      "2070": 215.1848
     }
    },
    "annahme:stellen_2026": {
     "bund_dezember": {
      "2050": 144.9848,
      "2070": 285.1678
     },
     "bund_dezember_voruebergehend": {
      "2050": 126.7367,
      "2070": 245.1094
     },
     "bsv": {
      "2050": 123.3163,
      "2070": 238.9105
     }
    },
    "annahme:stellen_2025": {
     "betriebe": {
      "2050": 136.03,
      "2070": 264.7378
     }
    },
    "annahme:pflege": {
     "halb": {
      "2050": 129.1323,
      "2070": 253.1252
     },
     "ganz": {
      "2050": 130.9282,
      "2070": 258.5692
     }
    },
    "annahme:schuldzins": {
     "bund": {
      "2050": 127.2414,
      "2070": 247.17
     }
    },
    "annahme:zins_der_iv": {
     "ein_prozent": {
      "2050": 123.3383,
      "2070": 240.5968
     }
    },
    "annahme:rendite": {
     "tiefer": {
      "2050": 118.3917,
      "2070": 220.9412
     }
    },
    "annahme:spielbanken": {
     "fest": {
      "2050": 126.657,
      "2070": 242.8321
     }
    },
    "regler:reference_age_pass_through_labour": {
     "0": {
      "2050": 104.5457,
      "2070": 188.71
     },
     "1": {
      "2050": 148.0919,
      "2070": 302.8103
     }
    }
   },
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
    "commit": "856c89af33aa2d883366273cd9f88afedac7b5d2",
    "fingerprint": "916ac8661231f71b3a213c6dfe23cdd2f931608cc151dbe934e3869c2f76fb28",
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
   "pension_2050": 139.0634,
   "who_pays": {
    "2030_2050": {
     "employees": 3.1924,
     "employers": 3.1924,
     "federal": 0.9065,
     "consumption": 0.0,
     "pensioners": -4.4878,
     "other": 0.0
    },
    "2051_2070": {
     "employees": 4.1393,
     "employers": 4.1393,
     "federal": 1.1635,
     "consumption": 0.0,
     "pensioners": -5.7599,
     "other": 0.0
    }
   },
   "starts": 2030,
   "latest_start": 2030,
   "legal_path": [
    "law"
   ],
   "measures": [
    "couple_pension_cap_factor",
    "contribution_rate_employee",
    "contribution_rate_employer"
   ],
   "model": {
    "version": "2.0.0",
    "commit": "856c89af33aa2d883366273cd9f88afedac7b5d2",
    "fingerprint": "916ac8661231f71b3a213c6dfe23cdd2f931608cc151dbe934e3869c2f76fb28",
    "data_as_of": "2025-12-31"
   }
  },
  "result": {
   "model": {
    "version": "2.0.0",
    "commit": "856c89af33aa2d883366273cd9f88afedac7b5d2",
    "fingerprint": "916ac8661231f71b3a213c6dfe23cdd2f931608cc151dbe934e3869c2f76fb28",
    "data_as_of": "2025-12-31"
   },
   "runs": {
    "base": {
     "years": {
      "from": 2025,
      "to": 2070
     },
     "yearly": {
      "fund_ratio": [113.1706, 103.1559, 98.6117, 96.2191, 90.735, 85.7292, 82.231, 81.7427, 78.1061, 77.4873, 73.4973, 72.7991, 69.1238, 68.7748, 66.3284, 66.9298, 64.4699, 65.1819, 63.5175, 64.7206, 62.9602, 64.0564, 62.7346, 64.1354, 62.8893, 64.5302, 63.1575, 64.7725, 63.8093, 65.4901, 64.2357, 65.6693, 63.7485, 64.7909, 63.2754, 64.5773, 62.9636, 64.2311, 62.7507, 64.1462, 62.9169, 64.575, 63.4678, 65.4141, 64.6636, 66.9034],
      "fund_2025_prices": [60359.4674, 59956.0287, 58994.1962, 58302.6194, 56813.9177, 57757.419, 57528.054, 57710.4599, 56959.8026, 56824.4841, 55682.5237, 55307.553, 54066.3074, 53779.0512, 53038.1674, 53405.0636, 52905.9794, 53425.0404, 53304.9342, 54237.1999, 54249.9281, 55204.7055, 55394.4411, 56580.1694, 56894.1835, 58272.7826, 58590.8133, 59965.8189, 60478.7073, 61992.7264, 62409.1006, 63756.3656, 63688.2082, 64616.4516, 64565.4896, 65675.0384, 65639.0928, 66762.8198, 66800.4089, 68064.2715, 68314.3244, 69865.4566, 70329.1755, 72188.4454, 73025.4997, 75264.7941],
      "expenditure_2025_prices": [53334.9417, 58121.7752, 59824.7534, 60593.6313, 62615.2374, 67371.8976, 69959.072, 70600.1536, 72926.1641, 73333.8932, 75761.3529, 75972.8692, 78216.6231, 78195.9164, 79962.9983, 79792.7123, 82063.1259, 81962.9474, 83921.5988, 83802.075, 86165.39, 86181.3982, 88299.7303, 88219.8789, 90467.1959, 90303.0619, 92769.4206, 92579.1769, 94780.4393, 94659.6437, 97156.4312, 97087.0211, 99905.3561, 99730.7877, 102038.8791, 101699.92, 104249.3298, 103941.5915, 106453.6329, 106108.0038, 108578.6132, 108192.7497, 110810.8052, 110356.1379, 112931.4298, 112497.659],
      "revenue_excl_capital_income_2025_prices": [55178.698, 56764.0519, 57925.0775, 58997.4236, 60281.2647, 67480.7874, 68918.4766, 69972.0335, 71377.9762, 72408.6418, 73849.6522, 74840.9505, 76241.0729, 77186.2249, 78514.564, 79452.346, 80865.5797, 81780.4972, 83102.3566, 84024.4248, 85467.0232, 86413.5946, 87762.9876, 88663.3653, 90032.2272, 90913.5447, 92311.7786, 93159.3735, 94487.989, 95346.3057, 96735.806, 97578.1469, 98979.2015, 99789.8618, 101118.2634, 101925.9992, 103328.6113, 104166.5625, 105590.1103, 106454.5102, 107905.374, 108799.3721, 110319.912, 111234.3045, 112770.6419, 113705.5911],
      "contributions_2025_prices": [39313.4179, 39858.1931, 40605.165, 41402.5663, 42166.0415, 48315.9836, 49145.848, 49983.1507, 50836.3096, 51700.271, 52570.7219, 53437.7968, 54301.8809, 55172.9133, 56064.8274, 56956.3453, 57814.8244, 58655.8063, 59488.7469, 60339.6735, 61207.684, 62056.0259, 62884.72, 63708.9338, 64531.7051, 65354.0886, 66163.4834, 66960.2833, 67755.2273, 68549.0535, 69345.0665, 70115.191, 70863.1831, 71623.9202, 72399.2655, 73187.2355, 73985.4807, 74794.9519, 75618.8128, 76458.9524, 77314.905, 78188.9711, 79080.7985, 79985.7041, 80899.5065, 81819.1027],
      "federal_contribution_2025_prices": [10773.6582, 11740.5986, 12084.6002, 12239.9135, 12648.2779, 13609.1233, 14131.7325, 14261.231, 14731.0851, 14813.4464, 15303.7933, 15346.5196, 15799.7579, 15795.5751, 16152.5257, 16118.1279, 16576.7514, 16556.5154, 16952.1629, 16928.0191, 17405.4088, 17408.6424, 17836.5455, 17820.4155, 18274.3736, 18241.2185, 18739.423, 18700.9937, 19145.6487, 19121.248, 19625.5991, 19611.5783, 20180.8819, 20145.6191, 20611.8536, 20543.3838, 21058.3646, 20996.2015, 21503.6338, 21433.8168, 21932.8799, 21854.9354, 22383.7827, 22291.9399, 22812.1488, 22724.5271],
      "vat_revenue_2025_prices": [4735.2397, 4811.0036, 4883.1686, 5005.2478, 5120.3685, 5212.5352, 5301.1483, 5391.2678, 5477.5281, 5565.1685, 5648.646, 5733.3757, 5819.3764, 5900.8476, 5983.4595, 6067.2279, 6158.6767, 6248.2616, 6336.9899, 6427.6342, 6520.0983, 6610.4672, 6698.7432, 6786.5419, 6874.1869, 6961.7906, 7048.0108, 7132.8892, 7217.57, 7302.1317, 7386.9263, 7468.9632, 7548.6424, 7629.6793, 7712.2723, 7796.2102, 7881.2426, 7967.4709, 8055.232, 8144.7272, 8235.9068, 8329.016, 8424.0172, 8520.4115, 8617.7535, 8715.7128],
      "pay_as_you_go_result_2025_prices": [1843.7563, -1357.7233, -1899.6759, -1596.2077, -2333.9726, 108.8897, -1040.5954, -628.1201, -1548.1879, -925.2514, -1911.7007, -1131.9187, -1975.5502, -1009.6915, -1448.4344, -340.3663, -1197.5463, -182.4502, -819.2421, 222.3498, -698.3668, 232.1965, -536.7427, 443.4864, -434.9687, 610.4828, -457.642, 580.1966, -292.4503, 686.6621, -420.6252, 491.1259, -926.1546, 59.0741, -920.6156, 226.0792, -920.7185, 224.9711, -863.5226, 346.5064, -673.2392, 606.6224, -490.8932, 878.1666, -160.7879, 1207.9322],
      "mean_pension_2025_prices": [1975.9989, 2126.2445, 2145.4008, 2128.7546, 2147.6821, 2258.9316, 2292.6182, 2267.6489, 2300.3448, 2274.105, 2313.066, 2286.2317, 2323.6273, 2296.7375, 2324.761, 2297.8232, 2340.5911, 2314.5194, 2348.6024, 2322.8859, 2363.3139, 2337.8853, 2370.0123, 2344.9246, 2383.182, 2358.318, 2402.2825, 2377.5513, 2413.5707, 2389.0272, 2430.6184, 2406.2821, 2453.1815, 2428.9758, 2468.2958, 2444.3023, 2488.872, 2465.1351, 2508.6211, 2485.133, 2527.6579, 2504.3735, 2551.7134, 2528.5422, 2574.7143, 2551.6637]
     },
     "landmarks": {
      "fund_below_one_expenditure_first": 2027,
      "fund_used_up_first": null,
      "fund_used_up_last": null,
      "fund_used_up_years": 0,
      "fund_debt_interest_first": null,
      "fund_negative_first": null,
      "fund_negative_last": null,
      "fund_negative_years": 0,
      "pay_as_you_go_negative_first": 2026,
      "solidarity_fund_empty_first": null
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
      "fund_below_one_expenditure_first": 2027,
      "fund_used_up_first": 2043,
      "fund_used_up_last": 2130,
      "fund_used_up_years": 88,
      "fund_debt_interest_first": 2042,
      "fund_negative_first": 2045,
      "fund_negative_last": 2130,
      "fund_negative_years": 86,
      "pay_as_you_go_negative_first": 2026,
      "solidarity_fund_empty_first": null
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
      "fund_below_one_expenditure_first": 2027,
      "fund_used_up_first": null,
      "fund_used_up_last": null,
      "fund_used_up_years": 0,
      "fund_debt_interest_first": null,
      "fund_negative_first": null,
      "fund_negative_last": null,
      "fund_negative_years": 0,
      "pay_as_you_go_negative_first": 2026,
      "solidarity_fund_empty_first": null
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
      "fund_ratio": [113.1706, 103.1559, 98.6117, 96.2191, 90.735, 87.2366, 79.9312, 75.6667, 68.4072, 63.9022, 56.3913, 51.6496, 44.4634, 39.8393, 33.708, 29.7511, 23.8273, 19.8531, 14.5811, 10.8999, 5.7915, 1.9267, -2.9022, -6.7123, -11.3693, -15.1954, -19.7875, -23.845, -28.2748, -32.3974, -36.8285, -41.3185, -46.0586, -51.2124, -56.1275, -61.4276, -66.1708, -71.6788, -76.3573, -82.0095, -86.5252, -92.209, -96.4324, -102.1715, -106.1436, -111.815],
      "fund_2025_prices": [60359.4674, 59956.0287, 58994.1962, 58302.6194, 56813.9177, 55391.8526, 52750.6295, 50401.417, 47073.197, 44224.5629, 40322.8738, 37039.7758, 32831.7823, 29413.46, 25452.3898, 22419.9561, 18465.572, 15366.1935, 11554.9254, 8625.2064, 4711.9712, 1567.8045, -2419.6733, -5591.1181, -9711.4853, -12956.0607, -17332.0196, -20843.1013, -25302.5059, -28954.5345, -33782.484, -37873.4307, -43442.9695, -48218.6211, -54067.917, -58975.0857, -65119.3093, -70329.3109, -76727.8936, -82137.2857, -88674.9931, -94161.3691, -100854.1019, -106415.0328, -113129.2164, -118713.7601],
      "expenditure_2025_prices": [53334.9417, 58121.7752, 59824.7534, 60593.6313, 62615.2374, 63496.1521, 65995.0135, 66609.735, 68813.2087, 69206.6747, 71505.4727, 71713.6114, 73840.0753, 73830.1999, 75508.4723, 75358.4749, 77497.541, 77399.4378, 79245.8177, 79130.8768, 81360.4539, 81374.3538, 83373.1629, 83297.1684, 85418.3483, 85263.0158, 87590.8689, 87410.6899, 89487.9673, 89373.0337, 91729.1338, 91662.2605, 94321.0961, 94154.1249, 96330.4434, 96007.543, 98410.895, 98117.2908, 100485.3053, 100155.8542, 102484.6006, 102117.3474, 104585.3126, 104153.3529, 106581.2992, 106169.7703],
      "revenue_excl_capital_income_2025_prices": [55178.698, 56764.0519, 57925.0775, 58997.4236, 60281.2647, 61274.6641, 62601.3661, 63555.6153, 64841.0428, 65771.852, 67089.1691, 67982.4604, 69261.9012, 70111.4722, 71321.7589, 72163.5709, 73453.9124, 74274.8533, 75480.5405, 76308.0222, 77626.1759, 78477.0994, 79709.3319, 80517.975, 81769.0053, 82559.7924, 83839.1977, 84599.389, 85813.7311, 86584.129, 87855.862, 88612.2728, 89897.1502, 90623.9563, 91838.7113, 92561.2453, 93844.7547, 94594.702, 95896.6822, 96670.0487, 97996.1798, 98795.8277, 100185.9463, 101003.3547, 102407.3587, 103243.5808],
      "contributions_2025_prices": [39313.4179, 39858.1931, 40605.165, 41402.5663, 42166.0415, 42892.761, 43629.4773, 44372.7971, 45130.1932, 45897.1794, 46669.9266, 47439.6768, 48206.7718, 48980.0353, 49771.8366, 50563.2861, 51325.4053, 52071.9913, 52811.4385, 53566.853, 54337.4338, 55090.5536, 55826.2311, 56557.931, 57288.3504, 58018.4256, 58736.97, 59444.3331, 60150.0488, 60854.772, 61561.4366, 62245.1186, 62909.1523, 63584.5006, 64272.8174, 64972.3417, 65680.988, 66399.6002, 67130.9869, 67876.8251, 68636.7014, 69412.658, 70204.3824, 71007.7169, 71818.9497, 72635.3258],
      "federal_contribution_2025_prices": [10773.6582, 11740.5986, 12084.6002, 12239.9135, 12648.2779, 12826.2227, 13330.9927, 13455.1665, 13900.2682, 13979.7483, 14444.1055, 14486.1495, 14915.6952, 14913.7004, 15252.7114, 15222.4119, 15654.5033, 15634.6864, 16007.6552, 15984.4371, 16434.8117, 16437.6195, 16841.3789, 16826.028, 17254.5064, 17223.1292, 17693.3555, 17656.9594, 18076.5694, 18053.3528, 18529.285, 18515.7766, 19052.8614, 19019.1332, 19458.7496, 19393.5237, 19879.0008, 19819.6927, 20298.0317, 20231.4825, 20701.8893, 20627.7042, 21126.2331, 21038.9773, 21529.4224, 21446.2936],
      "vat_revenue_2025_prices": [4735.2397, 4811.0036, 4883.1686, 5005.2478, 5120.3685, 5212.5352, 5301.1483, 5391.2678, 5477.5281, 5565.1685, 5648.646, 5733.3757, 5819.3764, 5900.8476, 5983.4595, 6067.2279, 6158.6767, 6248.2616, 6336.9899, 6427.6342, 6520.0983, 6610.4672, 6698.7432, 6786.5419, 6874.1869, 6961.7906, 7048.0108, 7132.8892, 7217.57, 7302.1317, 7386.9263, 7468.9632, 7548.6424, 7629.6793, 7712.2723, 7796.2102, 7881.2426, 7967.4709, 8055.232, 8144.7272, 8235.9068, 8329.016, 8424.0172, 8520.4115, 8617.7535, 8715.7128],
      "pay_as_you_go_result_2025_prices": [1843.7563, -1357.7233, -1899.6759, -1596.2077, -2333.9726, -2221.488, -3393.6475, -3054.1197, -3972.1659, -3434.8226, -4416.3036, -3731.151, -4578.1741, -3718.7277, -4186.7134, -3194.904, -4043.6285, -3124.5845, -3765.2772, -2822.8546, -3734.278, -2897.2544, -3663.8309, -2779.1933, -3649.343, -2703.2234, -3751.6711, -2811.3009, -3674.2362, -2788.9047, -3873.2718, -3049.9877, -4423.9459, -3530.1686, -4491.7321, -3446.2978, -4566.1403, -3522.5887, -4588.6231, -3485.8055, -4488.4208, -3321.5196, -4399.3663, -3149.9981, -4173.9405, -2926.1895],
      "mean_pension_2025_prices": [1975.9989, 2126.2445, 2145.4008, 2128.7546, 2147.6821, 2123.1259, 2155.1022, 2131.9122, 2162.9428, 2138.5575, 2175.5001, 2150.5677, 2186.0618, 2161.0827, 2187.7867, 2162.7825, 2202.9192, 2178.2872, 2210.2903, 2186.0294, 2224.0415, 2200.0866, 2230.301, 2206.6749, 2242.6643, 2219.2546, 2260.623, 2237.3456, 2271.2475, 2248.1549, 2287.3008, 2264.4006, 2308.5311, 2285.7351, 2322.7143, 2300.1068, 2342.0206, 2319.6572, 2360.5466, 2338.4095, 2378.3894, 2356.4375, 2400.937, 2379.0918, 2422.4968, 2400.7774]
     },
     "landmarks": {
      "fund_below_one_expenditure_first": 2027,
      "fund_used_up_first": 2045,
      "fund_used_up_last": 2130,
      "fund_used_up_years": 86,
      "fund_debt_interest_first": 2043,
      "fund_negative_first": 2047,
      "fund_negative_last": 2130,
      "fund_negative_years": 84,
      "pay_as_you_go_negative_first": 2026,
      "solidarity_fund_empty_first": null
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
      "fund_below_one_expenditure_first": 2027,
      "fund_used_up_first": 2039,
      "fund_used_up_last": 2130,
      "fund_used_up_years": 92,
      "fund_debt_interest_first": 2038,
      "fund_negative_first": 2040,
      "fund_negative_last": 2130,
      "fund_negative_years": 91,
      "pay_as_you_go_negative_first": 2026,
      "solidarity_fund_empty_first": null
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
      "fund_below_one_expenditure_first": 2027,
      "fund_used_up_first": null,
      "fund_used_up_last": null,
      "fund_used_up_years": 0,
      "fund_debt_interest_first": null,
      "fund_negative_first": null,
      "fund_negative_last": null,
      "fund_negative_years": 0,
      "pay_as_you_go_negative_first": 2026,
      "solidarity_fund_empty_first": null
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
     "legal": {
      "path": "law",
      "unclear": false,
      "articles": [
       "Art. 35 Abs. 1 AHVG"
      ]
     },
     "who_pays": {
      "2030_2050": {
       "employees": 0.0,
       "employers": 0.0,
       "federal": 0.9065,
       "consumption": 0.0,
       "pensioners": -4.4878,
       "other": 0.0
      },
      "2051_2070": {
       "employees": 0.0,
       "employers": 0.0,
       "federal": 1.1635,
       "consumption": 0.0,
       "pensioners": -5.7599,
       "other": 0.0
      }
     }
    },
    {
     "step": "m2",
     "by_year": {
      "2050": 191.4766,
      "2070": 414.3697
     },
     "legal": {
      "path": "law",
      "unclear": false,
      "articles": [
       "Art. 5 Abs. 1 AHVG (Selbstständige: Art. 8)",
       "Art. 13 AHVG"
      ]
     },
     "who_pays": {
      "2030_2050": {
       "employees": 3.1924,
       "employers": 3.1924,
       "federal": 0.0,
       "consumption": 0.0,
       "pensioners": 0.0,
       "other": 0.0
      },
      "2051_2070": {
       "employees": 4.1393,
       "employers": 4.1393,
       "federal": 0.0,
       "consumption": 0.0,
       "pensioners": 0.0,
       "other": 0.0
      }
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
     "employees": 3.1924,
     "employers": 3.1924,
     "federal": 0.9065,
     "consumption": 0.0,
     "pensioners": -4.4878,
     "other": 0.0
    },
    "2051_2070": {
     "employees": 4.1393,
     "employers": 4.1393,
     "federal": 1.1635,
     "consumption": 0.0,
     "pensioners": -5.7599,
     "other": 0.0
    }
   },
   "pension": {
    "2030": {
     "with": 2258.9316,
     "without": 2123.1259
    },
    "2040": {
     "with": 2297.8232,
     "without": 2162.7825
    },
    "2050": {
     "with": 2358.318,
     "without": 2219.2546
    },
    "2070": {
     "with": 2551.6637,
     "without": 2400.7774
    }
   },
   "placeholders": {},
   "alternatives": {},
   "turning_points": {
    "szenario:bevoelkerung": {
     "low": {
      "2050": -47.2548,
      "2070": -321.7334
     },
     "high": {
      "2050": 159.0995,
      "2070": 358.5848
     }
    },
    "annahme:neue_renten": {
     "lang": {
      "2050": 54.8508,
      "2070": 32.3196
     },
     "kurz": {
      "2050": 84.4425,
      "2070": 138.8491
     }
    },
    "annahme:selbststaendige": {
     "eigener_weg": {
      "2050": 47.1645,
      "2070": 26.6395
     }
    },
    "annahme:strukturfaktor": {
     "tiefer": {
      "2050": 59.8286,
      "2070": 27.1298
     }
    },
    "annahme:bevoelkerung": {
     "eurostat": {
      "2050": 72.1537,
      "2070": 90.7011
     }
    },
    "annahme:mehrwertsteuer": {
     "langsamer": {
      "2050": 61.3176,
      "2070": 39.3137
     }
    },
    "annahme:stellen_2026": {
     "bund_dezember": {
      "2050": 81.3787,
      "2070": 102.8822
     },
     "bund_dezember_voruebergehend": {
      "2050": 63.8857,
      "2070": 64.6007
     },
     "bsv": {
      "2050": 60.7957,
      "2070": 59.0404
     }
    },
    "annahme:stellen_2025": {
     "betriebe": {
      "2050": 72.8306,
      "2070": 83.595
     }
    },
    "annahme:pflege": {
     "halb": {
      "2050": 66.0842,
      "2070": 71.6972
     },
     "ganz": {
      "2050": 67.5625,
      "2070": 76.0878
     }
    },
    "annahme:schuldzins": {
     "bund": {
      "2050": 64.5302,
      "2070": 66.9034
     }
    },
    "annahme:zins_der_iv": {
     "ein_prozent": {
      "2050": 61.1577,
      "2070": 61.2153
     }
    },
    "annahme:rendite": {
     "tiefer": {
      "2050": 58.0735,
      "2070": 55.1899
     }
    },
    "annahme:spielbanken": {
     "fest": {
      "2050": 64.0325,
      "2070": 63.1875
     }
    }
   },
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
    "commit": "856c89af33aa2d883366273cd9f88afedac7b5d2",
    "fingerprint": "916ac8661231f71b3a213c6dfe23cdd2f931608cc151dbe934e3869c2f76fb28",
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
   "pension_2050": -81.805,
   "who_pays": {
    "2030_2050": {
     "employees": 0.0,
     "employers": 0.0,
     "federal": -0.3199,
     "consumption": 0.0,
     "pensioners": 1.5838,
     "other": 0.0
    },
    "2051_2070": {
     "employees": 0.0,
     "employers": 0.0,
     "federal": -1.1246,
     "consumption": 0.0,
     "pensioners": 5.5672,
     "other": 0.0
    }
   },
   "starts": 2030,
   "latest_start": 2030,
   "legal_path": [
    "law"
   ],
   "measures": [
    "pension_index_wage_weight",
    "full_pension_contribution_years"
   ],
   "model": {
    "version": "2.0.0",
    "commit": "856c89af33aa2d883366273cd9f88afedac7b5d2",
    "fingerprint": "916ac8661231f71b3a213c6dfe23cdd2f931608cc151dbe934e3869c2f76fb28",
    "data_as_of": "2025-12-31"
   }
  },
  "result": {
   "model": {
    "version": "2.0.0",
    "commit": "856c89af33aa2d883366273cd9f88afedac7b5d2",
    "fingerprint": "916ac8661231f71b3a213c6dfe23cdd2f931608cc151dbe934e3869c2f76fb28",
    "data_as_of": "2025-12-31"
   },
   "runs": {
    "base": {
     "years": {
      "from": 2025,
      "to": 2070
     },
     "yearly": {
      "fund_ratio": [113.1706, 103.1559, 98.6117, 96.2191, 90.735, 87.2512, 80.5904, 76.6939, 69.8013, 65.7418, 59.6322, 55.9567, 50.1697, 46.9698, 42.1053, 39.6824, 35.7555, 33.922, 30.7947, 29.6246, 27.1375, 26.362, 24.0155, 23.4409, 21.5201, 21.3229, 19.8658, 20.042, 18.9889, 19.4377, 18.6739, 19.2988, 18.3582, 18.9257, 18.221, 19.1333, 18.8006, 20.0574, 20.1333, 21.8634, 22.1957, 24.3208, 25.401, 28.3423, 29.9474, 33.5388],
      "fund_2025_prices": [60359.4674, 59956.0287, 58994.1962, 58302.6194, 56813.9177, 55396.3333, 52970.9801, 50862.0695, 47805.7803, 45261.8216, 42105.8722, 39609.0098, 36435.2299, 34093.5562, 31255.7211, 29387.8632, 27053.3693, 25624.5554, 23744.0564, 22800.8939, 21346.2823, 20732.8491, 19358.2629, 18871.8357, 17720.7707, 17521.1784, 16680.9514, 16789.6687, 16248.792, 16607.3261, 16296.3466, 16825.7274, 16396.7303, 16870.6223, 16590.6056, 17360.3556, 17415.2862, 18522.189, 18968.8037, 20529.8673, 21303.2406, 23258.1781, 24735.6068, 27485.0424, 29627.3062, 33051.7409],
      "expenditure_2025_prices": [53334.9417, 58121.7752, 59824.7534, 60593.6313, 62615.2374, 63490.6207, 65728.6297, 66318.2821, 68488.3792, 68847.8367, 70609.3317, 70785.0705, 72623.9546, 72586.0904, 74232.2502, 74057.7147, 75662.1711, 75539.7234, 77104.2914, 76966.0278, 78659.7042, 78646.7828, 80607.2337, 80508.1321, 82345.1018, 82170.8295, 83968.1674, 83772.3408, 85570.0051, 85438.7112, 87268.1957, 87185.5087, 89315.5528, 89141.3273, 91051.9414, 90733.892, 92631.7833, 92345.7328, 94216.2403, 93900.596, 95979.1481, 95630.7054, 97380.4117, 96975.3895, 98931.2856, 98547.6924],
      "revenue_excl_capital_income_2025_prices": [55178.698, 56764.0519, 57925.0775, 58997.4236, 60281.2647, 61273.5468, 62547.5565, 63496.7418, 64775.4272, 65699.3668, 66908.1486, 67794.8951, 69016.2448, 69860.162, 71063.962, 71900.8173, 73083.1677, 73899.191, 75047.9522, 75870.7227, 77080.6244, 77926.13, 79150.6143, 79954.5897, 81148.2095, 81935.1707, 83107.412, 83864.4425, 85022.3027, 85789.3959, 86954.7525, 87707.9689, 88886.0305, 89611.3712, 90772.4539, 91495.9677, 92677.3742, 93428.8473, 94630.3311, 95406.4865, 96682.0784, 97485.5261, 98730.5563, 99553.4061, 100862.0559, 101703.9211],
      "contributions_2025_prices": [39313.4179, 39858.1931, 40605.165, 41402.5663, 42166.0415, 42892.761, 43629.4773, 44372.7971, 45130.1932, 45897.1794, 46669.9266, 47439.6768, 48206.7718, 48980.0353, 49771.8366, 50563.2861, 51325.4053, 52071.9913, 52811.4385, 53566.853, 54337.4338, 55090.5536, 55826.2311, 56557.931, 57288.3504, 58018.4256, 58736.97, 59444.3331, 60150.0488, 60854.772, 61561.4366, 62245.1186, 62909.1523, 63584.5006, 64272.8174, 64972.3417, 65680.988, 66399.6002, 67130.9869, 67876.8251, 68636.7014, 69412.658, 70204.3824, 71007.7169, 71818.9497, 72635.3258],
      "federal_contribution_2025_prices": [10773.6582, 11740.5986, 12084.6002, 12239.9135, 12648.2779, 12825.1054, 13277.1832, 13396.293, 13834.6526, 13907.263, 14263.085, 14298.5842, 14670.0388, 14662.3903, 14994.9145, 14959.6584, 15283.7586, 15259.0241, 15575.0669, 15547.1376, 15889.2602, 15886.6501, 16282.6612, 16262.6427, 16633.7106, 16598.5076, 16961.5698, 16922.0128, 17285.141, 17258.6197, 17628.1755, 17611.4728, 18041.7417, 18006.5481, 18392.4922, 18328.2462, 18711.6202, 18653.838, 19031.6805, 18967.9204, 19387.7879, 19317.4025, 19670.8432, 19589.0287, 19984.1197, 19906.6339],
      "vat_revenue_2025_prices": [4735.2397, 4811.0036, 4883.1686, 5005.2478, 5120.3685, 5212.5352, 5301.1483, 5391.2678, 5477.5281, 5565.1685, 5648.646, 5733.3757, 5819.3764, 5900.8476, 5983.4595, 6067.2279, 6158.6767, 6248.2616, 6336.9899, 6427.6342, 6520.0983, 6610.4672, 6698.7432, 6786.5419, 6874.1869, 6961.7906, 7048.0108, 7132.8892, 7217.57, 7302.1317, 7386.9263, 7468.9632, 7548.6424, 7629.6793, 7712.2723, 7796.2102, 7881.2426, 7967.4709, 8055.232, 8144.7272, 8235.9068, 8329.016, 8424.0172, 8520.4115, 8617.7535, 8715.7128],
      "pay_as_you_go_result_2025_prices": [1843.7563, -1357.7233, -1899.6759, -1596.2077, -2333.9726, -2217.0739, -3181.0731, -2821.5403, -3712.9519, -3148.4699, -3701.1831, -2990.1754, -3607.7098, -2725.9283, -3168.2882, -2156.8974, -2579.0034, -1640.5324, -2056.3392, -1095.3051, -1579.0797, -720.6527, -1456.6194, -553.5424, -1196.8923, -235.6588, -860.7553, 92.1017, -547.7023, 350.6847, -313.4432, 522.4603, -429.5223, 470.0439, -279.4876, 762.0758, 45.5909, 1083.1145, 414.0907, 1505.8905, 702.9303, 1854.8206, 1350.1446, 2578.0167, 1930.7703, 3156.2287],
      "mean_pension_2025_prices": [1975.9989, 2126.2445, 2145.4008, 2128.7546, 2147.6821, 2122.7703, 2146.0616, 2122.1233, 2152.1227, 2126.8615, 2147.5054, 2121.9663, 2149.2316, 2123.8199, 2149.9225, 2124.5415, 2149.7344, 2124.9079, 2149.4527, 2125.0947, 2148.9972, 2125.1119, 2155.0467, 2131.5182, 2160.6568, 2137.4496, 2165.7498, 2142.8502, 2170.4124, 2147.8087, 2174.662, 2152.4317, 2184.6313, 2162.6903, 2194.0905, 2172.4531, 2203.1808, 2181.9419, 2212.0175, 2191.14, 2226.1938, 2205.5607, 2234.3416, 2213.9609, 2247.4422, 2227.2658]
     },
     "landmarks": {
      "fund_below_one_expenditure_first": 2027,
      "fund_used_up_first": null,
      "fund_used_up_last": null,
      "fund_used_up_years": 0,
      "fund_debt_interest_first": null,
      "fund_negative_first": null,
      "fund_negative_last": null,
      "fund_negative_years": 0,
      "pay_as_you_go_negative_first": 2026,
      "solidarity_fund_empty_first": null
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
      "fund_below_one_expenditure_first": 2027,
      "fund_used_up_first": 2039,
      "fund_used_up_last": 2130,
      "fund_used_up_years": 92,
      "fund_debt_interest_first": 2039,
      "fund_negative_first": 2041,
      "fund_negative_last": 2130,
      "fund_negative_years": 90,
      "pay_as_you_go_negative_first": 2026,
      "solidarity_fund_empty_first": null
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
      "fund_below_one_expenditure_first": 2027,
      "fund_used_up_first": null,
      "fund_used_up_last": null,
      "fund_used_up_years": 0,
      "fund_debt_interest_first": null,
      "fund_negative_first": null,
      "fund_negative_last": null,
      "fund_negative_years": 0,
      "pay_as_you_go_negative_first": 2026,
      "solidarity_fund_empty_first": null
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
      "fund_ratio": [113.1706, 103.1559, 98.6117, 96.2191, 90.735, 87.2366, 79.9312, 75.6667, 68.4072, 63.9022, 56.3913, 51.6496, 44.4634, 39.8393, 33.708, 29.7511, 23.8273, 19.8531, 14.5811, 10.8999, 5.7915, 1.9267, -2.9022, -6.7123, -11.3693, -15.1954, -19.7875, -23.845, -28.2748, -32.3974, -36.8285, -41.3185, -46.0586, -51.2124, -56.1275, -61.4276, -66.1708, -71.6788, -76.3573, -82.0095, -86.5252, -92.209, -96.4324, -102.1715, -106.1436, -111.815],
      "fund_2025_prices": [60359.4674, 59956.0287, 58994.1962, 58302.6194, 56813.9177, 55391.8526, 52750.6295, 50401.417, 47073.197, 44224.5629, 40322.8738, 37039.7758, 32831.7823, 29413.46, 25452.3898, 22419.9561, 18465.572, 15366.1935, 11554.9254, 8625.2064, 4711.9712, 1567.8045, -2419.6733, -5591.1181, -9711.4853, -12956.0607, -17332.0196, -20843.1013, -25302.5059, -28954.5345, -33782.484, -37873.4307, -43442.9695, -48218.6211, -54067.917, -58975.0857, -65119.3093, -70329.3109, -76727.8936, -82137.2857, -88674.9931, -94161.3691, -100854.1019, -106415.0328, -113129.2164, -118713.7601],
      "expenditure_2025_prices": [53334.9417, 58121.7752, 59824.7534, 60593.6313, 62615.2374, 63496.1521, 65995.0135, 66609.735, 68813.2087, 69206.6747, 71505.4727, 71713.6114, 73840.0753, 73830.1999, 75508.4723, 75358.4749, 77497.541, 77399.4378, 79245.8177, 79130.8768, 81360.4539, 81374.3538, 83373.1629, 83297.1684, 85418.3483, 85263.0158, 87590.8689, 87410.6899, 89487.9673, 89373.0337, 91729.1338, 91662.2605, 94321.0961, 94154.1249, 96330.4434, 96007.543, 98410.895, 98117.2908, 100485.3053, 100155.8542, 102484.6006, 102117.3474, 104585.3126, 104153.3529, 106581.2992, 106169.7703],
      "revenue_excl_capital_income_2025_prices": [55178.698, 56764.0519, 57925.0775, 58997.4236, 60281.2647, 61274.6641, 62601.3661, 63555.6153, 64841.0428, 65771.852, 67089.1691, 67982.4604, 69261.9012, 70111.4722, 71321.7589, 72163.5709, 73453.9124, 74274.8533, 75480.5405, 76308.0222, 77626.1759, 78477.0994, 79709.3319, 80517.975, 81769.0053, 82559.7924, 83839.1977, 84599.389, 85813.7311, 86584.129, 87855.862, 88612.2728, 89897.1502, 90623.9563, 91838.7113, 92561.2453, 93844.7547, 94594.702, 95896.6822, 96670.0487, 97996.1798, 98795.8277, 100185.9463, 101003.3547, 102407.3587, 103243.5808],
      "contributions_2025_prices": [39313.4179, 39858.1931, 40605.165, 41402.5663, 42166.0415, 42892.761, 43629.4773, 44372.7971, 45130.1932, 45897.1794, 46669.9266, 47439.6768, 48206.7718, 48980.0353, 49771.8366, 50563.2861, 51325.4053, 52071.9913, 52811.4385, 53566.853, 54337.4338, 55090.5536, 55826.2311, 56557.931, 57288.3504, 58018.4256, 58736.97, 59444.3331, 60150.0488, 60854.772, 61561.4366, 62245.1186, 62909.1523, 63584.5006, 64272.8174, 64972.3417, 65680.988, 66399.6002, 67130.9869, 67876.8251, 68636.7014, 69412.658, 70204.3824, 71007.7169, 71818.9497, 72635.3258],
      "federal_contribution_2025_prices": [10773.6582, 11740.5986, 12084.6002, 12239.9135, 12648.2779, 12826.2227, 13330.9927, 13455.1665, 13900.2682, 13979.7483, 14444.1055, 14486.1495, 14915.6952, 14913.7004, 15252.7114, 15222.4119, 15654.5033, 15634.6864, 16007.6552, 15984.4371, 16434.8117, 16437.6195, 16841.3789, 16826.028, 17254.5064, 17223.1292, 17693.3555, 17656.9594, 18076.5694, 18053.3528, 18529.285, 18515.7766, 19052.8614, 19019.1332, 19458.7496, 19393.5237, 19879.0008, 19819.6927, 20298.0317, 20231.4825, 20701.8893, 20627.7042, 21126.2331, 21038.9773, 21529.4224, 21446.2936],
      "vat_revenue_2025_prices": [4735.2397, 4811.0036, 4883.1686, 5005.2478, 5120.3685, 5212.5352, 5301.1483, 5391.2678, 5477.5281, 5565.1685, 5648.646, 5733.3757, 5819.3764, 5900.8476, 5983.4595, 6067.2279, 6158.6767, 6248.2616, 6336.9899, 6427.6342, 6520.0983, 6610.4672, 6698.7432, 6786.5419, 6874.1869, 6961.7906, 7048.0108, 7132.8892, 7217.57, 7302.1317, 7386.9263, 7468.9632, 7548.6424, 7629.6793, 7712.2723, 7796.2102, 7881.2426, 7967.4709, 8055.232, 8144.7272, 8235.9068, 8329.016, 8424.0172, 8520.4115, 8617.7535, 8715.7128],
      "pay_as_you_go_result_2025_prices": [1843.7563, -1357.7233, -1899.6759, -1596.2077, -2333.9726, -2221.488, -3393.6475, -3054.1197, -3972.1659, -3434.8226, -4416.3036, -3731.151, -4578.1741, -3718.7277, -4186.7134, -3194.904, -4043.6285, -3124.5845, -3765.2772, -2822.8546, -3734.278, -2897.2544, -3663.8309, -2779.1933, -3649.343, -2703.2234, -3751.6711, -2811.3009, -3674.2362, -2788.9047, -3873.2718, -3049.9877, -4423.9459, -3530.1686, -4491.7321, -3446.2978, -4566.1403, -3522.5887, -4588.6231, -3485.8055, -4488.4208, -3321.5196, -4399.3663, -3149.9981, -4173.9405, -2926.1895],
      "mean_pension_2025_prices": [1975.9989, 2126.2445, 2145.4008, 2128.7546, 2147.6821, 2123.1259, 2155.1022, 2131.9122, 2162.9428, 2138.5575, 2175.5001, 2150.5677, 2186.0618, 2161.0827, 2187.7867, 2162.7825, 2202.9192, 2178.2872, 2210.2903, 2186.0294, 2224.0415, 2200.0866, 2230.301, 2206.6749, 2242.6643, 2219.2546, 2260.623, 2237.3456, 2271.2475, 2248.1549, 2287.3008, 2264.4006, 2308.5311, 2285.7351, 2322.7143, 2300.1068, 2342.0206, 2319.6572, 2360.5466, 2338.4095, 2378.3894, 2356.4375, 2400.937, 2379.0918, 2422.4968, 2400.7774]
     },
     "landmarks": {
      "fund_below_one_expenditure_first": 2027,
      "fund_used_up_first": 2045,
      "fund_used_up_last": 2130,
      "fund_used_up_years": 86,
      "fund_debt_interest_first": 2043,
      "fund_negative_first": 2047,
      "fund_negative_last": 2130,
      "fund_negative_years": 84,
      "pay_as_you_go_negative_first": 2026,
      "solidarity_fund_empty_first": null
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
      "fund_below_one_expenditure_first": 2027,
      "fund_used_up_first": 2039,
      "fund_used_up_last": 2130,
      "fund_used_up_years": 92,
      "fund_debt_interest_first": 2038,
      "fund_negative_first": 2040,
      "fund_negative_last": 2130,
      "fund_negative_years": 91,
      "pay_as_you_go_negative_first": 2026,
      "solidarity_fund_empty_first": null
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
      "fund_below_one_expenditure_first": 2027,
      "fund_used_up_first": null,
      "fund_used_up_last": null,
      "fund_used_up_years": 0,
      "fund_debt_interest_first": null,
      "fund_negative_first": null,
      "fund_negative_last": null,
      "fund_negative_years": 0,
      "pay_as_you_go_negative_first": 2026,
      "solidarity_fund_empty_first": null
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
     "legal": {
      "path": "law",
      "unclear": false,
      "articles": [
       "Art. 33ter Abs. 2 und 3 AHVG"
      ]
     },
     "who_pays": {
      "2030_2050": {
       "employees": 0.0,
       "employers": 0.0,
       "federal": -0.2603,
       "consumption": 0.0,
       "pensioners": 1.2884,
       "other": 0.0
      },
      "2051_2070": {
       "employees": 0.0,
       "employers": 0.0,
       "federal": -0.9531,
       "consumption": 0.0,
       "pensioners": 4.7186,
       "other": 0.0
      }
     }
    },
    {
     "step": "m2",
     "by_year": {
      "2050": 6.7632,
      "2070": 23.5559
     },
     "legal": {
      "path": "law",
      "unclear": false,
      "articles": [
       "Art. 29bis Abs. 2 und 29ter AHVG"
      ]
     },
     "who_pays": {
      "2030_2050": {
       "employees": 0.0,
       "employers": 0.0,
       "federal": -0.061,
       "consumption": 0.0,
       "pensioners": 0.302,
       "other": 0.0
      },
      "2051_2070": {
       "employees": 0.0,
       "employers": 0.0,
       "federal": -0.1803,
       "consumption": 0.0,
       "pensioners": 0.8927,
       "other": 0.0
      }
     }
    },
    {
     "step": "together",
     "by_year": {
      "2050": 0.2465,
      "2070": 1.5426
     }
    }
   ],
   "who_pays": {
    "2030_2050": {
     "employees": 0.0,
     "employers": 0.0,
     "federal": -0.3199,
     "consumption": 0.0,
     "pensioners": 1.5838,
     "other": 0.0
    },
    "2051_2070": {
     "employees": 0.0,
     "employers": 0.0,
     "federal": -1.1246,
     "consumption": 0.0,
     "pensioners": 5.5672,
     "other": 0.0
    }
   },
   "pension": {
    "2030": {
     "with": 2122.7703,
     "without": 2123.1259
    },
    "2040": {
     "with": 2124.5415,
     "without": 2162.7825
    },
    "2050": {
     "with": 2137.4496,
     "without": 2219.2546
    },
    "2070": {
     "with": 2227.2658,
     "without": 2400.7774
    }
   },
   "placeholders": {},
   "alternatives": {},
   "turning_points": {
    "szenario:bevoelkerung": {
     "low": {
      "2050": -90.6781,
      "2070": -372.8884
     },
     "high": {
      "2050": 115.8355,
      "2070": 337.5941
     }
    },
    "annahme:neue_renten": {
     "lang": {
      "2050": 12.0207,
      "2070": -1.438
     },
     "kurz": {
      "2050": 40.4556,
      "2070": 105.9834
     }
    },
    "annahme:selbststaendige": {
     "eigener_weg": {
      "2050": 4.3066,
      "2070": -7.6414
     }
    },
    "annahme:strukturfaktor": {
     "tiefer": {
      "2050": 16.6572,
      "2070": -7.6093
     }
    },
    "annahme:bevoelkerung": {
     "eurostat": {
      "2050": 28.8124,
      "2070": 57.6537
     }
    },
    "annahme:mehrwertsteuer": {
     "langsamer": {
      "2050": 17.7923,
      "2070": 1.991
     }
    },
    "annahme:stellen_2026": {
     "bund_dezember": {
      "2050": 38.9653,
      "2070": 71.846
     },
     "bund_dezember_voruebergehend": {
      "2050": 21.8142,
      "2070": 33.0292
     },
     "bsv": {
      "2050": 17.6416,
      "2070": 25.5303
     }
    },
    "annahme:stellen_2025": {
     "betriebe": {
      "2050": 29.5724,
      "2070": 50.6389
     }
    },
    "annahme:pflege": {
     "halb": {
      "2050": 22.9393,
      "2070": 38.7313
     },
     "ganz": {
      "2050": 24.48,
      "2070": 43.4938
     }
    },
    "annahme:schuldzins": {
     "bund": {
      "2050": 21.3229,
      "2070": 33.5388
     }
    },
    "annahme:zins_der_iv": {
     "ein_prozent": {
      "2050": 17.6165,
      "2070": 27.0456
     }
    },
    "annahme:rendite": {
     "tiefer": {
      "2050": 17.164,
      "2070": 28.3371
     }
    },
    "annahme:spielbanken": {
     "fest": {
      "2050": 20.7759,
      "2070": 29.2968
     }
    }
   },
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
    "commit": "856c89af33aa2d883366273cd9f88afedac7b5d2",
    "fingerprint": "916ac8661231f71b3a213c6dfe23cdd2f931608cc151dbe934e3869c2f76fb28",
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
     "federal": 3.6325,
     "consumption": 0.0,
     "pensioners": 0.0,
     "other": 0.0
    },
    "2051_2070": {
     "employees": 0.0,
     "employers": 0.0,
     "federal": 4.6592,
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
    "commit": "856c89af33aa2d883366273cd9f88afedac7b5d2",
    "fingerprint": "916ac8661231f71b3a213c6dfe23cdd2f931608cc151dbe934e3869c2f76fb28",
    "data_as_of": "2025-12-31"
   }
  },
  "result": {
   "model": {
    "version": "2.0.0",
    "commit": "856c89af33aa2d883366273cd9f88afedac7b5d2",
    "fingerprint": "916ac8661231f71b3a213c6dfe23cdd2f931608cc151dbe934e3869c2f76fb28",
    "data_as_of": "2025-12-31"
   },
   "runs": {
    "base": {
     "years": {
      "from": 2025,
      "to": 2070
     },
     "yearly": {
      "fund_ratio": [113.1706, 103.1559, 98.6117, 96.2191, 90.735, 92.109, 89.5813, 90.2829, 87.6982, 88.3225, 85.3507, 85.9491, 83.2842, 84.2798, 82.8635, 84.8181, 83.2701, 85.381, 84.6777, 87.3123, 86.4025, 88.9406, 88.5284, 91.4345, 91.056, 94.2686, 93.6974, 96.9451, 96.8673, 100.2055, 99.7454, 102.8796, 101.668, 104.5247, 103.9239, 107.1605, 106.3754, 109.629, 109.002, 112.4603, 112.1074, 115.9032, 115.6104, 119.7841, 119.8676, 124.3809],
      "fund_2025_prices": [60359.4674, 59956.0287, 58994.1962, 58302.6194, 56813.9177, 58485.6899, 59119.1805, 60137.2101, 60347.9403, 61125.0535, 61030.4042, 61637.2359, 61497.116, 62223.9188, 62568.9559, 63917.6059, 64532.249, 66084.4266, 67103.5653, 69090.9565, 70297.4277, 72374.8783, 73808.9153, 76162.3604, 77778.5641, 80376.2093, 82070.3525, 84740.4144, 86684.5412, 89556.7119, 91495.6173, 94301.8076, 95894.3313, 98414.3611, 100110.3885, 102882.139, 104684.9805, 107565.0082, 109531.0058, 112635.6178, 114892.8328, 118357.3098, 120911.5493, 124759.1458, 127756.4723, 132054.8867],
      "expenditure_2025_prices": [53334.9417, 58121.7752, 59824.7534, 60593.6313, 62615.2374, 63496.1521, 65995.0135, 66609.735, 68813.2087, 69206.6747, 71505.4727, 71713.6114, 73840.0753, 73830.1999, 75508.4723, 75358.4749, 77497.541, 77399.4378, 79245.8177, 79130.8768, 81360.4539, 81374.3538, 83373.1629, 83297.1684, 85418.3483, 85263.0158, 87590.8689, 87410.6899, 89487.9673, 89373.0337, 91729.1338, 91662.2605, 94321.0961, 94154.1249, 96330.4434, 96007.543, 98410.895, 98117.2908, 100485.3053, 100155.8542, 102484.6006, 102117.3474, 104585.3126, 104153.3529, 106581.2992, 106169.7703],
      "revenue_excl_capital_income_2025_prices": [55178.698, 56764.0519, 57925.0775, 58997.4236, 60281.2647, 64322.4794, 65769.1267, 66752.8825, 68144.0768, 69093.7724, 70521.4318, 71424.7137, 72806.2248, 73655.3217, 74946.1655, 75780.7777, 77173.7944, 77990.0263, 79284.3398, 80106.3043, 81531.4777, 82383.0684, 83711.2438, 84516.2391, 85869.086, 86652.4171, 88043.5594, 88795.1021, 90109.1535, 90874.0346, 92258.8604, 93012.0613, 94424.5628, 95143.3543, 96462.5725, 97169.6073, 98568.4777, 99304.332, 100719.9768, 101477.5297, 102915.4406, 103697.4604, 105206.0413, 106002.7157, 107523.261, 108339.7298],
      "contributions_2025_prices": [39313.4179, 39858.1931, 40605.165, 41402.5663, 42166.0415, 42892.761, 43629.4773, 44372.7971, 45130.1932, 45897.1794, 46669.9266, 47439.6768, 48206.7718, 48980.0353, 49771.8366, 50563.2861, 51325.4053, 52071.9913, 52811.4385, 53566.853, 54337.4338, 55090.5536, 55826.2311, 56557.931, 57288.3504, 58018.4256, 58736.97, 59444.3331, 60150.0488, 60854.772, 61561.4366, 62245.1186, 62909.1523, 63584.5006, 64272.8174, 64972.3417, 65680.988, 66399.6002, 67130.9869, 67876.8251, 68636.7014, 69412.658, 70204.3824, 71007.7169, 71818.9497, 72635.3258],
      "federal_contribution_2025_prices": [10773.6582, 11740.5986, 12084.6002, 12239.9135, 12648.2779, 15874.038, 16498.7534, 16652.4338, 17203.3022, 17301.6687, 17876.3682, 17928.4029, 18460.0188, 18457.55, 18877.1181, 18839.6187, 19374.3852, 19349.8594, 19811.4544, 19782.7192, 20340.1135, 20343.5884, 20843.2907, 20824.2921, 21354.5871, 21315.7539, 21897.7172, 21852.6725, 22371.9918, 22343.2584, 22932.2835, 22915.5651, 23580.274, 23538.5312, 24082.6108, 24001.8858, 24602.7238, 24529.3227, 25121.3263, 25038.9635, 25621.1502, 25529.3368, 26146.3282, 26038.3382, 26645.3248, 26542.4426],
      "vat_revenue_2025_prices": [4735.2397, 4811.0036, 4883.1686, 5005.2478, 5120.3685, 5212.5352, 5301.1483, 5391.2678, 5477.5281, 5565.1685, 5648.646, 5733.3757, 5819.3764, 5900.8476, 5983.4595, 6067.2279, 6158.6767, 6248.2616, 6336.9899, 6427.6342, 6520.0983, 6610.4672, 6698.7432, 6786.5419, 6874.1869, 6961.7906, 7048.0108, 7132.8892, 7217.57, 7302.1317, 7386.9263, 7468.9632, 7548.6424, 7629.6793, 7712.2723, 7796.2102, 7881.2426, 7967.4709, 8055.232, 8144.7272, 8235.9068, 8329.016, 8424.0172, 8520.4115, 8617.7535, 8715.7128],
      "pay_as_you_go_result_2025_prices": [1843.7563, -1357.7233, -1899.6759, -1596.2077, -2333.9726, 826.3273, -225.8868, 143.1475, -669.1319, -112.9022, -984.041, -288.8977, -1033.8505, -174.8781, -562.3068, 422.3028, -323.7466, 590.5885, 38.5221, 975.4275, 171.0238, 1008.7146, 338.0809, 1219.0707, 450.7377, 1389.4013, 452.6906, 1384.4122, 621.1863, 1501.001, 529.7266, 1349.8008, 103.4667, 989.2294, 132.1292, 1162.0643, 157.5827, 1187.0412, 234.6716, 1321.6755, 430.84, 1580.113, 620.7287, 1849.3628, 941.9619, 2169.9594],
      "mean_pension_2025_prices": [1975.9989, 2126.2445, 2145.4008, 2128.7546, 2147.6821, 2123.1259, 2155.1022, 2131.9122, 2162.9428, 2138.5575, 2175.5001, 2150.5677, 2186.0618, 2161.0827, 2187.7867, 2162.7825, 2202.9192, 2178.2872, 2210.2903, 2186.0294, 2224.0415, 2200.0866, 2230.301, 2206.6749, 2242.6643, 2219.2546, 2260.623, 2237.3456, 2271.2475, 2248.1549, 2287.3008, 2264.4006, 2308.5311, 2285.7351, 2322.7143, 2300.1068, 2342.0206, 2319.6572, 2360.5466, 2338.4095, 2378.3894, 2356.4375, 2400.937, 2379.0918, 2422.4968, 2400.7774]
     },
     "landmarks": {
      "fund_below_one_expenditure_first": 2027,
      "fund_used_up_first": null,
      "fund_used_up_last": null,
      "fund_used_up_years": 0,
      "fund_debt_interest_first": null,
      "fund_negative_first": null,
      "fund_negative_last": null,
      "fund_negative_years": 0,
      "pay_as_you_go_negative_first": 2026,
      "solidarity_fund_empty_first": null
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
      "fund_below_one_expenditure_first": 2027,
      "fund_used_up_first": 2047,
      "fund_used_up_last": 2130,
      "fund_used_up_years": 84,
      "fund_debt_interest_first": 2047,
      "fund_negative_first": 2049,
      "fund_negative_last": 2130,
      "fund_negative_years": 82,
      "pay_as_you_go_negative_first": 2026,
      "solidarity_fund_empty_first": null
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
      "fund_below_one_expenditure_first": 2027,
      "fund_used_up_first": null,
      "fund_used_up_last": null,
      "fund_used_up_years": 0,
      "fund_debt_interest_first": null,
      "fund_negative_first": null,
      "fund_negative_last": null,
      "fund_negative_years": 0,
      "pay_as_you_go_negative_first": 2026,
      "solidarity_fund_empty_first": null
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
      "fund_ratio": [113.1706, 103.1559, 98.6117, 96.2191, 90.735, 87.2366, 79.9312, 75.6667, 68.4072, 63.9022, 56.3913, 51.6496, 44.4634, 39.8393, 33.708, 29.7511, 23.8273, 19.8531, 14.5811, 10.8999, 5.7915, 1.9267, -2.9022, -6.7123, -11.3693, -15.1954, -19.7875, -23.845, -28.2748, -32.3974, -36.8285, -41.3185, -46.0586, -51.2124, -56.1275, -61.4276, -66.1708, -71.6788, -76.3573, -82.0095, -86.5252, -92.209, -96.4324, -102.1715, -106.1436, -111.815],
      "fund_2025_prices": [60359.4674, 59956.0287, 58994.1962, 58302.6194, 56813.9177, 55391.8526, 52750.6295, 50401.417, 47073.197, 44224.5629, 40322.8738, 37039.7758, 32831.7823, 29413.46, 25452.3898, 22419.9561, 18465.572, 15366.1935, 11554.9254, 8625.2064, 4711.9712, 1567.8045, -2419.6733, -5591.1181, -9711.4853, -12956.0607, -17332.0196, -20843.1013, -25302.5059, -28954.5345, -33782.484, -37873.4307, -43442.9695, -48218.6211, -54067.917, -58975.0857, -65119.3093, -70329.3109, -76727.8936, -82137.2857, -88674.9931, -94161.3691, -100854.1019, -106415.0328, -113129.2164, -118713.7601],
      "expenditure_2025_prices": [53334.9417, 58121.7752, 59824.7534, 60593.6313, 62615.2374, 63496.1521, 65995.0135, 66609.735, 68813.2087, 69206.6747, 71505.4727, 71713.6114, 73840.0753, 73830.1999, 75508.4723, 75358.4749, 77497.541, 77399.4378, 79245.8177, 79130.8768, 81360.4539, 81374.3538, 83373.1629, 83297.1684, 85418.3483, 85263.0158, 87590.8689, 87410.6899, 89487.9673, 89373.0337, 91729.1338, 91662.2605, 94321.0961, 94154.1249, 96330.4434, 96007.543, 98410.895, 98117.2908, 100485.3053, 100155.8542, 102484.6006, 102117.3474, 104585.3126, 104153.3529, 106581.2992, 106169.7703],
      "revenue_excl_capital_income_2025_prices": [55178.698, 56764.0519, 57925.0775, 58997.4236, 60281.2647, 61274.6641, 62601.3661, 63555.6153, 64841.0428, 65771.852, 67089.1691, 67982.4604, 69261.9012, 70111.4722, 71321.7589, 72163.5709, 73453.9124, 74274.8533, 75480.5405, 76308.0222, 77626.1759, 78477.0994, 79709.3319, 80517.975, 81769.0053, 82559.7924, 83839.1977, 84599.389, 85813.7311, 86584.129, 87855.862, 88612.2728, 89897.1502, 90623.9563, 91838.7113, 92561.2453, 93844.7547, 94594.702, 95896.6822, 96670.0487, 97996.1798, 98795.8277, 100185.9463, 101003.3547, 102407.3587, 103243.5808],
      "contributions_2025_prices": [39313.4179, 39858.1931, 40605.165, 41402.5663, 42166.0415, 42892.761, 43629.4773, 44372.7971, 45130.1932, 45897.1794, 46669.9266, 47439.6768, 48206.7718, 48980.0353, 49771.8366, 50563.2861, 51325.4053, 52071.9913, 52811.4385, 53566.853, 54337.4338, 55090.5536, 55826.2311, 56557.931, 57288.3504, 58018.4256, 58736.97, 59444.3331, 60150.0488, 60854.772, 61561.4366, 62245.1186, 62909.1523, 63584.5006, 64272.8174, 64972.3417, 65680.988, 66399.6002, 67130.9869, 67876.8251, 68636.7014, 69412.658, 70204.3824, 71007.7169, 71818.9497, 72635.3258],
      "federal_contribution_2025_prices": [10773.6582, 11740.5986, 12084.6002, 12239.9135, 12648.2779, 12826.2227, 13330.9927, 13455.1665, 13900.2682, 13979.7483, 14444.1055, 14486.1495, 14915.6952, 14913.7004, 15252.7114, 15222.4119, 15654.5033, 15634.6864, 16007.6552, 15984.4371, 16434.8117, 16437.6195, 16841.3789, 16826.028, 17254.5064, 17223.1292, 17693.3555, 17656.9594, 18076.5694, 18053.3528, 18529.285, 18515.7766, 19052.8614, 19019.1332, 19458.7496, 19393.5237, 19879.0008, 19819.6927, 20298.0317, 20231.4825, 20701.8893, 20627.7042, 21126.2331, 21038.9773, 21529.4224, 21446.2936],
      "vat_revenue_2025_prices": [4735.2397, 4811.0036, 4883.1686, 5005.2478, 5120.3685, 5212.5352, 5301.1483, 5391.2678, 5477.5281, 5565.1685, 5648.646, 5733.3757, 5819.3764, 5900.8476, 5983.4595, 6067.2279, 6158.6767, 6248.2616, 6336.9899, 6427.6342, 6520.0983, 6610.4672, 6698.7432, 6786.5419, 6874.1869, 6961.7906, 7048.0108, 7132.8892, 7217.57, 7302.1317, 7386.9263, 7468.9632, 7548.6424, 7629.6793, 7712.2723, 7796.2102, 7881.2426, 7967.4709, 8055.232, 8144.7272, 8235.9068, 8329.016, 8424.0172, 8520.4115, 8617.7535, 8715.7128],
      "pay_as_you_go_result_2025_prices": [1843.7563, -1357.7233, -1899.6759, -1596.2077, -2333.9726, -2221.488, -3393.6475, -3054.1197, -3972.1659, -3434.8226, -4416.3036, -3731.151, -4578.1741, -3718.7277, -4186.7134, -3194.904, -4043.6285, -3124.5845, -3765.2772, -2822.8546, -3734.278, -2897.2544, -3663.8309, -2779.1933, -3649.343, -2703.2234, -3751.6711, -2811.3009, -3674.2362, -2788.9047, -3873.2718, -3049.9877, -4423.9459, -3530.1686, -4491.7321, -3446.2978, -4566.1403, -3522.5887, -4588.6231, -3485.8055, -4488.4208, -3321.5196, -4399.3663, -3149.9981, -4173.9405, -2926.1895],
      "mean_pension_2025_prices": [1975.9989, 2126.2445, 2145.4008, 2128.7546, 2147.6821, 2123.1259, 2155.1022, 2131.9122, 2162.9428, 2138.5575, 2175.5001, 2150.5677, 2186.0618, 2161.0827, 2187.7867, 2162.7825, 2202.9192, 2178.2872, 2210.2903, 2186.0294, 2224.0415, 2200.0866, 2230.301, 2206.6749, 2242.6643, 2219.2546, 2260.623, 2237.3456, 2271.2475, 2248.1549, 2287.3008, 2264.4006, 2308.5311, 2285.7351, 2322.7143, 2300.1068, 2342.0206, 2319.6572, 2360.5466, 2338.4095, 2378.3894, 2356.4375, 2400.937, 2379.0918, 2422.4968, 2400.7774]
     },
     "landmarks": {
      "fund_below_one_expenditure_first": 2027,
      "fund_used_up_first": 2045,
      "fund_used_up_last": 2130,
      "fund_used_up_years": 86,
      "fund_debt_interest_first": 2043,
      "fund_negative_first": 2047,
      "fund_negative_last": 2130,
      "fund_negative_years": 84,
      "pay_as_you_go_negative_first": 2026,
      "solidarity_fund_empty_first": null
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
      "fund_below_one_expenditure_first": 2027,
      "fund_used_up_first": 2039,
      "fund_used_up_last": 2130,
      "fund_used_up_years": 92,
      "fund_debt_interest_first": 2038,
      "fund_negative_first": 2040,
      "fund_negative_last": 2130,
      "fund_negative_years": 91,
      "pay_as_you_go_negative_first": 2026,
      "solidarity_fund_empty_first": null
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
      "fund_below_one_expenditure_first": 2027,
      "fund_used_up_first": null,
      "fund_used_up_last": null,
      "fund_used_up_years": 0,
      "fund_debt_interest_first": null,
      "fund_negative_first": null,
      "fund_negative_last": null,
      "fund_negative_years": 0,
      "pay_as_you_go_negative_first": 2026,
      "solidarity_fund_empty_first": null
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
     "legal": {
      "path": "law",
      "unclear": false,
      "articles": [
       "Art. 103 AHVG"
      ]
     },
     "who_pays": {
      "2030_2050": {
       "employees": 0.0,
       "employers": 0.0,
       "federal": 3.6325,
       "consumption": 0.0,
       "pensioners": 0.0,
       "other": 0.0
      },
      "2051_2070": {
       "employees": 0.0,
       "employers": 0.0,
       "federal": 4.6592,
       "consumption": 0.0,
       "pensioners": 0.0,
       "other": 0.0
      }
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
     "federal": 3.6325,
     "consumption": 0.0,
     "pensioners": 0.0,
     "other": 0.0
    },
    "2051_2070": {
     "employees": 0.0,
     "employers": 0.0,
     "federal": 4.6592,
     "consumption": 0.0,
     "pensioners": 0.0,
     "other": 0.0
    }
   },
   "pension": {
    "2030": {
     "with": 2123.1259,
     "without": 2123.1259
    },
    "2040": {
     "with": 2162.7825,
     "without": 2162.7825
    },
    "2050": {
     "with": 2219.2546,
     "without": 2219.2546
    },
    "2070": {
     "with": 2400.7774,
     "without": 2400.7774
    }
   },
   "placeholders": {},
   "alternatives": {},
   "turning_points": {
    "szenario:bevoelkerung": {
     "low": {
      "2050": -10.3146,
      "2070": -236.9009
     },
     "high": {
      "2050": 182.7299,
      "2070": 395.9829
     }
    },
    "annahme:neue_renten": {
     "lang": {
      "2050": 84.8422,
      "2070": 91.0379
     },
     "kurz": {
      "2050": 113.6537,
      "2070": 193.7069
     }
    },
    "annahme:selbststaendige": {
     "eigener_weg": {
      "2050": 77.8747,
      "2070": 86.4284
     }
    },
    "annahme:strukturfaktor": {
     "tiefer": {
      "2050": 89.8069,
      "2070": 86.6785
     }
    },
    "annahme:bevoelkerung": {
     "eurostat": {
      "2050": 101.4811,
      "2070": 146.4219
     }
    },
    "annahme:mehrwertsteuer": {
     "langsamer": {
      "2050": 90.866,
      "2070": 95.1468
     }
    },
    "annahme:stellen_2026": {
     "bund_dezember": {
      "2050": 110.3643,
      "2070": 158.6844
     },
     "bund_dezember_voruebergehend": {
      "2050": 93.8866,
      "2070": 122.5924
     },
     "bsv": {
      "2050": 90.7208,
      "2070": 116.9327
     }
    },
    "annahme:stellen_2025": {
     "betriebe": {
      "2050": 102.2189,
      "2070": 140.2533
     }
    },
    "annahme:pflege": {
     "halb": {
      "2050": 95.8644,
      "2070": 129.2891
     },
     "ganz": {
      "2050": 97.3811,
      "2070": 133.7817
     }
    },
    "annahme:schuldzins": {
     "bund": {
      "2050": 94.2686,
      "2070": 124.3809
     }
    },
    "annahme:zins_der_iv": {
     "ein_prozent": {
      "2050": 90.6966,
      "2070": 118.3538
     }
    },
    "annahme:rendite": {
     "tiefer": {
      "2050": 85.9443,
      "2070": 106.2959
     }
    },
    "annahme:spielbanken": {
     "fest": {
      "2050": 93.7414,
      "2070": 120.4434
     }
    }
   },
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
    "commit": "856c89af33aa2d883366273cd9f88afedac7b5d2",
    "fingerprint": "916ac8661231f71b3a213c6dfe23cdd2f931608cc151dbe934e3869c2f76fb28",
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
   "pension_2050": 27.4503,
   "who_pays": {
    "2030_2050": {
     "employees": 0.0,
     "employers": 0.0,
     "federal": 0.1048,
     "consumption": 0.0,
     "pensioners": -0.5188,
     "other": 0.0
    },
    "2051_2070": {
     "employees": 0.0,
     "employers": 0.0,
     "federal": 0.2742,
     "consumption": 0.0,
     "pensioners": -1.3576,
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
    "commit": "856c89af33aa2d883366273cd9f88afedac7b5d2",
    "fingerprint": "916ac8661231f71b3a213c6dfe23cdd2f931608cc151dbe934e3869c2f76fb28",
    "data_as_of": "2025-12-31"
   }
  },
  "result": {
   "model": {
    "version": "2.0.0",
    "commit": "856c89af33aa2d883366273cd9f88afedac7b5d2",
    "fingerprint": "916ac8661231f71b3a213c6dfe23cdd2f931608cc151dbe934e3869c2f76fb28",
    "data_as_of": "2025-12-31"
   },
   "runs": {
    "base": {
     "years": {
      "from": 2025,
      "to": 2070
     },
     "yearly": {
      "fund_ratio": [113.1706, 103.1559, 98.6117, 96.2191, 90.735, 87.1519, 79.6705, 75.188, 67.6796, 62.8642, 55.0306, 49.8855, 42.3028, 37.1796, 30.5668, 26.008, 19.5541, 14.885, 8.9994, 4.521, -1.2418, -5.9936, -11.5588, -16.3633, -21.802, -26.7299, -32.1283, -37.3855, -42.7061, -48.1123, -53.4293, -59.2782, -64.8753, -71.482, -77.3791, -84.2477, -89.9451, -97.091, -102.7499, -110.1229, -115.6453, -123.1344, -128.3369, -135.9734, -140.9487, -148.5842],
      "fund_2025_prices": [60359.4674, 59956.0287, 58994.1962, 58302.6194, 56813.9177, 55365.9531, 52650.7762, 50187.0315, 46700.9714, 43654.3688, 39508.4131, 35940.5056, 31399.3992, 27608.2825, 23226.3054, 19733.4334, 15265.4943, 11611.5528, 7191.3469, 3609.2034, -1019.749, -4925.1061, -9735.8546, -13776.0975, -18830.1772, -23053.4808, -28476.7749, -33080.1731, -38699.1401, -43555.6808, -49658.5836, -55068.8066, -62030.9572, -68240.6358, -75590.8572, -82036.7854, -89788.0646, -96641.6452, -104750.7324, -111905.8082, -120255.4935, -127588.4961, -136195.9896, -143705.8958, -152437.464, -160074.7761],
      "expenditure_2025_prices": [53334.9417, 58121.7752, 59824.7534, 60593.6313, 62615.2374, 63528.1248, 66085.698, 66748.7686, 69003.0037, 69442.2844, 71793.5671, 72045.9934, 74225.369, 74256.6219, 75985.4948, 75874.3693, 78068.1461, 78008.5521, 79908.9753, 79831.6933, 82120.1685, 82172.5219, 84229.1751, 84189.0573, 86368.9232, 86246.109, 88634.4921, 88483.9835, 90617.3065, 90529.2334, 92942.5535, 92898.9181, 95615.7133, 95465.4852, 97688.9835, 97375.7314, 99825.4027, 99537.2083, 101947.2619, 101619.0074, 103986.4927, 103617.2757, 106123.759, 105686.7617, 108151.0389, 107733.3822],
      "revenue_excl_capital_income_2025_prices": [55178.698, 56764.0519, 57925.0775, 58997.4236, 60281.2647, 61281.1226, 62619.6843, 63583.7, 64879.3814, 65819.4452, 67147.3641, 68049.6015, 69339.7305, 70197.6094, 71418.1174, 72267.7816, 73569.1747, 74397.8944, 75614.4984, 76449.5872, 77779.6382, 78638.3293, 79882.2464, 80698.1366, 81961.0214, 82758.3772, 84050.0096, 84816.1943, 86041.8576, 86817.6814, 88100.9728, 88862.0776, 90158.6629, 90888.8511, 92113.1364, 92837.6193, 94130.4853, 94881.5254, 96191.9974, 96965.6056, 98299.562, 99098.8133, 100496.7125, 101313.1033, 102724.4461, 103559.4304],
      "contributions_2025_prices": [39313.4179, 39858.1931, 40605.165, 41402.5663, 42166.0415, 42892.761, 43629.4773, 44372.7971, 45130.1932, 45897.1794, 46669.9266, 47439.6768, 48206.7718, 48980.0353, 49771.8366, 50563.2861, 51325.4053, 52071.9913, 52811.4385, 53566.853, 54337.4338, 55090.5536, 55826.2311, 56557.931, 57288.3504, 58018.4256, 58736.97, 59444.3331, 60150.0488, 60854.772, 61561.4366, 62245.1186, 62909.1523, 63584.5006, 64272.8174, 64972.3417, 65680.988, 66399.6002, 67130.9869, 67876.8251, 68636.7014, 69412.658, 70204.3824, 71007.7169, 71818.9497, 72635.3258],
      "federal_contribution_2025_prices": [10773.6582, 11740.5986, 12084.6002, 12239.9135, 12648.2779, 12832.6812, 13349.311, 13483.2513, 13938.6068, 14027.3415, 14502.3006, 14553.2907, 14993.5245, 14999.8376, 15349.07, 15326.6226, 15769.7655, 15757.7275, 16141.613, 16126.002, 16588.274, 16598.8494, 17014.2934, 17006.1896, 17446.5225, 17421.714, 17904.1674, 17873.7647, 18304.6959, 18286.9052, 18774.3958, 18765.5815, 19314.3741, 19284.028, 19733.1747, 19669.8977, 20164.7313, 20106.5161, 20593.3469, 20527.0395, 21005.2715, 20930.6897, 21436.9993, 21348.7259, 21846.5098, 21762.1432],
      "vat_revenue_2025_prices": [4735.2397, 4811.0036, 4883.1686, 5005.2478, 5120.3685, 5212.5352, 5301.1483, 5391.2678, 5477.5281, 5565.1685, 5648.646, 5733.3757, 5819.3764, 5900.8476, 5983.4595, 6067.2279, 6158.6767, 6248.2616, 6336.9899, 6427.6342, 6520.0983, 6610.4672, 6698.7432, 6786.5419, 6874.1869, 6961.7906, 7048.0108, 7132.8892, 7217.57, 7302.1317, 7386.9263, 7468.9632, 7548.6424, 7629.6793, 7712.2723, 7796.2102, 7881.2426, 7967.4709, 8055.232, 8144.7272, 8235.9068, 8329.016, 8424.0172, 8520.4115, 8617.7535, 8715.7128],
      "pay_as_you_go_result_2025_prices": [1843.7563, -1357.7233, -1899.6759, -1596.2077, -2333.9726, -2247.0022, -3466.0137, -3165.0685, -4123.6223, -3622.8392, -4646.203, -3996.3919, -4885.6385, -4059.0125, -4567.3774, -3606.5878, -4498.9714, -3610.6577, -4294.477, -3382.1061, -4340.5302, -3534.1926, -4346.9287, -3490.9207, -4407.9018, -3487.7318, -4584.4825, -3667.7892, -4575.4489, -3711.5521, -4841.5807, -4036.8404, -5457.0504, -4576.6341, -5575.8472, -4538.1121, -5694.9174, -4655.6829, -5755.2645, -4653.4017, -5686.9307, -4518.4625, -5627.0465, -4373.6584, -5426.5928, -4173.9518],
      "mean_pension_2025_prices": [1975.9989, 2126.2445, 2145.4008, 2128.7546, 2147.6821, 2125.1914, 2158.9096, 2137.2143, 2169.8415, 2146.8115, 2185.321, 2161.6343, 2198.6339, 2174.7658, 2202.8852, 2178.9073, 2220.543, 2196.8821, 2230.3187, 2206.9633, 2246.4682, 2223.358, 2254.9622, 2232.0835, 2269.4694, 2246.7049, 2289.4872, 2266.7516, 2301.8862, 2279.2088, 2319.5608, 2296.9322, 2342.2215, 2319.5406, 2357.4594, 2334.8309, 2377.6427, 2355.1401, 2396.8172, 2374.4585, 2415.1487, 2392.9187, 2438.1451, 2415.9797, 2460.0606, 2437.9929]
     },
     "landmarks": {
      "fund_below_one_expenditure_first": 2027,
      "fund_used_up_first": 2043,
      "fund_used_up_last": 2130,
      "fund_used_up_years": 88,
      "fund_debt_interest_first": 2042,
      "fund_negative_first": 2045,
      "fund_negative_last": 2130,
      "fund_negative_years": 86,
      "pay_as_you_go_negative_first": 2026,
      "solidarity_fund_empty_first": null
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
      "fund_below_one_expenditure_first": 2027,
      "fund_used_up_first": 2038,
      "fund_used_up_last": 2130,
      "fund_used_up_years": 93,
      "fund_debt_interest_first": 2038,
      "fund_negative_first": 2039,
      "fund_negative_last": 2130,
      "fund_negative_years": 92,
      "pay_as_you_go_negative_first": 2026,
      "solidarity_fund_empty_first": null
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
      "fund_below_one_expenditure_first": 2027,
      "fund_used_up_first": null,
      "fund_used_up_last": null,
      "fund_used_up_years": 0,
      "fund_debt_interest_first": null,
      "fund_negative_first": null,
      "fund_negative_last": null,
      "fund_negative_years": 0,
      "pay_as_you_go_negative_first": 2026,
      "solidarity_fund_empty_first": null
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
      "fund_ratio": [113.1706, 103.1559, 98.6117, 96.2191, 90.735, 87.2366, 79.9312, 75.6667, 68.4072, 63.9022, 56.3913, 51.6496, 44.4634, 39.8393, 33.708, 29.7511, 23.8273, 19.8531, 14.5811, 10.8999, 5.7915, 1.9267, -2.9022, -6.7123, -11.3693, -15.1954, -19.7875, -23.845, -28.2748, -32.3974, -36.8285, -41.3185, -46.0586, -51.2124, -56.1275, -61.4276, -66.1708, -71.6788, -76.3573, -82.0095, -86.5252, -92.209, -96.4324, -102.1715, -106.1436, -111.815],
      "fund_2025_prices": [60359.4674, 59956.0287, 58994.1962, 58302.6194, 56813.9177, 55391.8526, 52750.6295, 50401.417, 47073.197, 44224.5629, 40322.8738, 37039.7758, 32831.7823, 29413.46, 25452.3898, 22419.9561, 18465.572, 15366.1935, 11554.9254, 8625.2064, 4711.9712, 1567.8045, -2419.6733, -5591.1181, -9711.4853, -12956.0607, -17332.0196, -20843.1013, -25302.5059, -28954.5345, -33782.484, -37873.4307, -43442.9695, -48218.6211, -54067.917, -58975.0857, -65119.3093, -70329.3109, -76727.8936, -82137.2857, -88674.9931, -94161.3691, -100854.1019, -106415.0328, -113129.2164, -118713.7601],
      "expenditure_2025_prices": [53334.9417, 58121.7752, 59824.7534, 60593.6313, 62615.2374, 63496.1521, 65995.0135, 66609.735, 68813.2087, 69206.6747, 71505.4727, 71713.6114, 73840.0753, 73830.1999, 75508.4723, 75358.4749, 77497.541, 77399.4378, 79245.8177, 79130.8768, 81360.4539, 81374.3538, 83373.1629, 83297.1684, 85418.3483, 85263.0158, 87590.8689, 87410.6899, 89487.9673, 89373.0337, 91729.1338, 91662.2605, 94321.0961, 94154.1249, 96330.4434, 96007.543, 98410.895, 98117.2908, 100485.3053, 100155.8542, 102484.6006, 102117.3474, 104585.3126, 104153.3529, 106581.2992, 106169.7703],
      "revenue_excl_capital_income_2025_prices": [55178.698, 56764.0519, 57925.0775, 58997.4236, 60281.2647, 61274.6641, 62601.3661, 63555.6153, 64841.0428, 65771.852, 67089.1691, 67982.4604, 69261.9012, 70111.4722, 71321.7589, 72163.5709, 73453.9124, 74274.8533, 75480.5405, 76308.0222, 77626.1759, 78477.0994, 79709.3319, 80517.975, 81769.0053, 82559.7924, 83839.1977, 84599.389, 85813.7311, 86584.129, 87855.862, 88612.2728, 89897.1502, 90623.9563, 91838.7113, 92561.2453, 93844.7547, 94594.702, 95896.6822, 96670.0487, 97996.1798, 98795.8277, 100185.9463, 101003.3547, 102407.3587, 103243.5808],
      "contributions_2025_prices": [39313.4179, 39858.1931, 40605.165, 41402.5663, 42166.0415, 42892.761, 43629.4773, 44372.7971, 45130.1932, 45897.1794, 46669.9266, 47439.6768, 48206.7718, 48980.0353, 49771.8366, 50563.2861, 51325.4053, 52071.9913, 52811.4385, 53566.853, 54337.4338, 55090.5536, 55826.2311, 56557.931, 57288.3504, 58018.4256, 58736.97, 59444.3331, 60150.0488, 60854.772, 61561.4366, 62245.1186, 62909.1523, 63584.5006, 64272.8174, 64972.3417, 65680.988, 66399.6002, 67130.9869, 67876.8251, 68636.7014, 69412.658, 70204.3824, 71007.7169, 71818.9497, 72635.3258],
      "federal_contribution_2025_prices": [10773.6582, 11740.5986, 12084.6002, 12239.9135, 12648.2779, 12826.2227, 13330.9927, 13455.1665, 13900.2682, 13979.7483, 14444.1055, 14486.1495, 14915.6952, 14913.7004, 15252.7114, 15222.4119, 15654.5033, 15634.6864, 16007.6552, 15984.4371, 16434.8117, 16437.6195, 16841.3789, 16826.028, 17254.5064, 17223.1292, 17693.3555, 17656.9594, 18076.5694, 18053.3528, 18529.285, 18515.7766, 19052.8614, 19019.1332, 19458.7496, 19393.5237, 19879.0008, 19819.6927, 20298.0317, 20231.4825, 20701.8893, 20627.7042, 21126.2331, 21038.9773, 21529.4224, 21446.2936],
      "vat_revenue_2025_prices": [4735.2397, 4811.0036, 4883.1686, 5005.2478, 5120.3685, 5212.5352, 5301.1483, 5391.2678, 5477.5281, 5565.1685, 5648.646, 5733.3757, 5819.3764, 5900.8476, 5983.4595, 6067.2279, 6158.6767, 6248.2616, 6336.9899, 6427.6342, 6520.0983, 6610.4672, 6698.7432, 6786.5419, 6874.1869, 6961.7906, 7048.0108, 7132.8892, 7217.57, 7302.1317, 7386.9263, 7468.9632, 7548.6424, 7629.6793, 7712.2723, 7796.2102, 7881.2426, 7967.4709, 8055.232, 8144.7272, 8235.9068, 8329.016, 8424.0172, 8520.4115, 8617.7535, 8715.7128],
      "pay_as_you_go_result_2025_prices": [1843.7563, -1357.7233, -1899.6759, -1596.2077, -2333.9726, -2221.488, -3393.6475, -3054.1197, -3972.1659, -3434.8226, -4416.3036, -3731.151, -4578.1741, -3718.7277, -4186.7134, -3194.904, -4043.6285, -3124.5845, -3765.2772, -2822.8546, -3734.278, -2897.2544, -3663.8309, -2779.1933, -3649.343, -2703.2234, -3751.6711, -2811.3009, -3674.2362, -2788.9047, -3873.2718, -3049.9877, -4423.9459, -3530.1686, -4491.7321, -3446.2978, -4566.1403, -3522.5887, -4588.6231, -3485.8055, -4488.4208, -3321.5196, -4399.3663, -3149.9981, -4173.9405, -2926.1895],
      "mean_pension_2025_prices": [1975.9989, 2126.2445, 2145.4008, 2128.7546, 2147.6821, 2123.1259, 2155.1022, 2131.9122, 2162.9428, 2138.5575, 2175.5001, 2150.5677, 2186.0618, 2161.0827, 2187.7867, 2162.7825, 2202.9192, 2178.2872, 2210.2903, 2186.0294, 2224.0415, 2200.0866, 2230.301, 2206.6749, 2242.6643, 2219.2546, 2260.623, 2237.3456, 2271.2475, 2248.1549, 2287.3008, 2264.4006, 2308.5311, 2285.7351, 2322.7143, 2300.1068, 2342.0206, 2319.6572, 2360.5466, 2338.4095, 2378.3894, 2356.4375, 2400.937, 2379.0918, 2422.4968, 2400.7774]
     },
     "landmarks": {
      "fund_below_one_expenditure_first": 2027,
      "fund_used_up_first": 2045,
      "fund_used_up_last": 2130,
      "fund_used_up_years": 86,
      "fund_debt_interest_first": 2043,
      "fund_negative_first": 2047,
      "fund_negative_last": 2130,
      "fund_negative_years": 84,
      "pay_as_you_go_negative_first": 2026,
      "solidarity_fund_empty_first": null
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
      "fund_below_one_expenditure_first": 2027,
      "fund_used_up_first": 2039,
      "fund_used_up_last": 2130,
      "fund_used_up_years": 92,
      "fund_debt_interest_first": 2038,
      "fund_negative_first": 2040,
      "fund_negative_last": 2130,
      "fund_negative_years": 91,
      "pay_as_you_go_negative_first": 2026,
      "solidarity_fund_empty_first": null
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
      "fund_below_one_expenditure_first": 2027,
      "fund_used_up_first": null,
      "fund_used_up_last": null,
      "fund_used_up_years": 0,
      "fund_debt_interest_first": null,
      "fund_negative_first": null,
      "fund_negative_last": null,
      "fund_negative_years": 0,
      "pay_as_you_go_negative_first": 2026,
      "solidarity_fund_empty_first": null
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
     "legal": {
      "path": "law",
      "unclear": false,
      "articles": [
       "Art. 29sexies Abs. 2 und 29septies AHVG"
      ]
     },
     "who_pays": {
      "2030_2050": {
       "employees": 0.0,
       "employers": 0.0,
       "federal": 0.1048,
       "consumption": 0.0,
       "pensioners": -0.5188,
       "other": 0.0
      },
      "2051_2070": {
       "employees": 0.0,
       "employers": 0.0,
       "federal": 0.2742,
       "consumption": 0.0,
       "pensioners": -1.3576,
       "other": 0.0
      }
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
     "federal": 0.1048,
     "consumption": 0.0,
     "pensioners": -0.5188,
     "other": 0.0
    },
    "2051_2070": {
     "employees": 0.0,
     "employers": 0.0,
     "federal": 0.2742,
     "consumption": 0.0,
     "pensioners": -1.3576,
     "other": 0.0
    }
   },
   "pension": {
    "2030": {
     "with": 2125.1914,
     "without": 2123.1259
    },
    "2040": {
     "with": 2178.9073,
     "without": 2162.7825
    },
    "2050": {
     "with": 2246.7049,
     "without": 2219.2546
    },
    "2070": {
     "with": 2437.9929,
     "without": 2400.7774
    }
   },
   "placeholders": {},
   "alternatives": {},
   "turning_points": {
    "szenario:bevoelkerung": {
     "low": {
      "2050": -135.2773,
      "2070": -535.9202
     },
     "high": {
      "2050": 65.0717,
      "2070": 143.5789
     }
    },
    "annahme:neue_renten": {
     "lang": {
      "2050": -35.4356,
      "2070": -179.9222
     },
     "kurz": {
      "2050": -8.8339,
      "2070": -83.46
     }
    },
    "annahme:selbststaendige": {
     "eigener_weg": {
      "2050": -43.0199,
      "2070": -186.577
     }
    },
    "annahme:strukturfaktor": {
     "tiefer": {
      "2050": -31.2048,
      "2070": -186.9214
     }
    },
    "annahme:bevoelkerung": {
     "eurostat": {
      "2050": -19.559,
      "2070": -125.5762
     }
    },
    "annahme:mehrwertsteuer": {
     "langsamer": {
      "2050": -30.1024,
      "2070": -177.6538
     }
    },
    "annahme:stellen_2026": {
     "bund_dezember": {
      "2050": -10.6048,
      "2070": -114.4448
     },
     "bund_dezember_voruebergehend": {
      "2050": -26.9621,
      "2070": -150.3919
     },
     "bsv": {
      "2050": -30.2551,
      "2070": -156.0121
     }
    },
    "annahme:stellen_2025": {
     "betriebe": {
      "2050": -18.8326,
      "2070": -132.68
     }
    },
    "annahme:pflege": {
     "halb": {
      "2050": -25.217,
      "2070": -143.9602
     },
     "ganz": {
      "2050": -23.7729,
      "2070": -139.7087
     }
    },
    "annahme:schuldzins": {
     "bund": {
      "2050": -25.4966,
      "2070": -134.8419
     }
    },
    "annahme:zins_der_iv": {
     "ein_prozent": {
      "2050": -30.2801,
      "2070": -154.6358
     }
    },
    "annahme:rendite": {
     "tiefer": {
      "2050": -30.2439,
      "2070": -152.7644
     }
    },
    "annahme:spielbanken": {
     "fest": {
      "2050": -27.2524,
      "2070": -152.5014
     }
    }
   },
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
    "commit": "856c89af33aa2d883366273cd9f88afedac7b5d2",
    "fingerprint": "916ac8661231f71b3a213c6dfe23cdd2f931608cc151dbe934e3869c2f76fb28",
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
   "pension_2050": -3.1046,
   "who_pays": {
    "2030_2050": {
     "employees": 0.2168,
     "employers": 0.2168,
     "federal": -0.5931,
     "consumption": 1.2921,
     "pensioners": 2.9361,
     "other": 0.0001
    },
    "2051_2070": {
     "employees": 0.3284,
     "employers": 0.3284,
     "federal": -0.8555,
     "consumption": 1.6954,
     "pensioners": 4.2349,
     "other": 0.0005
    }
   },
   "starts": 2030,
   "latest_start": 2030,
   "legal_path": [
    "constitution"
   ],
   "measures": [
    "reference_age_men",
    "reference_age_women",
    "vat_ahv_standard_rate_points"
   ],
   "model": {
    "version": "2.0.0",
    "commit": "856c89af33aa2d883366273cd9f88afedac7b5d2",
    "fingerprint": "916ac8661231f71b3a213c6dfe23cdd2f931608cc151dbe934e3869c2f76fb28",
    "data_as_of": "2025-12-31"
   }
  },
  "result": {
   "model": {
    "version": "2.0.0",
    "commit": "856c89af33aa2d883366273cd9f88afedac7b5d2",
    "fingerprint": "916ac8661231f71b3a213c6dfe23cdd2f931608cc151dbe934e3869c2f76fb28",
    "data_as_of": "2025-12-31"
   },
   "runs": {
    "base": {
     "years": {
      "from": 2025,
      "to": 2070
     },
     "yearly": {
      "fund_ratio": [113.1706, 103.1927, 98.7338, 96.46, 91.138, 90.2441, 87.3945, 88.688, 87.5515, 89.617, 87.4592, 88.9769, 87.0086, 88.7791, 88.0059, 90.8102, 89.8846, 92.9861, 93.0835, 96.8743, 96.9141, 100.8078, 101.426, 105.7524, 106.3903, 111.1643, 111.6239, 116.5241, 117.6393, 122.8054, 123.4943, 128.4901, 128.2741, 132.9361, 133.3466, 138.4768, 138.6954, 143.9145, 144.2173, 149.6157, 150.2147, 155.9908, 156.4708, 162.6962, 163.6517, 170.3572],
      "fund_2025_prices": [60359.4674, 59977.4538, 59067.2481, 58448.5996, 57066.2729, 56965.0295, 56672.8753, 57398.8766, 57912.7735, 59321.3812, 59845.3447, 61084.6209, 61545.4853, 62851.5313, 63754.5983, 65679.2768, 66866.0446, 69058.4066, 70755.1053, 73497.1659, 75531.9168, 78529.0857, 80925.3804, 84295.1867, 86955.0139, 90667.674, 93510.6909, 97397.2321, 100618.3906, 104855.5337, 108200.7277, 112479.0435, 115557.3849, 119589.5252, 122787.6175, 127105.94, 130484.499, 134996.4727, 138592.4543, 143359.3457, 147295.519, 152469.6882, 156714.8499, 162305.1912, 167070.077, 173219.3331],
      "expenditure_2025_prices": [53334.9417, 58121.7752, 59824.7534, 60593.6313, 62615.2374, 63123.2914, 64847.1877, 64720.0346, 66147.1087, 66194.3301, 68426.6015, 68652.2122, 70734.9618, 70795.4118, 72443.5514, 72325.9189, 74390.9975, 74267.4605, 76012.4961, 75868.5879, 77936.96, 77899.8332, 79787.5814, 79709.9323, 81732.0956, 81561.8954, 83773.0199, 83585.4569, 85531.2737, 85383.4635, 87615.9467, 87539.0794, 90086.2977, 89960.1521, 92081.5579, 91788.6038, 94079.8918, 93803.2158, 96099.7313, 95818.3973, 98056.6299, 97742.7273, 100155.9627, 99759.6431, 102088.81, 101680.071],
      "revenue_excl_capital_income_2025_prices": [55178.698, 56785.2008, 57975.708, 59068.1805, 60383.6335, 62198.6347, 63738.6948, 64622.4778, 65829.3502, 66750.7764, 68087.4977, 69010.292, 70305.2222, 71191.937, 72420.8679, 73295.0991, 74599.4708, 75446.5821, 76664.3648, 77520.62, 78842.9534, 79718.0658, 80959.8295, 81798.4031, 83060.0005, 83879.1918, 85166.0179, 85955.1959, 87174.5844, 87969.2318, 89245.4943, 90027.1283, 91313.8255, 92071.4024, 93297.3679, 94049.9372, 95336.3658, 96114.9069, 97426.4254, 98233.2478, 99565.8029, 100399.8657, 101803.0579, 102654.6097, 104068.0399, 104936.1016],
      "contributions_2025_prices": [39313.4179, 39879.342, 40655.7954, 41473.3232, 42268.4103, 43054.3206, 43862.7065, 44666.1074, 45483.2968, 46292.0612, 47079.763, 47857.3305, 48630.3165, 49409.06, 50207.8897, 51007.2704, 51778.4174, 52536.3878, 53288.4651, 54057.9597, 54844.1402, 55611.2771, 56359.1415, 57101.6347, 57843.1385, 58585.0344, 59315.29, 60034.1479, 60752.3693, 61469.0016, 62186.3255, 62879.1914, 63550.3263, 64230.9344, 64924.0439, 65629.5865, 66345.422, 67070.6804, 67807.4054, 68558.0628, 69323.305, 70103.3569, 70899.269, 71708.9918, 72528.5625, 73354.8157],
      "federal_contribution_2025_prices": [10773.6582, 11740.5986, 12084.6002, 12239.9135, 12648.2779, 12750.9049, 13099.1319, 13073.447, 13361.7159, 13371.2547, 13822.1735, 13867.7469, 14288.4623, 14300.6732, 14633.5974, 14609.8356, 15026.9815, 15002.027, 15354.5242, 15325.4547, 15743.2659, 15735.7663, 16117.0914, 16101.4063, 16509.8833, 16475.5029, 16922.15, 16884.2623, 17277.3173, 17247.4596, 17698.4212, 17682.894, 18197.4321, 18171.9507, 18600.4747, 18541.298, 19004.1381, 18948.2496, 19412.1457, 19355.3163, 19807.4392, 19744.0309, 20231.5045, 20151.4479, 20621.9396, 20539.3743],
      "vat_revenue_2025_prices": [4735.2397, 4811.0036, 4883.1686, 5005.2478, 5120.3685, 6050.264, 6437.1086, 6546.5394, 6651.2841, 6757.7046, 6859.0702, 6961.9562, 7066.3856, 7165.315, 7265.6294, 7367.3482, 7478.7305, 7588.2097, 7696.8376, 7807.9813, 7921.535, 8032.3381, 8140.3576, 8247.6012, 8354.702, 8461.8594, 8567.3354, 8671.1653, 8774.9032, 8878.4115, 8982.0198, 9082.0955, 9179.0323, 9277.3374, 9377.4483, 9479.3549, 9582.7481, 9687.5024, 9793.913, 9902.3358, 10012.8653, 10125.5338, 10240.4931, 10357.4472, 10475.8238, 10595.1655],
      "pay_as_you_go_result_2025_prices": [1843.7563, -1336.5744, -1849.0454, -1525.4508, -2231.6039, -924.6567, -1108.4929, -97.5568, -317.7585, 556.4463, -339.1038, 358.0798, -429.7396, 396.5252, -22.6835, 969.1802, 208.4733, 1179.1216, 651.8688, 1652.0321, 905.9934, 1818.2326, 1172.2481, 2088.4708, 1327.905, 2317.2963, 1392.998, 2369.7391, 1643.3107, 2585.7683, 1629.5476, 2488.049, 1227.5279, 2111.2504, 1215.81, 2261.3334, 1256.4739, 2311.691, 1326.694, 2414.8505, 1509.173, 2657.1384, 1647.0953, 2894.9666, 1979.2299, 3256.0306],
      "mean_pension_2025_prices": [1975.9989, 2126.2445, 2145.4008, 2128.7546, 2147.6821, 2123.9273, 2156.7044, 2134.6783, 2166.7022, 2141.9656, 2179.1276, 2153.7976, 2188.9466, 2163.5919, 2189.9481, 2164.578, 2204.1678, 2178.9252, 2210.3665, 2185.5998, 2223.0891, 2198.6959, 2228.444, 2204.3904, 2239.9136, 2216.15, 2257.0577, 2233.4307, 2266.9029, 2243.5392, 2282.2775, 2259.1403, 2302.9383, 2279.9802, 2316.6315, 2293.9076, 2335.5033, 2313.0739, 2353.7547, 2331.6033, 2371.3573, 2349.453, 2393.7523, 2371.9232, 2415.1292, 2393.4131]
     },
     "landmarks": {
      "fund_below_one_expenditure_first": 2027,
      "fund_used_up_first": null,
      "fund_used_up_last": null,
      "fund_used_up_years": 0,
      "fund_debt_interest_first": null,
      "fund_negative_first": null,
      "fund_negative_last": null,
      "fund_negative_years": 0,
      "pay_as_you_go_negative_first": 2026,
      "solidarity_fund_empty_first": null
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
      "fund_below_one_expenditure_first": 2027,
      "fund_used_up_first": 2049,
      "fund_used_up_last": 2130,
      "fund_used_up_years": 82,
      "fund_debt_interest_first": 2048,
      "fund_negative_first": 2051,
      "fund_negative_last": 2130,
      "fund_negative_years": 80,
      "pay_as_you_go_negative_first": 2026,
      "solidarity_fund_empty_first": null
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
      "fund_below_one_expenditure_first": 2027,
      "fund_used_up_first": null,
      "fund_used_up_last": null,
      "fund_used_up_years": 0,
      "fund_debt_interest_first": null,
      "fund_negative_first": null,
      "fund_negative_last": null,
      "fund_negative_years": 0,
      "pay_as_you_go_negative_first": 2026,
      "solidarity_fund_empty_first": null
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
      "fund_ratio": [113.1706, 103.1559, 98.6117, 96.2191, 90.735, 87.2366, 79.9312, 75.6667, 68.4072, 63.9022, 56.3913, 51.6496, 44.4634, 39.8393, 33.708, 29.7511, 23.8273, 19.8531, 14.5811, 10.8999, 5.7915, 1.9267, -2.9022, -6.7123, -11.3693, -15.1954, -19.7875, -23.845, -28.2748, -32.3974, -36.8285, -41.3185, -46.0586, -51.2124, -56.1275, -61.4276, -66.1708, -71.6788, -76.3573, -82.0095, -86.5252, -92.209, -96.4324, -102.1715, -106.1436, -111.815],
      "fund_2025_prices": [60359.4674, 59956.0287, 58994.1962, 58302.6194, 56813.9177, 55391.8526, 52750.6295, 50401.417, 47073.197, 44224.5629, 40322.8738, 37039.7758, 32831.7823, 29413.46, 25452.3898, 22419.9561, 18465.572, 15366.1935, 11554.9254, 8625.2064, 4711.9712, 1567.8045, -2419.6733, -5591.1181, -9711.4853, -12956.0607, -17332.0196, -20843.1013, -25302.5059, -28954.5345, -33782.484, -37873.4307, -43442.9695, -48218.6211, -54067.917, -58975.0857, -65119.3093, -70329.3109, -76727.8936, -82137.2857, -88674.9931, -94161.3691, -100854.1019, -106415.0328, -113129.2164, -118713.7601],
      "expenditure_2025_prices": [53334.9417, 58121.7752, 59824.7534, 60593.6313, 62615.2374, 63496.1521, 65995.0135, 66609.735, 68813.2087, 69206.6747, 71505.4727, 71713.6114, 73840.0753, 73830.1999, 75508.4723, 75358.4749, 77497.541, 77399.4378, 79245.8177, 79130.8768, 81360.4539, 81374.3538, 83373.1629, 83297.1684, 85418.3483, 85263.0158, 87590.8689, 87410.6899, 89487.9673, 89373.0337, 91729.1338, 91662.2605, 94321.0961, 94154.1249, 96330.4434, 96007.543, 98410.895, 98117.2908, 100485.3053, 100155.8542, 102484.6006, 102117.3474, 104585.3126, 104153.3529, 106581.2992, 106169.7703],
      "revenue_excl_capital_income_2025_prices": [55178.698, 56764.0519, 57925.0775, 58997.4236, 60281.2647, 61274.6641, 62601.3661, 63555.6153, 64841.0428, 65771.852, 67089.1691, 67982.4604, 69261.9012, 70111.4722, 71321.7589, 72163.5709, 73453.9124, 74274.8533, 75480.5405, 76308.0222, 77626.1759, 78477.0994, 79709.3319, 80517.975, 81769.0053, 82559.7924, 83839.1977, 84599.389, 85813.7311, 86584.129, 87855.862, 88612.2728, 89897.1502, 90623.9563, 91838.7113, 92561.2453, 93844.7547, 94594.702, 95896.6822, 96670.0487, 97996.1798, 98795.8277, 100185.9463, 101003.3547, 102407.3587, 103243.5808],
      "contributions_2025_prices": [39313.4179, 39858.1931, 40605.165, 41402.5663, 42166.0415, 42892.761, 43629.4773, 44372.7971, 45130.1932, 45897.1794, 46669.9266, 47439.6768, 48206.7718, 48980.0353, 49771.8366, 50563.2861, 51325.4053, 52071.9913, 52811.4385, 53566.853, 54337.4338, 55090.5536, 55826.2311, 56557.931, 57288.3504, 58018.4256, 58736.97, 59444.3331, 60150.0488, 60854.772, 61561.4366, 62245.1186, 62909.1523, 63584.5006, 64272.8174, 64972.3417, 65680.988, 66399.6002, 67130.9869, 67876.8251, 68636.7014, 69412.658, 70204.3824, 71007.7169, 71818.9497, 72635.3258],
      "federal_contribution_2025_prices": [10773.6582, 11740.5986, 12084.6002, 12239.9135, 12648.2779, 12826.2227, 13330.9927, 13455.1665, 13900.2682, 13979.7483, 14444.1055, 14486.1495, 14915.6952, 14913.7004, 15252.7114, 15222.4119, 15654.5033, 15634.6864, 16007.6552, 15984.4371, 16434.8117, 16437.6195, 16841.3789, 16826.028, 17254.5064, 17223.1292, 17693.3555, 17656.9594, 18076.5694, 18053.3528, 18529.285, 18515.7766, 19052.8614, 19019.1332, 19458.7496, 19393.5237, 19879.0008, 19819.6927, 20298.0317, 20231.4825, 20701.8893, 20627.7042, 21126.2331, 21038.9773, 21529.4224, 21446.2936],
      "vat_revenue_2025_prices": [4735.2397, 4811.0036, 4883.1686, 5005.2478, 5120.3685, 5212.5352, 5301.1483, 5391.2678, 5477.5281, 5565.1685, 5648.646, 5733.3757, 5819.3764, 5900.8476, 5983.4595, 6067.2279, 6158.6767, 6248.2616, 6336.9899, 6427.6342, 6520.0983, 6610.4672, 6698.7432, 6786.5419, 6874.1869, 6961.7906, 7048.0108, 7132.8892, 7217.57, 7302.1317, 7386.9263, 7468.9632, 7548.6424, 7629.6793, 7712.2723, 7796.2102, 7881.2426, 7967.4709, 8055.232, 8144.7272, 8235.9068, 8329.016, 8424.0172, 8520.4115, 8617.7535, 8715.7128],
      "pay_as_you_go_result_2025_prices": [1843.7563, -1357.7233, -1899.6759, -1596.2077, -2333.9726, -2221.488, -3393.6475, -3054.1197, -3972.1659, -3434.8226, -4416.3036, -3731.151, -4578.1741, -3718.7277, -4186.7134, -3194.904, -4043.6285, -3124.5845, -3765.2772, -2822.8546, -3734.278, -2897.2544, -3663.8309, -2779.1933, -3649.343, -2703.2234, -3751.6711, -2811.3009, -3674.2362, -2788.9047, -3873.2718, -3049.9877, -4423.9459, -3530.1686, -4491.7321, -3446.2978, -4566.1403, -3522.5887, -4588.6231, -3485.8055, -4488.4208, -3321.5196, -4399.3663, -3149.9981, -4173.9405, -2926.1895],
      "mean_pension_2025_prices": [1975.9989, 2126.2445, 2145.4008, 2128.7546, 2147.6821, 2123.1259, 2155.1022, 2131.9122, 2162.9428, 2138.5575, 2175.5001, 2150.5677, 2186.0618, 2161.0827, 2187.7867, 2162.7825, 2202.9192, 2178.2872, 2210.2903, 2186.0294, 2224.0415, 2200.0866, 2230.301, 2206.6749, 2242.6643, 2219.2546, 2260.623, 2237.3456, 2271.2475, 2248.1549, 2287.3008, 2264.4006, 2308.5311, 2285.7351, 2322.7143, 2300.1068, 2342.0206, 2319.6572, 2360.5466, 2338.4095, 2378.3894, 2356.4375, 2400.937, 2379.0918, 2422.4968, 2400.7774]
     },
     "landmarks": {
      "fund_below_one_expenditure_first": 2027,
      "fund_used_up_first": 2045,
      "fund_used_up_last": 2130,
      "fund_used_up_years": 86,
      "fund_debt_interest_first": 2043,
      "fund_negative_first": 2047,
      "fund_negative_last": 2130,
      "fund_negative_years": 84,
      "pay_as_you_go_negative_first": 2026,
      "solidarity_fund_empty_first": null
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
      "fund_below_one_expenditure_first": 2027,
      "fund_used_up_first": 2039,
      "fund_used_up_last": 2130,
      "fund_used_up_years": 92,
      "fund_debt_interest_first": 2038,
      "fund_negative_first": 2040,
      "fund_negative_last": 2130,
      "fund_negative_years": 91,
      "pay_as_you_go_negative_first": 2026,
      "solidarity_fund_empty_first": null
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
      "fund_below_one_expenditure_first": 2027,
      "fund_used_up_first": null,
      "fund_used_up_last": null,
      "fund_used_up_years": 0,
      "fund_debt_interest_first": null,
      "fund_negative_first": null,
      "fund_negative_last": null,
      "fund_negative_years": 0,
      "pay_as_you_go_negative_first": 2026,
      "solidarity_fund_empty_first": null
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
     "legal": {
      "path": "law",
      "unclear": false,
      "articles": [
       "Art. 21 Abs. 1 AHVG"
      ]
     },
     "who_pays": {
      "2030_2050": {
       "employees": 0.2168,
       "employers": 0.2168,
       "federal": -0.5931,
       "consumption": 0.0017,
       "pensioners": 2.9361,
       "other": 0.0001
      },
      "2051_2070": {
       "employees": 0.3284,
       "employers": 0.3284,
       "federal": -0.8555,
       "consumption": 0.0097,
       "pensioners": 4.2349,
       "other": 0.0005
      }
     }
    },
    {
     "step": "m2",
     "by_year": {
      "2050": 38.8123,
      "2070": 85.0881
     },
     "legal": {
      "path": "constitution",
      "unclear": false,
      "articles": [
       "Art. 130 Abs. 1, 3 und 3ter BV: Die Höchstsätze sind ausgeschöpft"
      ]
     },
     "who_pays": {
      "2030_2050": {
       "employees": 0.0,
       "employers": 0.0,
       "federal": 0.0,
       "consumption": 1.29,
       "pensioners": 0.0,
       "other": 0.0
      },
      "2051_2070": {
       "employees": 0.0,
       "employers": 0.0,
       "federal": 0.0,
       "consumption": 1.6836,
       "pensioners": 0.0,
       "other": 0.0
      }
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
     "employees": 0.2168,
     "employers": 0.2168,
     "federal": -0.5931,
     "consumption": 1.2921,
     "pensioners": 2.9361,
     "other": 0.0001
    },
    "2051_2070": {
     "employees": 0.3284,
     "employers": 0.3284,
     "federal": -0.8555,
     "consumption": 1.6954,
     "pensioners": 4.2349,
     "other": 0.0005
    }
   },
   "pension": {
    "2030": {
     "with": 2123.9273,
     "without": 2123.1259
    },
    "2040": {
     "with": 2164.578,
     "without": 2162.7825
    },
    "2050": {
     "with": 2216.15,
     "without": 2219.2546
    },
    "2070": {
     "with": 2393.4131,
     "without": 2400.7774
    }
   },
   "placeholders": {
    "m fund_used_up_first ohne": 2045,
    "need vat_points m1 2050": 0.2174
   },
   "alternatives": {
    "a1": {
     "2050": 136.9856,
     "2070": 258.7727
    },
    "a2": {
     "2050": 85.2938,
     "2070": 139.3749
    },
    "a3": {
     "2050": 97.6562,
     "2070": 141.1196
    },
    "a4": {
     "2050": 107.3307,
     "2070": 161.7759
    }
   },
   "turning_points": {
    "szenario:bevoelkerung": {
     "low": {
      "2050": 2.7405,
      "2070": -205.178
     },
     "high": {
      "2050": 202.4487,
      "2070": 451.4566
     }
    },
    "annahme:neue_renten": {
     "lang": {
      "2050": 101.6263,
      "2070": 135.2751
     },
     "kurz": {
      "2050": 130.7485,
      "2070": 243.2286
     }
    },
    "annahme:selbststaendige": {
     "eigener_weg": {
      "2050": 93.2996,
      "2070": 129.1184
     }
    },
    "annahme:strukturfaktor": {
     "tiefer": {
      "2050": 106.3109,
      "2070": 129.5524
     }
    },
    "annahme:bevoelkerung": {
     "eurostat": {
      "2050": 118.7376,
      "2070": 193.7048
     }
    },
    "annahme:mehrwertsteuer": {
     "langsamer": {
      "2050": 106.842,
      "2070": 133.2481
     }
    },
    "annahme:stellen_2026": {
     "bund_dezember": {
      "2050": 128.166,
      "2070": 206.6878
     },
     "bund_dezember_voruebergehend": {
      "2050": 110.8039,
      "2070": 168.6429
     },
     "bsv": {
      "2050": 107.4279,
      "2070": 162.5085
     }
    },
    "annahme:stellen_2025": {
     "betriebe": {
      "2050": 119.5331,
      "2070": 187.0646
     }
    },
    "annahme:pflege": {
     "halb": {
      "2050": 112.9506,
      "2070": 175.8894
     },
     "ganz": {
      "2050": 114.6477,
      "2070": 180.9509
     }
    },
    "annahme:schuldzins": {
     "bund": {
      "2050": 111.1643,
      "2070": 170.3572
     }
    },
    "annahme:zins_der_iv": {
     "ein_prozent": {
      "2050": 107.4302,
      "2070": 164.064
     }
    },
    "annahme:rendite": {
     "tiefer": {
      "2050": 102.1937,
      "2070": 148.5217
     }
    },
    "annahme:spielbanken": {
     "fest": {
      "2050": 110.6107,
      "2070": 166.2311
     }
    },
    "regler:reference_age_pass_through_labour": {
     "0": {
      "2050": 98.3388,
      "2070": 140.074
     },
     "1": {
      "2050": 123.9858,
      "2070": 200.652
     }
    }
   },
   "computed_at": "2027-05-19T09:00:00.000Z"
  }
 }
];
