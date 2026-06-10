import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // En Next.js 15/16 el staleTimes del router cache (client-side) cambió a 0 por defecto
  // para páginas dinámicas. Esto hace que cada navegación haga un round-trip al servidor
  // incluso si la página fue cargada hace 5 segundos.
  // Configuramos 30s para dinámicas y 5 minutos para estáticas.
  experimental: {
    staleTimes: {
      dynamic: 30,   // Páginas con revalidate: N → cache cliente 30s
      static:  300,  // Páginas estáticas → cache cliente 5 min
    },
  },
};

export default nextConfig;
