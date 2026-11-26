import type { Core } from "@strapi/strapi";

/**
 * LMS server-only settings (quick task 261119-cxl, D-04). `videoProvider` is read by playback
 * (src/lms/media/playback.ts) and by the Vimeo upload job (src/lms/media/video-upload.ts). It is disabled by default;
 * the access token is never logged, returned or stored in a record or job payload.
 */
const config = ({ env }: Core.Config.Shared.ConfigParams) => ({
  videoProvider: {
    enabled: env.bool("LMS_VIDEO_PROVIDER_ENABLED", false),
    accessToken: env("LMS_VIMEO_ACCESS_TOKEN", ""),
    privacyView: env("LMS_VIMEO_PRIVACY_VIEW", "disable"),
  },
});

export default config;
