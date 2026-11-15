import { serveAcademic, type AcademicContext } from "../../../lms/http/academic";

import { serveMembership, type MembershipContext } from "../../../lms/http/membership";

export default {
  getMembership: (ctx: MembershipContext) => serveMembership(strapi, ctx),
  getProfile: (ctx: AcademicContext) => serveAcademic(strapi, ctx, "get-profile"),
  updateProfile: (ctx: AcademicContext) => serveAcademic(strapi, ctx, "update-profile"),
  listClasses: (ctx: AcademicContext) => serveAcademic(strapi, ctx, "list-classes"),
  getClass: (ctx: AcademicContext) => serveAcademic(strapi, ctx, "get-class"),
  listModules: (ctx: AcademicContext) => serveAcademic(strapi, ctx, "list-modules"),
  getModule: (ctx: AcademicContext) => serveAcademic(strapi, ctx, "get-module"),
};
