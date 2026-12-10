/**
 * Photos of the release codename's city, drawn as a tinted dot wash at the
 * top of About. Each one is a freely licensed Wikimedia Commons photo, bundled
 * as a small greyscale WebP (only its brightness is used), and credited in
 * About's open source list. A release whose city has no photo here simply has
 * no wash.
 */
const files = import.meta.glob('$lib/assets/cities/*.webp', { eager: true, query: '?url', import: 'default' }) as Record<string, string>;

export type CityPhoto = {
  city: string;
  url: string;
  /** Where in the photo the wash is centred vertically (0 top … 1 bottom):
   *  the skyline, rather than an empty sky. */
  focusY: number;
  title: string;
  author: string;
  license: string;
  source: string;
};

// One per codename from 2.4 (Wakkanai) on, in release order; earlier
// codenames are never shown again. Picked from Wikimedia Commons for a view of
// the city (or its best-known sight where no skyline was available).
const CREDITS: Record<string, Omit<CityPhoto, 'city' | 'url'>> = {
  wakkanai: {
    focusY: 0.6,
    title: 'View over Wakkanai City from Wakkanai Park',
    author: 'Kitayama',
    license: 'CC BY-SA 4.0',
    source: 'https://commons.wikimedia.org/wiki/File:Wakkanai_city_view.jpg',
  },
  abashiri: {
    focusY: 0.55,
    title: "Abashiri01",
    author: "221.20",
    license: "Public domain",
    source: "https://commons.wikimedia.org/wiki/File:Abashiri01.JPG",
  },
  takikawa: {
    focusY: 0.55,
    title: "Takikawa view from glider",
    author: "Soica2001",
    license: "Public domain",
    source: "https://commons.wikimedia.org/wiki/File:Takikawa_view_from_glider.jpg",
  },
  hokuto: {
    focusY: 0.72,
    title: "Yokotsudake from Hokuto-Chuo IC",
    author: "Soica2001",
    license: "Public domain",
    source: "https://commons.wikimedia.org/wiki/File:Yokotsudake_from_Hokuto-Chuo_IC.JPG",
  },
  noboribetsu: {
    focusY: 0.55,
    title: "Oyunuma Pond, Noboribetsu Onsen, Hokkaido, April 2023 01",
    author: "Calistemon",
    license: "CC BY-SA 4.0",
    source: "https://commons.wikimedia.org/wiki/File:Oyunuma_Pond,_Noboribetsu_Onsen,_Hokkaido,_April_2023_01.jpg",
  },
  muroran: {
    focusY: 0.55,
    title: "Mt Yotei from Muroran Port",
    author: "Highten31",
    license: "CC BY-SA 3.0",
    source: "https://commons.wikimedia.org/wiki/File:Mt_Yotei_from_Muroran_Port.JPG",
  },
  chitose: {
    focusY: 0.55,
    title: "New Chitose Airport Terminal from the airplane; July 2018",
    author: "MIKI Yoshihito from Sapporo City,Hokkaido., JAPAN",
    license: "CC BY 2.0",
    source: "https://commons.wikimedia.org/wiki/File:New_Chitose_Airport_Terminal_from_the_airplane%3B_July_2018.jpg",
  },
  otaru: {
    focusY: 0.55,
    title: "Sakura town around rotary intersection, Otaru city, Hokkaido(7982383476)",
    author: "othree",
    license: "CC BY 2.0",
    source: "https://commons.wikimedia.org/wiki/File:Sakura_town_around_rotary_intersection,_Otaru_city,_Hokkaido(7982383476).jpg",
  },
  kitami: {
    focusY: 0.55,
    title: "Tokachi-Okhotsk Expressway Kitami-chuo Interchange",
    author: "Yasu",
    license: "CC BY-SA 3.0",
    source: "https://commons.wikimedia.org/wiki/File:Tokachi-Okhotsk_Expressway_Kitami-chuo_Interchange.jpg",
  },
  ebetsu: {
    focusY: 0.62,
    title: "豊幌",
    author: "Yobito KAYANUMA",
    license: "CC BY-SA 3.0",
    source: "https://commons.wikimedia.org/wiki/File:%E8%B1%8A%E5%B9%8C_-_panoramio.jpg",
  },
  kushiro: {
    focusY: 0.55,
    title: "ぬさまい公園からの遠景 2014-06-02 22-26",
    author: "らんぼんたいち",
    license: "CC BY-SA 3.0",
    source: "https://commons.wikimedia.org/wiki/File:%E3%81%AC%E3%81%95%E3%81%BE%E3%81%84%E5%85%AC%E5%9C%92%E3%81%8B%E3%82%89%E3%81%AE%E9%81%A0%E6%99%AF_2014-06-02_22-26.jpg",
  },
  obihiro: {
    focusY: 0.55,
    title: "Manabe-nouen201605-01",
    author: "melvil",
    license: "CC BY-SA 4.0",
    source: "https://commons.wikimedia.org/wiki/File:Manabe-nouen201605-01.jpg",
  },
  hirosaki: {
    focusY: 0.55,
    title: "Hirosaki Castle Keep Tower 20220508",
    author: "掬茶",
    license: "CC BY-SA 4.0",
    source: "https://commons.wikimedia.org/wiki/File:Hirosaki_Castle_Keep_Tower_20220508.jpg",
  },
  tomakomai: {
    focusY: 0.55,
    title: "Skyline of Tomakomai City",
    author: "Nryate",
    license: "CC BY-SA 4.0",
    source: "https://commons.wikimedia.org/wiki/File:Skyline_of_Tomakomai_City.jpg",
  },
  hachinohe: {
    focusY: 0.62,
    title: "八戸市水産科学館付近の風景",
    author: "くろふね",
    license: "CC BY 3.0",
    source: "https://commons.wikimedia.org/wiki/File:%E5%85%AB%E6%88%B8%E5%B8%82%E6%B0%B4%E7%94%A3%E7%A7%91%E5%AD%A6%E9%A4%A8%E4%BB%98%E8%BF%91%E3%81%AE%E9%A2%A8%E6%99%AF_-_panoramio.jpg",
  },
  hakodate: {
    focusY: 0.6,
    title: "Direction of Hakodate city from Mt.Hakodate／ 函館山より市街",
    author: "T DMY",
    license: "CC BY 3.0",
    source: "https://commons.wikimedia.org/wiki/File:Direction_of_Hakodate_city_from_Mt.Hakodate%EF%BC%8F_%E5%87%BD%E9%A4%A8%E5%B1%B1%E3%82%88%E3%82%8A%E5%B8%82%E8%A1%97_-_panoramio.jpg",
  },
  aomori: {
    focusY: 0.55,
    title: "Aomori city from Hakkoda",
    author: "Angaurits",
    license: "Public domain",
    source: "https://commons.wikimedia.org/wiki/File:Aomori_city_from_Hakkoda.jpg",
  },
  morioka: {
    focusY: 0.6,
    title: "Landscape of Morioka City seen from Malios 20220402b",
    author: "掬茶",
    license: "CC BY-SA 4.0",
    source: "https://commons.wikimedia.org/wiki/File:Landscape_of_Morioka_City_seen_from_Malios_20220402b.jpg",
  },
  akita: {
    focusY: 0.55,
    title: "View of Akita city from Kubota Castle 05",
    author: "掬茶",
    license: "CC BY-SA 3.0",
    source: "https://commons.wikimedia.org/wiki/File:View_of_Akita_city_from_Kubota_Castle_05.jpg",
  },
  naha: {
    focusY: 0.55,
    title: "Panorama view of Naha from Shuri Castle 202011",
    author: "Kugel~commonswiki",
    license: "CC BY-SA 4.0",
    source: "https://commons.wikimedia.org/wiki/File:Panorama_view_of_Naha_from_Shuri_Castle_202011.jpg",
  },
  asahikawa: {
    focusY: 0.66,
    title: "Cityscape of Asahikawa from Mt. Arashiyama",
    author: "Masal64",
    license: "CC0",
    source: "https://commons.wikimedia.org/wiki/File:Cityscape_of_Asahikawa_from_Mt._Arashiyama.jpg",
  },
  miyazaki: {
    focusY: 0.6,
    title: "NW View from Amu Plaza Miyazaki 20231223",
    author: "Sanjo",
    license: "CC BY-SA 4.0",
    source: "https://commons.wikimedia.org/wiki/File:NW_View_from_Amu_Plaza_Miyazaki_20231223.jpg",
  },
  nagasaki: {
    focusY: 0.55,
    title: "Nagasaki City view from Mt Inasa02s5",
    author: "663highland",
    license: "CC BY 2.5",
    source: "https://commons.wikimedia.org/wiki/File:Nagasaki_City_view_from_Mt_Inasa02s5.jpg",
  },
  oita: {
    focusY: 0.64,
    title: "Oita city seen from Ryozen",
    author: "Tabitan",
    license: "CC BY-SA 4.0",
    source: "https://commons.wikimedia.org/wiki/File:Oita_city_seen_from_Ryozen.jpg",
  },
};

/** `Yūbari` → `yubari`: the asset name for a codename. */
export function citySlug(codename: string): string {
  return codename.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, '-');
}

export function cityPhotoFor(codename: string): CityPhoto | null {
  const slug = citySlug(codename);
  const credit = CREDITS[slug];
  const url = Object.entries(files).find(([path]) => path.endsWith(`/${slug}.webp`))?.[1];
  return credit && url ? { city: codename, url, ...credit } : null;
}
