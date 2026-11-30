// Leaders shown in the band at the top of the home page, in protocol order.
// To change a name, edit it here. To change a photo, replace the file in public/leaders/ (same name; .webp, .jpg,
// .jpeg or .png all work) and rebuild. A leader whose photo file is missing is left out of the band.
export interface Leader {
  photo: string; // file name in public/leaders/, without extension
  nameHi: string;
  nameEn: string;
  postHi: string;
  postEn: string;
}

export const LEADERS: Leader[] = [
  {
    photo: "pm",
    nameHi: "श्री नरेन्द्र मोदी",
    nameEn: "Shri Narendra Modi",
    postHi: "माननीय प्रधानमंत्री, भारत सरकार",
    postEn: "Hon'ble Prime Minister, Government of India",
  },
  {
    photo: "cm",
    nameHi: "श्री सम्राट चौधरी",
    nameEn: "Shri Samrat Choudhary",
    postHi: "माननीय मुख्यमंत्री, बिहार सरकार",
    postEn: "Hon'ble Chief Minister, Government of Bihar",
  },
  {
    photo: "udhd-minister",
    nameHi: "श्री नीतीश मिश्रा",
    nameEn: "Shri Nitish Mishra",
    postHi: "माननीय मंत्री, नगर विकास एवं आवास विभाग, बिहार",
    postEn: "Hon'ble Minister, Urban Development & Housing Department, Bihar",
  },
];
