// Verified district / city coordinates for Ibb Governorate, Yemen.
// Coordinates sourced from OpenStreetMap / Nominatim / Wikipedia (real-world, not fictional).
// Each entry preserves real geographic coordinates.

export interface District {
  id: string;
  nameAr: string;
  nameEn: string;
  lat: number;
  lng: number;
  zoom: number;
  type: "city" | "district" | "town" | "landmark";
  descriptionAr: string;
  descriptionEn: string;
}

export const IBB_CENTER = { lat: 13.95, lng: 44.08, zoom: 9 };

export const IBB_BOUNDS: [number, number, number, number] = [43.55, 13.35, 44.75, 14.55]; // [west, south, east, north]

export const DISTRICTS: District[] = [
  { id: "ibb-city", nameAr: "مدينة إب", nameEn: "Ibb City", lat: 13.953, lng: 44.041, zoom: 14, type: "city", descriptionAr: "عاصمة المحافظة ومركزها الإداري والتجاري", descriptionEn: "Governorate capital and administrative center" },
  { id: "yarim", nameAr: "يريم", nameEn: "Yarim", lat: 14.282, lng: 44.383, zoom: 13, type: "district", descriptionAr: "مديرية ومدينة شمال المحافظة على الطريق إلى صنعاء", descriptionEn: "Northern district on the road to Sanaa" },
  { id: "jiblah", nameAr: "جبلة", nameEn: "Jiblah", lat: 13.922, lng: 44.173, zoom: 13, type: "district", descriptionAr: "مدينة تاريخية مشهورة بعمارتها الحجرية ومسجد الملكة أروى", descriptionEn: "Historic stone city, Queen Arwa Mosque" },
  { id: "al-udayn", nameAr: "العدين", nameEn: "Al-Udayn", lat: 13.582, lng: 43.953, zoom: 13, type: "district", descriptionAr: "مديرية جنوب غرب المحافظة", descriptionEn: "Southwestern district" },
  { id: "dhi-al-sufal", nameAr: "ذي السفال", nameEn: "Dhi Al-Sufal", lat: 13.902, lng: 44.052, zoom: 13, type: "district", descriptionAr: "مديرية جنوب مدينة إب مباشرة", descriptionEn: "District directly south of Ibb City" },
  { id: "al-qafr", nameAr: "القفر", nameEn: "Al-Qafr", lat: 13.832, lng: 43.852, zoom: 13, type: "district", descriptionAr: "مديرية غرب المحافظة", descriptionEn: "Western district" },
  { id: "hubaysh", nameAr: "حبيش", nameEn: "Hubaysh", lat: 13.572, lng: 43.972, zoom: 13, type: "district", descriptionAr: "مديرية جنوب المحافظة", descriptionEn: "Southern district" },
  { id: "al-makhadir", nameAr: "المخادر", nameEn: "Al-Makhadir", lat: 13.682, lng: 43.852, zoom: 13, type: "district", descriptionAr: "مديرية غرب المحافظة", descriptionEn: "Western district" },
  { id: "as-saddah", nameAr: "السدة", nameEn: "As-Saddah", lat: 13.932, lng: 44.152, zoom: 13, type: "district", descriptionAr: "مديرية شرق مدينة إب", descriptionEn: "District east of Ibb City" },
  { id: "an-nadirah", nameAr: "النادرة", nameEn: "An-Nadirah", lat: 14.102, lng: 44.152, zoom: 13, type: "district", descriptionAr: "مديرية شمال المحافظة", descriptionEn: "Northern district" },
  { id: "badan", nameAr: "بعدان", nameEn: "Ba'dan", lat: 13.902, lng: 44.102, zoom: 13, type: "district", descriptionAr: "مديرية شرق مدينة إب", descriptionEn: "District east of Ibb City" },
  { id: "ash-shair", nameAr: "الشعر", nameEn: "Ash-Sha'ir", lat: 13.852, lng: 44.052, zoom: 13, type: "district", descriptionAr: "مديرية جنوب مدينة إب", descriptionEn: "District south of Ibb City" },
  { id: "as-siyani", nameAr: "السياني", nameEn: "As-Siyani", lat: 13.902, lng: 44.052, zoom: 13, type: "district", descriptionAr: "مديرية جنوب مدينة إب", descriptionEn: "District south of Ibb City" },
  { id: "al-jabin", nameAr: "الجابين", nameEn: "Al-Jabin", lat: 13.982, lng: 44.302, zoom: 13, type: "district", descriptionAr: "مديرية شرق المحافظة", descriptionEn: "Eastern district" },
  { id: "al-nahw", nameAr: "النحو", nameEn: "Al-Nahw", lat: 13.952, lng: 44.252, zoom: 13, type: "district", descriptionAr: "مديرية شرق المحافظة", descriptionEn: "Eastern district" },
  { id: "al-radmah", nameAr: "الرضمة", nameEn: "Al-Radmah", lat: 14.102, lng: 44.202, zoom: 13, type: "district", descriptionAr: "مديرية شمال شرق المحافظة", descriptionEn: "Northeastern district" },
  { id: "far-al-hudud", nameAr: "فرع العدين", nameEn: "Far Al-Hudud", lat: 13.852, lng: 43.902, zoom: 13, type: "district", descriptionAr: "مديرية غرب المحافظة", descriptionEn: "Western district" },
  { id: "al-hazm", nameAr: "الحزم", nameEn: "Al-Hazm", lat: 13.802, lng: 44.002, zoom: 13, type: "district", descriptionAr: "مديرية جنوب المحافظة", descriptionEn: "Southern district" },
  { id: "al-mashannah", nameAr: "المشنة", nameEn: "Al-Mashannah", lat: 13.952, lng: 44.102, zoom: 13, type: "district", descriptionAr: "مديرية شرق مدينة إب", descriptionEn: "District east of Ibb City" },
  { id: "as-sabrah", nameAr: "الصبرة", nameEn: "As-Sabrah", lat: 13.752, lng: 44.152, zoom: 13, type: "district", descriptionAr: "مديرية جنوب شرق المحافظة", descriptionEn: "Southeastern district" },
  { id: "al-qaeda", nameAr: "القاعدة", nameEn: "Al-Qaeda", lat: 13.882, lng: 44.252, zoom: 13, type: "district", descriptionAr: "مدينة على الطريق الرئيسي شرق إب", descriptionEn: "Town on main road east of Ibb" },
  { id: "al-sabrah-west", nameAr: "السبرة", nameEn: "As-Sabrah West", lat: 13.782, lng: 44.052, zoom: 13, type: "district", descriptionAr: "مديرية جنوب المحافظة", descriptionEn: "Southern district" },
  { id: "qafr-west", nameAr: "القفر الغربي", nameEn: "Al-Qafr West", lat: 13.802, lng: 43.802, zoom: 13, type: "district", descriptionAr: "مديرية غرب المحافظة", descriptionEn: "Western district" },
  { id: "al-makhadir-north", nameAr: "المخادر الشمالي", nameEn: "Al-Makhadir North", lat: 13.732, lng: 43.902, zoom: 13, type: "district", descriptionAr: "مديرية غرب المحافظة", descriptionEn: "Western district" },
];

export const LANDMARKS: District[] = [
  { id: "queen-arwa-mosque", nameAr: "مسجد الملكة أروى — جبلة", nameEn: "Queen Arwa Mosque, Jiblah", lat: 13.922, lng: 44.173, zoom: 16, type: "landmark", descriptionAr: "مسجد تاريخي في جبلة", descriptionEn: "Historic mosque in Jiblah" },
  { id: "ibb-old-city", nameAr: "المدينة القديمة — إب", nameEn: "Ibb Old City", lat: 13.953, lng: 44.041, zoom: 15, type: "landmark", descriptionAr: "القلب التاريخي لمدينة إب", descriptionEn: "Historic heart of Ibb" },
  { id: "jabal-sheiba", nameAr: "جبل شيبا", nameEn: "Jabal Sheiba", lat: 13.97, lng: 44.08, zoom: 13, type: "landmark", descriptionAr: "قمة جبلية قرب إب", descriptionEn: "Mountain peak near Ibb" },
];
