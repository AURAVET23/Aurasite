/** Site statique (export) : déployable sur n'importe quel hébergement Hostinger,
 *  les données dynamiques (compte, commandes, stock) passent par Supabase côté navigateur. */
const nextConfig = {
  output: "export",
  trailingSlash: true,
  images: { unoptimized: true },
  reactStrictMode: true,
  poweredByHeader: false,
};
export default nextConfig;
