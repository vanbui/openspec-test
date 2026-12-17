import { serveClassRecords, type ClassRecordContext } from "../../../lms/http/class-records";

export default {
  listAnnouncements: (ctx: ClassRecordContext) => serveClassRecords(strapi, ctx, "announcement", "list"),
  getAnnouncement: (ctx: ClassRecordContext) => serveClassRecords(strapi, ctx, "announcement", "get"),
};
