import type { SocialAccount } from "./types";

export const demoSocialAccounts: SocialAccount[] = [
  {
    id: "acct_facebook",
    ownerId: "user_demo",
    platform: "facebook",
    displayName: "Northwind Studio",
    handle: "@northwindstudio",
    followers: 12400,
    status: "connected",
    connectedAt: new Date("2024-02-11"),
    expiresAt: null,
  },
  {
    id: "acct_x",
    ownerId: "user_demo",
    platform: "x",
    displayName: "Northwind Studio",
    handle: "@northwind",
    followers: 8420,
    status: "connected",
    connectedAt: new Date("2024-03-02"),
    expiresAt: null,
  },
  {
    id: "acct_tiktok",
    ownerId: "user_demo",
    platform: "tiktok",
    displayName: "Northwind Studio",
    handle: "@northwind.studio",
    followers: 21900,
    status: "connected",
    connectedAt: new Date("2024-04-19"),
    expiresAt: null,
  },
];
