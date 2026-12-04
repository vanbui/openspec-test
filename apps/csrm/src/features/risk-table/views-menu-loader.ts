/*
 * The views menu's one on-demand load point (20-21; E-1, E-6), shared by the risk table and the Risk register. With a
 * single dynamic import of `./views-menu`, both lists reach the menu through the same async boundary, so the bundler
 * keeps one chunk layout for it and neither list's first load carries any of the menu.
 */
export const loadViewsMenu = () => import('./views-menu');
