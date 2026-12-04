/* Манифест для значка «ДЗ» на экране телефона по личной ссылке ?k=<код доступа>
   (и ?icon=a|b|v|g — значок, выбранный в боте).
   Отличается от /manifest.webmanifest только адресом запуска: значок открывает
   приложение сразу в кабинете этого ученика. Код ничего не открывает сам по
   себе — это тот же код доступа, который ученик вводит на экране входа. */
export const config = { runtime: "edge" };

var UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;

export default function handler(req) {
  var sp = new URL(req.url).searchParams;
  var k = (sp.get("k") || "").toLowerCase();
  var icon = /^[abvg]$/.test(sp.get("icon") || "") ? sp.get("icon") : "";
  var q = [];
  if (UUID.test(k)) q.push("k=" + k);
  if (icon) q.push("icon=" + icon);
  var start = q.length ? "/?" + q.join("&") : "/";
  var icons = icon
    ? [{ src: "/icons/home/" + icon + "-192.png", sizes: "192x192", type: "image/png", purpose: "any" },
       { src: "/icons/home/" + icon + "-512.png", sizes: "512x512", type: "image/png", purpose: "any" }]
    : [{ src: "/icons/icon-192.png", sizes: "192x192", type: "image/png", purpose: "any" },
       { src: "/icons/icon-512.png", sizes: "512x512", type: "image/png", purpose: "any" }];
  var body = {
    id: start,
    name: "Домашка по вокалу",
    short_name: "СЕПТ · ДЗ",
    start_url: start,
    scope: "/",
    display: "standalone",
    background_color: "#2f3f52",
    theme_color: "#F2ECE7",
    icons: icons
  };
  return new Response(JSON.stringify(body), {
    headers: {
      "content-type": "application/manifest+json; charset=utf-8",
      "cache-control": "no-store",
      "x-robots-tag": "noindex"
    }
  });
}
