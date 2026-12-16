import "server-only";

import { getAnalyticsDashboardData, type AnalyticsFilter } from "@/src/modules/analytics/server";
import { getCurrentUser } from "@/src/modules/auth/server";

export async function loadAnalyticsPageData(filter: AnalyticsFilter) {
  const user = await getCurrentUser();
  const data = await getAnalyticsDashboardData(filter);
  return { user, data };
}
