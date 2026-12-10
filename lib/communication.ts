export type Conversation = { id: string; jobTitle: string; candidateName: string; companyId: string; companyName: string; side: "seeker" | "employer"; status: string; canSend: boolean; unread?: number };
export type Conversations = { viewerId: string; items: Conversation[]; total: number; page: number; pages: number };
export type Message = { id: string; sequence: number; mine: boolean; side: string; senderName: string; text: string; createdAt: string; read: boolean };
export type MessagesPage = { viewerId: string; thread: Conversation; items: Message[]; hasOlder: boolean; myRead: number };
export type NotificationsPage = { viewerId: string; items: { id: string; sequence: number; title: string; text: string; href: string; companyId: string | null; read: boolean; createdAt: string }[];
  total: number; page: number; pages: number; unread: number; through: number; preferences: { messages: boolean; applications: boolean } };
