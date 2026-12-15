import type { MetadataRoute } from "next";

export default function manifest(): MetadataRoute.Manifest {
  return {
    id: "/cabinet", name: "Glow Data", short_name: "Glow Data", lang: "ru",
    start_url: "/cabinet", scope: "/", display: "standalone",
    background_color: "#FFFFFF", theme_color: "#77162F",
    icons: [
      {src:"/gd-192.png",type:"image/png",sizes:"192x192"},
      {src:"/gd-512.png",type:"image/png",sizes:"512x512"},
      {src:"/gd-512.png",type:"image/png",sizes:"512x512",purpose:"maskable"},
    ],
    shortcuts: [
      {name:"Записать клиента",url:"/cabinet#quick-appointment"},
      {name:"Клиенты",url:"/cabinet/clients"},
      {name:"Финансы",url:"/cabinet/finances"},
    ],
  };
}
