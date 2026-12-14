export type UserId = string;

export interface User {
  id: UserId;
  email: string;
  name: string;
  createdAt: Date;
}

export interface Session {
  user: User;
  expiresAt: Date;
}

export type LoginState = { error?: string };
export type CreatePostState = {
  ok: boolean;
  message?: string;
  fieldErrors?: { content?: string; platforms?: string };
};
