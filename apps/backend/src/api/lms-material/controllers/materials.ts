import { serveMaterials, type MaterialContext } from "../../../lms/http/materials";

export default {
  listMaterials: (ctx: MaterialContext) => serveMaterials(strapi, ctx, "list-materials"),
  getMaterial: (ctx: MaterialContext) => serveMaterials(strapi, ctx, "get-material"),
};
