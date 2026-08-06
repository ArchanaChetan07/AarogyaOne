/** Karnataka geography: city/district → taluk → villages / localities */

export const SERVICE_STATE = {
  code: 'KA',
  name: 'Karnataka',
  country: 'IN',
} as const;

export type KarnatakaRegion =
  | 'Bengaluru'
  | 'South'
  | 'Coastal'
  | 'North'
  | 'Central'
  | 'Hyderabad-Karnataka';

export type TalukaDef = {
  name: string;
  /** Villages, hoblis, or urban localities under the taluk */
  villages: string[];
};

export type KarnatakaCityDef = {
  city: string;
  district: string;
  region: KarnatakaRegion;
  /** City-level care-routing clusters */
  clusters: string[];
  talukas: TalukaDef[];
};

function T(name: string, villages: string[]): TalukaDef {
  return { name, villages };
}

/** Statewide hubs with taluk + village subdivision for partner density. */
export const KARNATAKA_CITIES: KarnatakaCityDef[] = [
  {
    city: 'Bengaluru',
    district: 'Bengaluru Urban',
    region: 'Bengaluru',
    clusters: [
      'East Cluster',
      'South Cluster',
      'North Cluster',
      'West Cluster',
      'Central Cluster',
    ],
    talukas: [
      T('Bengaluru East', [
        'Whitefield',
        'KR Puram',
        'Mahadevapura',
        'Hoodi',
        'Varthur',
        'Marathahalli',
      ]),
      T('Bengaluru South', [
        'Jayanagar',
        'JP Nagar',
        'Banashankari',
        'BTM Layout',
        'Electronic City',
        'Bommanahalli',
      ]),
      T('Bengaluru North', [
        'Yelahanka',
        'Hebbal',
        'Jakkur',
        'Devanahalli Road',
        'Thanisandra',
        'Sahakarnagar',
      ]),
      T('Bengaluru West', [
        'Rajajinagar',
        'Vijayanagar',
        'Basaveshwaranagar',
        'Malleshwaram',
        'Peenya',
        'Nagarabhavi',
      ]),
      T('Bengaluru Central', [
        'Shivajinagar',
        'MG Road',
        'Indiranagar',
        'Ulsoor',
        'Frazer Town',
        'Richmond Town',
      ]),
    ],
  },
  {
    city: 'Mysuru',
    district: 'Mysuru',
    region: 'South',
    clusters: ['Mysuru City Cluster'],
    talukas: [
      T('Mysuru', ['Vijayanagar', 'Gokulam', 'Kuvempunagar', 'Jayalakshmipuram', 'Bogadi']),
      T('Nanjangud', ['Nanjangud Town', 'Chikkayyana Chatra', 'Hullahalli', 'Thandya']),
      T('T Narasipur', ['T Narasipur', 'Bannur', 'Sosale', 'Muguru']),
      T('Hunsur', ['Hunsur Town', 'Bilikere', 'Periyapatna Road', 'Saligrama']),
    ],
  },
  {
    city: 'Mangaluru',
    district: 'Dakshina Kannada',
    region: 'Coastal',
    clusters: ['Mangaluru Coastal Cluster'],
    talukas: [
      T('Mangaluru', ['Kadri', 'Bejai', 'Surathkal', 'Pumpwell', 'Kankanady', 'Ullal']),
      T('Bantwal', ['Bantwal Town', 'Vittal', 'Pane Mangalore', 'Sajipa']),
      T('Puttur', ['Puttur Town', 'Uppinangady', 'Kabaka', 'Bellare']),
      T('Sullia', ['Sullia Town', 'Guthigaru', 'Panja', 'Subrahmanya']),
    ],
  },
  {
    city: 'Udupi',
    district: 'Udupi',
    region: 'Coastal',
    clusters: ['Udupi Cluster'],
    talukas: [
      T('Udupi', ['Malpe', 'Manipal', 'Ambalpady', 'Parkala', 'Kunjibettu']),
      T('Kundapura', ['Kundapura Town', 'Gangolli', 'Byndoor', 'Shankaranarayana']),
      T('Karkala', ['Karkala Town', 'Ajekar', 'Nitte', 'Belman']),
    ],
  },
  {
    city: 'Hubballi',
    district: 'Dharwad',
    region: 'North',
    clusters: ['Hubballi Cluster'],
    talukas: [
      T('Hubballi', ['Vidyanagar', 'Gokul Road', 'Unkal', 'Deshpande Nagar', 'Old Hubli']),
      T('Kalghatgi', ['Kalghatgi Town', 'Alnavar', 'Devikoppa', 'Sangameshwar']),
    ],
  },
  {
    city: 'Dharwad',
    district: 'Dharwad',
    region: 'North',
    clusters: ['Dharwad Cluster'],
    talukas: [
      T('Dharwad', ['Saptapur', 'Malmaddi', 'Kalaghatagi Road', 'Narendra', 'Kelgeri']),
      T('Navalgund', ['Navalgund Town', 'Annigeri', 'Morab', 'Shirahatti Road']),
    ],
  },
  {
    city: 'Belagavi',
    district: 'Belagavi',
    region: 'North',
    clusters: ['Belagavi Cluster'],
    talukas: [
      T('Belagavi', ['Vadgaon', 'Angol', 'Tilakwadi', 'Shahapur', 'Kanbargi']),
      T('Khanapur', ['Khanapur Town', 'Londa', 'Halasi', 'Jamboti']),
      T('Bailhongal', ['Bailhongal Town', 'Kittur', 'M K Hubli', 'Nesargi']),
      T('Gokak', ['Gokak Town', 'Gokak Falls', 'Konnur', 'Ankalgi']),
    ],
  },
  {
    city: 'Kalaburagi',
    district: 'Kalaburagi',
    region: 'Hyderabad-Karnataka',
    clusters: ['Kalaburagi Cluster'],
    talukas: [
      T('Kalaburagi', ['Brahmpur', 'Sedam Road', 'Jagat', 'Aiwan-E-Shahi', 'Kotnoor']),
      T('Aland', ['Aland Town', 'Madan Hipparga', 'Nimbal', 'Kadaganchi']),
      T('Sedam', ['Sedam Town', 'Malkhed', 'Kodla', 'Mudhol']),
      T('Chittapur', ['Chittapur Town', 'Shahabad', 'Wadi', 'Kollur']),
    ],
  },
  {
    city: 'Ballari',
    district: 'Ballari',
    region: 'Hyderabad-Karnataka',
    clusters: ['Ballari Cluster'],
    talukas: [
      T('Ballari', ['Cowl Bazaar', 'Gandhinagar', 'Infantry Road', 'Toranagallu Road', 'Moka']),
      T('Siruguppa', ['Siruguppa Town', 'Tekkalakote', 'Karur', 'Hatcholli']),
      T('Sandur', ['Sandur Town', 'Toranagallu', 'Kudligi Road', 'Bhujanganagar']),
      T('Hosapete', ['Hosapete Town', 'Kamalapura', 'Mariyammanahalli', 'Hampi']),
    ],
  },
  {
    city: 'Vijayapura',
    district: 'Vijayapura',
    region: 'North',
    clusters: ['Vijayapura Cluster'],
    talukas: [
      T('Vijayapura', ['Jalanagar', 'Solapur Road', 'Torvi', 'Babanagar', 'Ainapur']),
      T('Indi', ['Indi Town', 'Chadchan', 'Salotgi', 'Tadavalga']),
      T('Sindagi', ['Sindagi Town', 'Devar Hippargi', 'Almel', 'Yelwar']),
      T('Basavana Bagewadi', ['Bagewadi Town', 'Nidagundi', 'Kolhar', 'Mangoli']),
    ],
  },
  {
    city: 'Raichur',
    district: 'Raichur',
    region: 'Hyderabad-Karnataka',
    clusters: ['Raichur Cluster'],
    talukas: [
      T('Raichur', ['Ashapur Road', 'Yeramarus', 'Mantralayam Road', 'Idapanur', 'Gabbur']),
      T('Manvi', ['Manvi Town', 'Kawtal', 'Hirekotnakal', 'Ballatagi']),
      T('Sindhanur', ['Sindhanur Town', 'Jawalgera', 'Gorebal', 'Balaganur']),
      T('Devadurga', ['Devadurga Town', 'Jalhalli', 'Arkera', 'Gabbur Hobli']),
    ],
  },
  {
    city: 'Bidar',
    district: 'Bidar',
    region: 'Hyderabad-Karnataka',
    clusters: ['Bidar Cluster'],
    talukas: [
      T('Bidar', ['Gumpa', 'Naubad', 'Chidri', 'Manhalli', 'Aliabad']),
      T('Basavakalyan', ['Basavakalyan Town', 'Humnabad Road', 'Partapur', 'Rajeshwar']),
      T('Bhalki', ['Bhalki Town', 'Halabarga', 'Khattak Chincholi', 'Saigaon']),
      T('Aurad', ['Aurad Town', 'Chintaki', 'Kamalnagar', 'Santhpur']),
    ],
  },
  {
    city: 'Shivamogga',
    district: 'Shivamogga',
    region: 'Central',
    clusters: ['Shivamogga Cluster'],
    talukas: [
      T('Shivamogga', ['Gandhinagar', 'Ravindra Nagar', 'Gopala', 'Sagar Road', 'Holebenavalli']),
      T('Bhadravati', ['Bhadravati Town', 'Paper Town', 'Old Town', 'Anaveri']),
      T('Sagar', ['Sagar Town', 'Jog Falls Road', 'Avinahalli', 'Tavarekere']),
      T('Thirthahalli', ['Thirthahalli Town', 'Agumbe', 'Mandagadde', 'Kundadri']),
    ],
  },
  {
    city: 'Davangere',
    district: 'Davangere',
    region: 'Central',
    clusters: ['Davangere Cluster'],
    talukas: [
      T('Davangere', ['PJ Extension', 'Vidyanagar', 'Nittuvalli', 'Avaragere', 'Lokikere']),
      T('Harihara', ['Harihara Town', 'Malebennur', 'Kondajji', 'Guttur']),
      T('Jagalur', ['Jagalur Town', 'Bilichodu', 'Mustur', 'Asagodu']),
      T('Honnali', ['Honnali Town', 'Nyamati', 'Sasvehalli', 'Belagutti']),
    ],
  },
  {
    city: 'Tumakuru',
    district: 'Tumakuru',
    region: 'Central',
    clusters: ['Tumakuru Cluster'],
    talukas: [
      T('Tumakuru', ['Siddaganga', 'Kyathasandra', 'Maralur', 'Hebbur', 'Urdigere']),
      T('Tiptur', ['Tiptur Town', 'Nonavinakere', 'Kibbanahalli', 'Honnavalli']),
      T('Gubbi', ['Gubbi Town', 'Chelur', 'Nittur', 'Hagalavadi']),
      T('Kunigal', ['Kunigal Town', 'Yediyur', 'Huthridurga', 'Amruthur']),
    ],
  },
  {
    city: 'Hassan',
    district: 'Hassan',
    region: 'South',
    clusters: ['Hassan Cluster'],
    talukas: [
      T('Hassan', ['Ravindra Nagar', 'Vidyanagar', 'Salagame', 'Dudda', 'Kattaya']),
      T('Sakleshpur', ['Sakleshpur Town', 'Yeslur', 'Hanbal', 'Bisle']),
      T('Arsikere', ['Arsikere Town', 'Javagal', 'Gandasi', 'Banavara']),
      T('Channarayapatna', ['CR Patna Town', 'Shravanabelagola', 'Nuggehalli', 'Didaga']),
    ],
  },
  {
    city: 'Mandya',
    district: 'Mandya',
    region: 'South',
    clusters: ['Mandya Cluster'],
    talukas: [
      T('Mandya', ['Gandhinagar', 'Hollowange', 'Kyathanahalli', 'Keragodu', 'Dudda']),
      T('Maddur', ['Maddur Town', 'Besagarahalli', 'Koppa', 'Channapura']),
      T('Malavalli', ['Malavalli Town', 'Halagur', 'Kirugavalu', 'Boppagowdanapura']),
      T('Srirangapatna', ['Srirangapatna Town', 'Paschimavahini', 'Nimishamba', 'Ganjam']),
    ],
  },
  {
    city: 'Chikkamagaluru',
    district: 'Chikkamagaluru',
    region: 'South',
    clusters: ['Chikkamagaluru Cluster'],
    talukas: [
      T('Chikkamagaluru', ['Jyothinagar', 'Iyanahalli', 'Aldur', 'Vasthare', 'Mugulavalli']),
      T('Mudigere', ['Mudigere Town', 'Balur', 'Banakal', 'Hornadu Road']),
      T('Koppa', ['Koppa Town', 'Narve', 'Hariharapura', 'Balehonnur']),
      T('Sringeri', ['Sringeri Town', 'Kigga', 'Menase', 'Nemmar']),
    ],
  },
  {
    city: 'Kodagu',
    district: 'Kodagu',
    region: 'South',
    clusters: ['Madikeri Cluster'],
    talukas: [
      T('Madikeri', ['Madikeri Town', 'Makutta', 'Bhagamandala', 'Napoklu', 'Galibeedu']),
      T('Virajpet', ['Virajpet Town', 'Gonikoppal', 'Siddapura', 'Ponnampet']),
      T('Somwarpet', ['Somwarpet Town', 'Kushalnagar', 'Shanivarsanthe', 'Suntikoppa']),
    ],
  },
  {
    city: 'Kolar',
    district: 'Kolar',
    region: 'Bengaluru',
    clusters: ['Kolar Cluster'],
    talukas: [
      T('Kolar', ['Ambedkar Nagar', 'Gokunte', 'Vemgal', 'Holali', 'Narasapura']),
      T('Bangarapet', ['Bangarapet Town', 'KGF', 'Bethamangala', 'Kyasamballi']),
      T('Malur', ['Malur Town', 'Tekal', 'Masthi', 'Lakkur']),
      T('Mulbagal', ['Mulbagal Town', 'Tayalur', 'Devarayasamudra', 'Dugganahalli']),
    ],
  },
  {
    city: 'Chitradurga',
    district: 'Chitradurga',
    region: 'Central',
    clusters: ['Chitradurga Cluster'],
    talukas: [
      T('Chitradurga', ['Medehalli', 'Turuvanur', 'Hiriyur Road', 'Jajur', 'Bharamasagar']),
      T('Hiriyur', ['Hiriyur Town', 'Dharmapura', 'Aimangala', 'Javanagondanahalli']),
      T('Hosadurga', ['Hosadurga Town', 'Madadakere', 'Srirampura', 'Mathodu']),
      T('Holalkere', ['Holalkere Town', 'Ramagiri', 'Talya', 'Chikkajajur']),
    ],
  },
  {
    city: 'Bagalkot',
    district: 'Bagalkot',
    region: 'North',
    clusters: ['Bagalkot Cluster'],
    talukas: [
      T('Bagalkot', ['Vidyagiri', 'Navanagar', 'Bevoor', 'Simikeri', 'Muchakhandi']),
      T('Badami', ['Badami Town', 'Pattadakal', 'Guledgudda', 'Kerur']),
      T('Hungund', ['Hungund Town', 'Ilkal', 'Amingad', 'Kamatgi']),
      T('Jamkhandi', ['Jamkhandi Town', 'Terdal', 'Savalagi', 'Banahatti']),
    ],
  },
  {
    city: 'Gadag',
    district: 'Gadag',
    region: 'North',
    clusters: ['Gadag Cluster'],
    talukas: [
      T('Gadag', ['Betageri', 'Hulkoti', 'Mulagund Road', 'Asundi', 'Kurtakoti']),
      T('Ron', ['Ron Town', 'Naregal', 'Gajendragad', 'Sudi']),
      T('Mundargi', ['Mundargi Town', 'Dambal', 'Hammigi', 'Mevundi']),
      T('Shirahatti', ['Shirahatti Town', 'Laxmeshwar', 'Bellatti', 'Magadi']),
    ],
  },
  {
    city: 'Haveri',
    district: 'Haveri',
    region: 'North',
    clusters: ['Haveri Cluster'],
    talukas: [
      T('Haveri', ['Vidyanagar', 'Devagiri', 'Guttal', 'Negalur', 'Kaginelli']),
      T('Ranebennur', ['Ranebennur Town', 'Kuppelur', 'Halageri', 'Chalageri']),
      T('Byadgi', ['Byadgi Town', 'Motebennur', 'Kadaramandalagi', 'Shidenur']),
      T('Hangal', ['Hangal Town', 'Akki Alur', 'Tilavalli', 'Adur']),
    ],
  },
  {
    city: 'Yadgir',
    district: 'Yadgir',
    region: 'Hyderabad-Karnataka',
    clusters: ['Yadgir Cluster'],
    talukas: [
      T('Yadgir', ['Yadgir Town', 'Balichakra', 'Konkal', 'Gummagol', 'Saidapur']),
      T('Shahapur', ['Shahapur Town', 'Gogi', 'Doranahalli', 'Shorapur Road']),
      T('Shorapur', ['Shorapur Town', 'Kembhavi', 'Hunasagi', 'Devapur']),
    ],
  },
  {
    city: 'Koppal',
    district: 'Koppal',
    region: 'Hyderabad-Karnataka',
    clusters: ['Koppal Cluster'],
    talukas: [
      T('Koppal', ['Koppal Town', 'Munirabad', 'Hitnal', 'Kinnal', 'Irkalgada']),
      T('Gangavathi', ['Gangavathi Town', 'Karatagi', 'Kanakagiri', 'Marali']),
      T('Yelburga', ['Yelburga Town', 'Kuknoor', 'Bandi', 'Mangalore']),
      T('Kushtagi', ['Kushtagi Town', 'Hanamasagar', 'Tawargera', 'Nagarhalli']),
    ],
  },
  {
    city: 'Chamarajanagar',
    district: 'Chamarajanagar',
    region: 'South',
    clusters: ['Chamarajanagar Cluster'],
    talukas: [
      T('Chamarajanagar', ['Santhemarahalli', 'Haradanahalli', 'Ummathur', 'Mangala', 'Yelandur Road']),
      T('Kollegal', ['Kollegal Town', 'Hanur', 'Cowdalli', 'Lokkanahalli']),
      T('Gundlupet', ['Gundlupet Town', 'Terakanambi', 'Hangala', 'Begur']),
      T('Yelandur', ['Yelandur Town', 'Agara', 'Gumballi', 'Shambhuganahalli']),
    ],
  },
  {
    city: 'Ramanagara',
    district: 'Ramanagara',
    region: 'Bengaluru',
    clusters: ['Ramanagara Cluster'],
    talukas: [
      T('Ramanagara', ['Ramanagara Town', 'Bidadi', 'Kailancha', 'Mayaganahalli', 'Hejjala']),
      T('Channapatna', ['Channapatna Town', 'Malur', 'Virupakshapura', 'Mangalavarpete']),
      T('Kanakapura', ['Kanakapura Town', 'Harohalli', 'Sathanur', 'Uyyamballi']),
      T('Magadi', ['Magadi Town', 'Thippasandra', 'Solur', 'Madabal']),
    ],
  },
  {
    city: 'Chikkaballapur',
    district: 'Chikkaballapur',
    region: 'Bengaluru',
    clusters: ['Chikkaballapur Cluster'],
    talukas: [
      T('Chikkaballapur', ['Chikkaballapur Town', 'Peresandra', 'Nandi', 'Manchenahalli', 'Mandikal']),
      T('Chintamani', ['Chintamani Town', 'Murugamalla', 'Kencharlahalli', 'Ambajidurga']),
      T('Gauribidanur', ['Gauribidanur Town', 'Manchenahalli Hobli', 'Hossur', 'Idagur']),
      T('Sidlaghatta', ['Sidlaghatta Town', 'Melur', 'Basettihalli', 'Jangamakote']),
    ],
  },
  {
    city: 'Bengaluru Rural',
    district: 'Bengaluru Rural',
    region: 'Bengaluru',
    clusters: ['Bengaluru Rural Cluster'],
    talukas: [
      T('Devanahalli', ['Devanahalli Town', 'Vijayapura', 'Avathi', 'Bijjawara', 'Kundana']),
      T('Doddaballapur', ['Doddaballapur Town', 'Tubagere', 'Sasalu', 'Melekote', 'Rajaghatta']),
      T('Hosakote', ['Hosakote Town', 'Nandagudi', 'Jadigenahalli', 'Sulibele', 'Anugondanahalli']),
      T('Nelamangala', ['Nelamangala Town', 'Somapura', 'Thyamagondlu', 'Madure', 'Tavarekere']),
    ],
  },
];

export const KARNATAKA_CITY_NAMES = KARNATAKA_CITIES.map((c) => c.city);

export function karnatakaClustersFlat(): { city: string; name: string }[] {
  const cityLevel = KARNATAKA_CITIES.flatMap((c) =>
    c.clusters.map((name) => ({ city: c.city, name })),
  );
  const talukLevel = KARNATAKA_CITIES.flatMap((c) =>
    c.talukas.map((t) => ({
      city: c.city,
      name: `${t.name} Taluk`,
    })),
  );
  return [...cityLevel, ...talukLevel];
}

export function karnatakaLocalitiesFlat(): {
  city: string;
  district: string;
  region: KarnatakaRegion;
  taluka: string;
  village: string;
}[] {
  return KARNATAKA_CITIES.flatMap((c) =>
    c.talukas.flatMap((t) =>
      t.villages.map((village) => ({
        city: c.city,
        district: c.district,
        region: c.region,
        taluka: t.name,
        village,
      })),
    ),
  );
}

export function geographyStats() {
  const localities = karnatakaLocalitiesFlat();
  return {
    cities: KARNATAKA_CITIES.length,
    talukas: KARNATAKA_CITIES.reduce((n, c) => n + c.talukas.length, 0),
    villages: localities.length,
    clusters: karnatakaClustersFlat().length,
  };
}
