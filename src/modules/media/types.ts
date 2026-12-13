export type MediaId = string;

export type MediaKind = "image" | "video" | "document";

export interface MediaAsset {
  id: MediaId;
  ownerId: string;
  kind: MediaKind;
  url: string;
  mimeType: string;
  sizeBytes: number;
  createdAt: Date;
}
