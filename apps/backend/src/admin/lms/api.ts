import { useFetchClient } from "@strapi/strapi/admin";
import { useEffect, useState } from "react";
import { parseFeatures, type LmsFeatures } from "./decisions";

export function useLmsFeatures(active = true): LmsFeatures | null {
  const { get } = useFetchClient();
  const [features, setFeatures] = useState<LmsFeatures | null>(null);
  useEffect(() => {
    let current = true;
    setFeatures(null);
    if (active) void get("/lms/features").then(response => { if (current) setFeatures(parseFeatures(response.data)); }, () => { if (current) setFeatures(null); });
    return () => { current = false; };
  }, [active, get]);
  return active ? features : null;
}

export function useLmsAdminApi() {
  const { get, post, put, del } = useFetchClient();
  return { get, post, put, del };
}
