import { serveClassRecords, type ClassRecordContext } from "../../../lms/http/class-records";

export default {
  listMaterials: (ctx: ClassRecordContext) => serveClassRecords(strapi, ctx, "material", "list"),
  getMaterial: (ctx: ClassRecordContext) => serveClassRecords(strapi, ctx, "material", "get"),
};
