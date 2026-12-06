// Where the BUSY Bar probably is when its owner left the location on "Auto": the city its time zone is named after.
// The BUSY Bar's zones carry a city's name ("New York", "Berlin"); a few more cities are here for zone names in the
// "Region/City" form. Coordinates are rounded to 0.1 degree: a few minutes of sunrise at most, against an hour or more
// for a guess from the UTC offset alone.

const CITIES =
  ";adak:51.9:-176.7;adelaide:-34.9:138.6;almaty:43.2:76.9;amman:32:35.9;amsterdam:52.4:4.9;anchorage:61.2:-149.9" +
  ";ankara:39.9:32.9;ashgabat:38:58.4;athens:38:23.7;atlanta:33.7:-84.4;auckland:-36.8:174.8;azores:37.7:-25.7" +
  ";baghdad:33.3:44.4;baku:40.4:49.9;bangkok:13.8:100.5;barbados:13.1:-59.6;beijing:39.9:116.4;beirut:33.9:35.5" +
  ";belgrade:44.8:20.5;belohorizonte:-19.9:-43.9;berlin:52.5:13.4;bishkek:42.9:74.6;bogota:4.7:-74.1;boston:42.4:-71.1" +
  ";brazzaville:-4.3:15.2;brisbane:-27.5:153;brussels:50.8:4.4;buenosaires:-34.6:-58.4;cairo:30:31.2" +
  ";capeverde:14.9:-23.5;caracas:10.5:-66.9;casablanca:33.6:-7.6;chicago:41.9:-87.6;chihuahua:28.6:-106.1" +
  ";colombo:6.9:79.9;costarica:9.9:-84.1;darwin:-12.5:130.8;delhi:28.6:77.2;denver:39.7:-105;dubai:25.2:55.3" +
  ";dushanbe:38.6:68.8;fiji:-18.1:178.4;gambier:-23.1:-135;godthab:64.2:-51.7;nuuk:64.2:-51.7;guadalajara:20.7:-103.3" +
  ";guam:13.4:144.8;halifax:44.6:-63.6;harare:-17.8:31;helsinki:60.2:24.9;hobart:-42.9:147.3;hongkong:22.3:114.2" +
  ";honolulu:21.3:-157.9;houston:29.8:-95.4;inlandempire:34.1:-117.2;irkutsk:52.3:104.3;istanbul:41:29" +
  ";jakarta:-6.2:106.8;jerusalem:31.8:35.2;kabul:34.6:69.2;kaliningrad:54.7:20.5;karachi:24.9:67;katmandu:27.7:85.3" +
  ";kathmandu:27.7:85.3;krasnoyarsk:56:92.9;kualalumpur:3.1:101.7;kuwait:29.4:48;kyiv:50.5:30.5;kiev:50.5:30.5" +
  ";lahore:31.5:74.3;london:51.5:-0.1;losangeles:34.1:-118.2;madrid:40.4:-3.7;magadan:59.6:150.8;majuro:7.1:171.4" +
  ";manaus:-3.1:-60;mexicocity:19.4:-99.1;miami:25.8:-80.2;midway:28.2:-177.4;milan:45.5:9.2;minsk:53.9:27.6" +
  ";montevideo:-34.9:-56.2;moscow:55.8:37.6;nairobi:-1.3:36.8;newyork:40.7:-74;novosibirsk:55:82.9;omsk:55:73.4" +
  ";perth:-32:115.9;philadelphia:40:-75.2;phoenix:33.4:-112.1;rangoon:16.9:96.2;yangon:16.9:96.2;regina:50.4:-104.6" +
  ";riodejaneiro:-22.9:-43.2;rome:41.9:12.5;samara:53.2:50.1;sanfrancisco:37.8:-122.4;santiago:-33.4:-70.7" +
  ";saopaulo:-23.5:-46.6;sarajevo:43.9:18.4;seoul:37.6:127;southgeorgia:-54.3:-36.5;stjohns:47.6:-52.7" +
  ";sydney:-33.9:151.2;taipei:25:121.6;tbilisi:41.7:44.8;tehran:35.7:51.4;tijuana:32.5:-117;tokyo:35.7:139.7" +
  ";tongatapu:-21.1:-175.2;ulaanbaatar:47.9:106.9;vladivostok:43.1:131.9;washingtondc:38.9:-77;windhoek:-22.6:17.1" +
  ";yakutsk:62:129.7;yekaterinburg:56.8:60.6;yerevan:40.2:44.5;zhengzhou:34.8:113.6;toronto:43.7:-79.4" +
  ";montreal:45.5:-73.6;quebec:46.8:-71.2;ottawa:45.4:-75.7;vancouver:49.3:-123.1;edmonton:53.5:-113.5" +
  ";calgary:51:-114.1;winnipeg:49.9:-97.1;paris:48.9:2.4;lisbon:38.7:-9.1;dublin:53.3:-6.3;stockholm:59.3:18.1" +
  ";oslo:59.9:10.8;copenhagen:55.7:12.6;warsaw:52.2:21;prague:50.1:14.4;vienna:48.2:16.4;zurich:47.4:8.5" +
  ";reykjavik:64.1:-21.9;johannesburg:-26.2:28;lagos:6.5:3.4;singapore:1.4:103.8;manila:14.6:121;shanghai:31.2:121.5" +
  ";osaka:34.7:135.5;melbourne:-37.8:145;lima:-12:-77;riyadh:24.7:46.7;mumbai:19.1:72.9;kolkata:22.6:88.4" +
  ";calcutta:22.6:88.4;bangalore:13:77.6;chennai:13.1:80.3;dhaka:23.8:90.4;hochiminh:10.8:106.6;saigon:10.8:106.6" +
  ";hanoi:21:105.9;seattle:47.6:-122.3;dallas:32.8:-96.8;detroit:42.3:-83;vientiane:18:102.6;;";

export interface Place {
  lat: number;
  lon: number;
  /** Shown on the back display, in capitals. */
  name: string;
  /** True when the place is a guess (Auto). */
  guess: boolean;
}

/** "America/New_York", "New York" or "Washington, D.C." to "newyork", "washingtondc". */
function key(name: string): string {
  const last = name.slice(name.lastIndexOf("/") + 1).toLowerCase();
  let out = "";
  for (let i = 0; i < last.length; i++) {
    const ch = last[i];
    if (ch >= "a" && ch <= "z") out += ch;
  }
  return out;
}

/** The city a time zone is named after, or null when the name is none of them (UTC, "Universal"). */
export function placeOfZone(zone: string): Place | null {
  const k = key(zone);
  if (!k) return null;
  const at = CITIES.indexOf(";" + k + ":");
  if (at < 0) return null;
  const end = CITIES.indexOf(";", at + 1);
  const parts = CITIES.slice(at + 1, end).split(":");
  const lat = Number(parts[1]);
  const lon = Number(parts[2]);
  if (!isFinite(lat) || !isFinite(lon)) return null;
  const shown = zone.slice(zone.lastIndexOf("/") + 1).replace(/_/g, " ").toUpperCase();
  return { lat, lon, name: shown, guess: true };
}

/** Without a city: the longitude the UTC offset stands for, at a middle latitude of the northern hemisphere. */
export function placeOfOffset(offsetMin: number): Place {
  let lon = (offsetMin / 60) * 15;
  if (lon > 180) lon -= 360;
  if (lon < -180) lon += 360;
  const h = Math.abs(offsetMin) / 60;
  const label = `UTC${offsetMin < 0 ? "-" : "+"}${Math.floor(h)}${offsetMin % 60 !== 0 ? ":" + String(Math.abs(offsetMin % 60)).padStart(2, "0") : ""}`;
  return { lat: 45, lon, name: label, guess: true };
}
