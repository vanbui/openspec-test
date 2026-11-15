import { serveAnnouncements, type AnnouncementContext } from "../../../lms/http/announcements";

export default {
  listAnnouncements: (ctx: AnnouncementContext) => serveAnnouncements(strapi, ctx, "list-announcements"),
  getAnnouncement: (ctx: AnnouncementContext) => serveAnnouncements(strapi, ctx, "get-announcement"),
};
